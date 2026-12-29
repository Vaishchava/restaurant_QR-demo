"use client";

import { useState } from "react";
import Link from "next/link";
import { ChefHat, LayoutDashboard, Lock } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

interface StaffLoginCardProps {
  title: string;
  subtitle: string;
  variant: "kitchen" | "owner";
  hintEmail: string;
  errorBanner?: string | null;
  onSuccess: () => void;
}

export function StaffLoginCard({
  title,
  subtitle,
  variant,
  hintEmail,
  errorBanner,
  onSuccess,
}: StaffLoginCardProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError("Incorrect email or password. Please try again.");
        return;
      }

      onSuccess();
    } catch {
      setError("Could not connect. Please check your internet and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-3xl border border-[#e4d8c8] bg-white p-6 shadow-sm sm:p-8">
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-2xl text-white ${
            variant === "owner" ? "bg-[#15803d]" : "bg-[#1f1915]"
          }`}
        >
          {variant === "owner" ? (
            <LayoutDashboard className="h-7 w-7" aria-hidden="true" />
          ) : (
            <ChefHat className="h-7 w-7" aria-hidden="true" />
          )}
        </div>

        <h1 className="mt-4 text-2xl font-extrabold text-[#1f1915]">{title}</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#5b4f45]">
          {subtitle}
        </p>

        {errorBanner || error ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-[#fca5a5] bg-[#fef2f2] px-3.5 py-3 text-sm font-semibold text-[#991b1b]"
          >
            {error ?? errorBanner}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="staff-email"
              className="block text-sm font-bold text-[#1f1915]"
            >
              Email
            </label>
            <input
              id="staff-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={hintEmail}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3.5 text-base text-[#1f1915] placeholder:text-[#8a7c6f] focus:border-[#b84a14] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b84a14]/20"
            />
          </div>

          <div>
            <label
              htmlFor="staff-password"
              className="block text-sm font-bold text-[#1f1915]"
            >
              Password
            </label>
            <input
              id="staff-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#e4d8c8] bg-[#faf6f0] px-3.5 text-base text-[#1f1915] placeholder:text-[#8a7c6f] focus:border-[#b84a14] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b84a14]/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#b84a14] px-5 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-[#94390d] disabled:bg-[#c8b9aa]"
          >
            <Lock className="h-5 w-5" aria-hidden="true" />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="mt-5 rounded-xl bg-[#f3ece2] px-3.5 py-2.5 text-xs text-[#5b4f45]">
          Demo account: <strong className="text-[#1f1915]">{hintEmail}</strong>{" "}
          (use the password you saved in <code>.env.local</code>).
        </p>

        <div className="mt-4 text-center">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center px-3 text-sm font-bold text-[#5b4f45] hover:text-[#1f1915]"
          >
            ← Back to demo home
          </Link>
        </div>
      </div>
    </main>
  );
}
