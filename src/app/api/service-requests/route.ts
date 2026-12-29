import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createServiceRequestSchema } from "@/lib/validation";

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
    const parsed = createServiceRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid service request." },
        { status: 400 }
      );
    }

    const { sessionId, requestType, note } = parsed.data;
    const cleanNote = note.trim();
    const admin = createSupabaseAdminClient();

    const { data: sessionRow, error: sessErr } = await admin
      .from("table_sessions")
      .select("id, restaurant_id, table_id, status, guest_user_ids")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr || !sessionRow) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    if (sessionRow.status !== "open") {
      return NextResponse.json(
        { error: "This table session is closed." },
        { status: 409 }
      );
    }

    const guestIds: string[] = Array.isArray(sessionRow.guest_user_ids)
      ? sessionRow.guest_user_ids
      : [];
    if (!guestIds.includes(caller.user.id)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    // Dedupe identical open requests so double-taps never spam the kitchen screen.
    const { data: existing } = await admin
      .from("service_requests")
      .select("id, request_type, note, status, created_at, resolved_at")
      .eq("table_session_id", sessionId)
      .eq("request_type", requestType)
      .eq("status", "open")
      .maybeSingle();

    if (existing) {
      // Update note if guest switched bill payment preference (e.g. Cash -> Demo UPI)
      if (cleanNote && cleanNote !== existing.note) {
        const { data: updated } = await admin
          .from("service_requests")
          .update({ note: cleanNote })
          .eq("id", existing.id)
          .select("id, request_type, note, status, created_at, resolved_at")
          .single();
        return NextResponse.json({ request: updated ?? existing, duplicate: true });
      }
      return NextResponse.json({ request: existing, duplicate: true });
    }

    const { data: created, error: insertErr } = await admin
      .from("service_requests")
      .insert({
        restaurant_id: sessionRow.restaurant_id,
        table_session_id: sessionRow.id,
        table_id: sessionRow.table_id,
        request_type: requestType,
        note: cleanNote,
        status: "open",
      })
      .select("id, request_type, note, status, created_at, resolved_at")
      .single();

    if (insertErr || !created) {
      return NextResponse.json(
        { error: "Could not send request. Please retry." },
        { status: 500 }
      );
    }

    return NextResponse.json({ request: created, duplicate: false }, { status: 201 });
  } catch (err) {
    console.error("POST /api/service-requests failed:", err);
    return NextResponse.json(
      { error: "Unexpected error sending request." },
      { status: 500 }
    );
  }
}
