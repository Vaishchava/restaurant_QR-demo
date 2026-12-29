import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Returns the authenticated permanent staff membership & restaurant info.
 * Rejects anonymous guests explicitly.
 */
export async function GET(request: Request) {
  try {
    const caller = await getVerifiedUser(request);
    if (!caller) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }
    if (caller.user.is_anonymous) {
      return NextResponse.json({ error: "Staff account required" }, { status: 403 });
    }

    const admin = createSupabaseAdminClient();
    const { data: staffRow, error } = await admin
      .from("staff")
      .select(
        "id, restaurant_id, user_id, role, display_name, restaurants(id, slug, name, name_mr, name_hi, city, demo_upi_id)"
      )
      .eq("user_id", caller.user.id)
      .limit(1)
      .maybeSingle();

    if (error || !staffRow) {
      return NextResponse.json(
        { error: "No staff role found for this account." },
        { status: 403 }
      );
    }

    const restaurant = Array.isArray(staffRow.restaurants)
      ? staffRow.restaurants[0]
      : staffRow.restaurants;

    return NextResponse.json({
      user: { id: caller.user.id, email: caller.user.email ?? "" },
      staff: {
        id: staffRow.id,
        restaurant_id: staffRow.restaurant_id,
        role: staffRow.role,
        display_name: staffRow.display_name,
      },
      restaurant,
    });
  } catch (err) {
    console.error("GET /api/staff/me failed:", err);
    return NextResponse.json(
      { error: "Could not verify staff account." },
      { status: 500 }
    );
  }
}
