import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { placeOrderSchema } from "@/lib/validation";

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
    const parsed = placeOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid order request. Please check your cart.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { sessionId, idempotencyKey, items } = parsed.data;
    const admin = createSupabaseAdminClient();

    // Note: Any prices or totals sent by the phone are stripped by Zod AND ignored by place_order RPC.
    const { data, error } = await admin.rpc("place_order", {
      p_session_id: sessionId,
      p_guest_user_id: caller.user.id,
      p_idempotency_key: idempotencyKey,
      p_items: items.map((item) => ({
        dish_id: item.dish_id,
        quantity: item.quantity,
        note: item.note.trim(),
      })),
    });

    if (error) {
      const msg = error.message || "";
      if (msg.startsWith("SOLD_OUT:")) {
        const names = msg
          .slice("SOLD_OUT:".length)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        return NextResponse.json(
          {
            code: "SOLD_OUT",
            soldOutDishes: names,
            error: `Sorry, sold out right now: ${names.join(", ")}`,
          },
          { status: 409 }
        );
      }
      if (msg.includes("SESSION_CLOSED")) {
        return NextResponse.json(
          {
            code: "SESSION_CLOSED",
            error: "This table session was closed. Please refresh to start a new order.",
          },
          { status: 409 }
        );
      }
      if (msg.includes("FORBIDDEN_SESSION") || msg.includes("UNAUTHORIZED")) {
        return NextResponse.json(
          { error: "You do not have access to this table session." },
          { status: 403 }
        );
      }
      if (msg.includes("SESSION_NOT_FOUND") || msg.includes("INVALID_DISH")) {
        return NextResponse.json(
          { error: "One or more items could not be found." },
          { status: 404 }
        );
      }
      if (
        msg.includes("EMPTY_CART") ||
        msg.includes("INVALID_QUANTITY") ||
        msg.includes("TOO_MANY_ITEMS")
      ) {
        return NextResponse.json(
          { error: "Please check item quantities in your cart." },
          { status: 400 }
        );
      }

      console.error("place_order RPC error:", error);
      return NextResponse.json(
        { error: "Could not place your order. Please retry." },
        { status: 500 }
      );
    }

    return NextResponse.json(data, { status: data?.duplicate ? 200 : 201 });
  } catch (err) {
    console.error("POST /api/orders failed:", err);
    return NextResponse.json(
      { error: "Unexpected error placing order." },
      { status: 500 }
    );
  }
}
