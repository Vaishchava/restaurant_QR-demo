"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  Banknote,
  BellRing,
  CheckCircle2,
  Droplets,
  Receipt,
  Sparkles,
  Smartphone,
} from "lucide-react";
import { formatINR } from "@/lib/money";
import { getLocalizedOrderItemName } from "@/lib/i18n/messages";
import type {
  GuestOrder,
  GuestServiceRequest,
  GuestSessionState,
  Language,
  PaymentMethod,
  ServiceRequestType,
} from "@/types/database";

const HELP_COPY: Record<
  Language,
  {
    needHelpTitle: string;
    needHelpSub: string;
    btnWaiter: string;
    btnWater: string;
    btnBill: string;
    btnCleaning: string;
    pendingBadge: string;
    doneBadge: string;
    sending: string;
    recentRequests: string;
    billTitle: string;
    demoTaxNotice: string;
    billEmpty: string;
    grandTotal: string;
    payChoiceTitle: string;
    upiLabel: string;
    cashLabel: string;
    upiPlaceholderNote: string;
    notifyUpiBtn: string;
    notifyCashBtn: string;
    cashInstructions: string;
    staffOnlyPaidNote: string;
    paidTitle: string;
    paidBody: string;
    startFreshBtn: string;
    requestSentOk: string;
  }
> = {
  en: {
    needHelpTitle: "Need something at your table?",
    needHelpSub: "Tap once to alert our staff right away.",
    btnWaiter: "Waiter",
    btnWater: "Water",
    btnBill: "Bill",
    btnCleaning: "Cleaning",
    pendingBadge: "Staff notified",
    doneBadge: "Done",
    sending: "Sending...",
    recentRequests: "Recent requests",
    billTitle: "Table Bill",
    demoTaxNotice: "Demo, not a tax invoice",
    billEmpty: "Place an order to see your bill here.",
    grandTotal: "Total Amount",
    payChoiceTitle: "How would you like to pay?",
    upiLabel: "Demo UPI",
    cashLabel: "Cash",
    upiPlaceholderNote: "Demo UPI QR placeholder — do not send real money.",
    notifyUpiBtn: "Call staff: Paying by Demo UPI",
    notifyCashBtn: "Call staff: Paying by Cash",
    cashInstructions: "Please pay cash to our staff at your table or at the counter.",
    staffOnlyPaidNote: "Only restaurant staff can mark this bill paid and close the table.",
    paidTitle: "Bill paid — thank you!",
    paidBody: "We hope you enjoyed your meal at Sahyadri Spice Kitchen.",
    startFreshBtn: "Start Fresh Table Session",
    requestSentOk: "Staff notified!",
  },
  mr: {
    needHelpTitle: "टेबलवर काही मदत हवी आहे का?",
    needHelpSub: "स्टाफला कळवण्यासाठी एकदा टॅप करा.",
    btnWaiter: "वेटर",
    btnWater: "पाणी",
    btnBill: "बिल",
    btnCleaning: "स्वच्छता",
    pendingBadge: "स्टाफला कळवले",
    doneBadge: "पूर्ण झाले",
    sending: "पाठवत आहे...",
    recentRequests: "नुकत्याच केलेल्या विनंत्या",
    billTitle: "टेबल बिल",
    demoTaxNotice: "डेमो, हे कर बिल नाही",
    billEmpty: "बिल पाहण्यासाठी आधी ऑर्डर द्या.",
    grandTotal: "एकूण रक्कम",
    payChoiceTitle: "पेमेंट कसे करणार?",
    upiLabel: "डेमो UPI",
    cashLabel: "रोख (Cash)",
    upiPlaceholderNote: "डेमो UPI QR — कृपया खरे पैसे पाठवू नका.",
    notifyUpiBtn: "स्टाफला बोलवा: डेमो UPI ने देणार",
    notifyCashBtn: "स्टाफला बोलवा: रोख देणार",
    cashInstructions: "कृपया टेबलवर किंवा काउंटरवर स्टाफकडे रोख रक्कम द्या.",
    staffOnlyPaidNote: "फक्त रेस्टॉरंट स्टाफच हे बिल पेड करू शकतो.",
    paidTitle: "बिल भरले — धन्यवाद!",
    paidBody: "तुम्हाला जेवण आवडले असेल अशी आशा आहे.",
    startFreshBtn: "नवीन सुरू करा",
    requestSentOk: "स्टाफला कळवले आहे!",
  },
  hi: {
    needHelpTitle: "टेबल पर कुछ मदद चाहिए?",
    needHelpSub: "स्टाफ को तुरंत बुलाने के लिए एक बार टैप करें।",
    btnWaiter: "वेटर",
    btnWater: "पानी",
    btnBill: "बिल",
    btnCleaning: "सफाई",
    pendingBadge: "स्टाफ को सूचना भेजी",
    doneBadge: "हो गया",
    sending: "भेज रहे हैं...",
    recentRequests: "हाल की विनतियाँ",
    billTitle: "टेबल बिल",
    demoTaxNotice: "डेमो, यह टैक्स इनवॉइस नहीं है",
    billEmpty: "बिल देखने के लिए पहले ऑर्डर करें।",
    grandTotal: "कुल राशि",
    payChoiceTitle: "आप कैसे भुगतान करेंगे?",
    upiLabel: "डेमो UPI",
    cashLabel: "कैश",
    upiPlaceholderNote: "डेमो UPI QR — कृपया असली पैसे न भेजें।",
    notifyUpiBtn: "स्टाफ को बुलाएं: डेमो UPI से भुगतान",
    notifyCashBtn: "स्टाफ को बुलाएं: कैश से भुगतान",
    cashInstructions: "कृपया अपनी टेबल पर या काउंटर पर स्टाफ को कैश दें।",
    staffOnlyPaidNote: "केवल रेस्टॉरंट स्टाफ ही इस बिल को पेड मार्क कर सकता है।",
    paidTitle: "बिल चुकता — धन्यवाद!",
    paidBody: "उम्मीद है आपको भोजन पसंद आया होगा।",
    startFreshBtn: "नया शुरू करें",
    requestSentOk: "स्टाफ को सूचना मिल गई!",
  },
};

