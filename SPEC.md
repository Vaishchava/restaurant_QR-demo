# SPEC.md — Smart QR Restaurant System (Demo)

## 1. Purpose & Audience
A working 3-minute demo web application tailored for restaurant owners in **Kalyan, Dombivli, and Thane (India)**.

- **Demo restaurant**: *Sahyadri Spice Kitchen* (single demo restaurant for the live pitch)
- **Second test restaurant**: *Thane Test Bistro* (used solely to verify cross-tenant RLS isolation; not linked in the demo UI)
- **Sample scale**: 6 tables, 10 Indian dishes across 4 categories, 1 owner login, 1 kitchen login

## 2. User Roles & Auth
| Role | Auth Method | Access |
|---|---|---|
| Guest | Silent Supabase Anonymous Sign-In (`signInAnonymously`) | Only their own `table_session`, menu/categories of that restaurant, own `orders`, `order_items`, and `service_requests` |
| Kitchen / Staff | Supabase Email + Password Auth + row in `staff` (`role = 'kitchen'`) | Read/update their restaurant's `table_sessions`, `orders`, `order_items`, `service_requests`, and read `dining_tables`/`categories`/`dishes` |
| Owner | Supabase Email + Password Auth + row in `staff` (`role = 'owner'`) | Everything kitchen can do, plus edit `dishes`/`categories`, toggle sold-out, view IST sales stats, print QR codes, and run Reset Demo Data |

## 3. Screens & Features

### 3.1 Guest Screen (`/t/[tableToken]`)
- **No login prompt**: silently signs in anonymously and joins/opens the active `table_session` for `tableToken` via a server endpoint (`POST /api/sessions/join`).
- **Invalid token**: shows a friendly, clear message asking the guest to re-scan the table QR.
- **Language switch**: `English` | `मराठी` (Marathi) | `हिन्दी` (Hindi) — switches all interface copy, category labels, dish names, descriptions, status labels, and request button labels. Selection saved in `localStorage`.
- **Menu browsing**:
  - Category filter chips/tabs (All + 4 categories)
  - Search bar (searches EN/MR/HI dish names & descriptions)
  - Veg / Non-Veg indicator (Indian square-and-dot green/red mark)
  - Price in `₹` formatted from integer paise
  - Each dish card displays: dish photo labeled **`Sample photo`**, serving container (`Plate` or `Bowl`), portion size (e.g., `250 g` / `300 ml`), serving count (`Serves 1–2` etc.), and a clear **Sold Out** badge (add button disabled) when unavailable
  - Real-time sold-out updates: if the owner marks a dish sold out while the guest's menu is open, the card updates live without refresh
- **Cart & Order placement**:
  - Add / remove / increment / decrement quantities
  - Per-item note input (e.g., `"Less spicy"`, `"No onion-garlic / Jain"`)
  - Sticky bottom cart bar & review drawer
  - Client generates a UUID `idempotency_key` per order draft so double-taps or network retries reuse the same key and never create a duplicate order
  - Server ignores any client-sent prices, loads authoritative prices from Postgres, rejects sold-out dishes with a clear message naming the unavailable item(s), and computes totals in whole paise
  - First order of a new `table_session` enters status **`Waiting for approval`**; subsequent orders in an already-approved session enter status **`Accepted`** automatically (marked as an add-on on the kitchen screen)
- **Live order status**:
  - Real-time updates via Supabase Realtime without refresh
  - Status steps: `Waiting for approval` → `Accepted` → `Preparing` → `Ready` → `Served`
  - Shows ETA banner: **`Ready in about 15 minutes`** while active (`Waiting for approval` / `Accepted` / `Preparing`); updates cleanly when `Ready` or `Served`
- **Service request buttons**:
  - 4 large quick-tap buttons: **`Waiter`**, **`Water`**, **`Bill`**, **`Cleaning`**
  - Shows confirmation and live pending state until staff marks the request done
- **Bill & Demo Payment**:
  - Itemized summary of all non-cancelled orders in the current `table_session`, subtotal & total in `₹` (from whole paise)
  - Clear label: **`Demo, not a tax invoice`**
  - Choice of **Demo UPI** (shows placeholder demo UPI ID/QR visual) or **Cash** (notifies staff via bill request with selected payment preference)
  - Guest **cannot** mark the bill paid — only staff can confirm payment and close the session
- **Offline / Disconnect handling**:
  - Detects offline state (`navigator.onLine` + Realtime channel status)
  - Shows a clear, non-dismissible banner when disconnected
  - Preserves cart and notes in `localStorage` (keyed by `tableToken`)
  - Automatically reloads live orders, service requests, and menu availability on reconnect

### 3.2 Kitchen & Staff Screen (`/kitchen`)
- Protected by staff/owner email+password login (dedicated clean login view when signed out; rejects anonymous guest sessions).
- **Tablet-first 2-metre readability**: large bold table numbers (`T1`–`T6`), large dish counts & names, high-contrast status chips, buttons `>= 56px` tall.
- **Sound alert**: prominent **`Turn on sound`** button (browser autoplay requires one user tap). Plays a clear chime on:
  - New incoming order
  - New service request
  - Order crossing the **3-minute unaccepted** threshold
