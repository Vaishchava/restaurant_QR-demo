"use client";

import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2, WifiOff, X } from "lucide-react";
import { VegMark } from "@/components/VegMark";
import { formatINR } from "@/lib/money";
import { UI_COPY, getLocalizedField } from "@/lib/i18n/messages";
import type { CartItem, Language, MenuDish } from "@/types/database";

interface GuestCartDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  cart: CartItem[];
  dishesById: Map<string, MenuDish>;
  isOnline: boolean;
  isSubmitting: boolean;
  sessionReady: boolean;
  submitError: string | null;
  onUpdateQty: (dishId: string, delta: number) => void;
  onUpdateNote: (dishId: string, note: string) => void;
  onRemoveItem: (dishId: string) => void;
  onPlaceOrder: () => void;
}

export function GuestCartDrawer({
  open,
  onClose,
  lang,
  cart,
  dishesById,
  isOnline,
  isSubmitting,
  sessionReady,
  submitError,
  onUpdateQty,
  onUpdateNote,
  onRemoveItem,
  onPlaceOrder,
}: GuestCartDrawerProps) {
  if (!open) return null;

  const copy = UI_COPY[lang];
  const subtotalPaise = cart.reduce((sum, item) => {
    const dish = dishesById.get(item.dish_id);
    if (!dish) return sum;
    return sum + dish.price_paise * item.quantity;
  }, 0);

  const hasUnavailableItem = cart.some((item) => {
    const dish = dishesById.get(item.dish_id);
    return !dish || !dish.is_available;
  });

  const canSubmit =
    cart.length > 0 && isOnline && sessionReady && !isSubmitting && !hasUnavailableItem;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={copy.cartTitle}
    >
      {/* Backdrop tap to close */}
      <button
        type="button"
        aria-label={copy.closeCart}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-[#faf6f0] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#e4d8c8] bg-white px-4 py-3.5">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#b84a14]" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-[#1f1915]">
              {copy.cartTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeCart}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#1f1915] hover:bg-[#f3ece2]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Items */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {submitError ? (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2.5 rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-3 text-sm font-semibold text-[#991b1b]"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          ) : null}

          {!isOnline ? (
            <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3 text-sm font-semibold text-[#92400e]">
              <WifiOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{copy.offlineOrderBlocked}</span>
            </div>
          ) : null}

          {cart.length === 0 ? (
            <p className="py-10 text-center text-base font-semibold text-[#5b4f45]">
              {copy.cartEmpty}
            </p>
          ) : (
            <ul className="space-y-3">
              {cart.map((item) => {
                const dish = dishesById.get(item.dish_id);
                if (!dish) return null;
                const name = getLocalizedField(dish, lang);
                const linePaise = dish.price_paise * item.quantity;

                return (
                  <li
                    key={item.dish_id}
                    className={`rounded-2xl border bg-white p-3.5 ${
                      dish.is_available ? "border-[#e4d8c8]" : "border-[#fca5a5] bg-[#fef2f2]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <div className="mt-0.5 shrink-0">
                          <VegMark isVeg={dish.is_veg} lang={lang} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-base font-extrabold leading-snug text-[#1f1915]">
                            {name}
                          </p>
                          <p className="text-sm font-semibold text-[#5b4f45]">
                            {formatINR(dish.price_paise)} × {item.quantity} ={" "}
                            <span className="font-extrabold text-[#1f1915]">
                              {formatINR(linePaise)}
                            </span>
                          </p>
                          {!dish.is_available ? (
                            <p className="mt-1 text-xs font-extrabold uppercase text-[#b91c1c]">
                              {copy.soldOut}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.dish_id)}
                        aria-label={`${copy.removeItem} ${name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#991b1b] hover:bg-[#fee2e2]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center rounded-xl border border-[#e4d8c8] bg-[#faf6f0] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.dish_id, -1)}
                          aria-label={copy.decreaseQty}
                          className="flex h-11 w-11 items-center justify-center rounded-lg text-[#1f1915] hover:bg-white"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span
                          className="min-w-[36px] text-center text-base font-extrabold text-[#1f1915]"
                          aria-live="polite"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.dish_id, 1)}
                          disabled={!dish.is_available || item.quantity >= 50}
                          aria-label={copy.increaseQty}
                          className="flex h-11 w-11 items-center justify-center rounded-lg text-[#1f1915] hover:bg-white disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Per-item note input */}
                    <div className="mt-3">
                      <label
                        htmlFor={`note-${item.dish_id}`}
                        className="block text-xs font-bold text-[#5b4f45]"
                      >
                        {copy.itemNoteLabel}
                      </label>
                      <input
                        id={`note-${item.dish_id}`}
                        type="text"
                        maxLength={200}
                        value={item.note}
                        onChange={(e) => onUpdateNote(item.dish_id, e.target.value)}
                        placeholder={copy.itemNotePlaceholder}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3 text-sm text-[#1f1915] placeholder:text-[#7c6e62] focus:border-[#b84a14] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b84a14]/20"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {copy.quickNotes.map((chip) => {
                          const active = item.note
                            .toLowerCase()
                            .includes(chip.toLowerCase());
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => {
                                if (active) return;
                                const next = item.note.trim()
                                  ? `${item.note.trim()}, ${chip}`
                                  : chip;
                                onUpdateNote(item.dish_id, next.slice(0, 200));
                              }}
                              className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                                active
                                  ? "border-[#b84a14] bg-[#faeae0] text-[#94390d]"
                                  : "border-[#e4d8c8] bg-white text-[#5b4f45] hover:bg-[#f3ece2]"
                              }`}
                            >
                              + {chip}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Sticky Footer */}
        {cart.length > 0 ? (
          <div className="border-t border-[#e4d8c8] bg-white px-4 pb-5 pt-3.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#5b4f45]">
                {copy.subtotalLabel}
              </span>
              <span className="text-xl font-extrabold text-[#1f1915]">
                {formatINR(subtotalPaise)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#5b4f45]">{copy.priceNote}</p>

            <button
              type="button"
              onClick={onPlaceOrder}
              disabled={!canSubmit}
              className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-[#b84a14] px-5 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-[#94390d] disabled:cursor-not-allowed disabled:bg-[#c8b9aa]"
            >
              {isSubmitting
                ? copy.placingOrderBtn
                : `${copy.placeOrderBtn} · ${formatINR(subtotalPaise)}`}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
