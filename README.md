# Aplomb

**Development Status:** Milestone 2 — Active Development

Aplomb is a trading discipline platform designed to help traders build consistency through structured trading rules, risk controls, and performance tracking. The philosophy is simple: Aplomb isn't about helping traders find trades. It's about helping them become better traders.

---

## Table of Contents

1. [Aplomb](#aplomb)
2. [Core Features](#core-features)
3. [How It Works](#how-it-works)
4. [Tech Stack](#tech-stack)
5. [Project Structure](#project-structure)
6. [Getting Started](#getting-started)
7. [Environment Variables](#environment-variables)
8. [Available Scripts](#available-scripts)
9. [Database and Security](#database-and-security)
10. [Testing](#testing)
11. [Project Status](#project-status)
12. [Contributing](#contributing)
13. [License](#license)

---

## Core Features

The following features are genuinely implemented and functional:

- **User authentication** — Sign up, log in, and log out with Supabase auth. Email confirmation handling is active.
- **Multi-step onboarding** — Four-step flow to set up trader type, markets, account details, voice preference, disclaimer, and timezone. Onboarding state is persisted in Supabase profiles and settings tables.
- **Trading rules management** — Add, edit, pause/resume, and remove versioned rules. Rules are versioned with `effective_from`/`effective_to` timestamps, enabling historical tracking of rule changes.
- **Eight rule types** — Max position size, max risk per trade, daily loss limit, max trades per day, trading window, stop required, cooldown after losses, and no adding to losers. Each type has schema validation via Zod, both on the client and in the Supabase RPC layer.
- **Rule validation** — Parameters are validated in the browser (Zod), in the Next.js API routes, and inside PostgreSQL functions. Invalid or missing parameters trigger user-friendly error messages.
- **Row Level Security** — RLS policies on `profiles`, `settings`, and `trading_accounts` tables ensure users can only access their own data. The `rules` table has a select policy that checks `trading_accounts.user_id = auth.uid()`.
- **Version guard** — A PostgreSQL trigger (`rules_guard_update`) prevents unauthorized updates; only closing an open version by setting `effective_to` is allowed.
- **History tracking** — Every rule change creates a new version. The rules page displays full version history per rule key, showing when each version was active, paused, or removed.
- **Account selector** — Switch between trading accounts via a Select component; rules are scoped to the selected account.
- **AlertDialog replacement** — The rule removal flow uses shadcn `AlertDialog` instead of `window.confirm`. Dialog title: "Remove this rule?", body: "Past trades stay judged under it." Buttons: "Cancel" (outline) and "Remove" (outline). Focus returns to the Remove button after cancel.

---

## How It Works

### User journey

1. **Sign up / log in** — New users register with email and password. After sign up, they are directed to onboarding if email confirmation is off, or to the rules page if on.
2. **Onboarding (4 steps)** —
   - Step 1: Select trader type (day/swing/long-term/prop) and markets (futures/forex/equities).
   - Step 2: Name the first trading account, select type (live/demo/prop), starting balance, currency, and experience level.
   - Step 3: Choose Vixen voice (professional or aggressive).
   - Step 4: Accept the disclaimer and set the timezone. On completion, `onboarding_completed_at` is set on the profile.
3. **Rules page** — After onboarding, the user sees their trading rules. Each rule shows its description, active/paused status, and version. From here:
   - **Add Rule** — Opens a right-side sheet with type selection and type-specific parameters. Saving creates version 1.
   - **Edit Rule** — Opens the same sheet pre-filled with the rule's current parameters. Saving creates version N+1 and closes the previous version.
   - **Toggle Active** — Switches `active` on a rule, creating a new version.
   - **Remove Rule** — Opens an `AlertDialog` confirmation. "Remove" is outline variant; focus returns to the Remove button after cancel.
4. **Dashboard / Trades / Stats** — Scaffolded pages; content is minimal at this milestone.

### Technical flow

- **Frontend**: Next.js 15 App Router, React 19, Tailwind CSS v4, shadcn/ui components.
- **Backend**: Supabase (PostgreSQL). Rule CRUD is done via RPC functions (`add_rule`, `replace_rule`, `remove_rule`) with `security definer`. Parameter validation runs in both the Node.js Zod schemas and the PostgreSQL `validate_rule_parameters` function.
- **Routing**: Middleware (`src/middleware.ts`) guards routes based on auth state and onboarding completion. Public paths: `/`, `/login`, `/signup`. Protected paths: `/dashboard`, `/trades`, `/stats`, `/rules`, `/settings`, `/onboarding`.
- **State**: React Query-style data fetching via Supabase client; form state via `useState`; dialog/sheet open/close via `useState`.

---

## Tech Stack

| Layer | Technology | Version |
|-------|------------|---------|
| Framework | Next.js | 15.3.0 |
| Language | TypeScript | 5.9.3 |
| Styling | Tailwind CSS | 4.3.5 |
| UI components | shadcn/ui | base component library |
| Dialog | @base-ui/react | 1.9.0 (AlertDialog) |
| Auth | @supabase/supabase-js | 2.120.0 |
| ORM/DB | PostgreSQL via Supabase | — |
| Form validation | Zod | — |
| Testing | Vitest | 5.1.2 |
| Test runner | jsdom | — |
| Lint | ESLint | 10.16.0 |
| Package manager | npm (implied by package-lock.json) | — |

---

## Project Structure

```
src/
├── app/                    # Next.js App Router pages
│   ├── (app)/              # Authenticated user area
│   │   ├── rules/          # Rules management page
│   │   ├── dashboard/      # Dashboard scaffold
│   │   ├── trades/         # Trades scaffold
│   │   ├── stats/          # Stats scaffold
│   │   ├── settings/       # Settings scaffold
│   │   ├── onboarding/     # Multi-step onboarding
│   │   ├── login/          # Login page
│   │   └── signup/         # Signup page
│   └── layout.tsx          # App layout with AppShell
│
├── components/             # React components
│   ├── ui/                 # shadcn-ui base components
│   │   ├── alert-dialog.tsx
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── input.tsx
│   │   ├── select.tsx
│   │   ├── switch.tsx
│   │   └── … (other base UI)
│   ├── vixen/              # AI assistant display
│   ├── onboarding/         # Step form components
│   ├── auth/               # Auth form component
│   ├── layout/             # AppShell, top-bar, sidebar, tab-bar
│   └── trades/             # Trade-related components
│
├── lib/                    # Shared logic
│   ├── supabase/           # Supabase client (browser, server)
│   ├── auth/               # Auth validation, form actions
│   ├── onboarding/         # Onboarding data, actions, gating
│   ├── rules/              # Rule schemas, actions, descriptions, errors
│   ├── route-guard.ts      # Route decision logic for middleware
│   ├── utils.ts            # Utility functions
│   └── … (media query, sanitizer)
│
├── supabase/               # SQL migrations
│   ├── 001_profiles_settings_accounts.sql  # M1: profiles, accounts, settings
│   └── 002_rules.sql                       # M2: versioned rules, RPC functions, RLS
│
└── tests/                  # Vitest test suite
    ├── rules-remove-dialog.test.tsx     # AlertDialog flow test
    ├── rules-page.test.tsx              # Starter cards open empty form
    ├── rules-schema.test.ts             # Zod schema tests
    ├── rules-errors.test.ts             # Error mapping tests
    ├── m1-account-idempotency.test.ts   # Onboarding account tests
    ├── m1-forms.test.ts                  # Onboarding form validation
    ├── onboarding-gating.test.ts        # Onboarding step gating
    ├── vixen-keyboard.test.ts           # Vixen keyboard interaction
    ├── no-hex-literals.test.ts          # Lint rule: no hex literals
    ├── auth-form-existing-email.test.tsx# Auth form duplicate email
    ├── button.test.tsx                  # Button component test
    ├── rules-describe.test.ts           # describeRule output tests
    ├── rules-in-force.test.ts           # rulesInForceAt pure function
    ├── tab-bar.test.tsx                 # Tab bar component test
    ├── return-path-sanitizer.test.ts    # Redirect sanitization
    ├── setup.tsx                        # Vitest setup
    └── … (additional component and integration tests)
```

---

## Getting Started

### Prerequisites

- Node.js 18+ (the project uses TypeScript and Tailwind CSS v4)
- A Supabase project

### 1. Clone the repository

```bash
git clone https://github.com/statcherrr/aplomb.git
cd aplomb
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env.local` file with the following variables. Do not commit real credentials.

```
NEXT_PUBLIC_SUPABASE_URL=<your-project-url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
```

- `NEXT_PUBLIC_SUPABASE_URL` — Public. Used by the browser client.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Public. Used by the browser client.

Server-side Supabase usage (middleware, server components) uses the same anon key via `createServerClient`.

### 4. Set up Supabase and apply database migrations

In the Supabase dashboard, run the migrations in order:

```sql
-- Migration 1: profiles, trading_accounts, settings
supabase migration run 001_profiles_settings_accounts.sql

-- Migration 2: versioned rules, RPC functions, RLS policies
supabase migration run 002_rules.sql
```

If using the Supabase CLI:

```bash
supabase db reset
# or
supabase migration up
```

### 5. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

- First-time visitors are redirected to `/onboarding`.
- After completing onboarding, the user lands on `/rules`.

---

## Environment Variables

| Variable | Purpose | Public / Server-only |
|----------|---------|----------------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Base URL of the Supabase project | Public (used in browser) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anonymous key for Supabase access | Public (used in browser) |

No secret keys, tokens, or private credentials are required. The Supabase anon key is safe to commit to client-side code; row-level security and RLS policies enforce data access control.

---

## Available Scripts

All scripts are from `package.json` and run via `npm`:

| Script | Description |
|--------|-------------|
| `npm run typecheck` | Run TypeScript type checker (`tsc --noEmit`). 0 errors in the current codebase. |
| `npm run lint` | Run ESLint (`eslint .`). 0 errors; 13 pre-existing warnings (existed before this project). |
| `npm run test` | Run the Vitest test suite (`vitest run`). 213 tests passed across 19 test files. |
| `npm run build` | Build the Next.js app (`next build`). Succeeds. |
| `npm run dev` | Start development server (`next dev`). |
| `npm run start` | Start production server (`next start`). |

---

## Database and Security

### Supabase architecture

- **PostgreSQL** database with Row Level Security (RLS) enabled on all tables.
- **Authentication** via Supabase auth (email/password). Sessions managed by Supabase cookies.
- **Profiles table** — Stores `trader_type`, `markets`, `timezone`, `onboarding_step`, `onboarding_completed_at`. One row per `auth.uid()`, created by a trigger on `auth.users` insert.
- **Settings table** — Stores `voice` (professional/aggressive), `quiet_hours`, `daily_alert_cap`, `sound_enabled`. One row per user. A CHECK constraint rejects `voice = 'enforcer'`.
- **Trading accounts table** — One active (non-archived) account per user at a time. Stores `name`, `type` (live/demo/prop), `starting_balance`, `currency`.
- **Rules table** — Versioned rules with `effective_from`/`effective_to` range. Only allowed update is closing a version (setting `effective_to`). RPC functions (`add_rule`, `replace_rule`, `remove_rule`) enforce version checks and parameter validation.

### RLS policies (selected)

- `profiles`: authenticated users can select/insert/update their own row (`id = auth.uid()`).
- `settings`: authenticated users can select/insert/update their own row (`user_id = auth.uid()`).
- `trading_accounts`: authenticated users can select/insert/update their own accounts (`user_id = auth.uid()`).
- `rules`: authenticated users can select rules where their `trading_accounts.user_id = auth.uid()`. Append-only via trigger; only `effective_to` may be set on update.

### Security claims

- Do not store sensitive parameter values in client state longer than necessary.
- All parameter validation runs server-side in the PostgreSQL RPC function; client-side Zod validation is a convenience guard.
- The `rules_guard_update` trigger prevents unauthorized modifications to closed versions.

---

## Testing

Run the test suite:

```bash
npm run test
```

Output:

```
213 tests passed across 19 files.
```

Test categories include:

- **rules-remove-dialog.test.tsx** — Verifies the AlertDialog flow: clicking Remove opens the dialog; Cancel does not call `remove_rule`; Confirm calls it once with the expected version.
- **rules-page.test.tsx** — Starter cards open the empty form.
- **rules-schema.test.ts** — Zod discriminated union schemas for all 8 rule types.
- **rules-errors.test.ts** — Error code mapping (`RL001`–`RL004`).
- **onboarding-gating.test.ts** — Step completion logic (`isStep1Complete`, `isStep2Complete`, etc.).
- **m1-account-idempotency.test.ts** — Step 2 never creates duplicate trading accounts.
- **vixen-keyboard.test.ts** — Keyboard interaction for the Vixen component.
- **no-hex-literals.test.ts** — Lint rule: no bare hex literals in source.
- **auth-form-existing-email.test.tsx** — Signup with already-registered email.
- **button.test.tsx**, **tab-bar.test.tsx**, **return-path-sanitizer.test.ts**, and more.

---

## Project Status

**Milestone 2 — Active Development**

Development is ongoing. The following is true of the current state:

- Core user flows (auth, onboarding, rules management) are implemented and functional.
- All typechecks pass (0 errors). Lint passes with 0 errors (13 pre-existing warnings). 213 tests pass across 19 files. Build succeeds.
- The rules system uses versioned, RPC-only writes with PostgreSQL RLS and triggers.
- Onboarding is four steps deep, with state persisted in Supabase.
- AlertDialog replaces `window.confirm` in the rule removal flow.

The product is not production-ready, commercially launched, or feature-complete. Features and architecture are evolving as development progresses. See the "Development Status" banner at the top of this file.

---

## Contributing

1. Fork the repository.
2. Create a branch off `main`: `git checkout -b feature/<name>`.
3. Make your changes. Run `npm run typecheck`, `npm run lint`, and `npm run test` to verify nothing is broken.
4. Commit with a clear message. Use conventional commit format if preferred.
5. Push and open a pull request.

Keep changes focused. If you add a new rule type, add its Zod schema, PostgreSQL validation, and UI inputs. If you change a Supabase RPC, update the corresponding TypeScript action and the RPC guard logic.

---

## License

No license has currently been specified. The repository is open for exploration but no license file (`LICENSE`, `LICENSE.txt`, or `LICENSE.md`) exists at the project root. If you wish to use or contribute code, contact the repository maintainer.