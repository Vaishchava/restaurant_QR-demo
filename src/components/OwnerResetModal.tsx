"use client";

import { useState } from "react";
import { AlertTriangle, RotateCcw, X } from "lucide-react";

interface OwnerResetModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmReset: () => Promise<void>;
  restaurantName: string;
}

export function OwnerResetModal({
  open,
  onClose,
  onConfirmReset,
  restaurantName,
}: OwnerResetModalProps) {
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const ready = confirmText.trim().toUpperCase() === "RESET" && !busy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Reset demo data"
    >
      <div className="w-full max-w-md rounded-3xl border-2 border-[#fca5a5] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fee2e2] text-[#b91c1c]">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmText("");
              onClose();
            }}
            aria-label="Close modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#1f1915] hover:bg-[#f3ece2]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <h2 className="mt-4 text-xl font-extrabold text-[#1f1915]">
          Reset demo data?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#5b4f45]">
          This clears all <strong className="text-[#1f1915]">orders</strong>,{" "}
          <strong className="text-[#1f1915]">service requests</strong>, and{" "}
          <strong className="text-[#1f1915]">open table sessions</strong> for{" "}
          <strong className="text-[#1f1915]">{restaurantName}</strong>, and
          restores all 10 sample dish names, prices, and availability.
        </p>
        <p className="mt-2 text-xs font-semibold text-[#15803d]">
          Your printed table QR codes and staff logins will stay intact.
        </p>

        <div className="mt-4">
          <label
            htmlFor="reset-confirm-input"
            className="block text-sm font-bold text-[#1f1915]"
          >
            Type <span className="font-mono text-[#b91c1c]">RESET</span> to confirm
          </label>
          <input
            id="reset-confirm-input"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="RESET"
            className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-[#e4d8c8] bg-[#faf6f0] px-3.5 font-mono text-base font-bold uppercase text-[#1f1915] focus:border-[#b91c1c] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmText("");
              onClose();
            }}
            className="min-h-[48px] rounded-xl border border-[#e4d8c8] bg-white text-sm font-bold text-[#1f1915] hover:bg-[#f3ece2]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirmReset();
                setConfirmText("");
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#b91c1c] text-sm font-extrabold text-white hover:bg-[#991b1b] disabled:bg-[#d8b4b4]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {busy ? "Resetting..." : "Reset Demo"}
          </button>
        </div>
      </div>
    </div>
  );
}
