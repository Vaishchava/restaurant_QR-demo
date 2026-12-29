# AGENTS.md

Project guide for the **Smart QR Restaurant System** demo (built for restaurant owners in Kalyan, Dombivli, and Thane, India).

## Goal
In a 3-minute demo, an owner scans a table QR code on their phone, places an order, and sees it appear live on the kitchen screen without refreshing.

## Stack
- **Frontend & API**: Next.js (App Router), TypeScript, Tailwind CSS
- **Backend & Data**: Supabase (Postgres, Auth, Storage, Realtime)
- **Hosting**: Vercel
- Single responsive web app. No native app. No n8n.

## Routes
- `/t/[tableToken]` — Guest menu, cart, live status, service requests, demo bill (no login; anonymous Supabase Auth)
- `/kitchen` — Kitchen & staff live order board, approval, status controls, requests, payment confirmation (staff/owner login)
- `/owner` — Sold-out toggle, today's IST stats, dish editing, printable QR codes, reset demo data (owner login)

## Commands
Run from repo root (once Phase 1 scaffolds the app):
- `npm run dev` — start local dev server
- `npm run build` — production build & type check (must pass after every phase)
- `npm run lint` — run linter
- `npx tsc --noEmit` — standalone TypeScript check
- `npm run test:e2e` — end-to-end & security verification script (added in Phase 6)

## Non-Negotiable Rules
1. **Plan & phase gating**: Work one phase at a time. After each phase, run `npm run build`, test in the browser at `390px` width, show screenshots, list what does not work yet, and stop for approval.
2. **Honesty**: Never claim something works unless you actually ran and verified it. Fix all errors before moving to the next phase.
3. **Ask first**: Ask before installing unusual packages, deleting files, or running database reset commands.
4. **Secrets & `.env.local`**: Store all secrets in `.env.local` (must be in `.gitignore`). Tell the user where to paste keys; never ask for keys in chat. `SUPABASE_SERVICE_ROLE_KEY` must never reach browser code (never prefix with `NEXT_PUBLIC_`, always guard server-only helpers with `server-only`).
5. **Tenant isolation & RLS**: All 9 tables include `restaurant_id` (`NOT NULL`). Row Level Security (RLS) is enabled on every table. Never rely on `auth.uid() IS NOT NULL` alone for staff routes because guests use Supabase anonymous sign-in; always check `staff` table membership.
6. **QR tokens**: Dining table URLs use random unguessable tokens, never table numbers.
7. **Server-side truth**: Order creation happens only on the server (with an atomic Postgres RPC). Always read prices from the database, ignore prices sent by the client, and reject sold-out dishes. Store all money as whole **paise** (integer).
8. **Idempotency**: Every order request includes a client-generated `idempotency_key` protected by a database `UNIQUE` constraint so double-taps and retries never create duplicate orders.
9. **Design & language**: Mobile-first, warm and clean, high contrast for bright light, minimum `44px` tap targets (`>= 56px` on kitchen tablet buttons). Kitchen screen must be readable from 2 metres on a tablet. Support English, Marathi, and Hindi on the guest screen.
10. **Simple explanations**: The user is not an expert developer; explain every manual setup step in plain, jargon-free words.

## Out of Scope
Real payments, WhatsApp integration, inventory/stock tracking, loyalty programs, table reservations, multi-branch management, and hotel room service.
