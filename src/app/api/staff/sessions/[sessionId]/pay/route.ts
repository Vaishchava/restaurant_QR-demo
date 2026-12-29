import { NextResponse } from "next/server";
import { requireStaffMembership } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { confirmPaymentSchema, uuidParamSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Staff-only payment confirmation & table session close.
 * Anonymous guests are strictly rejected (HTTP 403).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const { sessionId } = await context.params;
    const parsedId = uuidParamSchema.safeParse(sessionId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid session id" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsedBody = confirmPaymentSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Please choose UPI or Cash." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: sessionRow, error: sessErr } = await admin
      .from("table_sessions")
      .select("id, restaurant_id, table_id, status, payment_status, payment_method")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (sessErr || !sessionRow) {
      return NextResponse.json({ error: "Table session not found." }, { status: 404 });
    }

    const auth = await requireStaffMembership(request, sessionRow.restaurant_id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (sessionRow.status === "closed" && sessionRow.payment_status === "paid") {
      return NextResponse.json({
        ok: true,
        session_id: sessionRow.id,
        status: "closed",
        payment_status: "paid",
        payment_method: sessionRow.payment_method,
        unchanged: true,
      });
    }

    const nowIso = new Date().toISOString();
    const method = parsedBody.data.paymentMethod;

    // 1. Mark all non-cancelled orders in this session as paid
    const { error: ordersErr } = await admin
      .from("orders")
      .update({ payment_status: "paid" })
      .eq("table_session_id", sessionRow.id)
      .eq("restaurant_id", sessionRow.restaurant_id)
      .neq("status", "cancelled");

    if (ordersErr) {
      return NextResponse.json({ error: "Could not mark orders paid." }, { status: 500 });
    }

    // 2. Resolve any open service requests for this table session
    await admin
      .from("service_requests")
      .update({
        status: "done",
        resolved_by: auth.user.id,
        resolved_at: nowIso,
      })
      .eq("table_session_id", sessionRow.id)
      .eq("restaurant_id", sessionRow.restaurant_id)
      .eq("status", "open");

    // 3. Close the table session so the next QR scan starts a brand-new session
    const { error: closeErr } = await admin
      .from("table_sessions")
      .update({
        status: "closed",
        payment_status: "paid",
        payment_method: method,
        paid_at: nowIso,
        paid_by: auth.user.id,
        closed_at: nowIso,
      })
      .eq("id", sessionRow.id)
      .eq("restaurant_id", sessionRow.restaurant_id);

    if (closeErr) {
      return NextResponse.json({ error: "Could not close table session." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      session_id: sessionRow.id,
      status: "closed",
      payment_status: "paid",
      payment_method: method,
      paid_at: nowIso,
    });
  } catch (err) {
    console.error("POST /api/staff/sessions/[sessionId]/pay failed:", err);
    return NextResponse.json(
      { error: "Unexpected error confirming payment." },
      { status: 500 }
    );
  }
}
