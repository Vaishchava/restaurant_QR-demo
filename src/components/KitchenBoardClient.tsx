"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  Check,
  ChefHat,
  Droplets,
  LogOut,
  Receipt,
  RefreshCw,
  Sparkles,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { KitchenOrderCard } from "@/components/KitchenOrderCard";
import { KitchenTablesPanel } from "@/components/KitchenTablesPanel";
import { StaffLoginCard } from "@/components/StaffLoginCard";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { kitchenAudio } from "@/lib/sound";
import { formatWaitDuration, isOrderApprovalOverdue } from "@/lib/time";
import type {
  KitchenOrder,
  KitchenServiceRequest,
  OpenTableBill,
  StaffProfile,
} from "@/types/staff";

type MobileTab = "all" | "approval" | "cooking" | "ready" | "served";

function subscribeToOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function KitchenBoardClient() {
  const browserOnline = useSyncExternalStore(
    subscribeToOnline,
    () => navigator.onLine,
    () => true
  );

  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [authErrorBanner, setAuthErrorBanner] = useState<string | null>(null);

  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [servedToday, setServedToday] = useState<KitchenOrder[]>([]);
  const [serviceRequests, setServiceRequests] = useState<KitchenServiceRequest[]>([]);
  const [openTables, setOpenTables] = useState<OpenTableBill[]>([]);
  const [viewMode, setViewMode] = useState<"orders" | "tables">("orders");
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<"live" | "reconnecting">("reconnecting");
  const [mobileTab, setMobileTab] = useState<MobileTab>("all");
  const [showServedDesktop, setShowServedDesktop] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const seenRequestIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);
  const soundEnabledRef = useRef(false);
  const wasOfflineRef = useRef(false);
  const lastOverdueChimeRef = useRef<number>(0);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // 1-second ticking clock for live wait timers & 3-minute overdue alerts
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadKitchenOrders = useCallback(async (isInitial = false) => {
    if (isInitial) setBoardLoading(true);
    setBoardError(null);
    try {
      const res = await fetch("/api/staff/kitchen", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setProfile(null);
        setAuthErrorBanner("Please sign in with a kitchen or owner account.");
        return;
      }
      if (!res.ok) {
        setBoardError("Could not refresh kitchen orders.");
        return;
      }
      const payload = await res.json();
      const nextOrders = (payload.orders ?? []) as KitchenOrder[];
      const nextServed = (payload.servedToday ?? []) as KitchenOrder[];
      const nextRequests = (payload.serviceRequests ?? []) as KitchenServiceRequest[];
      const nextOpenTables = (payload.openTables ?? []) as OpenTableBill[];

      // Detect newly arrived orders or requests after initial load -> play chime + toast!
      if (initialLoadedRef.current) {
        const brandNew = nextOrders.filter((o) => !seenOrderIdsRef.current.has(o.id));
        const brandNewReqs = nextRequests.filter(
          (r) => !seenRequestIdsRef.current.has(r.id)
        );
        if (brandNew.length > 0) {
          const newest = brandNew[brandNew.length - 1];
          setToast(
            `New order #${newest.order_number} · Table ${newest.table_number}${
              newest.is_first_order ? " (Needs approval)" : " (Add-on)"
            }`
          );
          if (soundEnabledRef.current) {
            kitchenAudio.playNewOrderChime();
          }
          window.setTimeout(() => {
            setToast((prev) =>
              prev?.includes(`#${newest.order_number}`) ? null : prev
            );
          }, 5000);
        } else if (brandNewReqs.length > 0) {
          const newestReq = brandNewReqs[brandNewReqs.length - 1];
          const label =
            newestReq.request_type.charAt(0).toUpperCase() +
            newestReq.request_type.slice(1);
          setToast(
            `Table ${newestReq.table_number} requested ${label}${
              newestReq.note ? ` (${newestReq.note})` : ""
            }`
          );
          if (soundEnabledRef.current) {
            kitchenAudio.playNewOrderChime();
          }
          window.setTimeout(() => {
            setToast((prev) =>
              prev?.includes(`Table ${newestReq.table_number} requested`)
                ? null
                : prev
            );
          }, 5000);
        }
      }

      initialLoadedRef.current = true;
      seenOrderIdsRef.current = new Set([
        ...nextOrders.map((o) => o.id),
        ...nextServed.map((o) => o.id),
      ]);
      seenRequestIdsRef.current = new Set(nextRequests.map((r) => r.id));

      setOrders(nextOrders);
      setServedToday(nextServed);
      setServiceRequests(nextRequests);
      setOpenTables(nextOpenTables);
    } catch {
      setBoardError("Connection lost. Will reload when back online.");
    } finally {
      if (isInitial) setBoardLoading(false);
    }
  }, []);

  const verifyStaffSession = useCallback(async () => {
    setAuthLoading(true);
    setAuthErrorBanner(null);
    try {
      const res = await fetch("/api/staff/me", { cache: "no-store" });
      if (res.status === 401) {
        setProfile(null);
        return;
      }
      if (res.status === 403) {
        setProfile(null);
        setAuthErrorBanner(
          "This account is not a restaurant staff account. Please sign in with kitchen or owner credentials."
        );
        return;
      }
      if (!res.ok) {
        setProfile(null);
        setAuthErrorBanner("Unable to verify login right now.");
        return;
      }
      const data = (await res.json()) as StaffProfile;
      setProfile(data);
      initialLoadedRef.current = false;
      seenOrderIdsRef.current = new Set();
      seenRequestIdsRef.current = new Set();
      await loadKitchenOrders(true);
    } catch {
      setProfile(null);
      setAuthErrorBanner("Network error checking login.");
    } finally {
      setAuthLoading(false);
    }
  }, [loadKitchenOrders]);

  useEffect(() => {
    queueMicrotask(() => {
      void verifyStaffSession();
    });
  }, [verifyStaffSession]);

  // Reload live orders when internet comes back.
  useEffect(() => {
    if (!browserOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current && profile) {
      wasOfflineRef.current = false;
      queueMicrotask(() => {
        void loadKitchenOrders(false);
      });
    }
  }, [browserOnline, profile, loadKitchenOrders]);

  // Supabase Realtime subscription scoped to this staff member's restaurant_id
  useEffect(() => {
    if (!profile) return;
    const supabase = createSupabaseBrowserClient();
    const restaurantId = profile.restaurant.id;

    const channel = supabase
      .channel(`kitchen-orders-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          void loadKitchenOrders(false);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          void loadKitchenOrders(false);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "table_sessions",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          void loadKitchenOrders(false);
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("live");
        } else {
          setRealtimeStatus("reconnecting");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile, loadKitchenOrders]);

  const approvalOrders = useMemo(
    () => orders.filter((o) => o.status === "awaiting_approval"),
    [orders]
  );
  const cookingOrders = useMemo(
    () => orders.filter((o) => o.status === "accepted" || o.status === "preparing"),
    [orders]
  );
  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === "ready"),
    [orders]
  );

  const overdueOrders = useMemo(
    () =>
      approvalOrders.filter((o) =>
        isOrderApprovalOverdue(o.created_at, o.status, nowMs)
      ),
    [approvalOrders, nowMs]
  );

  // Repeating urgent sound every 30 seconds while any order is unaccepted > 3 min.
  useEffect(() => {
    if (!soundEnabled || overdueOrders.length === 0) return;
    if (nowMs - lastOverdueChimeRef.current >= 30_000) {
      lastOverdueChimeRef.current = nowMs;
      kitchenAudio.playOverdueAlert();
    }
  }, [soundEnabled, overdueOrders.length, nowMs]);

  function handleToggleSound() {
    if (!soundEnabled) {
      const ok = kitchenAudio.unlock();
      setSoundEnabled(ok);
      if (ok) {
        kitchenAudio.playNewOrderChime();
      }
    } else {
      setSoundEnabled(false);
    }
  }

  async function handleAdvanceOrder(
    orderId: string,
    nextStatus: "accepted" | "preparing" | "ready" | "served"
  ) {
    setBusyOrderId(orderId);
    setBoardError(null);
    try {
      const res = await fetch(`/api/staff/orders/${orderId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBoardError(payload.error || "Could not update order status.");
        return;
      }
      await loadKitchenOrders(false);
    } catch {
      setBoardError("Network error updating order. Please retry.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleMarkRequestDone(requestId: string) {
    setBusyRequestId(requestId);
    setBoardError(null);
    try {
      const res = await fetch(`/api/staff/service-requests/${requestId}/done`, {
        method: "POST",
      });
      if (!res.ok) {
        setBoardError("Could not mark request done.");
        return;
      }
      await loadKitchenOrders(false);
    } catch {
      setBoardError("Network error updating request.");
    } finally {
      setBusyRequestId(null);
    }
  }

  async function handleConfirmPay(sessionId: string, paymentMethod: "upi" | "cash") {
    setBusySessionId(sessionId);
    setBoardError(null);
    try {
      const res = await fetch(`/api/staff/sessions/${sessionId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBoardError(payload.error || "Could not confirm payment.");
        return;
      }
      setToast(`Payment confirmed (${paymentMethod === "upi" ? "Demo UPI" : "Cash"}) — table closed.`);
      window.setTimeout(() => setToast(null), 4000);
      await loadKitchenOrders(false);
    } catch {
      setBoardError("Network error confirming payment.");
    } finally {
      setBusySessionId(null);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setProfile(null);
    setOrders([]);
    setServedToday([]);
    setServiceRequests([]);
    setOpenTables([]);
    initialLoadedRef.current = false;
    seenOrderIdsRef.current = new Set();
    seenRequestIdsRef.current = new Set();
  }

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5efe6] px-4">
        <div className="rounded-3xl border border-[#e4d8c8] bg-white px-8 py-6 text-center shadow-sm">
          <ChefHat className="mx-auto h-10 w-10 text-[#b84a14]" aria-hidden="true" />
          <p className="mt-3 text-base font-extrabold text-[#1f1915]">
            Loading kitchen board...
          </p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <StaffLoginCard
        title="Kitchen & Staff Login"
        subtitle="Sign in to view live orders, approve new tables, and update cooking status."
        variant="kitchen"
        hintEmail="kitchen@sahyadri.demo"
        errorBanner={authErrorBanner}
        onSuccess={() => void verifyStaffSession()}
      />
    );
  }

  const mobileFilteredOrders =
    mobileTab === "approval"
      ? approvalOrders
      : mobileTab === "cooking"
        ? cookingOrders
        : mobileTab === "ready"
          ? readyOrders
          : mobileTab === "served"
            ? servedToday
            : orders;

  return (
    <div className="min-h-screen bg-[#f5efe6] pb-10">
      {/* High-contrast dark tablet header */}
      <header className="sticky top-0 z-30 bg-[#1f1915] text-white shadow-md">
        <div className="mx-auto max-w-[1600px] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Brand + Status */}
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#b84a14]">
                <ChefHat className="h-6 w-6 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black leading-tight sm:text-xl">
                  {profile.restaurant.name}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                      !browserOnline
                        ? "bg-[#b91c1c] text-white"
                        : realtimeStatus === "live"
                          ? "bg-[#15803d] text-white"
                          : "bg-[#b45309] text-white"
                    }`}
                  >
                    {!browserOnline ? (
                      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {!browserOnline
                      ? "Offline"
                      : realtimeStatus === "live"
                        ? "Live"
                        : "Reconnecting"}
                  </span>
                  <span className="text-white/80">
                    {orders.length} active
                  </span>
                </div>
              </div>
            </div>

            {/* Right controls — big touch targets */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === "orders" ? "tables" : "orders"))
                }
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 text-sm font-extrabold transition-colors ${
                  viewMode === "tables"
                    ? "bg-[#b84a14] text-white"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                <Receipt className="h-5 w-5" aria-hidden="true" />
                {viewMode === "tables"
                  ? `Orders (${orders.length})`
                  : `Tables & Bills (${openTables.length})`}
              </button>

              <button
                type="button"
                onClick={handleToggleSound}
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 text-sm font-extrabold transition-colors ${
                  soundEnabled
                    ? "bg-[#15803d] text-white hover:bg-[#166534]"
                    : "bg-[#f59e0b] text-[#1f1915] hover:bg-[#fbbf24]"
                }`}
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                    Sound ON
                  </>
                ) : (
                  <>
                    <Bell className="h-5 w-5" aria-hidden="true" />
                    Turn on sound
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void loadKitchenOrders(false)}
                aria-label="Refresh orders"
                className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl bg-white/15 px-3 text-sm font-bold text-white hover:bg-white/25"
              >
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-white/10 px-3.5 text-sm font-bold text-white hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 pt-4">
        {/* Global Overdue Alert Banner (> 3 min unaccepted) */}
        {overdueOrders.length > 0 ? (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#7f1d1d] bg-[#b91c1c] px-4 py-3 text-white shadow-md"
          >
            <span className="inline-flex items-center gap-2 text-base font-black">
              <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />
              {overdueOrders.length} order{overdueOrders.length > 1 ? "s" : ""} waiting
              more than 3 minutes for approval!
            </span>
            {!soundEnabled ? (
              <button
                type="button"
                onClick={handleToggleSound}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-black text-[#b91c1c]"
              >
                <BellOff className="h-4 w-4" aria-hidden="true" />
                Turn on sound
              </button>
            ) : null}
          </div>
        ) : null}

        {/* New Order Toast */}
        {toast ? (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-2xl border-2 border-[#15803d] bg-[#dcfce7] px-4 py-3 text-base font-black text-[#14532d] shadow-sm"
          >
            <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />
            {toast}
          </div>
        ) : null}

        {/* Error banner */}
        {boardError ? (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-[#fca5a5] bg-[#fef2f2] px-4 py-3 text-sm font-bold text-[#991b1b]"
          >
            {boardError}
          </div>
        ) : null}

        {/* Persistent Service Requests Panel (stays visible until marked Done) */}
        {serviceRequests.length > 0 ? (
          <section
            aria-label="Open Service Requests"
            className="mb-4 rounded-3xl border-2 border-[#f59e0b] bg-[#fffbeb] p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-base font-black uppercase tracking-wide text-[#92400e]">
                <BellRing className="h-5 w-5" aria-hidden="true" />
                Service Requests ({serviceRequests.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {serviceRequests.map((req) => {
                const Icon =
                  req.request_type === "water"
                    ? Droplets
                    : req.request_type === "bill"
                      ? Receipt
                      : req.request_type === "cleaning"
                        ? Sparkles
                        : BellRing;
                const typeLabel =
                  req.request_type === "waiter"
                    ? "Waiter"
                    : req.request_type === "water"
                      ? "Water"
                      : req.request_type === "bill"
                        ? "Bill"
                        : "Cleaning";
                const isBusy = busyRequestId === req.id;

                return (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#fcd34d] bg-white p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-12 min-w-[48px] items-center justify-center rounded-xl bg-[#1f1915] px-1.5 text-lg font-black text-white">
                        T{req.table_number}
                      </span>
                      <div className="min-w-0">
                        <p className="inline-flex items-center gap-1.5 text-base font-black text-[#1f1915]">
                          <Icon className="h-4 w-4 text-[#b84a14]" aria-hidden="true" />
                          {typeLabel}
                        </p>
                        <p className="truncate text-xs font-bold text-[#5b4f45]">
                          {req.note ? `${req.note} · ` : ""}
                          {formatWaitDuration(req.created_at, nowMs)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleMarkRequestDone(req.id)}
                      className="inline-flex min-h-[56px] shrink-0 items-center gap-1.5 rounded-xl bg-[#15803d] px-4 text-sm font-black text-white hover:bg-[#166534] disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {isBusy ? "..." : "Mark Done"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Tables & Bills View vs Orders Board */}
        {viewMode === "tables" ? (
          <KitchenTablesPanel
            openTables={openTables}
            busySessionId={busySessionId}
            onConfirmPay={handleConfirmPay}
          />
        ) : (
          <>
            {/* Mobile Filter Tabs (< lg) */}
        <div className="no-scrollbar -mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
          {[
            { id: "all" as const, label: `All (${orders.length})` },
            { id: "approval" as const, label: `Approval (${approvalOrders.length})` },
            { id: "cooking" as const, label: `Cooking (${cookingOrders.length})` },
            { id: "ready" as const, label: `Ready (${readyOrders.length})` },
            { id: "served" as const, label: `Served (${servedToday.length})` },
          ].map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className={`min-h-[48px] shrink-0 rounded-full border-2 px-4 text-sm font-extrabold transition-colors ${
                  active
                    ? "border-[#1f1915] bg-[#1f1915] text-white"
                    : "border-[#dfd2c0] bg-white text-[#1f1915]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Loading state */}
        {boardLoading ? (
          <p className="py-16 text-center text-lg font-bold text-[#5b4f45]">
            Loading orders...
          </p>
        ) : (
          <>
            {/* Mobile single-column list (< lg) */}
            <div className="space-y-4 lg:hidden">
              {mobileFilteredOrders.length === 0 ? (
                <div className="rounded-3xl border-2 border-dashed border-[#d9cbb8] bg-white p-10 text-center">
                  <p className="text-lg font-extrabold text-[#1f1915]">
                    No orders here right now
                  </p>
                  <p className="mt-1 text-sm text-[#5b4f45]">
                    New table orders will appear automatically.
                  </p>
                </div>
              ) : (
                mobileFilteredOrders.map((order) => (
                  <KitchenOrderCard
                    key={order.id}
                    order={order}
                    nowMs={nowMs}
                    busy={busyOrderId === order.id}
                    onAdvance={(id, next) => void handleAdvanceOrder(id, next)}
                  />
                ))
              )}
            </div>

            {/* Tablet / Desktop 3-column 2-metre Kanban board (>= lg) */}
            <div className="hidden lg:block">
              <div className="grid grid-cols-3 gap-5">
                {/* Column 1: Needs Approval */}
                <section aria-label="Needs Approval">
                  <div
                    className={`mb-3 flex items-center justify-between rounded-2xl px-4 py-3 text-white ${
                      overdueOrders.length > 0 ? "bg-[#b91c1c]" : "bg-[#b45309]"
                    }`}
                  >
                    <h2 className="text-lg font-black uppercase tracking-wide">
                      Needs Approval
                    </h2>
                    <span className="rounded-xl bg-white/25 px-3 py-0.5 text-lg font-black tabular-nums">
                      {approvalOrders.length}
                    </span>
                  </div>
                  <div className="space-y-4">
                    {approvalOrders.length === 0 ? (
                      <div className="rounded-3xl border-2 border-dashed border-[#d9cbb8] bg-white/60 p-8 text-center text-base font-bold text-[#6c5e52]">
                        All caught up
                      </div>
                    ) : (
                      approvalOrders.map((order) => (
                        <KitchenOrderCard
                          key={order.id}
                          order={order}
                          nowMs={nowMs}
                          busy={busyOrderId === order.id}
                          onAdvance={(id, next) => void handleAdvanceOrder(id, next)}
                        />
                      ))
                    )}
                  </div>
                </section>

                {/* Column 2: In Kitchen (Accepted + Preparing) */}
                <section aria-label="In Kitchen">
                  <div className="mb-3 flex items-center justify-between rounded-2xl bg-[#b84a14] px-4 py-3 text-white">
                    <h2 className="text-lg font-black uppercase tracking-wide">
                      In Kitchen
                    </h2>
                    <span className="rounded-xl bg-white/25 px-3 py-0.5 text-lg font-black tabular-nums">
                      {cookingOrders.length}
                    </span>
                  </div>
                  <div className="space-y-4">
                    {cookingOrders.length === 0 ? (
                      <div className="rounded-3xl border-2 border-dashed border-[#d9cbb8] bg-white/60 p-8 text-center text-base font-bold text-[#6c5e52]">
                        No dishes cooking
                      </div>
                    ) : (
                      cookingOrders.map((order) => (
                        <KitchenOrderCard
                          key={order.id}
                          order={order}
                          nowMs={nowMs}
                          busy={busyOrderId === order.id}
                          onAdvance={(id, next) => void handleAdvanceOrder(id, next)}
                        />
                      ))
                    )}
                  </div>
                </section>

                {/* Column 3: Ready to Serve */}
                <section aria-label="Ready to Serve">
                  <div className="mb-3 flex items-center justify-between rounded-2xl bg-[#15803d] px-4 py-3 text-white">
                    <h2 className="text-lg font-black uppercase tracking-wide">
                      Ready to Serve
                    </h2>
                    <span className="rounded-xl bg-white/25 px-3 py-0.5 text-lg font-black tabular-nums">
                      {readyOrders.length}
                    </span>
                  </div>
                  <div className="space-y-4">
                    {readyOrders.length === 0 ? (
                      <div className="rounded-3xl border-2 border-dashed border-[#d9cbb8] bg-white/60 p-8 text-center text-base font-bold text-[#6c5e52]">
                        Nothing waiting for pickup
                      </div>
                    ) : (
                      readyOrders.map((order) => (
                        <KitchenOrderCard
                          key={order.id}
                          order={order}
                          nowMs={nowMs}
                          busy={busyOrderId === order.id}
                          onAdvance={(id, next) => void handleAdvanceOrder(id, next)}
                        />
                      ))
                    )}
                  </div>
                </section>
              </div>

              {/* Collapsible Served Today Drawer */}
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setShowServedDesktop((prev) => !prev)}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-[#dfd2c0] bg-white px-5 text-sm font-extrabold text-[#1f1915] hover:bg-[#f3ece2]"
                >
                  {showServedDesktop ? "Hide" : "Show"} served today ({servedToday.length})
                </button>

                {showServedDesktop && servedToday.length > 0 ? (
                  <div className="mt-4 grid grid-cols-3 gap-4">
                    {servedToday.map((order) => (
                      <KitchenOrderCard
                        key={order.id}
                        order={order}
                        nowMs={nowMs}
                        busy={false}
                        onAdvance={() => {}}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}
          </>
        )}
      </main>
    </div>
  );
}
