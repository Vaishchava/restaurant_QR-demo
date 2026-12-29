import Link from "next/link";
import { AlertCircle, Settings } from "lucide-react";
import { GuestMenuClient } from "@/components/GuestMenuClient";
import { loadGuestMenuByToken } from "@/lib/menu-server";

// Never cache guest table routes statically (Supabase Anonymous Auth & live menu safety).
export const dynamic = "force-dynamic";

interface TablePageProps {
  params: Promise<{ tableToken: string }>;
}

export default async function TableMenuPage({ params }: TablePageProps) {
  const { tableToken } = await params;
  const result = await loadGuestMenuByToken(tableToken);

  if (result.status === "unconfigured") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
        <div className="rounded-3xl border border-[#e4d8c8] bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#faeae0] text-[#b84a14]">
            <Settings className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[#1f1915]">
            Database not connected yet
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5b4f45]">
            Please copy{" "}
            <code className="rounded bg-[#f3ece2] px-1.5 py-0.5 text-xs font-semibold text-[#1f1915]">
              .env.local.example
            </code>{" "}
            to{" "}
            <code className="rounded bg-[#f3ece2] px-1.5 py-0.5 text-xs font-semibold text-[#1f1915]">
              .env.local
            </code>
            , paste your Supabase URL and keys, run the SQL migration, and seed
            the sample menu.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#b84a14] px-5 text-sm font-bold text-white hover:bg-[#94390d]"
          >
            Back to demo home
          </Link>
        </div>
      </main>
    );
  }

  if (result.status === "not_found") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
        <div className="rounded-3xl border border-[#e4d8c8] bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fee2e2] text-[#b91c1c]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[#1f1915]">
            Table QR not recognized
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5b4f45]">
            This QR link does not match an active dining table. Please scan the
            QR code on your table again or ask a staff member for help.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#b84a14] px-5 text-sm font-bold text-white hover:bg-[#94390d]"
          >
            Go to demo home
          </Link>
        </div>
      </main>
    );
  }

  return <GuestMenuClient data={result.data} tableToken={tableToken} />;
}