- **Live orders board (Realtime)**:
  - New orders appear within a few seconds without refreshing
  - Displays table number, items, quantities, item notes, session badge (`First order` vs `Add-on`), and live ticking wait time (`mm:ss`)
  - Waiter approves the first order of each `table_session` (`Approve` button moves `Waiting for approval` → `Accepted` and marks the session approved)
  - Large one-tap status progression buttons: `Accept` / `Start Preparing` / `Mark Ready` / `Mark Served`
  - **3-minute overdue alert**: any order still in `Waiting for approval` after **3 minutes** highlights with high-contrast red/amber border, pulsing alert badge (`Overdue — > 3 min`), and repeating chime (if sound is enabled)
- **Service requests panel**:
  - Live list of open `Waiter`, `Water`, `Bill`, and `Cleaning` requests (including payment method hint for `Bill` requests)
  - Requests stay visible until staff taps **`Mark Done`**
- **Confirm Payment & Close Session**:
  - View open tables with active bill total in `₹`
  - Staff selects payment method (`UPI (Demo)` or `Cash`) and taps **`Confirm Paid & Close Table`**
  - Marks all session orders paid and closes the `table_session`; next guest scan starts a fresh session whose first order again requires waiter approval
- **Disconnect handling**:
  - Clear connection status indicator (Live / Reconnecting / Offline) and automatic refetch on reconnect

### 3.3 Owner Screen (`/owner`)
- Protected by **owner-only** login (kitchen staff accounts cannot access `/owner` mutations or owner dashboard).
- **Live Sold-Out Toggles**: list of all dishes with large toggle switch updating `dishes.is_available` immediately; open guest menus update live via Realtime.
- **Today's Analytics (India Time — `Asia/Kolkata`, UTC+5:30)**:
  - Today's order count
  - Today's sales total in `₹` (summed from whole paise, non-cancelled orders)
  - Top dishes ranked by quantity ordered today (showing dish name, qty sold, revenue in `₹`)
- **Edit Dishes**: inline/modal edit for dish name (English, Marathi, Hindi) and price (entered in `₹`, validated positive, converted & stored as whole paise).
- **Printable Table QR Codes**:
  - Generates QR code for each table linking to `<APP_URL>/t/[qr_token]`
  - Print-friendly layout (`@media print`) showing restaurant name, table label, QR code, and short EN/MR/HI scan instructions — clean one-per-card or grid printable sheet via browser print dialog.
- **Reset Demo Data** (owner only):
  - Two-step confirmation modal requiring explicit confirmation (e.g., typing `RESET` or clicking confirm after warning)
  - Calls server endpoint guarded by owner auth check + `SUPABASE_SERVICE_ROLE_KEY` (never exposed to browser)
  - Clears demo `orders`, `order_items`, `service_requests`, and `table_sessions` for the owner's restaurant and restores sample dish prices/availability (`is_available = true`), keeping tables & staff accounts intact.

## 4. Data Model (9 Tables)
Every table contains `restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE` (except `restaurants` itself, whose primary key is `id`). All money columns are `integer` / `bigint` **whole paise** (`>= 0`).

1. **`restaurants`**: `id`, `slug` (unique), `name`, `name_mr`, `name_hi`, `city`, `demo_upi_id`, `created_at`
2. **`staff`**: `id`, `restaurant_id`, `user_id` (`auth.users.id`), `role` (`'owner' | 'kitchen'`), `display_name`, `created_at` — unique `(restaurant_id, user_id)`
3. **`dining_tables`**: `id`, `restaurant_id`, `table_number`, `label`, `qr_token` (unique random unguessable string, ≥ 24 chars), `is_active`, `created_at` — unique `(restaurant_id, table_number)`
4. **`table_sessions`**: `id`, `restaurant_id`, `table_id`, `status` (`'open' | 'closed'`), `is_approved` (`boolean`), `approved_at`, `approved_by`, `guest_user_ids` (`uuid[]`), `payment_method` (`'upi' | 'cash' | null`), `payment_status` (`'unpaid' | 'paid'`), `paid_at`, `paid_by`, `closed_at`, `created_at` — partial unique index ensuring at most one `'open'` session per `table_id`
5. **`categories`**: `id`, `restaurant_id`, `slug`, `name_en`, `name_mr`, `name_hi`, `sort_order`, `created_at`
6. **`dishes`**: `id`, `restaurant_id`, `category_id`, `name_en`, `name_mr`, `name_hi`, `description_en`, `description_mr`, `description_hi`, `price_paise` (`integer >= 0`), `is_veg` (`boolean`), `serving_vessel` (`'plate' | 'bowl' | 'glass'`), `portion_size` (text, e.g., `'250 g'`), `serves_label` (text, e.g., `'Serves 1–2'`), `image_url`, `is_sample_photo` (`boolean`), `is_available` (`boolean`), `sort_order`, `updated_at`
7. **`orders`**: `id`, `restaurant_id`, `table_session_id`, `table_id`, `order_number`, `idempotency_key` (`uuid`), `status` (`'awaiting_approval' | 'accepted' | 'preparing' | 'ready' | 'served' | 'cancelled'`), `is_first_order` (`boolean`), `total_paise` (`integer >= 0`), `payment_status` (`'unpaid' | 'paid'`), `accepted_at`, `preparing_at`, `ready_at`, `served_at`, `created_at`, `updated_at` — **unique `(table_session_id, idempotency_key)`**
8. **`order_items`**: `id`, `restaurant_id`, `order_id`, `dish_id`, `dish_name_en`, `dish_name_mr`, `dish_name_hi`, `unit_price_paise` (`integer >= 0`), `quantity` (`integer > 0`), `line_total_paise` (`integer >= 0`), `note` (`text`), `created_at`
9. **`service_requests`**: `id`, `restaurant_id`, `table_session_id`, `table_id`, `request_type` (`'waiter' | 'water' | 'bill' | 'cleaning'`), `note` (`text`), `status` (`'open' | 'done'`), `resolved_by`, `resolved_at`, `created_at`

