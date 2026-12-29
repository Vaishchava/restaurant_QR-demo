import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resetDemoSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

// Canonical demo prices & names restored when owner runs Reset Demo Data.
const DEMO_DISH_DEFAULTS: Record<
  string,
  { name_en: string; name_mr: string; name_hi: string; price_paise: number }
> = {
  "paneer-tikka": {
    name_en: "Paneer Tikka",
    name_mr: "पनीर टिक्का",
    name_hi: "पनीर टिक्का",
    price_paise: 26000,
  },
  "chicken-malai-kebab": {
    name_en: "Chicken Malai Kebab",
    name_mr: "चिकन मलाई कबाब",
    name_hi: "चिकन मलाई कबाब",
    price_paise: 32000,
  },
  "kanda-bhaji": {
    name_en: "Crispy Kanda Bhaji",
    name_mr: "कुरकुरीत कांदा भजी",
    name_hi: "कुरकुरी कांदा भजिया",
    price_paise: 14000,
  },
  "dal-tadka": {
    name_en: "Dal Tadka",
    name_mr: "डाळ तडका",
    name_hi: "दाल तड़का",
    price_paise: 21000,
  },
  "paneer-butter-masala": {
    name_en: "Paneer Butter Masala",
    name_mr: "पनीर बटर मसाला",
    name_hi: "पनीर बटर मसाला",
    price_paise: 29000,
  },
  "chicken-kolhapuri": {
    name_en: "Chicken Kolhapuri",
    name_mr: "चिकन कोल्हापुरी",
    name_hi: "चिकन कोल्हापुरी",
    price_paise: 34000,
  },
  "butter-garlic-naan": {
    name_en: "Butter Garlic Naan",
    name_mr: "बटर गार्लिक नान",
    name_hi: "बटर गार्लिक नान",
    price_paise: 9000,
  },
  "veg-dum-biryani": {
    name_en: "Veg Dum Biryani",
    name_mr: "व्हेज दम बिर्याणी",
    name_hi: "वेज दम बिरयानी",
    price_paise: 27000,
  },
  solkadhi: {
    name_en: "Solkadhi",
    name_mr: "सोलकढी",
    name_hi: "सोलकढ़ी",
    price_paise: 8000,
  },
  "gulab-jamun": {
    name_en: "Warm Gulab Jamun",
    name_mr: "गरम गुलाबजामुन",
    name_hi: "गरम गुलाब जामुन",
    price_paise: 11000,
  },
};

/**
 * Owner-only reset for the owner's own restaurant demo data.
 * Never touches other restaurants, staff logins, or table QR tokens.
 */
export async function POST(request: Request) {
  try {
    const caller = await getVerifiedUser(request);
    if (!caller) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }
    if (caller.user.is_anonymous) {
      return NextResponse.json({ error: "Owner access required" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = resetDemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please type "RESET" to confirm.' },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: staffRow } = await admin
      .from("staff")
      .select("restaurant_id, role")
      .eq("user_id", caller.user.id)
      .limit(1)
      .maybeSingle();

    if (!staffRow || staffRow.role !== "owner") {
      return NextResponse.json(
        { error: "Only the restaurant owner can reset demo data." },
        { status: 403 }
      );
    }

    const restaurantId = staffRow.restaurant_id;

    // Delete transactional rows strictly scoped to THIS owner's restaurant_id.
    const { error: delItemsErr } = await admin
      .from("order_items")
      .delete()
      .eq("restaurant_id", restaurantId);
    if (delItemsErr) throw delItemsErr;

    const { error: delOrdersErr } = await admin
      .from("orders")
      .delete()
      .eq("restaurant_id", restaurantId);
    if (delOrdersErr) throw delOrdersErr;

    const { error: delReqErr } = await admin
      .from("service_requests")
      .delete()
      .eq("restaurant_id", restaurantId);
    if (delReqErr) throw delReqErr;

    const { error: delSessErr } = await admin
      .from("table_sessions")
      .delete()
      .eq("restaurant_id", restaurantId);
    if (delSessErr) throw delSessErr;

    // Restore availability on all dishes, plus default names/prices for canonical sample slugs.
    await admin
      .from("dishes")
      .update({ is_available: true })
      .eq("restaurant_id", restaurantId);

    for (const [slug, defaults] of Object.entries(DEMO_DISH_DEFAULTS)) {
      await admin
        .from("dishes")
        .update({ ...defaults, is_available: true })
        .eq("restaurant_id", restaurantId)
        .eq("slug", slug);
    }

    return NextResponse.json({ ok: true, restaurant_id: restaurantId });
  } catch (err) {
    console.error("POST /api/owner/reset-demo failed:", err);
    return NextResponse.json(
      { error: "Could not reset demo data. Please retry." },
      { status: 500 }
    );
  }
}
