import { NextResponse } from "next/server";
import { requireStaffMembership } from "@/lib/auth-server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uuidParamSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  try {
    const { requestId } = await context.params;
    const parsedId = uuidParamSchema.safeParse(requestId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid request id" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: reqRow, error: reqErr } = await admin
      .from("service_requests")
      .select("id, restaurant_id, status")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (reqErr || !reqRow) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    const auth = await requireStaffMembership(request, reqRow.restaurant_id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (reqRow.status === "done") {
      return NextResponse.json({ ok: true, id: reqRow.id, status: "done", unchanged: true });
    }

    const nowIso = new Date().toISOString();
    const { error: updateErr } = await admin
      .from("service_requests")
      .update({
        status: "done",
        resolved_by: auth.user.id,
        resolved_at: nowIso,
      })
      .eq("id", reqRow.id)
      .eq("restaurant_id", reqRow.restaurant_id);

    if (updateErr) {
      return NextResponse.json({ error: "Could not mark request done." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: reqRow.id, status: "done", resolved_at: nowIso });
  } catch (err) {
    console.error("POST /api/staff/service-requests/[requestId]/done failed:", err);
    return NextResponse.json(
      { error: "Unexpected error updating request." },
      { status: 500 }
    );
  }
}
