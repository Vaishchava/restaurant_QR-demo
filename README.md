# Smart QR Restaurant System (Demo)

A responsive web app demo built for restaurant owners in **Kalyan, Dombivli, and Thane (India)**.

In a **3-minute demo**, an owner scans a table QR code on their phone, places an order in English, Marathi, or Hindi, and watches it appear on the kitchen screen live without refreshing.

- **Stack**: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Realtime), Vercel
- **No native app required. No n8n.**

---

## Screens

| Route | Who uses it | Login needed? | What it does |
|---|---|---|---|
| `/` | Presenter | No | Demo home linking to Kitchen and Owner screens |
| `/t/[tableToken]` | Guest phone | No (silent anonymous sign-in) | Menu (EN/MR/HI), search, Veg/Non-Veg marks, dish photos (`Sample photo`), cart & notes, live order status, `Waiter`/`Water`/`Bill`/`Cleaning` buttons, Demo Bill (`Demo, not a tax invoice`) |
| `/kitchen` | Kitchen & waiters | Yes (`kitchen@sahyadri.demo` or owner) | Live incoming orders (no refresh), sound chime (`Turn on sound`), first-order waiter approval, big status buttons, 3-minute overdue alert, service requests, confirm payment & close table |
| `/owner` | Restaurant owner | Yes (`owner@sahyadri.demo`) | Live sold-out toggles, today's orders/sales/top dishes in **India time (IST)**, dish name & price editing, printable table QR sheets, **Reset demo data** (requires typing `RESET`) |

---

## Local Setup (Plain-English Guide)

### 1. Install packages
```bash
npm install
```

### 2. Supabase setup
1. Open [Supabase](https://supabase.com) and use your project (recommended region: **Mumbai `ap-south-1`**).
2. In **Authentication → Sign In / Providers**, turn **ON** **Allow anonymous sign-ins** and click **Save**.
3. Run the 3 SQL migration files in `supabase/migrations/` (in order) inside **SQL Editor**:
   - `0001_init.sql`
   - `0002_harden_place_order_and_fk_indexes.sql`
   - `0003_fix_approval_gate.sql`

### 3. Add your keys to `.env.local`
Copy `.env.local.example` to `.env.local` and fill in the values (`.env.local` is ignored by Git — never share your Secret / Service Role key):

- `NEXT_PUBLIC_SUPABASE_URL` — Project URL (**Project Settings → API Keys**)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Publishable key (safe for browser with RLS)
- `SUPABASE_SERVICE_ROLE_KEY` — Secret / `service_role` key (**server only**)
- `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` locally, or your live `https://your-app.vercel.app` URL after deploying
- `DEMO_OWNER_PASSWORD` — choose an owner password (8+ characters)
- `DEMO_KITCHEN_PASSWORD` — choose a kitchen password (8+ characters)

### 4. Seed the sample restaurant & print your table URLs
```bash
npm run seed
```
This creates **Sahyadri Spice Kitchen** (6 tables with random unguessable QR links, 4 categories, 10 Indian dishes, owner + kitchen logins) and **Thane Test Bistro** (used only for automated cross-restaurant security tests).

The terminal prints the private link for each table:
```
Table 1: http://localhost:3000/t/<random-token>
...
Table 6: http://localhost:3000/t/<random-token>
```

### 5. Start the app locally
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## Demo Logins

Passwords are stored only in your `.env.local` (never committed to Git):

- **Owner (`/owner` and `/kitchen`)**: `owner@sahyadri.demo` (password = `DEMO_OWNER_PASSWORD`)
- **Kitchen Staff (`/kitchen` only — blocked from `/owner`)**: `kitchen@sahyadri.demo` (password = `DEMO_KITCHEN_PASSWORD`)
- **Second Test Restaurant (for RLS testing only)**: `owner@thane-test.demo` / `kitchen@thane-test.demo`

---

## Verification & Quality Checks

Run these with the dev server running (`npm run dev`):

```bash
npm run typecheck    # TypeScript check
npm run lint         # ESLint check
npm run build        # Production build
npm run test:e2e     # Full visit, 20-order idempotency, Realtime latency, sold-out, price tamper & 9-table RLS suite
```

---

## Deploying to Vercel (Plain-English Steps)

1. Push this project folder to a **private GitHub repository** (verify `.env.local` is **not** uploaded — it is already in `.gitignore`).
2. Sign in to [Vercel](https://vercel.com), click **Add New → Project**, and select your GitHub repository.
3. Under **Environment Variables**, add the same keys from your `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` *(set this to your live Vercel URL, e.g. `https://your-demo.vercel.app`, after the first deploy and redeploy once so printed QR codes point straight to your live site!)*
4. Click **Deploy**.
5. Once live, open `https://your-demo.vercel.app/owner`, go to **QR Codes**, and click **Print QR Sheets** to print table tents for your demos!

---

## 3-Minute Demo Script (for Restaurant Owners in Kalyan, Dombivli & Thane)

**Before you walk in (30 sec prep):**
- Open `/owner` on your phone/laptop → go to **Reset demo data** → type `RESET` so everything starts spotless.
- Open `/kitchen` on a **tablet** (landscape) → log in as kitchen staff → tap the yellow **`Turn on sound`** button.
- Have Table 1's **printed QR code** on the table in front of the owner.

**The 3-minute live pitch:**
1. **0:00 – 0:30 · Scan & Language**: Ask the owner to scan the Table 1 QR with **their own phone camera**. Point out: no app download, no login form. Tap **मराठी** or **हिन्दी** — both the buttons and dish names switch immediately. Point out the veg/non-veg mark, plate/bowl serving info, portion size, `"Serves 1–2"`, and `"Sample photo"` label.
2. **0:30 – 1:15 · Order & Live Kitchen Chime**: Ask them to add **Paneer Tikka** + **Dal Tadka**, open the cart, tap **`+ Less spicy`**, and tap **Place Order**. Wait ~1 second — the **tablet chimes** and **Table 1 (`First order`)** pops up on `/kitchen` with **zero refresh**!
3. **1:15 – 1:50 · Approval & Cooking Status**: Explain why the waiter approves the first order (prevents prank scans). Tap **`Approve Order`**, then **`Start Preparing`**, **`Mark Ready`**, **`Mark Served`** on the tablet while the owner watches **their own phone** update live (`Ready in about 15 minutes` → `Ready` → `Served`).
4. **1:50 – 2:20 · Service Request & Demo Bill**: Ask them to tap **Help & Bill → Water** on their phone — the yellow alert stays on `/kitchen` until staff taps **`Mark Done`**. Scroll down to the bill showing **`Demo, not a tax invoice`** and the Demo UPI QR / Cash choice. Point out guests **cannot** mark a bill paid. On the tablet, open **`Tables & Bills`** and tap **`Confirm Paid & Close Table`**.
5. **2:20 – 3:00 · Owner Control & Print QR**: Open `/owner` → flip **Solkadhi** to **`Sold out`** (it flips live on the owner's phone menu instantly and cannot be ordered!), show **Today's Orders / Sales / Top Dishes (IST)**, and flash the **QR Codes** printable sheet.

---

## Out of Scope for This Demo
Real online payments, WhatsApp notifications, stock/inventory tracking, loyalty programs, table reservations, multi-branch management, and hotel room service.
