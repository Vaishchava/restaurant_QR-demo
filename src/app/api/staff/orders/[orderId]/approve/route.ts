import { NextResponse } from "next/server";
import { requireStaffMembership } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uuidParamSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Waiter approval endpoint: approves the first order of a table session and marks
 * the session approved so follow-up orders in the same session go straight to accepted.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const parsedId = uuidParamSchema.safeParse(orderId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid order id" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: orderRow, error: orderError } = await admin
      .from("orders")
      .select("id, restaurant_id, table_session_id, status")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (orderError || !orderRow) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const auth = await requireStaffMembership(request, orderRow.restaurant_id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const nowIso = new Date().toISOString();

    const { error: sessionErr } = await admin
      .from("table_sessions")
      .update({
        is_approved: true,
        approved_at: nowIso,
        approved_by: auth.user.id,
      })
      .eq("id", orderRow.table_session_id)
      .eq("restaurant_id", orderRow.restaurant_id);

    if (sessionErr) {
      return NextResponse.json(
        { error: "Could not approve table session." },
        { status: 500 }
      );
    }

    if (orderRow.status === "awaiting_approval") {
      const { error: updateErr } = await admin
        .from("orders")
        .update({
          status: "accepted",
          accepted_at: nowIso,
        })
        .eq("id", orderRow.id)
        .eq("restaurant_id", orderRow.restaurant_id);

      if (updateErr) {
        return NextResponse.json(
          { error: "Could not approve order." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      order_id: orderRow.id,
      table_session_id: orderRow.table_session_id,
      status: orderRow.status === "awaiting_approval" ? "accepted" : orderRow.status,
      approved_at: nowIso,
    });
  } catch (err) {
    console.error("POST /api/staff/orders/[orderId]/approve failed:", err);
    return NextResponse.json(
      { error: "Unexpected error approving order." },
      { status: 500 }
    );
  }
}
