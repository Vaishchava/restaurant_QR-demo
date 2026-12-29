import "server-only";
import { createClient, type User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { StaffRole } from "@/types/database";

export interface AuthenticatedCaller {
  user: User;
  token: string | null;
}

/**
 * Validates the caller's JWT against Supabase Auth (never trusts unverified cookie/storage state).
 * Checks Authorization: Bearer <jwt> first, then SSR cookies.
 */
export async function getVerifiedUser(
  request: Request
): Promise<AuthenticatedCaller | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!token) return null;

    const client = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return null;
    return { user: data.user, token };
  }

  const ssr = await createSupabaseServerClient();
  const { data, error } = await ssr.auth.getUser();
  if (error || !data.user) return null;
  return { user: data.user, token: null };
}

export interface StaffMembership {
  id: string;
  restaurant_id: string;
  user_id: string;
  role: StaffRole;
  display_name: string;
}

/**
 * Verifies the caller is a permanent (non-anonymous) staff member of `restaurantId`.
 * Rejects anonymous guests even though Supabase gives them the `authenticated` Postgres role.
 */
export async function requireStaffMembership(
  request: Request,
  restaurantId: string,
  requiredRole?: StaffRole
): Promise<
  | { ok: true; user: User; staff: StaffMembership }
  | { ok: false; status: 401 | 403; error: string }
> {
  const caller = await getVerifiedUser(request);
  if (!caller) {
    return { ok: false, status: 401, error: "Sign in required" };
  }

  if (caller.user.is_anonymous) {
    return { ok: false, status: 403, error: "Staff access required" };
  }

  const admin = createSupabaseAdminClient();
  const { data: staffRow, error } = await admin
    .from("staff")
    .select("id, restaurant_id, user_id, role, display_name")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", caller.user.id)
    .maybeSingle();

  if (error || !staffRow) {
    return { ok: false, status: 403, error: "Not authorized for this restaurant" };
  }

  if (requiredRole === "owner" && staffRow.role !== "owner") {
    return { ok: false, status: 403, error: "Owner access required" };
  }

  return {
    ok: true,
    user: caller.user,
    staff: staffRow as StaffMembership,
  };
}
