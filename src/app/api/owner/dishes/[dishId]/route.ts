import { NextResponse } from "next/server";
import { requireStaffMembership } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { updateDishSchema, uuidParamSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ dishId: string }> }
) {
  try {
    const { dishId } = await context.params;
    const parsedId = uuidParamSchema.safeParse(dishId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid dish id" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateDishSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid dish update payload." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: dishRow, error: dishErr } = await admin
      .from("dishes")
      .select("id, restaurant_id")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (dishErr || !dishRow) {
      return NextResponse.json({ error: "Dish not found" }, { status: 404 });
    }

    const auth = await requireStaffMembership(request, dishRow.restaurant_id, "owner");
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data: updated, error: updateErr } = await admin
      .from("dishes")
      .update(parsed.data)
      .eq("id", dishRow.id)
      .eq("restaurant_id", dishRow.restaurant_id)
      .select(
        "id, name_en, name_mr, name_hi, price_paise, is_available, updated_at"
      )
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: "Could not update dish." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, dish: updated });
  } catch (err) {
    console.error("PATCH /api/owner/dishes/[dishId] failed:", err);
    return NextResponse.json(
      { error: "Unexpected error updating dish." },
      { status: 500 }
    );
  }
}
