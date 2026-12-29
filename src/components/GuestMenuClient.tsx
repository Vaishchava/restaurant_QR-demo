"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Coffee,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Soup,
  Users,
  Utensils,
  WifiOff,
  X,
} from "lucide-react";
import { VegMark } from "@/components/VegMark";
import { GuestCartDrawer } from "@/components/GuestCartDrawer";
import { GuestOrdersView } from "@/components/GuestOrdersView";
import { GuestBillAndHelpView } from "@/components/GuestBillAndHelpView";
import { getGuestSupabaseClient } from "@/lib/supabase/guest-browser";
import { formatINR } from "@/lib/money";
import {
  LANGUAGE_OPTIONS,
  UI_COPY,
  getLocalizedDescription,
  getLocalizedField,
  getRestaurantName,
  getServesLabel,
  getVesselLabel,
} from "@/lib/i18n/messages";
import type {
  CartItem,
  GuestMenuData,
  GuestOrder,
  GuestServiceRequest,
  GuestSessionState,
  Language,
  MenuDish,
  PlaceOrderResult,
  ServiceRequestType,
  ServingVessel,
} from "@/types/database";

const LANG_STORAGE_KEY = "smart_qr_guest_lang";
const LANG_EVENT = "smart-qr-lang-change";

interface StoredDraft {
  cart: CartItem[];
  idempotencyKey: string | null;
}

function subscribeToLanguage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(LANG_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(LANG_EVENT, callback);
  };
}

function readStoredLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "mr" || saved === "hi") {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted webviews
  }
  return "en";
}

function getServerLanguage(): Language {
  return "en";
}

function subscribeToOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function readNavigatorOnline(): boolean {
  return navigator.onLine;
}

function getServerOnline(): boolean {
  return true;
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback RFC4122-like v4 UUID for older mobile webviews
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function readDraft(storageKey: string): StoredDraft {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { cart: [], idempotencyKey: null };
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    const cart = Array.isArray(parsed.cart)
      ? parsed.cart.filter(
          (i): i is CartItem =>
            typeof i?.dish_id === "string" &&
            typeof i?.quantity === "number" &&
            i.quantity >= 1 &&
            i.quantity <= 50 &&
            typeof i?.note === "string"
        )
      : [];
    const idempotencyKey =
      typeof parsed.idempotencyKey === "string" ? parsed.idempotencyKey : null;
    return { cart, idempotencyKey };
  } catch {
    return { cart: [], idempotencyKey: null };
  }
}

function writeDraft(storageKey: string, draft: StoredDraft) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // Ignore quota/storage errors
  }
}