interface GuestBillAndHelpViewProps {
  lang: Language;
  tableNumber: number;
  restaurantName: string;
  demoUpiId: string;
  sessionState: GuestSessionState | null;
  orders: GuestOrder[];
  serviceRequests: GuestServiceRequest[];
  isOnline: boolean;
  onSendRequest: (type: ServiceRequestType, note?: string) => Promise<void>;
}

export function GuestBillAndHelpView({
  lang,
  tableNumber,
  restaurantName,
  demoUpiId,
  sessionState,
  orders,
  serviceRequests,
  isOnline,
  onSendRequest,
}: GuestBillAndHelpViewProps) {
  const copy = HELP_COPY[lang];
  const [payChoice, setPayChoice] = useState<PaymentMethod>("upi");
  const [sendingType, setSendingType] = useState<ServiceRequestType | null>(null);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>("");
  const [justSent, setJustSent] = useState<string | null>(null);

  const totalPaise = useMemo(
    () => orders.reduce((sum, o) => sum + o.total_paise, 0),
    [orders]
  );

  // Generate crisp placeholder Demo UPI QR using approved `qrcode` package.
  useEffect(() => {
    if (totalPaise <= 0) return;
    const rupees = (totalPaise / 100).toFixed(2);
    const upiUri = `upi://pay?pa=${encodeURIComponent(demoUpiId)}&pn=${encodeURIComponent(
      restaurantName
    )}&am=${rupees}&cu=INR&tn=${encodeURIComponent(`DEMO Table ${tableNumber}`)}`;

    let cancelled = false;
    void QRCode.toDataURL(upiUri, { width: 200, margin: 1 })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [totalPaise, demoUpiId, restaurantName, tableNumber]);

  const openTypeSet = useMemo(() => {
    const s = new Set<ServiceRequestType>();
    for (const r of serviceRequests) {
      if (r.status === "open") s.add(r.request_type);
    }
    return s;
  }, [serviceRequests]);

  async function triggerRequest(type: ServiceRequestType, note?: string) {
    if (!sessionState || sessionState.status !== "open" || !isOnline) return;
    setSendingType(type);
    setJustSent(null);
    try {
      await onSendRequest(type, note);
      setJustSent(copy.requestSentOk);
      window.setTimeout(() => setJustSent(null), 3500);
    } finally {
      setSendingType(null);
    }
  }

  const labelForType = (t: ServiceRequestType) => {
    if (t === "waiter") return copy.btnWaiter;
    if (t === "water") return copy.btnWater;
    if (t === "bill") return copy.btnBill;
    return copy.btnCleaning;
  };

  const quickButtons: {
    type: ServiceRequestType;
    label: string;
    icon: typeof BellRing;
    color: string;
  }[] = [
    { type: "waiter", label: copy.btnWaiter, icon: BellRing, color: "text-[#b84a14] bg-[#faeae0]" },
    { type: "water", label: copy.btnWater, icon: Droplets, color: "text-[#0369a1] bg-[#e0f2fe]" },
    { type: "bill", label: copy.btnBill, icon: Receipt, color: "text-[#15803d] bg-[#dcfce7]" },
    { type: "cleaning", label: copy.btnCleaning, icon: Sparkles, color: "text-[#7e22ce] bg-[#f3e8ff]" },
  ];

  const isPaid = sessionState?.payment_status === "paid" || sessionState?.status === "closed";

  return (
    <section className="mt-4 space-y-4">
      {/* Paid Confirmation Banner (live updated when staff closes table) */}
      {isPaid ? (
        <div className="rounded-3xl border-2 border-[#15803d] bg-[#ecfdf3] p-6 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#15803d]" aria-hidden="true" />
          <h2 className="mt-3 text-xl font-extrabold text-[#14532d]">
            {copy.paidTitle}
          </h2>
          <p className="mt-1 text-sm text-[#166534]">{copy.paidBody}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 min-h-[48px] rounded-2xl bg-[#15803d] px-6 text-sm font-extrabold text-white"
          >
            {copy.startFreshBtn}
          </button>
        </div>
      ) : null}

      {/* 4 Service Request Buttons */}
      <div className="rounded-3xl border border-[#e4d8c8] bg-white p-4 shadow-sm">
        <h2 className="text-lg font-extrabold text-[#1f1915]">
          {copy.needHelpTitle}
        </h2>
        <p className="mt-0.5 text-sm text-[#5b4f45]">{copy.needHelpSub}</p>

        {justSent ? (
          <p
            role="status"
            className="mt-3 rounded-xl bg-[#ecfdf3] px-3 py-2 text-sm font-bold text-[#15803d]"
          >
            ✓ {justSent}
          </p>
        ) : null}

        <div className="mt-3 grid grid-cols-2 gap-3">
          {quickButtons.map((btn) => {
            const Icon = btn.icon;
            const isOpen = openTypeSet.has(btn.type);
            const isBusy = sendingType === btn.type;
            return (
              <button
                key={btn.type}
                type="button"
                disabled={isPaid || !isOnline || isBusy || !sessionState}
                onClick={() => void triggerRequest(btn.type)}
                className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-3 text-sm font-extrabold transition-colors disabled:opacity-55 ${
                  isOpen
                    ? "border-[#15803d] bg-[#ecfdf3] text-[#14532d]"
                    : "border-[#e4d8c8] bg-[#faf6f0] text-[#1f1915] hover:bg-[#f3ece2]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${btn.color}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>{isBusy ? copy.sending : btn.label}</span>
                {isOpen ? (
                  <span className="rounded-full bg-[#15803d] px-2 py-0.5 text-[10px] font-bold text-white">
                    {copy.pendingBadge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Active / recent request statuses */}
        {serviceRequests.length > 0 ? (
          <div className="mt-4 border-t border-[#efe6da] pt-3">
            <p className="text-xs font-bold uppercase tracking-wide text-[#5b4f45]">
              {copy.recentRequests}
            </p>
            <ul className="mt-2 space-y-1.5">
              {serviceRequests.slice(0, 5).map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="font-bold text-[#1f1915]">
                    {labelForType(r.request_type)}
                    {r.note ? (
                      <span className="ml-1.5 font-normal text-[#5b4f45]">
                        ({r.note})
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      r.status === "open"
                        ? "bg-[#fef3c7] text-[#92400e]"
                        : "bg-[#dcfce7] text-[#14532d]"
                    }`}
                  >
                    {r.status === "open" ? copy.pendingBadge : copy.doneBadge}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Demo Bill Card */}
      <div className="overflow-hidden rounded-3xl border border-[#e4d8c8] bg-white shadow-sm">
        {/* Mandatory Demo Notice */}
        <div className="bg-[#1f1915] px-4 py-2.5 text-center text-xs font-black uppercase tracking-wider text-[#fcd34d]">
          {copy.demoTaxNotice}
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#1f1915]">
              {copy.billTitle} · {lang === "mr" || lang === "hi" ? "टेबल" : "Table"} {tableNumber}
            </h2>
            <Receipt className="h-5 w-5 text-[#b84a14]" aria-hidden="true" />
          </div>

          {orders.length === 0 ? (
            <p className="py-6 text-center text-sm font-medium text-[#5b4f45]">
              {copy.billEmpty}
            </p>
          ) : (
            <>
              <ul className="mt-3 space-y-2 border-t border-dashed border-[#d8cbb9] pt-3">
                {orders.flatMap((order) =>
                  order.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-2 text-sm"
                    >
                      <span className="font-semibold text-[#1f1915]">
                        {item.quantity} × {getLocalizedOrderItemName(item, lang)}
                      </span>
                      <span className="shrink-0 font-bold text-[#1f1915]">
                        {formatINR(item.line_total_paise)}
                      </span>
                    </li>
                  ))
                )}
              </ul>

              <div className="mt-3 flex items-center justify-between border-t-2 border-[#1f1915] pt-3">
                <span className="text-base font-extrabold text-[#1f1915]">
                  {copy.grandTotal}
                </span>
                <span className="text-2xl font-black text-[#b84a14]">
                  {formatINR(totalPaise)}
                </span>
              </div>

              {!isPaid ? (
                <div className="mt-4 border-t border-[#efe6da] pt-4">
                  <p className="text-sm font-extrabold text-[#1f1915]">
                    {copy.payChoiceTitle}
                  </p>

                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPayChoice("upi")}
                      className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 text-sm font-extrabold ${
                        payChoice === "upi"
                          ? "border-[#b84a14] bg-[#faeae0] text-[#94390d]"
                          : "border-[#e4d8c8] bg-white text-[#1f1915]"
                      }`}
                    >
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                      {copy.upiLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayChoice("cash")}
                      className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 text-sm font-extrabold ${
                        payChoice === "cash"
                          ? "border-[#b84a14] bg-[#faeae0] text-[#94390d]"
                          : "border-[#e4d8c8] bg-white text-[#1f1915]"
                      }`}
                    >
                      <Banknote className="h-4 w-4" aria-hidden="true" />
                      {copy.cashLabel}
                    </button>
                  </div>

                  {payChoice === "upi" ? (
                    <div className="mt-3 rounded-2xl border border-[#e4d8c8] bg-[#faf6f0] p-4 text-center">
                      {upiQrDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={upiQrDataUrl}
                          alt="Demo UPI QR placeholder"
                          className="mx-auto h-40 w-40 rounded-xl border border-[#e4d8c8] bg-white p-2"
                        />
                      ) : null}
                      <p className="mt-2 font-mono text-sm font-bold text-[#1f1915]">
                        {demoUpiId}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#92400e]">
                        {copy.upiPlaceholderNote}
                      </p>
                      <button
                        type="button"
                        disabled={!isOnline || sendingType === "bill"}
                        onClick={() => void triggerRequest("bill", "Demo UPI")}
                        className="mt-3 min-h-[48px] w-full rounded-xl bg-[#b84a14] px-4 text-sm font-extrabold text-white hover:bg-[#94390d] disabled:opacity-55"
                      >
                        {sendingType === "bill" ? copy.sending : copy.notifyUpiBtn}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-[#e4d8c8] bg-[#faf6f0] p-4 text-center">
                      <p className="text-sm font-semibold text-[#1f1915]">
                        {copy.cashInstructions}
                      </p>
                      <button
                        type="button"
                        disabled={!isOnline || sendingType === "bill"}
                        onClick={() => void triggerRequest("bill", "Cash")}
                        className="mt-3 min-h-[48px] w-full rounded-xl bg-[#1f1915] px-4 text-sm font-extrabold text-white hover:bg-[#332a24] disabled:opacity-55"
                      >
                        {sendingType === "bill" ? copy.sending : copy.notifyCashBtn}
                      </button>
                    </div>
                  )}

                  {/* Strictly clear: guests cannot mark bill paid */}
                  <p className="mt-3 text-center text-xs font-medium text-[#5b4f45]">
                    {copy.staffOnlyPaidNote}
                  </p>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
