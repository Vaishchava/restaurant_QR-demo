import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uuidParamSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const caller = await getVerifiedUser(request);
    if (!caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const parsedId = uuidParamSchema.safeParse(sessionId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid session id" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: sessionRow, error: sessionError } = await admin
      .from("table_sessions")
      .select(
        "id, restaurant_id, table_id, status, is_approved, guest_user_ids, payment_status, payment_method"
      )
      .eq("id", parsedId.data)
      .maybeSingle();

    if (sessionError || !sessionRow) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const guestIds: string[] = Array.isArray(sessionRow.guest_user_ids)
      ? sessionRow.guest_user_ids
      : [];

    if (!guestIds.includes(caller.user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [ordersRes, dishesRes, requestsRes] = await Promise.all([
      admin
        .from("orders")
        .select(
          "id, order_number, status, is_first_order, total_paise, payment_status, created_at, accepted_at, preparing_at, ready_at, served_at, order_items(id, dish_id, dish_name_en, dish_name_mr, dish_name_hi, unit_price_paise, quantity, line_total_paise, note)"
        )
        .eq("table_session_id", sessionRow.id)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false }),
      admin
        .from("dishes")
        .select("id, is_available, price_paise")
        .eq("restaurant_id", sessionRow.restaurant_id),
      admin
        .from("service_requests")
        .select("id, request_type, note, status, created_at, resolved_at")
        .eq("table_session_id", sessionRow.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const orders = (ordersRes.data ?? []).map((row) => ({
      id: row.id,
      order_number: row.order_number,
      status: row.status,
      is_first_order: row.is_first_order,
      total_paise: row.total_paise,
      payment_status: row.payment_status,
      created_at: row.created_at,
      accepted_at: row.accepted_at,
      preparing_at: row.preparing_at,
      ready_at: row.ready_at,
      served_at: row.served_at,
      items: row.order_items ?? [],
    }));

    return NextResponse.json({
      session: {
        session_id: sessionRow.id,
        restaurant_id: sessionRow.restaurant_id,
        table_id: sessionRow.table_id,
        status: sessionRow.status,
        is_approved: sessionRow.is_approved,
        payment_status: sessionRow.payment_status,
        payment_method: sessionRow.payment_method,
      },
      orders,
      dishes: dishesRes.data ?? [],
      serviceRequests: requestsRes.data ?? [],
    });
  } catch (err) {
    console.error("GET /api/sessions/[sessionId]/orders failed:", err);
    return NextResponse.json(
      { error: "Could not reload orders." },
      { status: 500 }
    );
  }
}
