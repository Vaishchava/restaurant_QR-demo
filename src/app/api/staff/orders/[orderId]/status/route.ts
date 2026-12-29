import { NextResponse } from "next/server";
import { requireStaffMembership } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { updateOrderStatusSchema, uuidParamSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  awaiting_approval: ["accepted"],
  accepted: ["preparing"],
  preparing: ["ready"],
  ready: ["served"],
  served: [],
  cancelled: [],
};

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

    const body = await request.json().catch(() => null);
    const parsedBody = updateOrderStatusSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json({ error: "Invalid target status" }, { status: 400 });
    }
    const targetStatus = parsedBody.data.status;

    const admin = createSupabaseAdminClient();
    const { data: orderRow, error: orderErr } = await admin
      .from("orders")
      .select("id, restaurant_id, table_session_id, status")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (orderErr || !orderRow) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const auth = await requireStaffMembership(request, orderRow.restaurant_id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // Idempotent double-tap safety on kitchen tablets
    if (orderRow.status === targetStatus) {
      return NextResponse.json({
        ok: true,
        order_id: orderRow.id,
        status: targetStatus,
        unchanged: true,
      });
    }

    const allowed = ALLOWED_TRANSITIONS[orderRow.status] ?? [];
    if (!allowed.includes(targetStatus)) {
      return NextResponse.json(
        {
          error: `Cannot change order from "${orderRow.status}" to "${targetStatus}".`,
        },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const updatePayload: Record<string, string> = { status: targetStatus };

    if (targetStatus === "accepted") {
      updatePayload.accepted_at = nowIso;
      // Approving an order also marks the table session approved.
      await admin
        .from("table_sessions")
        .update({
          is_approved: true,
          approved_at: nowIso,
          approved_by: auth.user.id,
        })
        .eq("id", orderRow.table_session_id)
        .eq("restaurant_id", orderRow.restaurant_id);
    } else if (targetStatus === "preparing") {
      updatePayload.preparing_at = nowIso;
    } else if (targetStatus === "ready") {
      updatePayload.ready_at = nowIso;
    } else if (targetStatus === "served") {
      updatePayload.served_at = nowIso;
    }

    const { error: updateErr } = await admin
      .from("orders")
      .update(updatePayload)
      .eq("id", orderRow.id)
      .eq("restaurant_id", orderRow.restaurant_id);

    if (updateErr) {
      return NextResponse.json(
        { error: "Could not update order status." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      order_id: orderRow.id,
      status: targetStatus,
      updated_at: nowIso,
    });
  } catch (err) {
    console.error("POST /api/staff/orders/[orderId]/status failed:", err);
    return NextResponse.json(
      { error: "Unexpected error updating status." },
      { status: 500 }
    );
  }
}
