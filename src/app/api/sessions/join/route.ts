import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { joinSessionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const caller = await getVerifiedUser(request);
    if (!caller) {
      return NextResponse.json(
        { error: "Unable to verify guest session. Please refresh." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = joinSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid table QR code." },
        { status: 400 }
      );
    }

    const { tableToken } = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: tableRow, error: tableError } = await admin
      .from("dining_tables")
      .select("id, restaurant_id, table_number, is_active")
      .eq("qr_token", tableToken)
      .eq("is_active", true)
      .maybeSingle();

    if (tableError || !tableRow) {
      return NextResponse.json(
        { error: "Table QR not recognized." },
        { status: 404 }
      );
    }

    // Find current open session for this table, or create a fresh one safely.
    let { data: sessionRow, error: sessionLookupError } = await admin
      .from("table_sessions")
      .select(
        "id, restaurant_id, table_id, status, is_approved, guest_user_ids, payment_status, payment_method"
      )
      .eq("table_id", tableRow.id)
      .eq("status", "open")
      .maybeSingle();

    if (sessionLookupError) {
      return NextResponse.json(
        { error: "Could not load table session." },
        { status: 500 }
      );
    }

    if (!sessionRow) {
      const { data: inserted, error: insertError } = await admin
        .from("table_sessions")
        .insert({
          restaurant_id: tableRow.restaurant_id,
          table_id: tableRow.id,
          status: "open",
          is_approved: false,
          guest_user_ids: [caller.user.id],
        })
        .select(
          "id, restaurant_id, table_id, status, is_approved, guest_user_ids, payment_status, payment_method"
        )
        .single();

      if (insertError) {
        // Handle concurrent scan race hitting partial unique index (table_sessions_one_open_per_table).
        const retry = await admin
          .from("table_sessions")
          .select(
            "id, restaurant_id, table_id, status, is_approved, guest_user_ids, payment_status, payment_method"
          )
          .eq("table_id", tableRow.id)
          .eq("status", "open")
          .maybeSingle();
        sessionRow = retry.data;
        sessionLookupError = retry.error;
      } else {
        sessionRow = inserted;
      }
    }

    if (!sessionRow || sessionLookupError) {
      return NextResponse.json(
        { error: "Could not open table session. Please retry." },
        { status: 500 }
      );
    }

    // Attach this guest's auth.uid() to the open session if not already present.
    const existingGuests: string[] = Array.isArray(sessionRow.guest_user_ids)
      ? sessionRow.guest_user_ids
      : [];

    if (!existingGuests.includes(caller.user.id)) {
      const updatedGuests = [...existingGuests, caller.user.id];
      const { error: updateError } = await admin
        .from("table_sessions")
        .update({ guest_user_ids: updatedGuests })
        .eq("id", sessionRow.id)
        .eq("status", "open");

      if (updateError) {
        return NextResponse.json(
          { error: "Could not join table session." },
          { status: 500 }
        );
      }
    }

    // Load current session orders + service requests strictly scoped to this session.
    const [ordersRes, requestsRes] = await Promise.all([
      admin
        .from("orders")
        .select(
          "id, order_number, status, is_first_order, total_paise, payment_status, created_at, accepted_at, preparing_at, ready_at, served_at, order_items(id, dish_id, dish_name_en, dish_name_mr, dish_name_hi, unit_price_paise, quantity, line_total_paise, note)"
        )
        .eq("table_session_id", sessionRow.id)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false }),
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
      serviceRequests: requestsRes.data ?? [],
    });
  } catch (err) {
    console.error("POST /api/sessions/join failed:", err);
    return NextResponse.json(
      { error: "Unexpected error joining table." },
      { status: 500 }
    );
  }
}
