"use client";

import { CheckCircle2, Clock, RefreshCw, UtensilsCrossed } from "lucide-react";
import { formatINR } from "@/lib/money";
import { UI_COPY, getLocalizedOrderItemName } from "@/lib/i18n/messages";
import type { GuestOrder, Language, OrderStatus } from "@/types/database";

const STATUS_STEPS: OrderStatus[] = [
  "awaiting_approval",
  "accepted",
  "preparing",
  "ready",
  "served",
];

function getStepIndex(status: OrderStatus): number {
  const idx = STATUS_STEPS.indexOf(status);
  return idx === -1 ? 0 : idx;
}

function formatOrderTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

interface GuestOrdersViewProps {
  lang: Language;
  orders: GuestOrder[];
  lastBanner: { type: "first" | "addon" | "duplicate"; orderNumber: number } | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBrowseMenu: () => void;
}

export function GuestOrdersView({
  lang,
  orders,
  lastBanner,
  isRefreshing,
  onRefresh,
  onBrowseMenu,
}: GuestOrdersViewProps) {
  const copy = UI_COPY[lang];

  if (orders.length === 0) {
    return (
      <section className="mt-6 rounded-3xl border border-[#e4d8c8] bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#faeae0] text-[#b84a14]">
          <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-[#1f1915]">
          {copy.ordersEmptyTitle}
        </h2>
        <p className="mt-1.5 text-sm text-[#5b4f45]">{copy.ordersEmptyBody}</p>
        <button
          type="button"
          onClick={onBrowseMenu}
          className="mt-5 min-h-[44px] rounded-xl bg-[#b84a14] px-5 text-sm font-bold text-white hover:bg-[#94390d]"
        >
          {copy.browseMenuBtn}
        </button>
      </section>
    );
  }

  return (
    <section className="mt-4 space-y-4" aria-label={copy.tabOrders}>
      {/* Post-order confirmation banner */}
      {lastBanner ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#86efac] bg-[#ecfdf3] p-3.5 text-sm text-[#14532d]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803d]" aria-hidden="true" />
          <div>
            <p className="font-extrabold">
              {copy.orderSuccessTitle} ({copy.orderNumberPrefix}
              {lastBanner.orderNumber})
            </p>
            <p className="mt-0.5 text-xs font-medium">
              {lastBanner.type === "duplicate"
                ? copy.orderDuplicateNote
                : lastBanner.type === "first"
                  ? copy.orderSuccessFirst
                  : copy.orderSuccessAddon}
            </p>
          </div>
        </div>
      ) : null}

      {/* Top row: live indicator + manual refresh */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf3] px-3 py-1 text-xs font-bold text-[#15803d]">
          <span className="h-2 w-2 rounded-full bg-[#15803d]" aria-hidden="true" />
          {copy.liveConnected}
        </span>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e4d8c8] bg-white px-3.5 text-xs font-bold text-[#1f1915] hover:bg-[#f3ece2] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {copy.refreshOrders}
        </button>
      </div>

      {/* Order Cards */}
      {orders.map((order) => {
        const activeIdx = getStepIndex(order.status);
        const isActiveKitchen =
          order.status === "awaiting_approval" ||
          order.status === "accepted" ||
          order.status === "preparing";

        const etaText =
          order.status === "ready"
            ? copy.etaReady
            : order.status === "served"
              ? copy.etaServed
              : copy.etaWaiting;

        return (
          <article
            key={order.id}
            className="overflow-hidden rounded-3xl border border-[#e4d8c8] bg-white shadow-sm"
          >
            {/* Card Header */}
            <div className="flex items-start justify-between gap-2 border-b border-[#efe6da] px-4 py-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-extrabold text-[#1f1915]">
                    {copy.orderNumberPrefix}
                    {order.order_number}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      order.is_first_order
                        ? "bg-[#fef3c7] text-[#92400e]"
                        : "bg-[#f3ece2] text-[#5b4f45]"
                    }`}
                  >
                    {order.is_first_order ? copy.firstOrderBadge : copy.addonBadge}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#5b4f45]">
                  {formatOrderTime(order.created_at)}
                </p>
              </div>
              <span className="text-lg font-extrabold text-[#b84a14]">
                {formatINR(order.total_paise)}
              </span>
            </div>

            {/* ETA Banner */}
            <div
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold ${
                order.status === "ready"
                  ? "bg-[#dcfce7] text-[#14532d]"
                  : order.status === "served"
                    ? "bg-[#f3ece2] text-[#1f1915]"
                    : "bg-[#faeae0] text-[#94390d]"
              }`}
            >
              {isActiveKitchen ? (
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{etaText}</span>
            </div>

            {/* 5-Step Progress Tracker */}
            <div className="px-4 py-4">
              <ol className="space-y-2.5">
                {STATUS_STEPS.map((step, idx) => {
                  const completed = idx < activeIdx;
                  const current = idx === activeIdx;
                  return (
                    <li key={step} className="flex items-center gap-3">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                          completed
                            ? "bg-[#15803d] text-white"
                            : current
                              ? "bg-[#b84a14] text-white ring-4 ring-[#faeae0]"
                              : "border-2 border-[#d6c8b6] bg-white text-[#7c6e62]"
                        }`}
                      >
                        {completed ? "✓" : idx + 1}
                      </span>
                      <span
                        className={`text-sm ${
                          current
                            ? "font-extrabold text-[#1f1915]"
                            : completed
                              ? "font-semibold text-[#15803d]"
                              : "font-medium text-[#7c6e62]"
                        }`}
                      >
                        {copy.statusLabels[step]}
                      </span>
                    </li>
                  );
                })}
              </ol>

              {/* Itemized list */}
              <ul className="mt-4 space-y-2 border-t border-[#efe6da] pt-3">
                {order.items.map((item) => (
                  <li key={item.id} className="text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-[#1f1915]">
                        {item.quantity} × {getLocalizedOrderItemName(item, lang)}
                      </span>
                      <span className="shrink-0 font-semibold text-[#5b4f45]">
                        {formatINR(item.line_total_paise)}
                      </span>
                    </div>
                    {item.note ? (
                      <p className="mt-0.5 text-xs italic text-[#7c6e62]">
                        Note: {item.note}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex items-center justify-between border-t border-[#efe6da] pt-3">
                <span className="text-sm font-bold text-[#5b4f45]">
                  {copy.totalLabel}
                </span>
                <span className="text-base font-extrabold text-[#1f1915]">
                  {formatINR(order.total_paise)}
                </span>
              </div>
            </div>
          </article>
        );
      })}

      <button
        type="button"
        onClick={onBrowseMenu}
        className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border-2 border-[#b84a14] bg-white px-5 text-sm font-extrabold text-[#b84a14] hover:bg-[#faeae0]"
      >
        + {copy.orderMoreBtn}
      </button>
    </section>
  );
}
