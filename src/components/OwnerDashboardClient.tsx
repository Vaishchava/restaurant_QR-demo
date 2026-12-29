"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Pencil,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  X,
} from "lucide-react";
import { StaffLoginCard } from "@/components/StaffLoginCard";
import { OwnerQrPrintView } from "@/components/OwnerQrPrintView";
import { OwnerResetModal } from "@/components/OwnerResetModal";
import { VegMark } from "@/components/VegMark";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { formatINR, rupeesToPaise } from "@/lib/money";

interface OwnerDish {
  id: string;
  category_id: string;
  category_name: string;
  slug: string;
  name_en: string;
  name_mr: string;
  name_hi: string;
  price_paise: number;
  is_veg: boolean;
  is_available: boolean;
  image_url: string;
  sort_order: number;
}

interface OwnerOverviewPayload {
  owner: { id: string; display_name: string; email: string };
  restaurant: {
    id: string;
    slug: string;
    name: string;
    city: string;
  };
  stats: {
    ist_date: string;
    orders_today: number;
    sales_paise_today: number;
    paid_paise_today: number;
    top_dishes: { dish_id: string; name: string; qty: number; revenue_paise: number }[];
  };
  dishes: OwnerDish[];
  tables: { id: string; table_number: number; label: string; qr_token: string }[];
}

