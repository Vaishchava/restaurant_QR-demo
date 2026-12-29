"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, Printer } from "lucide-react";

interface OwnerTable {
  id: string;
  table_number: number;
  label: string;
  qr_token: string;
}

interface OwnerQrPrintViewProps {
  restaurantName: string;
  restaurantCity: string;
  tables: OwnerTable[];
}

export function OwnerQrPrintView({
  restaurantName,
  restaurantCity,
  tables,
}: OwnerQrPrintViewProps) {
  const [origin, setOrigin] = useState<string>("");
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
    // Prefer deployed origin when visiting Vercel or LAN; use NEXT_PUBLIC_APP_URL when set to a non-localhost domain.
    const runtimeOrigin = window.location.origin.replace(/\/$/, "");
    const base =
      envUrl && !envUrl.includes("localhost") ? envUrl : runtimeOrigin;

    queueMicrotask(() => setOrigin(base));

    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      for (const table of tables) {
        const url = `${base}/t/${table.qr_token}`;
        next[table.id] = await QRCode.toDataURL(url, {
          width: 320,
          margin: 2,
          color: { dark: "#1f1915", light: "#ffffff" },
        });
      }
      if (!cancelled) setQrMap(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [tables]);

  async function handleCopy(table: OwnerTable) {
    const url = `${origin}/t/${table.qr_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(table.id);
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Fallback ignored
    }
  }

  return (
    <section aria-label="Printable Table QR Codes">
      {/* Toolbar hidden during print */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e4d8c8] bg-white p-4 shadow-sm print:hidden">
        <div>
          <h2 className="text-lg font-extrabold text-[#1f1915]">
            Printable Table QR Codes
          </h2>
          <p className="mt-0.5 text-sm text-[#5b4f45]">
            Each QR uses a private random token (never a plain table number).
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#b84a14] px-5 text-sm font-extrabold text-white shadow-sm hover:bg-[#94390d]"
        >
          <Printer className="h-5 w-5" aria-hidden="true" />
          Print QR Sheets
        </button>
      </div>

      {/* Printable Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-6">
        {tables.map((table) => {
          const tableUrl = origin ? `${origin}/t/${table.qr_token}` : "";
          const dataUrl = qrMap[table.id];

          return (
            <article
              key={table.id}
              className="break-inside-avoid overflow-hidden rounded-3xl border-2 border-[#1f1915] bg-white text-center shadow-sm print:rounded-2xl print:shadow-none"
            >
              <div className="bg-[#1f1915] px-4 py-3 text-white">
                <p className="text-xs font-bold uppercase tracking-widest text-[#fcd34d]">
                  {restaurantName} · {restaurantCity}
                </p>
                <h3 className="mt-0.5 text-2xl font-black tracking-tight">
                  {table.label}
                </h3>
              </div>

              <div className="p-5">
                {dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={dataUrl}
                    alt={`QR code for ${table.label}`}
                    className="mx-auto h-52 w-52 rounded-2xl border border-[#e4d8c8] bg-white p-2"
                  />
                ) : (
                  <div className="mx-auto flex h-52 w-52 items-center justify-center rounded-2xl bg-[#f3ece2] text-sm font-semibold text-[#5b4f45]">
                    Generating QR...
                  </div>
                )}

                <p className="mt-3 text-sm font-extrabold text-[#1f1915]">
                  Scan to view menu &amp; order
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#5b4f45]">
                  मेनूसाठी स्कॅन करा · मेनू के लिए स्कैन करें
                </p>

                {/* Demo action buttons (hidden when printed) */}
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#efe6da] pt-3 print:hidden">
                  <button
                    type="button"
                    onClick={() => void handleCopy(table)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3 text-xs font-bold text-[#1f1915] hover:bg-[#f3ece2]"
                  >
                    {copiedId === table.id ? (
                      <>
                        <Check className="h-4 w-4 text-[#15803d]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        Copy link
                      </>
                    )}
                  </button>
                  <a
                    href={tableUrl || `#`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1f1915] px-3 text-xs font-bold text-white hover:bg-[#332a24]"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Open menu
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
