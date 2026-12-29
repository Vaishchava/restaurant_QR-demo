import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getIstDayBoundsUtc, isOrderApprovalOverdue } from "../src/lib/time";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = rawLine.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq <= 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  loadEnvLocal();

  const baseUrl = (process.env.TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const ownerPw = process.env.DEMO_OWNER_PASSWORD!;
  const kitchenPw = process.env.DEMO_KITCHEN_PASSWORD!;
  const bistroPw = process.env.DEMO_TEST_BISTRO_PASSWORD || ownerPw;

  assert(supabaseUrl && anonKey && serviceKey, "Missing Supabase env vars in .env.local");
  assert(ownerPw && kitchenPw, "Missing demo passwords in .env.local");

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const makeClient = () =>
    createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

  // Lookup restaurants, tables, and dishes
  const { data: r1 } = await admin.from("restaurants").select("id").eq("slug", "sahyadri-spice-kitchen").single();
  const { data: r2 } = await admin.from("restaurants").select("id").eq("slug", "thane-test-bistro").single();
  assert(r1 && r2, "Both Sahyadri Spice Kitchen and Thane Test Bistro must be seeded (run npm run seed).");

  const { data: r1Tables } = await admin
    .from("dining_tables")
    .select("id, table_number, qr_token")
    .eq("restaurant_id", r1!.id)
    .order("table_number", { ascending: true });
  const { data: r2Tables } = await admin
    .from("dining_tables")
    .select("id, table_number, qr_token")
    .eq("restaurant_id", r2!.id)
    .order("table_number", { ascending: true });
  assert(r1Tables && r1Tables.length >= 6, "Need 6 Sahyadri tables");
  assert(r2Tables && r2Tables.length >= 1, "Need at least 1 Thane Test Bistro table");

  const { data: r1Dishes } = await admin
    .from("dishes")
    .select("id, slug, price_paise")
    .eq("restaurant_id", r1!.id);
  const { data: r2Dishes } = await admin
    .from("dishes")
    .select("id, slug, price_paise")
    .eq("restaurant_id", r2!.id);

  const solkadhi = r1Dishes!.find((d) => d.slug === "solkadhi")!;
  const kandaBhaji = r1Dishes!.find((d) => d.slug === "kanda-bhaji")!;
  const testMisal = r2Dishes![0]!;
  assert(solkadhi && kandaBhaji && testMisal, "Sample dishes missing");

  // Sign in test users
  const guestA = makeClient();
  const guestB = makeClient();
  const guestR2 = makeClient();
  const r1Owner = makeClient();
  const r1Kitchen = makeClient();
  const r2Owner = makeClient();

  const gAJwt = (await guestA.auth.signInAnonymously()).data.session!.access_token;
  const gBJwt = (await guestB.auth.signInAnonymously()).data.session!.access_token;
  const gR2Jwt = (await guestR2.auth.signInAnonymously()).data.session!.access_token;
  const o1Jwt = (await r1Owner.auth.signInWithPassword({ email: "owner@sahyadri.demo", password: ownerPw })).data.session!.access_token;
  const k1Jwt = (await r1Kitchen.auth.signInWithPassword({ email: "kitchen@sahyadri.demo", password: kitchenPw })).data.session!.access_token;
  await r2Owner.auth.signInWithPassword({ email: "owner@thane-test.demo", password: bistroPw });

  r1Kitchen.realtime.setAuth(k1Jwt);

  const cleanupSessionIds: string[] = [];
  const t3 = r1Tables!.find((t) => t.table_number === 3)!;
  const t4 = r1Tables!.find((t) => t.table_number === 4)!;
  const t6 = r1Tables!.find((t) => t.table_number === 6)!;
  const r2t1 = r2Tables![0]!;

  try {
    // -----------------------------------------------------------------------
    // AT-1: Full visit flow (scan -> order -> approve -> cook -> serve -> bill -> paid -> fresh session)
    // -----------------------------------------------------------------------
    const jA = await (await fetch(`${baseUrl}/api/sessions/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gAJwt}` },
      body: JSON.stringify({ tableToken: t3.qr_token }),
    })).json();
    const sA = jA.session.session_id as string;
    cleanupSessionIds.push(sA);

    const visitOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gAJwt}` },
      body: JSON.stringify({
        sessionId: sA,
        idempotencyKey: crypto.randomUUID(),
        // AT-5: Attempt price tampering
        total_paise: 1,
        items: [{ dish_id: kandaBhaji.id, quantity: 2, note: "Extra chutney", price_paise: 1 }],
      }),
    });
    const visitOrder = await visitOrderRes.json();
    assert(visitOrderRes.status === 201, `AT-1 order failed: ${visitOrderRes.status}`);
    assert(visitOrder.status === "awaiting_approval", "AT-1 first order must await approval");
    assert(visitOrder.total_paise === kandaBhaji.price_paise * 2, "AT-5 price tamper was not ignored");

    for (const nextStatus of ["accepted", "preparing", "ready", "served"] as const) {
      const r = await fetch(`${baseUrl}/api/staff/orders/${visitOrder.order_id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${k1Jwt}` },
        body: JSON.stringify({ status: nextStatus }),
      });
      assert(r.status === 200, `AT-1 transition to ${nextStatus} failed`);
    }

    const reqRes = await fetch(`${baseUrl}/api/service-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gAJwt}` },
      body: JSON.stringify({ sessionId: sA, requestType: "bill", note: "Demo UPI" }),
    });
    assert(reqRes.status === 201, "AT-1 bill request failed");

    const payRes = await fetch(`${baseUrl}/api/staff/sessions/${sA}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${k1Jwt}` },
      body: JSON.stringify({ paymentMethod: "upi" }),
    });
    assert(payRes.status === 200, "AT-1 payment confirmation failed");

    // Next scan gets a brand-new session
    const gAfter = (await makeClient().auth.signInAnonymously()).data.session!.access_token;
    const jNext = await (await fetch(`${baseUrl}/api/sessions/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gAfter}` },
      body: JSON.stringify({ tableToken: t3.qr_token }),
    })).json();
    const sNext = jNext.session.session_id as string;
    cleanupSessionIds.push(sNext);
    assert(sNext !== sA && jNext.session.is_approved === false && jNext.orders.length === 0, "AT-1 next scan must create fresh empty session");
    console.log("PASS [AT-1 & AT-5]: Full visit flow + price tampering ignored + fresh next session");

    // -----------------------------------------------------------------------
    // AT-2: 20 test orders with double-tap idempotency retries (0 lost, 0 duplicated)
    // -----------------------------------------------------------------------
    const jBulk = await (await fetch(`${baseUrl}/api/sessions/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gBJwt}` },
      body: JSON.stringify({ tableToken: t4.qr_token }),
    })).json();
    const sB = jBulk.session.session_id as string;
    cleanupSessionIds.push(sB);

    const keys = Array.from({ length: 20 }, () => crypto.randomUUID());
    const placedIds = new Set<string>();

    // Place 20 orders in 4 parallel batches of 5, AND immediately double-tap every 4th order with identical key
    for (let i = 0; i < 20; i += 5) {
      const batch = keys.slice(i, i + 5);
      const responses = await Promise.all(
        batch.map(async (key, offset) => {
          const idx = i + offset;
          const r = await fetch(`${baseUrl}/api/orders`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${gBJwt}` },
            body: JSON.stringify({
              sessionId: sB,
              idempotencyKey: key,
              items: [{ dish_id: solkadhi.id, quantity: 1, note: `Load #${idx + 1}` }],
            }),
          });
          const j = await r.json();
          assert(r.status === 201 || r.status === 200, `AT-2 order #${idx + 1} failed: ${r.status}`);

          if (idx % 4 === 0) {
            const dup = await fetch(`${baseUrl}/api/orders`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${gBJwt}` },
              body: JSON.stringify({
                sessionId: sB,
                idempotencyKey: key,
                items: [{ dish_id: solkadhi.id, quantity: 1, note: `Load #${idx + 1}` }],
              }),
            });
            const dj = await dup.json();
            assert(dup.status === 200 && dj.duplicate === true && dj.order_id === j.order_id, "AT-2 duplicate retry created second order!");
          }
          return j.order_id as string;
        })
      );
      for (const id of responses) placedIds.add(id);
    }

    const { count: persistedCount } = await admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("table_session_id", sB);
    assert(persistedCount === 20 && placedIds.size === 20, `AT-2 expected 20 orders, found ${persistedCount} (${placedIds.size} unique)`);
    console.log("PASS [AT-2]: 20 concurrent orders + 5 double-tap retries -> exactly 20 persisted (0 lost, 0 duplicated)");

    // -----------------------------------------------------------------------
    // AT-3: Real-time delivery latency to kitchen staff WebSocket
    // -----------------------------------------------------------------------
    const jRt = await (await fetch(`${baseUrl}/api/sessions/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gAJwt}` },
      body: JSON.stringify({ tableToken: t6.qr_token }),
    })).json();
    const sRt = jRt.session.session_id as string;
    cleanupSessionIds.push(sRt);

    let rtLatencyMs = -1;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("AT-3 Realtime timeout (>10s)")), 10000);
      let sentAt = 0;
      const ch = r1Kitchen
        .channel("at3-verify")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "orders", filter: `restaurant_id=eq.${r1!.id}` },
          (payload) => {
            if ((payload.new as { table_session_id?: string }).table_session_id === sRt) {
              rtLatencyMs = Date.now() - sentAt;
              clearTimeout(timer);
              void r1Kitchen.removeChannel(ch);
              resolve();
            }
          }
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            sentAt = Date.now();
            void fetch(`${baseUrl}/api/orders`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${gAJwt}` },
              body: JSON.stringify({
                sessionId: sRt,
                idempotencyKey: crypto.randomUUID(),
                items: [{ dish_id: solkadhi.id, quantity: 1 }],
              }),
            }).catch(reject);
          }
        });
    });
    assert(rtLatencyMs >= 0 && rtLatencyMs < 5000, `AT-3 latency too high: ${rtLatencyMs}ms`);
    console.log(`PASS [AT-3]: Kitchen Realtime delivered live order in ${rtLatencyMs} ms without refresh`);

    // -----------------------------------------------------------------------
    // AT-4: Sold-out dish rejected even from already-open menu payload
    // -----------------------------------------------------------------------
    const offRes = await fetch(`${baseUrl}/api/owner/dishes/${solkadhi.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${o1Jwt}` },
      body: JSON.stringify({ is_available: false }),
    });
    assert(offRes.status === 200, "AT-4 owner sold-out toggle failed");

    const staleRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gBJwt}` },
      body: JSON.stringify({
        sessionId: sB,
        idempotencyKey: crypto.randomUUID(),
        items: [{ dish_id: solkadhi.id, quantity: 1 }],
      }),
    });
    const staleJson = await staleRes.json();
    assert(staleRes.status === 409 && staleJson.code === "SOLD_OUT", `AT-4 expected 409 SOLD_OUT, got ${staleRes.status}`);

    await fetch(`${baseUrl}/api/owner/dishes/${solkadhi.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${o1Jwt}` },
      body: JSON.stringify({ is_available: true }),
    });
    console.log("PASS [AT-4]: Sold-out dish rejected atomically (HTTP 409 SOLD_OUT) and restored");

    // -----------------------------------------------------------------------
    // AT-6: Guest cross-table RLS isolation (direct Supabase PostgREST queries!)
    // -----------------------------------------------------------------------
    // Guest A owns sA & sRt; Guest B owns sB (20 orders). Guest A must see ZERO of Guest B's rows.
    const { data: gASeesSB } = await guestA.from("table_sessions").select("id").eq("id", sB);
    const { data: gASeesOrdersB } = await guestA.from("orders").select("id").eq("table_session_id", sB);
    const { data: gASeesItemsB } = await guestA.from("order_items").select("id").eq("restaurant_id", r1!.id);
    const { data: gASeesTables } = await guestA.from("dining_tables").select("id");
    const { data: gASeesStaff } = await guestA.from("staff").select("id");

    // Verify Guest A sees NO order_items belonging to sB orders
    const { data: sBOrderIds } = await admin.from("orders").select("id").eq("table_session_id", sB);
    const sBIdSet = new Set((sBOrderIds ?? []).map((o) => o.id));
    const { data: gAItemsDetail } = await guestA.from("order_items").select("order_id");
    const leakedItems = (gAItemsDetail ?? []).filter((i) => sBIdSet.has(i.order_id));

    assert((gASeesSB ?? []).length === 0, "AT-6 Guest A saw Guest B table_session!");
    assert((gASeesOrdersB ?? []).length === 0, "AT-6 Guest A saw Guest B orders!");
    assert(leakedItems.length === 0, "AT-6 Guest A saw Guest B order_items!");
    assert((gASeesTables ?? []).length === 0, "AT-6 Anonymous guest enumerated dining_tables!");
    assert((gASeesStaff ?? []).length === 0, "AT-6 Anonymous guest read staff table!");
    assert((gASeesItemsB ?? []).length <= 2, "AT-6 Guest A saw unexpected order_items count");
    console.log("PASS [AT-6]: Direct RLS blocks Guest A from Guest B's session/orders/items, dining_tables & staff");

    // -----------------------------------------------------------------------
    // AT-7: Cross-restaurant RLS isolation across ALL 9 tables!
    // -----------------------------------------------------------------------
    // Create live sample records in Restaurant 2 (Thane Test Bistro)
    const jR2 = await (await fetch(`${baseUrl}/api/sessions/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gR2Jwt}` },
      body: JSON.stringify({ tableToken: r2t1.qr_token }),
    })).json();
    const sR2 = jR2.session.session_id as string;
    cleanupSessionIds.push(sR2);

    await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gR2Jwt}` },
      body: JSON.stringify({
        sessionId: sR2,
        idempotencyKey: crypto.randomUUID(),
        items: [{ dish_id: testMisal.id, quantity: 1 }],
      }),
    });
    await fetch(`${baseUrl}/api/service-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${gR2Jwt}` },
      body: JSON.stringify({ sessionId: sR2, requestType: "waiter" }),
    });

    const tablesToCheck: { name: string; col: string }[] = [
      { name: "restaurants", col: "id" },
      { name: "staff", col: "restaurant_id" },
      { name: "dining_tables", col: "restaurant_id" },
      { name: "table_sessions", col: "restaurant_id" },
      { name: "categories", col: "restaurant_id" },
      { name: "dishes", col: "restaurant_id" },
      { name: "orders", col: "restaurant_id" },
      { name: "order_items", col: "restaurant_id" },
      { name: "service_requests", col: "restaurant_id" },
    ];

    for (const tbl of tablesToCheck) {
      const { data: r1ReadingR2 } = await r1Owner.from(tbl.name).select("*").eq(tbl.col, r2!.id);
      assert((r1ReadingR2 ?? []).length === 0, `AT-7 R1 owner read R2 rows in ${tbl.name}!`);

      const { data: r2ReadingR1 } = await r2Owner.from(tbl.name).select("*").eq(tbl.col, r1!.id);
      assert((r2ReadingR1 ?? []).length === 0, `AT-7 R2 owner read R1 rows in ${tbl.name}!`);
    }

    // Attempt direct RLS UPDATE across restaurants
    const { data: crossUpdateDish } = await r1Owner
      .from("dishes")
      .update({ price_paise: 100 })
      .eq("id", testMisal.id)
      .select("id");
    assert((crossUpdateDish ?? []).length === 0, "AT-7 R1 owner mutated R2 dish via RLS!");

    // Kitchen staff cannot update dishes even in their own restaurant
    const { data: kitchenUpdateDish } = await r1Kitchen
      .from("dishes")
      .update({ price_paise: 100 })
      .eq("id", solkadhi.id)
      .select("id");
    assert((kitchenUpdateDish ?? []).length === 0, "AT-7 Kitchen staff mutated own restaurant dish via RLS!");

    console.log("PASS [AT-7]: Cross-restaurant RLS isolation verified across ALL 9 tables (both directions + updates)");

    // -----------------------------------------------------------------------
    // AT-8: Secret hygiene (.next/static scan & .env.local gitignore check)
    // -----------------------------------------------------------------------
    const staticFiles = walkFiles(path.resolve(process.cwd(), ".next", "static"));
    assert(staticFiles.length > 0, "AT-8 .next/static missing — run npm run build first");
    const serviceKeySnippet = serviceKey.slice(-16);
    for (const file of staticFiles) {
      const content = fs.readFileSync(file, "utf8");
      assert(!content.includes("SUPABASE_SERVICE_ROLE_KEY"), `AT-8 env name leaked in ${file}`);
      assert(!content.includes(serviceKeySnippet), `AT-8 secret key value leaked in ${file}`);
    }
    const gitignore = fs.readFileSync(path.resolve(process.cwd(), ".gitignore"), "utf8");
    assert(gitignore.includes(".env.local"), "AT-8 .env.local missing from .gitignore");
    console.log(`PASS [AT-8]: Scanned ${staticFiles.length} client bundle files (0 leaks) & verified .gitignore`);

    // -----------------------------------------------------------------------
    // AT-10 & AT-11: Overdue 3-min threshold & IST midnight boundary unit checks
    // -----------------------------------------------------------------------
    const now = Date.parse("2026-12-29T18:35:00.000Z"); // 2026-12-30 00:05 IST
    assert(isOrderApprovalOverdue(new Date(now - 179_000).toISOString(), "awaiting_approval", now) === false, "AT-10 2m59s should not be overdue");
    assert(isOrderApprovalOverdue(new Date(now - 181_000).toISOString(), "awaiting_approval", now) === true, "AT-10 3m01s must be overdue");
    assert(isOrderApprovalOverdue(new Date(now - 300_000).toISOString(), "accepted", now) === false, "AT-10 accepted order cannot be overdue");

    const istBeforeMidnight = getIstDayBoundsUtc(new Date("2026-12-29T18:25:00.000Z")); // 23:55 IST Dec 29
    const istAfterMidnight = getIstDayBoundsUtc(new Date("2026-12-29T18:35:00.000Z")); // 00:05 IST Dec 30
    assert(istBeforeMidnight.dateLabel === "2026-12-29", `AT-11 expected 2026-12-29, got ${istBeforeMidnight.dateLabel}`);
    assert(istAfterMidnight.dateLabel === "2026-12-30", `AT-11 expected 2026-12-30, got ${istAfterMidnight.dateLabel}`);
    console.log("PASS [AT-10 & AT-11]: 3-min overdue rule & IST midnight boundary verified");

    console.log("\n=== ALL ACCEPTANCE & SECURITY TESTS PASSED! ===");
  } finally {
    // Clean up temporary test sessions (cascades orders, order_items, service_requests)
    for (const sid of cleanupSessionIds) {
      await admin.from("table_sessions").delete().eq("id", sid);
    }
    await admin.from("dishes").update({ is_available: true }).eq("id", solkadhi.id);
    console.log(`Cleanup complete (${cleanupSessionIds.length} test sessions removed).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
