import Link from "next/link";
import { ChefHat, LayoutDashboard, QrCode, Smartphone } from "lucide-react";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-10 sm:px-6">
      <div className="rounded-3xl border border-[#e4d8c8] bg-white p-6 shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#faeae0] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#94390d]">
          <QrCode className="h-4 w-4" aria-hidden="true" />
          Smart QR Restaurant Demo
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#1f1915] sm:text-4xl">
          Sahyadri Spice Kitchen
        </h1>
        <p className="mt-2 text-base leading-relaxed text-[#5b4f45]">
          Interactive table ordering demo built for restaurant owners in{" "}
          <strong className="font-semibold text-[#1f1915]">
            Kalyan, Dombivli, and Thane
          </strong>
          . Scan a table QR code on any phone to view the menu in English,
          Marathi, or Hindi.
        </p>

        <div className="mt-6 space-y-3">
          <div className="flex items-start gap-3 rounded-2xl border border-[#e4d8c8] bg-[#faf6f0] p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#b84a14] text-white">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1f1915]">
                Guest Table Menu
              </h2>
              <p className="mt-0.5 text-sm text-[#5b4f45]">
                Open a private table link printed by{" "}
                <code className="rounded bg-[#f3ece2] px-1.5 py-0.5 text-xs font-semibold text-[#1f1915]">
                  npm run seed
                </code>{" "}
                (uses a random secret token, never a table number).
              </p>
            </div>
          </div>

          <Link
            href="/kitchen"
            className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#e4d8c8] bg-white p-4 transition-colors hover:bg-[#f3ece2]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1f1915] text-white">
                <ChefHat className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1f1915]">
                  Kitchen &amp; Staff Board
                </h2>
                <p className="text-sm text-[#5b4f45]">
                  Live orders, approval &amp; status (staff login)
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#14532d]">
              Open
            </span>
          </Link>

          <Link
            href="/owner"
            className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#e4d8c8] bg-white p-4 transition-colors hover:bg-[#f3ece2]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#15803d] text-white">
                <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1f1915]">
                  Owner Dashboard &amp; QR Print
                </h2>
                <p className="text-sm text-[#5b4f45]">
                  Sold-out toggle, IST stats, QR print (owner login)
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#14532d]">
              Open
            </span>
          </Link>
        </div>

        <p className="mt-6 border-t border-[#e4d8c8] pt-4 text-xs text-[#5b4f45]">
          Demo environment · Ready for live table QR, kitchen tablet, and owner
          dashboard walkthroughs. No real payments are processed.
        </p>
      </div>
    </main>
  );
}
