import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getIstDayBoundsUtc } from "@/lib/time";

export const dynamic = "force-dynamic";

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
    const { data: staffRow, error: staffErr } = await admin
      .from("staff")
      .select("id, restaurant_id, role, display_name")
      .eq("user_id", caller.user.id)
      .limit(1)
      .maybeSingle();

    if (staffErr || !staffRow) {
      return NextResponse.json(
        { error: "Staff access required." },
        { status: 403 }
      );
    }

    const { startIso } = getIstDayBoundsUtc();

    const [activeRes, servedRes, requestsRes, openSessionsRes] = await Promise.all([
      admin
        .from("orders")
        .select(
          "id, table_session_id, table_id, order_number, status, is_first_order, total_paise, payment_status, created_at, accepted_at, preparing_at, ready_at, served_at, dining_tables(table_number, label), order_items(id, dish_id, dish_name_en, dish_name_mr, dish_name_hi, unit_price_paise, quantity, line_total_paise, note)"
        )
        .eq("restaurant_id", staffRow.restaurant_id)
        .in("status", ["awaiting_approval", "accepted", "preparing", "ready"])
        .order("created_at", { ascending: true }),
      admin
        .from("orders")
        .select(
          "id, table_session_id, table_id, order_number, status, is_first_order, total_paise, payment_status, created_at, accepted_at, preparing_at, ready_at, served_at, dining_tables(table_number, label), order_items(id, dish_id, dish_name_en, dish_name_mr, dish_name_hi, unit_price_paise, quantity, line_total_paise, note)"
        )
        .eq("restaurant_id", staffRow.restaurant_id)
        .eq("status", "served")
        .gte("created_at", startIso)
        .order("served_at", { ascending: false })
        .limit(30),
      admin
        .from("service_requests")
        .select(
          "id, table_session_id, table_id, request_type, note, status, created_at, dining_tables(table_number, label)"
        )
        .eq("restaurant_id", staffRow.restaurant_id)
        .eq("status", "open")
        .order("created_at", { ascending: true }),
      admin
        .from("table_sessions")
        .select(
          "id, table_id, is_approved, payment_status, created_at, dining_tables(table_number, label), orders(id, total_paise, status, payment_status)"
        )
        .eq("restaurant_id", staffRow.restaurant_id)
        .eq("status", "open")
        .order("created_at", { ascending: true }),
    ]);

    if (activeRes.error) {
      return NextResponse.json(
        { error: "Could not load kitchen orders." },
        { status: 500 }
      );
    }

    const mapOrder = (row: Record<string, unknown>) => {
      const tableData = Array.isArray(row.dining_tables)
        ? row.dining_tables[0]
        : row.dining_tables;
      const t = tableData as { table_number?: number; label?: string } | null;
      return {
        id: row.id,
        table_session_id: row.table_session_id,
        table_id: row.table_id,
        table_number: t?.table_number ?? 0,
        table_label: t?.label ?? "Table",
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
        items: (row.order_items as unknown[]) ?? [],
      };
    };

    const serviceRequests = (requestsRes.data ?? []).map((r) => {
      const tableData = Array.isArray(r.dining_tables)
        ? r.dining_tables[0]
        : r.dining_tables;
      const t = tableData as { table_number?: number; label?: string } | null;
      return {
        id: r.id,
        table_session_id: r.table_session_id,
        table_id: r.table_id,
        table_number: t?.table_number ?? 0,
        table_label: t?.label ?? "Table",
        request_type: r.request_type,
        note: r.note,
        status: r.status,
        created_at: r.created_at,
      };
    });

    const billHintBySession = new Map<string, string>();
    for (const req of serviceRequests) {
      if (req.request_type === "bill" && req.note) {
        billHintBySession.set(req.table_session_id, req.note);
      }
    }

    const openTables = (openSessionsRes.data ?? [])
      .map((s) => {
        const tableData = Array.isArray(s.dining_tables)
          ? s.dining_tables[0]
          : s.dining_tables;
        const t = tableData as { table_number?: number; label?: string } | null;
        const sessOrders = (
          (s.orders as { id: string; total_paise: number; status: string; payment_status: string }[]) ??
          []
        ).filter((o) => o.status !== "cancelled");

        const totalPaise = sessOrders.reduce((sum, o) => sum + o.total_paise, 0);
        const unservedCount = sessOrders.filter((o) => o.status !== "served").length;

        return {
          session_id: s.id,
          table_id: s.table_id,
          table_number: t?.table_number ?? 0,
          table_label: t?.label ?? "Table",
          is_approved: s.is_approved,
          order_count: sessOrders.length,
          unserved_count: unservedCount,
          total_paise: totalPaise,
          payment_status: s.payment_status,
          requested_payment_note: billHintBySession.get(s.id) ?? null,
          created_at: s.created_at,
        };
      })
      .filter((t) => t.order_count > 0 || t.requested_payment_note !== null)
      .sort((a, b) => a.table_number - b.table_number);

    return NextResponse.json({
      restaurant_id: staffRow.restaurant_id,
      orders: (activeRes.data ?? []).map((r) =>
        mapOrder(r as unknown as Record<string, unknown>)
      ),
      servedToday: (servedRes.data ?? []).map((r) =>
        mapOrder(r as unknown as Record<string, unknown>)
      ),
      serviceRequests,
      openTables,
    });
  } catch (err) {
    console.error("GET /api/staff/kitchen failed:", err);
    return NextResponse.json(
      { error: "Unexpected error loading kitchen board." },
      { status: 500 }
    );
  }
}
