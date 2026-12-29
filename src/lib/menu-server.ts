import "server-only";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import type {
  GuestMenuData,
  MenuCategory,
  MenuDish,
  RestaurantInfo,
  TableInfo,
} from "@/types/database";

export type LoadMenuResult =
  | { status: "ok"; data: GuestMenuData }
  | { status: "not_found" }
  | { status: "unconfigured" };

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,80}$/;

/**
 * Loads the menu for a single dining table identified strictly by its random secret qr_token.
 * Runs server-only so guests never query or enumerate dining_tables directly.
 */
export async function loadGuestMenuByToken(
  tableToken: string
): Promise<LoadMenuResult> {
  if (!isSupabaseAdminConfigured()) {
    return { status: "unconfigured" };
  }

  if (!TOKEN_PATTERN.test(tableToken)) {
    return { status: "not_found" };
  }

  const admin = createSupabaseAdminClient();

  const { data: tableRow, error: tableError } = await admin
    .from("dining_tables")
    .select("id, restaurant_id, table_number, label, is_active")
    .eq("qr_token", tableToken)
    .eq("is_active", true)
    .maybeSingle();

  if (tableError || !tableRow) {
    return { status: "not_found" };
  }

  const [restaurantRes, categoriesRes, dishesRes] = await Promise.all([
    admin
      .from("restaurants")
      .select("id, slug, name, name_mr, name_hi, city, demo_upi_id")
      .eq("id", tableRow.restaurant_id)
      .single(),
    admin
      .from("categories")
      .select("id, slug, name_en, name_mr, name_hi, sort_order")
      .eq("restaurant_id", tableRow.restaurant_id)
      .order("sort_order", { ascending: true }),
    admin
      .from("dishes")
      .select(
        "id, category_id, slug, name_en, name_mr, name_hi, description_en, description_mr, description_hi, price_paise, is_veg, serving_vessel, portion_size, serves_label, image_url, is_sample_photo, is_available, sort_order"
      )
      .eq("restaurant_id", tableRow.restaurant_id)
      .order("sort_order", { ascending: true }),
  ]);

  if (restaurantRes.error || !restaurantRes.data) {
    return { status: "not_found" };
  }

  const table: TableInfo = {
    id: tableRow.id,
    table_number: tableRow.table_number,
    label: tableRow.label,
  };

  return {
    status: "ok",
    data: {
      restaurant: restaurantRes.data as RestaurantInfo,
      table,
      categories: (categoriesRes.data ?? []) as MenuCategory[],
      dishes: (dishesRes.data ?? []) as MenuDish[],
    },
  };
}