function VesselIcon({ vessel }: { vessel: ServingVessel }) {
  if (vessel === "bowl") return <Soup className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (vessel === "glass") return <Coffee className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

interface GuestMenuClientProps {
  data: GuestMenuData;
  tableToken: string;
}

export function GuestMenuClient({ data, tableToken }: GuestMenuClientProps) {
  const draftKey = `smart_qr_cart_${tableToken}`;

  const lang = useSyncExternalStore(
    subscribeToLanguage,
    readStoredLanguage,
    getServerLanguage
  );
  const browserOnline = useSyncExternalStore(
    subscribeToOnline,
    readNavigatorOnline,
    getServerOnline
  );

  const [dishes, setDishes] = useState<MenuDish[]>(data.dishes);
  const [activeTab, setActiveTab] = useState<"menu" | "orders" | "help">("menu");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [vegOnly, setVegOnly] = useState<boolean>(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);
  const [cartOpen, setCartOpen] = useState<boolean>(false);

  const [sessionState, setSessionState] = useState<GuestSessionState | null>(null);
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [serviceRequests, setServiceRequests] = useState<GuestServiceRequest[]>([]);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [realtimeDegraded, setRealtimeDegraded] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastBanner, setLastBanner] = useState<{
    type: "first" | "addon" | "duplicate";
    orderNumber: number;
  } | null>(null);

  const submittingRef = useRef(false);
  const wasOfflineRef = useRef(false);

  const copy = UI_COPY[lang];
  const restaurantName = getRestaurantName(data.restaurant, lang);

  // Hydrate saved cart & pending idempotency key from localStorage on mount.
  useEffect(() => {
    const draft = readDraft(draftKey);
    // Asynchronous microtask keeps React 19 set-state-in-effect happy and avoids SSR mismatch.
    queueMicrotask(() => {
      setCart(draft.cart);
      setIdempotencyKey(draft.idempotencyKey);
      setDraftHydrated(true);
    });
  }, [draftKey]);

  // Persist cart draft + idempotencyKey whenever updated.
  useEffect(() => {
    if (!draftHydrated) return;
    writeDraft(draftKey, { cart, idempotencyKey });
  }, [draftHydrated, draftKey, cart, idempotencyKey]);

  const reloadSessionOrders = useCallback(
    async (sessionId: string, token: string) => {
      setIsRefreshing(true);
      try {
        const res = await fetch(`/api/sessions/${sessionId}/orders`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) return;
        const payload = await res.json();
        if (payload.session) {
          setSessionState(payload.session as GuestSessionState);
        }
        if (Array.isArray(payload.orders)) {
          setOrders(payload.orders as GuestOrder[]);
        }
        if (Array.isArray(payload.serviceRequests)) {
          setServiceRequests(payload.serviceRequests as GuestServiceRequest[]);
        }
        if (Array.isArray(payload.dishes)) {
          const updates = new Map<string, { is_available: boolean; price_paise: number }>(
            payload.dishes.map((d: { id: string; is_available: boolean; price_paise: number }) => [
              d.id,
              { is_available: d.is_available, price_paise: d.price_paise },
            ])
          );
          setDishes((prev) =>
            prev.map((dish) => {
              const patch = updates.get(dish.id);
              return patch ? { ...dish, ...patch } : dish;
            })
          );
        }
      } catch {
        // Offline / transient network issue — banner handles feedback
      } finally {
        setIsRefreshing(false);
      }
    },
    []
  );

  // Silent anonymous Supabase Auth + POST /api/sessions/join
  const connectSession = useCallback(async () => {
    setSessionLoading(true);
    setSessionError(null);
    try {
      const supabase = getGuestSupabaseClient();
      const { data: existingSession } = await supabase.auth.getSession();
      let token = existingSession.session?.access_token ?? null;

      if (!token) {
        const { data: anonData, error: anonError } =
          await supabase.auth.signInAnonymously();
        if (anonError || !anonData.session?.access_token) {
          throw new Error(anonError?.message || "Anonymous sign-in failed");
        }
        token = anonData.session.access_token;
      }

      const res = await fetch("/api/sessions/join", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tableToken }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || "Could not join table session");
      }

      setAccessToken(token);
      setSessionState(payload.session as GuestSessionState);
      setOrders((payload.orders ?? []) as GuestOrder[]);
      setServiceRequests((payload.serviceRequests ?? []) as GuestServiceRequest[]);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : copy.sessionError);
    } finally {
      setSessionLoading(false);
    }
  }, [tableToken, copy.sessionError]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void connectSession();
    });
    return () => {
      active = false;
    };
  }, [connectSession]);

  // Reload live state automatically when the phone comes back online.
  useEffect(() => {
    if (!browserOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      queueMicrotask(() => {
        if (sessionState && accessToken) {
          void reloadSessionOrders(sessionState.session_id, accessToken);
        } else {
          void connectSession();
        }
      });
    }
  }, [browserOnline, sessionState, accessToken, reloadSessionOrders, connectSession]);

  // Supabase Realtime subscriptions for orders, table_sessions, and dishes availability.
  useEffect(() => {
    if (!sessionState || !accessToken) return;

    const supabase = getGuestSupabaseClient();
    const sessionId = sessionState.session_id;
    const restaurantId = sessionState.restaurant_id;

    const channel = supabase
      .channel(`guest-session-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `table_session_id=eq.${sessionId}`,
        },
        () => {
          void reloadSessionOrders(sessionId, accessToken);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `table_session_id=eq.${sessionId}`,
        },
        () => {
          void reloadSessionOrders(sessionId, accessToken);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "table_sessions",
          filter: `id=eq.${sessionId}`,
        },
        (payload) => {
          const next = payload.new as Partial<GuestSessionState>;
          setSessionState((prev) =>
            prev
              ? {
                  ...prev,
                  status: (next.status as "open" | "closed") ?? prev.status,
                  is_approved:
                    typeof next.is_approved === "boolean"
                      ? next.is_approved
                      : prev.is_approved,
                  payment_status:
                    (next.payment_status as "unpaid" | "paid") ?? prev.payment_status,
                }
              : prev
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "dishes",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        (payload) => {
          const updated = payload.new as Partial<MenuDish> & { id?: string };
          if (!updated.id) return;
          setDishes((prev) =>
            prev.map((d) =>
              d.id === updated.id
                ? {
                    ...d,
                    is_available:
                      typeof updated.is_available === "boolean"
                        ? updated.is_available
                        : d.is_available,
                    price_paise:
                      typeof updated.price_paise === "number"
                        ? updated.price_paise
                        : d.price_paise,
                    name_en: updated.name_en ?? d.name_en,
                    name_mr: updated.name_mr ?? d.name_mr,
                    name_hi: updated.name_hi ?? d.name_hi,
                  }
                : d
            )
          );
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeDegraded(false);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setRealtimeDegraded(true);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [sessionState, accessToken, reloadSessionOrders]);

  function handleLanguageChange(next: Language) {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
      window.dispatchEvent(new Event(LANG_EVENT));
    } catch {
      // Ignore storage errors
    }
  }

  // Cart mutation helpers always reset idempotencyKey when cart contents actually change.
  function updateCartQty(dishId: string, delta: number) {
    setSubmitError(null);
    setIdempotencyKey(null);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.dish_id === dishId);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [...prev, { dish_id: dishId, quantity: delta, note: "" }];
      }
      const nextQty = prev[idx].quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((i) => i.dish_id !== dishId);
      }
      if (nextQty > 50) return prev;
      return prev.map((i) => (i.dish_id === dishId ? { ...i, quantity: nextQty } : i));
    });
  }

  function updateCartNote(dishId: string, note: string) {
    setSubmitError(null);
    setIdempotencyKey(null);
    setCart((prev) =>
      prev.map((i) => (i.dish_id === dishId ? { ...i, note } : i))
    );
  }

  function removeCartItem(dishId: string) {
    setSubmitError(null);
    setIdempotencyKey(null);
    setCart((prev) => prev.filter((i) => i.dish_id !== dishId));
  }

  async function handlePlaceOrder() {
    if (submittingRef.current || !sessionState || !accessToken || cart.length === 0) {
      return;
    }
    if (!browserOnline) {
      setSubmitError(copy.offlineOrderBlocked);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    // Reuse the existing pending key on retries/double-taps so duplicate orders are impossible.
    const key = idempotencyKey ?? makeUuid();
    if (!idempotencyKey) {
      setIdempotencyKey(key);
    }

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          sessionId: sessionState.session_id,
          idempotencyKey: key,
          items: cart.map((i) => ({
            dish_id: i.dish_id,
            quantity: i.quantity,
            note: i.note.trim(),
          })),
        }),
      });

      const payload = await res.json().catch(() => ({}));

      if (res.status === 409 && payload.code === "SOLD_OUT") {
        const names: string[] = Array.isArray(payload.soldOutDishes)
          ? payload.soldOutDishes
          : [];
        setSubmitError(`${copy.soldOutErrorPrefix} ${names.join(", ")}`);
        // Refresh dish availability immediately so cards flip to Sold Out
        await reloadSessionOrders(sessionState.session_id, accessToken);
        return;
      }

      if (res.status === 409 && payload.code === "SESSION_CLOSED") {
        setSessionState((prev) => (prev ? { ...prev, status: "closed" } : prev));
        setSubmitError(copy.sessionClosedBanner);
        return;
      }

      if (!res.ok) {
        setSubmitError(payload.error || "Could not place your order. Please retry.");
        return;
      }

      const result = payload as PlaceOrderResult;
      setCart([]);
      setIdempotencyKey(null);
      setCartOpen(false);
      setActiveTab("orders");
      setLastBanner({
        type: result.duplicate
          ? "duplicate"
          : result.is_first_order
            ? "first"
            : "addon",
        orderNumber: result.order_number,
      });

      await reloadSessionOrders(sessionState.session_id, accessToken);
    } catch {
      // Network dropped mid-request — keep cart AND keep idempotencyKey so Retry is duplicate-safe!
      setSubmitError(copy.offlineOrderBlocked);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleSendServiceRequest(type: ServiceRequestType, note = "") {
    if (!sessionState || !accessToken || !browserOnline) return;
    try {
      const res = await fetch("/api/service-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          sessionId: sessionState.session_id,
          requestType: type,
          note,
        }),
      });
      if (res.ok) {
        await reloadSessionOrders(sessionState.session_id, accessToken);
      }
    } catch {
      // Offline banner handles connection drops
    }
  }

  const dishesById = useMemo(() => {
    const map = new Map<string, MenuDish>();
    for (const d of dishes) map.set(d.id, d);
    return map;
  }, [dishes]);

  const cartQtyByDish = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) map.set(item.dish_id, item.quantity);
    return map;
  }, [cart]);

  const cartCount = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity, 0),
    [cart]
  );

  const cartSubtotalPaise = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const d = dishesById.get(item.dish_id);
        return d ? sum + d.price_paise * item.quantity : sum;
      }, 0),
    [cart, dishesById]
  );

  const filteredDishes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return dishes.filter((dish) => {
      if (selectedCategoryId !== "all" && dish.category_id !== selectedCategoryId) {
        return false;
      }
      if (vegOnly && !dish.is_veg) {
        return false;
      }
      if (!query) return true;

      const haystack = [
        dish.name_en,
        dish.name_mr,
        dish.name_hi,
        dish.description_en,
        dish.description_mr,
        dish.description_hi,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [dishes, selectedCategoryId, searchQuery, vegOnly]);

  const categoryById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of data.categories) {
      map.set(cat.id, getLocalizedField(cat, lang));
    }
    return map;
  }, [data.categories, lang]);

  return (
    <div className={`min-h-screen bg-[#faf6f0] ${cartCount > 0 ? "pb-28" : "pb-12"}`}>
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#e4d8c8] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#b84a14] px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-white">
                  {copy.tableBadge} {data.table.table_number}
                </span>
                <span className="text-xs font-semibold text-[#5b4f45]">
                  {data.restaurant.city}
                </span>
              </div>
              <h1 className="mt-1 truncate text-xl font-extrabold leading-tight text-[#1f1915]">
                {restaurantName}
              </h1>
            </div>

            <div className="shrink-0 rounded-full border border-[#e4d8c8] bg-[#faf6f0] px-2.5 py-1 text-xs font-bold text-[#5b4f45]">
              {filteredDishes.length} {copy.menuCountLabel}
            </div>
          </div>

          {/* Language Switcher — >=44px tap targets */}
          <div
            className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#f3ece2] p-1"
            role="group"
            aria-label={copy.languageLabel}
          >
            {LANGUAGE_OPTIONS.map((option) => {
              const active = lang === option.code;
              return (
                <button
                  key={option.code}
                  type="button"
                  onClick={() => handleLanguageChange(option.code)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-xl px-2 text-sm font-bold transition-colors ${
                    active
                      ? "bg-[#b84a14] text-white shadow-sm"
                      : "text-[#1f1915] hover:bg-white/70"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Menu / Orders / Help & Bill Tabs */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "menu"}
              onClick={() => setActiveTab("menu")}
              className={`min-h-[44px] rounded-xl border px-2 text-xs font-extrabold transition-colors sm:text-sm ${
                activeTab === "menu"
                  ? "border-[#1f1915] bg-[#1f1915] text-white"
                  : "border-[#e4d8c8] bg-white text-[#1f1915] hover:bg-[#f3ece2]"
              }`}
            >
              {copy.tabMenu}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "orders"}
              onClick={() => setActiveTab("orders")}
              className={`min-h-[44px] rounded-xl border px-2 text-xs font-extrabold transition-colors sm:text-sm ${
                activeTab === "orders"
                  ? "border-[#1f1915] bg-[#1f1915] text-white"
                  : "border-[#e4d8c8] bg-white text-[#1f1915] hover:bg-[#f3ece2]"
              }`}
            >
              {copy.tabOrders}
              {orders.length > 0 ? ` (${orders.length})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "help"}
              onClick={() => setActiveTab("help")}
              className={`min-h-[44px] rounded-xl border px-2 text-xs font-extrabold transition-colors sm:text-sm ${
                activeTab === "help"
                  ? "border-[#1f1915] bg-[#1f1915] text-white"
                  : "border-[#e4d8c8] bg-white text-[#1f1915] hover:bg-[#f3ece2]"
              }`}
            >
              {lang === "mr" ? "मदत व बिल" : lang === "hi" ? "मदद और बिल" : "Help & Bill"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {/* Offline / Reconnecting Banner */}
        {!browserOnline ? (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2.5 rounded-2xl border border-[#fca5a5] bg-[#fef2f2] px-3.5 py-3 text-sm font-bold text-[#991b1b]"
          >
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.offlineBanner}</span>
          </div>
        ) : realtimeDegraded ? (
          <div
            role="status"
            className="mb-3 flex items-start gap-2.5 rounded-2xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-3 text-sm font-bold text-[#92400e]"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.reconnectingBanner}</span>
          </div>
        ) : null}

        {/* Session Closed Banner */}
        {sessionState?.status === "closed" ? (
          <div className="mb-3 rounded-2xl border border-[#e4d8c8] bg-white p-4 text-center shadow-sm">
            <p className="text-sm font-bold text-[#1f1915]">
              {copy.sessionClosedBanner}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 min-h-[44px] rounded-xl bg-[#b84a14] px-5 text-sm font-bold text-white hover:bg-[#94390d]"
            >
              {copy.refreshPageBtn}
            </button>
          </div>
        ) : null}

        {/* Session Error Banner (retryable) */}
        {sessionError ? (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-[#fca5a5] bg-[#fef2f2] px-3.5 py-3 text-sm text-[#991b1b]">
            <span className="font-semibold">{copy.sessionError}</span>
            <button
              type="button"
              onClick={() => void connectSession()}
              className="min-h-[44px] shrink-0 rounded-xl bg-[#991b1b] px-4 text-xs font-bold text-white"
            >
              {copy.retryBtn}
            </button>
          </div>
        ) : null}

        {activeTab === "help" ? (
          <GuestBillAndHelpView
            lang={lang}
            tableNumber={data.table.table_number}
            restaurantName={restaurantName}
            demoUpiId={data.restaurant.demo_upi_id}
            sessionState={sessionState}
            orders={orders}
            serviceRequests={serviceRequests}
            isOnline={browserOnline}
            onSendRequest={handleSendServiceRequest}
          />
        ) : activeTab === "orders" ? (
          <GuestOrdersView
            lang={lang}
            orders={orders}
            lastBanner={lastBanner}
            isRefreshing={isRefreshing}
            onRefresh={() => {
              if (sessionState && accessToken) {
                void reloadSessionOrders(sessionState.session_id, accessToken);
              }
            }}
            onBrowseMenu={() => setActiveTab("menu")}
          />
        ) : (
          <>
            {/* Search Input */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#5b4f45]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                aria-label={copy.searchPlaceholder}
                className="min-h-[48px] w-full rounded-2xl border border-[#e4d8c8] bg-white pl-11 pr-12 text-base text-[#1f1915] placeholder:text-[#7c6e62] focus:border-[#b84a14] focus:outline-none focus:ring-2 focus:ring-[#b84a14]/20"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label={copy.clearSearch}
                  className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#5b4f45] hover:bg-[#f3ece2]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Category Filter Pills + Veg-Only Toggle */}
            <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1">
              <button
                type="button"
                onClick={() => setVegOnly((prev) => !prev)}
                aria-pressed={vegOnly}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors ${
                  vegOnly
                    ? "border-[#15803d] bg-[#15803d] text-white"
                    : "border-[#15803d]/40 bg-white text-[#15803d] hover:bg-[#ecfdf3]"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    vegOnly ? "bg-white" : "bg-[#15803d]"
                  }`}
                  aria-hidden="true"
                />
                {copy.vegOnly}
              </button>

              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                aria-pressed={selectedCategoryId === "all"}
                className={`min-h-[44px] shrink-0 rounded-full border px-4 text-sm font-bold transition-colors ${
                  selectedCategoryId === "all"
                    ? "border-[#1f1915] bg-[#1f1915] text-white"
                    : "border-[#e4d8c8] bg-white text-[#1f1915] hover:bg-[#f3ece2]"
                }`}
              >
                {copy.allCategories}
              </button>

              {data.categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] shrink-0 rounded-full border px-4 text-sm font-bold transition-colors ${
                      active
                        ? "border-[#1f1915] bg-[#1f1915] text-white"
                        : "border-[#e4d8c8] bg-white text-[#1f1915] hover:bg-[#f3ece2]"
                    }`}
                  >
                    {getLocalizedField(cat, lang)}
                  </button>
                );
              })}
            </div>

            {/* Dish Cards */}
            {filteredDishes.length === 0 ? (
              <div className="mt-8 rounded-3xl border border-[#e4d8c8] bg-white p-8 text-center">
                <p className="text-lg font-extrabold text-[#1f1915]">
                  {copy.noDishesFound}
                </p>
                <p className="mt-1.5 text-sm text-[#5b4f45]">{copy.noDishesHint}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategoryId("all");
                    setVegOnly(false);
                  }}
                  className="mt-4 min-h-[44px] rounded-xl bg-[#b84a14] px-5 text-sm font-bold text-white hover:bg-[#94390d]"
                >
                  {copy.allCategories}
                </button>
              </div>
            ) : (
              <section
                className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
                aria-label="Menu dishes"
              >
                {filteredDishes.map((dish) => {
                  const title = getLocalizedField(dish, lang);
                  const description = getLocalizedDescription(dish, lang);
                  const categoryName = categoryById.get(dish.category_id) ?? "";
                  const vesselLabel = getVesselLabel(dish.serving_vessel, lang);
                  const servesText = getServesLabel(dish.serves_label, lang);
                  const qty = cartQtyByDish.get(dish.id) ?? 0;

                  return (
                    <article
                      key={dish.id}
                      className={`overflow-hidden rounded-3xl border border-[#e4d8c8] bg-white shadow-sm transition-shadow ${
                        dish.is_available ? "" : "opacity-80"
                      }`}
                    >
                      {/* Dish Photo (4:3) */}
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f3ece2]">
                        {dish.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={dish.image_url}
                            alt={title}
                            className={`h-full w-full object-cover ${
                              dish.is_available ? "" : "grayscale"
                            }`}
                            loading="lazy"
                          />
                        ) : null}

                        <div className="absolute left-3 top-3">
                          <VegMark isVeg={dish.is_veg} lang={lang} />
                        </div>

                        {categoryName ? (
                          <span className="absolute right-3 top-3 rounded-full bg-[#1f1915]/80 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                            {categoryName}
                          </span>
                        ) : null}

                        {dish.is_sample_photo ? (
                          <span className="absolute bottom-2.5 left-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white">
                            {copy.samplePhoto}
                          </span>
                        ) : null}

                        {!dish.is_available ? (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <span className="rounded-xl bg-[#b91c1c] px-4 py-2 text-sm font-extrabold uppercase tracking-wider text-white shadow">
                              {copy.soldOut}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      {/* Card Body */}
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-lg font-extrabold leading-snug text-[#1f1915]">
                            {title}
                          </h2>
                          <span className="shrink-0 text-lg font-extrabold text-[#b84a14]">
                            {formatINR(dish.price_paise)}
                          </span>
                        </div>

                        {description ? (
                          <p className="mt-1.5 text-sm leading-relaxed text-[#5b4f45]">
                            {description}
                          </p>
                        ) : null}

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f3ece2] px-2.5 py-1 text-xs font-bold text-[#1f1915]">
                            <VesselIcon vessel={dish.serving_vessel} />
                            {vesselLabel}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-[#f3ece2] px-2.5 py-1 text-xs font-bold text-[#1f1915]">
                            {dish.portion_size}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#faeae0] px-2.5 py-1 text-xs font-bold text-[#94390d]">
                            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {servesText}
                          </span>
                        </div>

                        {/* Interactive Add / Quantity Stepper */}
                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#efe6da] pt-3">
                          <VegMark isVeg={dish.is_veg} lang={lang} showLabel />

                          {!dish.is_available ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#fecaca] bg-[#fee2e2] px-4 text-xs font-extrabold uppercase text-[#b91c1c] cursor-not-allowed"
                            >
                              {copy.soldOut}
                            </button>
                          ) : qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateCartQty(dish.id, 1)}
                              className="inline-flex min-h-[44px] min-w-[96px] items-center justify-center gap-1 rounded-xl bg-[#b84a14] px-4 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#94390d]"
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                              {copy.addBtn}
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-xl border-2 border-[#b84a14] bg-[#faeae0] p-0.5">
                              <button
                                type="button"
                                onClick={() => updateCartQty(dish.id, -1)}
                                aria-label={copy.decreaseQty}
                                className="flex h-[44px] w-[44px] items-center justify-center rounded-lg text-[#94390d] hover:bg-white"
                              >
                                <Minus className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <span className="min-w-[28px] text-center text-sm font-extrabold text-[#1f1915]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(dish.id, 1)}
                                aria-label={copy.increaseQty}
                                className="flex h-[44px] w-[44px] items-center justify-center rounded-lg text-[#94390d] hover:bg-white"
                              >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}

        <footer className="mt-8 border-t border-[#e4d8c8] pt-4 text-center text-xs text-[#5b4f45]">
          {sessionLoading ? copy.loadingSession : copy.footerDemoNote}
        </footer>
      </main>

      {/* Sticky Bottom Cart Bar */}
      {cartCount > 0 && activeTab === "menu" ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e4d8c8] bg-white/95 px-4 py-3 backdrop-blur-sm">
          <div className="mx-auto max-w-2xl">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex min-h-[52px] w-full items-center justify-between rounded-2xl bg-[#b84a14] px-4 text-white shadow-lg transition-colors hover:bg-[#94390d]"
            >
              <span className="flex items-center gap-2 text-sm font-extrabold">
                <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-white/20 px-2 text-sm font-extrabold">
                  {cartCount}
                </span>
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                {copy.viewCart}
              </span>
              <span className="text-base font-extrabold">
                {formatINR(cartSubtotalPaise)}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Cart Review Drawer */}
      <GuestCartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lang={lang}
        cart={cart}
        dishesById={dishesById}
        isOnline={browserOnline}
        isSubmitting={isSubmitting}
        sessionReady={Boolean(sessionState && accessToken && sessionState.status === "open")}
        submitError={submitError}
        onUpdateQty={updateCartQty}
        onUpdateNote={updateCartNote}
        onRemoveItem={removeCartItem}
        onPlaceOrder={() => void handlePlaceOrder()}
      />
    </div>
  );
}
