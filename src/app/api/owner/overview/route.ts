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
      return NextResponse.json({ error: "Owner access required" }, { status: 403 });
    }

    const admin = createSupabaseAdminClient();
    const { data: staffRow, error: staffErr } = await admin
      .from("staff")
      .select(
        "id, restaurant_id, role, display_name, restaurants(id, slug, name, name_mr, name_hi, city, demo_upi_id)"
      )
      .eq("user_id", caller.user.id)
      .limit(1)
      .maybeSingle();

    if (staffErr || !staffRow) {
      return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    }
    if (staffRow.role !== "owner") {
      return NextResponse.json(
        { error: "Owner role required. Kitchen accounts cannot access /owner." },
        { status: 403 }
      );
    }

    const restaurant = Array.isArray(staffRow.restaurants)
      ? staffRow.restaurants[0]
      : staffRow.restaurants;

    const { dateLabel, startIso, endIso } = getIstDayBoundsUtc();

    const [ordersRes, dishesRes, tablesRes] = await Promise.all([
      admin
        .from("orders")
        .select(
          "id, total_paise, payment_status, status, created_at, order_items(dish_id, dish_name_en, quantity, line_total_paise)"
        )
        .eq("restaurant_id", staffRow.restaurant_id)
        .neq("status", "cancelled")
        .gte("created_at", startIso)
        .lt("created_at", endIso),
      admin
        .from("dishes")
        .select(
          "id, category_id, slug, name_en, name_mr, name_hi, price_paise, is_veg, is_available, image_url, sort_order, categories(name_en)"
        )
        .eq("restaurant_id", staffRow.restaurant_id)
        .order("sort_order", { ascending: true }),
      admin
        .from("dining_tables")
        .select("id, table_number, label, qr_token, is_active")
        .eq("restaurant_id", staffRow.restaurant_id)
        .eq("is_active", true)
        .order("table_number", { ascending: true }),
    ]);

    const todayOrders = ordersRes.data ?? [];
    const ordersToday = todayOrders.length;
    const salesPaiseToday = todayOrders.reduce((sum, o) => sum + o.total_paise, 0);
    const paidPaiseToday = todayOrders
      .filter((o) => o.payment_status === "paid")
      .reduce((sum, o) => sum + o.total_paise, 0);

    const dishAgg = new Map<
      string,
      { dish_id: string; name: string; qty: number; revenue_paise: number }
    >();

    for (const order of todayOrders) {
      const items =
        (order.order_items as {
          dish_id: string;
          dish_name_en: string;
          quantity: number;
          line_total_paise: number;
        }[]) ?? [];
      for (const item of items) {
        const prev = dishAgg.get(item.dish_id) ?? {
          dish_id: item.dish_id,
          name: item.dish_name_en,
          qty: 0,
          revenue_paise: 0,
        };
        prev.qty += item.quantity;
        prev.revenue_paise += item.line_total_paise;
        dishAgg.set(item.dish_id, prev);
      }
    }

    const topDishes = Array.from(dishAgg.values())
      .sort((a, b) => b.qty - a.qty || b.revenue_paise - a.revenue_paise)
      .slice(0, 6);

    const dishes = (dishesRes.data ?? []).map((d) => {
      const cat = Array.isArray(d.categories) ? d.categories[0] : d.categories;
      return {
        id: d.id,
        category_id: d.category_id,
        category_name: (cat as { name_en?: string } | null)?.name_en ?? "",
        slug: d.slug,
        name_en: d.name_en,
        name_mr: d.name_mr,
        name_hi: d.name_hi,
        price_paise: d.price_paise,
        is_veg: d.is_veg,
        is_available: d.is_available,
        image_url: d.image_url,
        sort_order: d.sort_order,
      };
    });

    return NextResponse.json({
      owner: {
        id: staffRow.id,
        display_name: staffRow.display_name,
        email: caller.user.email ?? "",
      },
      restaurant,
      stats: {
        ist_date: dateLabel,
        orders_today: ordersToday,
        sales_paise_today: salesPaiseToday,
        paid_paise_today: paidPaiseToday,
        top_dishes: topDishes,
      },
      dishes,
      tables: tablesRes.data ?? [],
    });
  } catch (err) {
    console.error("GET /api/owner/overview failed:", err);
    return NextResponse.json(
      { error: "Unexpected error loading owner dashboard." },
      { status: 500 }
    );
  }
}
