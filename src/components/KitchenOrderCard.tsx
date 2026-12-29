"use client";

import { AlertTriangle, Check, CheckCircle2, Clock, Flame, Play } from "lucide-react";
import { formatINR } from "@/lib/money";
import { formatWaitDuration, isOrderApprovalOverdue } from "@/lib/time";
import type { KitchenOrder } from "@/types/staff";

interface KitchenOrderCardProps {
  order: KitchenOrder;
  nowMs: number;
  busy: boolean;
  onAdvance: (orderId: string, nextStatus: "accepted" | "preparing" | "ready" | "served") => void;
}

export function KitchenOrderCard({
  order,
  nowMs,
  busy,
  onAdvance,
}: KitchenOrderCardProps) {
  const overdue = isOrderApprovalOverdue(order.created_at, order.status, nowMs);
  const waitText = formatWaitDuration(order.created_at, nowMs);

  let nextStatus: "accepted" | "preparing" | "ready" | "served" | null = null;
  let ctaLabel = "";
  let ctaClass = "";
  let statusChipLabel = "";
  let statusChipClass = "";

  if (order.status === "awaiting_approval") {
    nextStatus = "accepted";
    ctaLabel = "Approve Order";
    ctaClass = "bg-[#15803d] hover:bg-[#166534] text-white";
    statusChipLabel = "Waiting approval";
    statusChipClass = overdue
      ? "bg-[#b91c1c] text-white"
      : "bg-[#fef3c7] text-[#92400e]";
  } else if (order.status === "accepted") {
    nextStatus = "preparing";
    ctaLabel = "Start Preparing";
    ctaClass = "bg-[#b84a14] hover:bg-[#94390d] text-white";
    statusChipLabel = "Accepted";
    statusChipClass = "bg-[#faeae0] text-[#94390d]";
  } else if (order.status === "preparing") {
    nextStatus = "ready";
    ctaLabel = "Mark Ready";
    ctaClass = "bg-[#1d4ed8] hover:bg-[#1e40af] text-white";
    statusChipLabel = "Preparing";
    statusChipClass = "bg-[#dbeafe] text-[#1e3a8a]";
  } else if (order.status === "ready") {
    nextStatus = "served";
    ctaLabel = "Mark Served";
    ctaClass = "bg-[#1f1915] hover:bg-[#332a24] text-white";
    statusChipLabel = "Ready";
    statusChipClass = "bg-[#dcfce7] text-[#14532d]";
  } else {
    statusChipLabel = "Served";
    statusChipClass = "bg-[#e7dfd3] text-[#4b4036]";
  }

  return (
    <article
      data-overdue={overdue ? "true" : "false"}
      className={`flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm transition-all ${
        overdue
          ? "border-4 border-[#b91c1c] shadow-lg ring-4 ring-[#fecaca]"
          : "border-2 border-[#e0d3c2]"
      }`}
    >
      {/* Pulsing High-Contrast Overdue Alert Banner (> 3 min unaccepted) */}
      {overdue ? (
        <div
          role="alert"
          className="flex animate-pulse items-center justify-between gap-2 bg-[#b91c1c] px-4 py-2.5 text-sm font-black uppercase tracking-wider text-white"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            OVERDUE · &gt; 3 MIN
          </span>
          <span className="tabular-nums text-base">{waitText}</span>
        </div>
      ) : null}

      {/* Card Header: Giant Table Badge (2-metre readable!) */}
      <div className="flex items-start justify-between gap-3 border-b-2 border-[#f0e7da] px-4 py-3.5">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-14 min-w-[56px] items-center justify-center rounded-2xl px-2 text-2xl font-black tracking-tight text-white ${
              overdue ? "bg-[#b91c1c]" : "bg-[#1f1915]"
            }`}
          >
            T{order.table_number}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-black text-[#1f1915]">
                #{order.order_number}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide ${
                  order.is_first_order
                    ? "bg-[#fef3c7] text-[#92400e]"
                    : "bg-[#f3ece2] text-[#4b4036]"
                }`}
              >
                {order.is_first_order ? "First order" : "Add-on"}
              </span>
            </div>
            <span
              className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-extrabold ${statusChipClass}`}
            >
              {statusChipLabel}
            </span>
          </div>
        </div>

        {/* Live Wait Timer */}
        <div
          className={`flex shrink-0 flex-col items-end ${
            overdue ? "text-[#b91c1c]" : "text-[#4b4036]"
          }`}
        >
          <span className="inline-flex items-center gap-1 font-mono text-xl font-black tabular-nums">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {waitText}
          </span>
          <span className="text-xs font-bold text-[#5b4f45]">
            {formatINR(order.total_paise)}
          </span>
        </div>
      </div>

      {/* Dish Items (bold & large for 2-metre kitchen visibility) */}
      <ul className="flex-1 space-y-2.5 px-4 py-4">
        {order.items.map((item) => (
          <li key={item.id} className="leading-snug">
            <div className="flex items-start gap-2.5">
              <span className="inline-flex h-8 min-w-[36px] shrink-0 items-center justify-center rounded-lg bg-[#faeae0] px-1.5 text-lg font-black text-[#94390d]">
                {item.quantity}×
              </span>
              <span className="pt-0.5 text-lg font-extrabold text-[#1f1915] lg:text-xl">
                {item.dish_name_en}
              </span>
            </div>
            {item.note ? (
              <p className="ml-11 mt-1 inline-block rounded-lg border border-[#f59e0b] bg-[#fef3c7] px-2.5 py-1 text-sm font-extrabold text-[#78350f]">
                NOTE: {item.note}
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      {/* Large >= 60px Tablet Action Button */}
      {nextStatus ? (
        <div className="border-t-2 border-[#f0e7da] p-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => onAdvance(order.id, nextStatus)}
            className={`flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-lg font-black tracking-wide shadow-sm transition-colors disabled:opacity-60 ${ctaClass}`}
          >
            {order.status === "awaiting_approval" ? (
              <Check className="h-6 w-6" aria-hidden="true" />
            ) : order.status === "accepted" ? (
              <Flame className="h-6 w-6" aria-hidden="true" />
            ) : order.status === "preparing" ? (
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Play className="h-6 w-6" aria-hidden="true" />
            )}
            {busy ? "Updating..." : ctaLabel}
          </button>
        </div>
      ) : null}
    </article>
  );
}