export function OwnerDashboardClient() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OwnerOverviewPayload | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<"dashboard" | "qr">("dashboard");

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [editingDish, setEditingDish] = useState<OwnerDish | null>(null);
  const [editEn, setEditEn] = useState("");
  const [editMr, setEditMr] = useState("");
  const [editHi, setEditHi] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);

  const loadOverview = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setAuthError(null);
    setActionError(null);
    try {
      const res = await fetch("/api/owner/overview", { cache: "no-store" });
      if (res.status === 401) {
        setData(null);
        return;
      }
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}));
        setData(null);
        setAuthError(body.error || "Owner login required.");
        return;
      }
      if (!res.ok) {
        setActionError("Could not refresh dashboard.");
        return;
      }
      const payload = (await res.json()) as OwnerOverviewPayload;
      setData(payload);
    } catch {
      setActionError("Connection error loading owner dashboard.");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadOverview(true);
    });
  }, [loadOverview]);

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 4000);
  }

  async function handleToggleAvailable(dish: OwnerDish) {
    setTogglingId(dish.id);
    setActionError(null);
    const nextAvail = !dish.is_available;
    try {
      const res = await fetch(`/api/owner/dishes/${dish.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: nextAvail }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(payload.error || "Could not update availability.");
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              dishes: prev.dishes.map((d) =>
                d.id === dish.id ? { ...d, is_available: nextAvail } : d
              ),
            }
          : prev
      );
      flashNotice(
        nextAvail
          ? `${dish.name_en} is back in stock (guest menus updated live).`
          : `${dish.name_en} marked SOLD OUT (guest menus updated live).`
      );
    } catch {
      setActionError("Network error updating dish.");
    } finally {
      setTogglingId(null);
    }
  }

  function openDishEditor(dish: OwnerDish) {
    setEditingDish(dish);
    setEditEn(dish.name_en);
    setEditMr(dish.name_mr);
    setEditHi(dish.name_hi);
    setEditPrice(
      dish.price_paise % 100 === 0
        ? String(dish.price_paise / 100)
        : (dish.price_paise / 100).toFixed(2)
    );
    setActionError(null);
  }

  async function handleSaveDishEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDish) return;
    const pricePaise = rupeesToPaise(editPrice);
    if (pricePaise === null || pricePaise < 100) {
      setActionError("Enter a valid price in ₹ (at least ₹1).");
      return;
    }

    setSavingEdit(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/owner/dishes/${editingDish.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name_en: editEn.trim(),
          name_mr: editMr.trim(),
          name_hi: editHi.trim(),
          price_paise: pricePaise,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(payload.error || "Could not save dish edits.");
        return;
      }
      setEditingDish(null);
      flashNotice(`Saved ${editEn.trim()} (${formatINR(pricePaise)}).`);
      await loadOverview(false);
    } catch {
      setActionError("Network error saving dish.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmReset() {
    setActionError(null);
    const res = await fetch("/api/owner/reset-demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmText: "RESET" }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      setActionError(payload.error || "Reset failed.");
      return;
    }
    flashNotice("Demo data reset cleanly — ready for your next pitch!");
    await loadOverview(false);
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setData(null);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf6f0] px-4">
        <div className="rounded-3xl border border-[#e4d8c8] bg-white px-8 py-6 text-center shadow-sm">
          <LayoutDashboard className="mx-auto h-10 w-10 text-[#15803d]" aria-hidden="true" />
          <p className="mt-3 text-base font-extrabold text-[#1f1915]">
            Loading owner dashboard...
          </p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <StaffLoginCard
        title="Owner Login"
        subtitle="Sign in with the owner account to manage sold-out items, view today's IST sales, edit dishes, print table QR codes, or reset demo data."
        variant="owner"
        hintEmail="owner@sahyadri.demo"
        errorBanner={authError}
        onSuccess={() => void loadOverview(true)}
      />
    );
  }

  const maxQty = Math.max(1, ...data.stats.top_dishes.map((d) => d.qty));

  return (
    <div className="min-h-screen bg-[#faf6f0] pb-14 print:bg-white print:pb-0">
      {/* Header (hidden on print) */}
      <header className="sticky top-0 z-30 border-b border-[#e4d8c8] bg-[#1f1915] text-white shadow-md print:hidden">
        <div className="mx-auto max-w-6xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#15803d] text-white">
                <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black leading-tight sm:text-xl">
                  {data.restaurant.name}
                </h1>
                <p className="text-xs font-semibold text-white/75">
                  Owner · IST {data.stats.ist_date}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadOverview(false)}
                aria-label="Refresh stats"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/15 px-3 hover:bg-white/25"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-bold hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>

          {/* Primary Owner Tabs */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:w-fit">
            <button
              type="button"
              onClick={() => setTab("dashboard")}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold ${
                tab === "dashboard"
                  ? "bg-[#b84a14] text-white"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              Stats &amp; Menu
            </button>
            <button
              type="button"
              onClick={() => setTab("qr")}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold ${
                tab === "qr"
                  ? "bg-[#b84a14] text-white"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              QR Codes ({data.tables.length})
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 print:max-w-none print:p-0">
        {notice ? (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-2xl border border-[#86efac] bg-[#ecfdf3] px-4 py-3 text-sm font-bold text-[#14532d] print:hidden"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#15803d]" aria-hidden="true" />
            {notice}
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-[#fca5a5] bg-[#fef2f2] px-4 py-3 text-sm font-bold text-[#991b1b] print:hidden"
          >
            {actionError}
          </div>
        ) : null}

        {tab === "qr" ? (
          <OwnerQrPrintView
            restaurantName={data.restaurant.name}
            restaurantCity={data.restaurant.city}
            tables={data.tables}
          />
        ) : (
          <div className="space-y-6">
            {/* Today's IST KPI Cards */}
            <section
              aria-label="Today's India time statistics"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <div className="rounded-3xl border border-[#e4d8c8] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#5b4f45]">
                  <ShoppingBag className="h-4 w-4 text-[#b84a14]" aria-hidden="true" />
                  Orders Today (IST)
                </div>
                <p className="mt-2 text-3xl font-black text-[#1f1915]">
                  {data.stats.orders_today}
                </p>
              </div>

              <div className="rounded-3xl border border-[#e4d8c8] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#5b4f45]">
                  <IndianRupee className="h-4 w-4 text-[#15803d]" aria-hidden="true" />
                  Today&apos;s Sales (IST)
                </div>
                <p className="mt-2 text-3xl font-black text-[#15803d]">
                  {formatINR(data.stats.sales_paise_today)}
                </p>
              </div>

              <div className="rounded-3xl border border-[#e4d8c8] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#5b4f45]">
                  <CheckCircle2 className="h-4 w-4 text-[#1f1915]" aria-hidden="true" />
                  Paid &amp; Settled
                </div>
                <p className="mt-2 text-3xl font-black text-[#1f1915]">
                  {formatINR(data.stats.paid_paise_today)}
                </p>
              </div>
            </section>

            {/* Top Dishes Today */}
            <section className="rounded-3xl border border-[#e4d8c8] bg-white p-5 shadow-sm">
              <h2 className="text-lg font-extrabold text-[#1f1915]">
                Top Dishes Today (India Time)
              </h2>
              {data.stats.top_dishes.length === 0 ? (
                <p className="mt-2 text-sm text-[#5b4f45]">
                  No orders yet today in IST.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {data.stats.top_dishes.map((item) => {
                    const widthPct = Math.max(8, Math.round((item.qty / maxQty) * 100));
                    return (
                      <li key={item.dish_id}>
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-extrabold text-[#1f1915]">
                            {item.name}
                          </span>
                          <span className="shrink-0 font-bold text-[#5b4f45]">
                            {item.qty} sold · {formatINR(item.revenue_paise)}
                          </span>
                        </div>
                        <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[#f3ece2]">
                          <div
                            className="h-full rounded-full bg-[#b84a14]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Menu Sold-Out Toggle & Edit List */}
            <section className="rounded-3xl border border-[#e4d8c8] bg-white p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-lg font-extrabold text-[#1f1915]">
                  Menu Availability &amp; Prices
                </h2>
                <p className="mt-0.5 text-sm text-[#5b4f45]">
                  Flipping a dish to <strong>Sold out</strong> updates every open
                  guest menu instantly and blocks orders on the server.
                </p>
              </div>

              <ul className="divide-y divide-[#efe6da]">
                {data.dishes.map((dish) => {
                  const busy = togglingId === dish.id;
                  return (
                    <li
                      key={dish.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <VegMark isVeg={dish.is_veg} lang="en" />
                        <div className="min-w-0">
                          <p className="truncate text-base font-extrabold text-[#1f1915]">
                            {dish.name_en}
                          </p>
                          <p className="text-xs font-semibold text-[#5b4f45]">
                            {dish.category_name} ·{" "}
                            <span className="font-extrabold text-[#b84a14]">
                              {formatINR(dish.price_paise)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleAvailable(dish)}
                          aria-pressed={dish.is_available}
                          className={`min-h-[44px] min-w-[126px] rounded-xl border-2 px-3.5 text-xs font-black uppercase tracking-wide transition-colors disabled:opacity-60 ${
                            dish.is_available
                              ? "border-[#15803d] bg-[#ecfdf3] text-[#14532d] hover:bg-[#dcfce7]"
                              : "border-[#b91c1c] bg-[#b91c1c] text-white hover:bg-[#991b1b]"
                          }`}
                        >
                          {busy
                            ? "Saving..."
                            : dish.is_available
                              ? "Available"
                              : "Sold out"}
                        </button>

                        <button
                          type="button"
                          onClick={() => openDishEditor(dish)}
                          aria-label={`Edit ${dish.name_en}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3.5 text-xs font-extrabold text-[#1f1915] hover:bg-[#f3ece2]"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Edit
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Owner-Only Danger Zone: Reset Demo Data */}
            <section className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-[#fca5a5] bg-[#fef2f2] p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-extrabold text-[#991b1b]">
                  Reset Demo Data (Owner Only)
                </h2>
                <p className="mt-0.5 text-sm text-[#7f1d1d]">
                  Clears demo orders, requests, and open tables, and restores sample
                  prices &amp; availability before your next pitch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetOpen(true)}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#b91c1c] px-5 text-sm font-black text-white shadow-sm hover:bg-[#991b1b]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset demo data
              </button>
            </section>
          </div>
        )}
      </main>

      {/* Edit Dish Modal */}
      {editingDish ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Edit dish"
        >
          <form
            onSubmit={handleSaveDishEdit}
            className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#1f1915]">
                Edit Dish
              </h2>
              <button
                type="button"
                onClick={() => setEditingDish(null)}
                aria-label="Close"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#1f1915] hover:bg-[#f3ece2]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="edit-en" className="block text-xs font-bold text-[#5b4f45]">
                  Name (English)
                </label>
                <input
                  id="edit-en"
                  type="text"
                  required
                  value={editEn}
                  onChange={(e) => setEditEn(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3 text-sm font-semibold text-[#1f1915]"
                />
              </div>
              <div>
                <label htmlFor="edit-mr" className="block text-xs font-bold text-[#5b4f45]">
                  Name (Marathi)
                </label>
                <input
                  id="edit-mr"
                  type="text"
                  required
                  value={editMr}
                  onChange={(e) => setEditMr(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3 text-sm font-semibold text-[#1f1915]"
                />
              </div>
              <div>
                <label htmlFor="edit-hi" className="block text-xs font-bold text-[#5b4f45]">
                  Name (Hindi)
                </label>
                <input
                  id="edit-hi"
                  type="text"
                  required
                  value={editHi}
                  onChange={(e) => setEditHi(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3 text-sm font-semibold text-[#1f1915]"
                />
              </div>
              <div>
                <label htmlFor="edit-price" className="block text-xs font-bold text-[#5b4f45]">
                  Price in ₹ (saved as whole paise)
                </label>
                <input
                  id="edit-price"
                  type="text"
                  inputMode="decimal"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3 text-base font-extrabold text-[#1f1915]"
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEditingDish(null)}
                className="min-h-[48px] rounded-xl border border-[#e4d8c8] bg-white text-sm font-bold text-[#1f1915]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[48px] rounded-xl bg-[#b84a14] text-sm font-extrabold text-white hover:bg-[#94390d] disabled:opacity-60"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Owner-only Reset Modal */}
      <OwnerResetModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirmReset={handleConfirmReset}
        restaurantName={data.restaurant.name}
      />
    </div>
  );
}
