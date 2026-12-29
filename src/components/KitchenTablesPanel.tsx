"use client";

import { useState } from "react";
import { Banknote, CheckCircle2, Receipt, Smartphone } from "lucide-react";
import { formatINR } from "@/lib/money";
import type { OpenTableBill } from "@/types/staff";

interface KitchenTablesPanelProps {
  openTables: OpenTableBill[];
  busySessionId: string | null;
  onConfirmPay: (sessionId: string, method: "upi" | "cash") => Promise<void>;
}

export function KitchenTablesPanel({
  openTables,
  busySessionId,
  onConfirmPay,
}: KitchenTablesPanelProps) {
  const [selectedMethods, setSelectedMethods] = useState<Record<string, "upi" | "cash">>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (openTables.length === 0) {
    return (
      <div className="rounded-3xl border-2 border-dashed border-[#d9cbb8] bg-white p-10 text-center">
        <Receipt className="mx-auto h-10 w-10 text-[#8a7c6f]" aria-hidden="true" />
        <p className="mt-3 text-lg font-extrabold text-[#1f1915]">
          No open table bills
        </p>
        <p className="mt-1 text-sm text-[#5b4f45]">
          Tables with active orders will appear here for demo payment confirmation.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {openTables.map((table) => {
        const hintIsCash = table.requested_payment_note?.toLowerCase().includes("cash");
        const method =
          selectedMethods[table.session_id] ?? (hintIsCash ? "cash" : "upi");
        const isConfirming = confirmingId === table.session_id;
        const isBusy = busySessionId === table.session_id;

        return (
          <article
            key={table.session_id}
            className="overflow-hidden rounded-3xl border-2 border-[#e0d3c2] bg-white shadow-sm"
          >
            <div className="flex items-center justify-between gap-3 border-b-2 border-[#f0e7da] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-14 min-w-[56px] items-center justify-center rounded-2xl bg-[#1f1915] px-2 text-2xl font-black text-white">
                  T{table.table_number}
                </div>
                <div>
                  <h3 className="text-lg font-black text-[#1f1915]">
                    {table.table_label}
                  </h3>
                  <p className="text-xs font-bold text-[#5b4f45]">
                    {table.order_count} order{table.order_count === 1 ? "" : "s"}
                    {table.unserved_count > 0
                      ? ` · ${table.unserved_count} not served yet`
                      : " · All served"}
                  </p>
                </div>
              </div>
              <span className="text-2xl font-black text-[#b84a14]">
                {formatINR(table.total_paise)}
              </span>
            </div>

            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg bg-[#1f1915] px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#fcd34d]">
                  Demo, not a tax invoice
                </span>
                {table.requested_payment_note ? (
                  <span className="rounded-full bg-[#fef3c7] px-2.5 py-1 text-xs font-extrabold text-[#92400e]">
                    Guest asked: {table.requested_payment_note}
                  </span>
                ) : null}
              </div>

              {/* Payment method toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingId(null);
                    setSelectedMethods((prev) => ({
                      ...prev,
                      [table.session_id]: "upi",
                    }));
                  }}
                  className={`inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-extrabold ${
                    method === "upi"
                      ? "border-[#b84a14] bg-[#faeae0] text-[#94390d]"
                      : "border-[#e0d3c2] bg-white text-[#1f1915]"
                  }`}
                >
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  UPI (Demo)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingId(null);
                    setSelectedMethods((prev) => ({
                      ...prev,
                      [table.session_id]: "cash",
                    }));
                  }}
                  className={`inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-extrabold ${
                    method === "cash"
                      ? "border-[#b84a14] bg-[#faeae0] text-[#94390d]"
                      : "border-[#e0d3c2] bg-white text-[#1f1915]"
                  }`}
                >
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                  Cash
                </button>
              </div>

              {isConfirming ? (
                <div className="space-y-2 rounded-2xl border-2 border-[#15803d] bg-[#ecfdf3] p-3">
                  <p className="text-center text-sm font-extrabold text-[#14532d]">
                    Confirm {formatINR(table.total_paise)} received via{" "}
                    {method === "upi" ? "Demo UPI" : "Cash"} &amp; close Table{" "}
                    {table.table_number}?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmingId(null)}
                      className="min-h-[56px] rounded-xl border-2 border-[#cbd5e1] bg-white text-sm font-extrabold text-[#1f1915]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        await onConfirmPay(table.session_id, method);
                        setConfirmingId(null);
                      }}
                      className="min-h-[56px] rounded-xl bg-[#15803d] text-sm font-black text-white hover:bg-[#166534] disabled:opacity-60"
                    >
                      {isBusy ? "Closing..." : "Yes, Close Table"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmingId(table.session_id)}
                  className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#15803d] px-4 text-base font-black text-white shadow-sm hover:bg-[#166534] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  Confirm Paid &amp; Close Table
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
