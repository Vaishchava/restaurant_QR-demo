import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let guestClient: SupabaseClient | null = null;

/**
 * Dedicated browser Supabase client for guests using a separate storageKey
 * so anonymous guest sessions never collide with staff/owner logins in the same browser.
 */
export function getGuestSupabaseClient(): SupabaseClient {
  if (guestClient) return guestClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local"
    );
  }

  guestClient = createClient(url, anonKey, {
    auth: {
      storageKey: "smart-qr-guest-auth",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  return guestClient;
}