## 5. Security & RLS Summary
- **RLS enabled on all 9 tables** (plus explicit `FORCE ROW LEVEL SECURITY` where appropriate).
- **Helper SQL functions** (`SECURITY DEFINER`, fixed `search_path = public`):
  - `is_staff_of(rest_id uuid)` — checks `staff` table for `auth.uid()` (never matches anonymous guests)
  - `is_owner_of(rest_id uuid)` — checks `staff` table for `auth.uid()` with `role = 'owner'`
  - `is_guest_of_session(sess_id uuid)` — checks `auth.uid() = ANY(table_sessions.guest_user_ids)`
  - `is_guest_of_restaurant(rest_id uuid)` — checks guest has a session belonging to `rest_id`
- **No direct client writes** to `orders`, `order_items`, `table_sessions`, or `dining_tables` — all mutations flow through authenticated Next.js API Route Handlers and/or atomic Postgres RPCs validating inputs server-side.
- **No anonymous enumeration** of `dining_tables` (QR token lookup happens strictly server-side via `/api/sessions/join`).
- **Service role key isolation**: imported only inside `src/lib/supabase/admin.ts` guarded by `import 'server-only'`.
- **Whole-paise arithmetic**: no floating-point rupees stored in Postgres.

## 6. Acceptance Tests ("Done When")
| ID | Scenario | Pass Criteria |
|---|---|---|
| AT-1 | Full visit flow | Scan table QR → browse menu → switch EN/MR/HI → add to cart with note → place order → kitchen sees live without refresh → waiter approves → Preparing → Ready → Served → guest requests Bill (demo UPI/cash) → kitchen confirms payment & closes table → next scan starts fresh session |
| AT-2 | Order volume & idempotency | 20 test orders placed across tables (including double-taps and retried requests with identical `idempotency_key`): exactly 20 orders persisted, 0 lost, 0 duplicated |
| AT-3 | Real-time latency | Order placed on phone reaches open `/kitchen` screen within a few seconds with zero manual refresh |
| AT-4 | Sold-out enforcement | Dish marked sold out on `/owner` updates open guest menu live; attempting to submit a direct `POST /api/orders` (or ordering from a stale open tab) for that sold-out dish is rejected (`409`) |
| AT-5 | Server price authority | Sending tampered `price_paise: 1` (or fake total) in `POST /api/orders` is ignored; saved `unit_price_paise` and `total_paise` match `dishes.price_paise` |
| AT-6 | Guest cross-table isolation | Automated test with Table 1 anonymous guest JWT attempts to read Table 2's `table_session`, `orders`, `order_items`, and `service_requests` → returns 0 rows / denied |
| AT-7 | Cross-restaurant isolation | Automated test with Restaurant 1 staff/owner JWT attempts to read/update Restaurant 2 (`Thane Test Bistro`) rows across all 9 tables → returns 0 rows / denied (and vice versa) |
| AT-8 | Secret hygiene | Production `.next/static` bundle scan confirms zero occurrences of `SUPABASE_SERVICE_ROLE_KEY` or its value; `.env.local` is ignored by git |
| AT-9 | Disconnect recovery | Going offline shows clear banner and preserves cart; reconnecting reloads current orders/requests/availability cleanly |
| AT-10 | 3-minute overdue alert | An unaccepted order older than 3 minutes triggers highlighted overdue state on `/kitchen` |
| AT-11 | IST analytics accuracy | Orders created around UTC/IST midnight boundary are counted on the correct `Asia/Kolkata` calendar day on `/owner` |
| AT-12 | Documentation | `README.md` covers plain-English setup, env vars, demo logins, Vercel deployment, and a 3-minute demo script |

## 7. Non-Functional Requirements
- Responsive mobile-first layout verified at **`390px`** width every phase.
- Kitchen screen verified at tablet width (`1024px`–`1280px`) for 2-metre readability.
- Tap targets: `>= 44px` on guest and owner screens; `>= 56px` on kitchen action buttons.
- High-contrast warm palette readable in bright ambient restaurant lighting.
- Works cleanly with empty states, loading states, and friendly error copy.
