# 🧳 Trip Split

**English** | [简体中文](./README.zh-CN.md)

A small bilingual (English / Chinese) expense-splitting app for trips with friends. Mobile-first.

**Stack:** Next.js 16 (App Router, React 19) · REST API route handlers · PostgreSQL (Neon) + Drizzle ORM · Auth.js v5 · Tailwind CSS v4 · Tesseract.js (in-browser OCR) · deployed on Vercel

---

> 📱 There is also a **WeChat mini program version** (usable directly in mainland China). See [`miniprogram-app/`](./miniprogram-app/README.md) for the code and launch steps.

## Features

|                 |                                                                                                                                                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Sign-in**     | Three options: ① GitHub sign-in (anyone) ② email + password sign-up (anyone, no verification code, signed in right after sign-up) ③ whitelisted usernames (default `yqf / wyk / zyf / hkw`), who **set their own password on first sign-in**                                                                 |
| **Groups**      | Title = destination + start and end dates, editable by any member; each group has a default currency                                                                                                                                                                                                         |
| **Invites**     | Add people by searching their username, or share an invite link / invite code                                                                                                                                                                                                                                |
| **Expenses**    | The payer defaults to you, but you can also record for someone else; each expense can use its own currency (no exchange-rate conversion)                                                                                                                                                                     |
| **Splitting**   | Split evenly among selected participants (any remainder goes to the first few, so totals add up exactly) or set a custom amount per person (must sum to the total)                                                                                                                                           |
| **Batch add**   | Record many expenses at once: set a default payer / date / currency / participants, then adjust individual rows; paste text (one `description amount` per line, add `@username` to set the payer) or recognize several screenshots at once; everything is saved together only after all rows pass validation |
| **Receipt OCR** | Take a photo / screenshot → Tesseract.js recognizes Chinese and English in the browser → pre-fills amount, date, and merchant → review and submit (images are never uploaded)                                                                                                                                |
| **Balances**    | Computed separately per currency and netted pairwise with each person: "I owe X …" / "X owes me …"                                                                                                                                                                                                           |
| **Settling up** | ① The creator or payer ticks off people one by one ② tick off a whole expense at once ③ the debtor taps "I've paid" → once the payee confirms, all open items between the two are settled together; the payee can also tap "Received" directly                                                               |

## How settling works

- Each expense is split into **share items** (one row per participant). The payer's own share does not count as a debt.
- Only **unsettled** items count toward balances. Items covered by an "I've paid" that is awaiting confirmation are excluded for now and shown separately under **Pending**.
- Balances between two people are netted per currency: if A owes B ¥100 and B owes A ¥30, A is shown as owing B ¥70. Once confirmed, all of these items (in both directions) are marked settled.
- Once any item of an expense is settled or pending, the expense **can no longer be edited or deleted** (untick it first).
- Only the creator can edit / delete an expense; both the creator and the payer can tick items off.
- Members with unsettled items cannot leave or be removed from a group.

## Local development

You need Node 20+ and a Postgres database (local or Neon).

```bash
npm install
cp .env.example .env          # fill in DATABASE_URL / AUTH_SECRET, etc.
npm run db:migrate            # create tables
npm run dev                   # http://localhost:3000
```

GitHub sign-in is optional: if `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` are not set, the sign-in page only shows username sign-in.

Common commands:

```bash
npm test            # unit tests (splitting, netting, amounts, OCR parsing)
npm run lint        # ESLint
npm run typecheck   # tsc
npm run db:generate # generate a new migration after editing src/db/schema.ts
```

## Deploying to Vercel + Neon

1. **Neon**: create a project at [neon.tech](https://neon.tech), or add Neon with one click under _Storage_ in your Vercel project (this injects `DATABASE_URL` and `DATABASE_URL_UNPOOLED` automatically).
2. **Vercel**: _Add New → Project_ → import the `trip-split` repository and choose Next.js as the framework (the default).
3. **GitHub OAuth App**: GitHub → Settings → Developer settings → OAuth Apps → New
   - Homepage URL: `https://<your-domain>.vercel.app`
   - Authorization callback URL: `https://<your-domain>.vercel.app/api/auth/callback/github`
4. In Vercel → Settings → Environment Variables, set:

   | Variable                                | Description                                                     |
   | --------------------------------------- | --------------------------------------------------------------- |
   | `DATABASE_URL`                          | Neon connection string (pooled)                                 |
   | `DATABASE_URL_UNPOOLED`                 | Neon direct connection string (used for migrations)             |
   | `AUTH_SECRET`                           | `openssl rand -base64 32`                                       |
   | `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | From step 3                                                     |
   | `ALLOWED_USERNAMES`                     | `yqf,wyk,zyf,hkw` (to add people later, edit this and redeploy) |

5. Deploy. The build command `npm run build` runs `drizzle-kit migrate` first, creating or upgrading tables automatically.

## Project layout

```
src/
  app/
    api/            REST backend (route handlers)
    (app)/          pages that require sign-in
    login/ join/    sign-in page, invite-link landing page
  components/       React client components (group/, expense/ …)
  db/               Drizzle schema + connection
  server/           business logic (groups / expenses / settlements)
  lib/              pure functions: amounts, splitting, netting, OCR parsing, validation
  i18n/             Chinese and English dictionaries + provider
drizzle/            SQL migrations
miniprogram-app/    WeChat mini program version (native mini program + cloud development)
scripts/            build scripts (shared code for the mini program)
tests/              Vitest unit tests
```

## API overview

| Method               | Path                              | Description                                                                          |
| -------------------- | --------------------------------- | ------------------------------------------------------------------------------------ |
| GET / POST           | `/api/groups`                     | My groups / create a group                                                           |
| GET / PATCH / DELETE | `/api/groups/:id`                 | Details / rename / delete (creator only)                                             |
| POST                 | `/api/groups/:id/members`         | Add a member by username                                                             |
| DELETE               | `/api/groups/:id/members/:userId` | Leave / remove a member                                                              |
| POST                 | `/api/groups/:id/invite`          | Regenerate the invite code                                                           |
| POST                 | `/api/join/:code`                 | Join via invite code                                                                 |
| GET / POST           | `/api/groups/:id/expenses`        | List expenses / create an expense                                                    |
| GET / PUT / DELETE   | `/api/expenses/:id`               | Expense details / update / delete                                                    |
| POST                 | `/api/groups/:id/expenses/batch`  | Batch create `{ expenses: [...] }`, up to 50, all-or-nothing; returns `row` on error |
| POST                 | `/api/expenses/:id/settle`        | Tick off `{ userId?, settled }`; without `userId` = the whole expense                |
| GET                  | `/api/groups/:id/balances`        | My pairwise balances, group overview, pending items, history                         |
| POST                 | `/api/groups/:id/settlements`     | "I've paid" / "Received" `{ counterpartId, currency }`                               |
| POST                 | `/api/settlements/:id`            | `{ action: confirm \| reject \| cancel }`                                            |
| GET                  | `/api/users?q=`                   | Search users                                                                         |

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).
