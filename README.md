# Analytics Dashboard: Backend

REST API for an analytics dashboard. Users upload CSV or JSON files, the server detects the column types automatically, and the data is served back as filtered, aggregated chart data and paginated rows. Includes email-verified authentication with role-based access (Admin / Viewer).

## Tech Stack

| Area | Technology |
|---|---|
| Framework | NestJS 12 |
| Language | TypeScript 6 |
| Database | PostgreSQL (Neon) |
| ORM | Prisma 7 with the `@prisma/adapter-pg` driver adapter |
| Auth | JWT + Passport, bcrypt password hashing |
| Email | Brevo transactional email API |
| Validation | class-validator, class-transformer |
| Rate limiting | @nestjs/throttler |
| File parsing | Papa Parse (CSV), native JSON |
| Tooling | Oxlint (type-aware), Prettier, Jest |

## Features

- **Authentication:** register, 6-digit email verification, login, forgot/reset password, change password, update profile.
- **Security:** HMAC-hashed one-time codes with expiry, 5-attempt limit and resend cooldown; roles re-read from the database on every request; per-route rate limits.
- **Roles:** `ADMIN` (upload, delete, export, manage users) and `VIEWER` (read-only). Emails listed in `ADMIN_EMAILS` become admins automatically.
- **Dataset upload:** `.csv` and `.json`, held in memory only (never written to disk). Malformed CSVs (unclosed quotes, mismatched columns) are rejected with a clear message.
- **Schema inference:** each column is detected as `number`, `date`, `category` or `text`, with distinct/missing counts and min/max.
- **Analytics:** group by category, time (day / month / year) or number (exact values or histogram bins), with `count`, `sum`, `avg`, `min`, `max`, plus KPIs.
- **Filters:** date range (relative to the dataset's latest date), category filters, numeric ranges.
- **Rows and export:** paginated rows and CSV export (spreadsheet formula-injection protected, UTF-8 BOM for Excel).
- **Demo data:** a 500-row demo dataset is created on first start.

## Limits

| Limit | Value |
|---|---|
| File size | 5 MB |
| Rows per dataset | 20,000 |
| Columns per dataset | 100 |
| Global rate limit | 60 requests / minute |

## Project Structure

```
.
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── prisma.config.ts          # Prisma CLI config (migration URL)
└── src/
    ├── main.ts               # bootstrap, CORS, global prefix /api
    ├── app.module.ts
    ├── auth/                 # register, login, verification, JWT, roles
    ├── users/                # admin user management
    ├── datasets/             # upload, parsing, analytics, export, demo data
    ├── mail/                 # Brevo email service
    ├── prisma/               # PrismaService (pg adapter)
    └── generated/prisma/     # generated client (git-ignored)
```

## Getting Started

### Requirements

- Node.js 24 (22.22.3+ also works)
- A PostgreSQL database (a free [Neon](https://neon.tech) project works well)
- A [Brevo](https://www.brevo.com) account for sending emails

### 1. Install

```bash
npm install
```

This also runs `prisma generate` (via `postinstall`).

### 2. Configure environment

Copy `.env.example` to `.env` and fill it in:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST-pooler/neondb?sslmode=require
DIRECT_URL=postgresql://USER:PASSWORD@HOST/neondb?sslmode=require
JWT_SECRET=<long random string>
JWT_EXPIRES_IN=7d
BREVO_API_KEY=<your Brevo API key>
BREVO_SENDER_EMAIL=<verified sender email>
BREVO_SENDER_NAME=Analytics Dashboard
FRONTEND_URL=http://localhost:5173
ADMIN_EMAILS=you@example.com
PORT=4000
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | Pooled connection (host contains `-pooler`). Used by the app at runtime. |
| `DIRECT_URL` | Direct connection (no `-pooler`). Used by Prisma migrations. |
| `JWT_SECRET` | Secret for signing tokens and hashing codes. Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d`. |
| `BREVO_*` | Brevo API key and a verified sender. |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated. |
| `ADMIN_EMAILS` | Comma-separated emails that get the `ADMIN` role. |
| `PORT` | Server port (default `4000`). |

> Remove `channel_binding=require` from Neon connection strings; keep only `sslmode=require`.

### 3. Create the database tables

```bash
npx prisma migrate dev --name init
```

### 4. Run

```bash
npm run start:dev      # development, watch mode
npm run build          # compile
npm run start:prod     # run the compiled build
```

The API is served at `http://localhost:4000/api`.

## Scripts

| Script | Purpose |
|---|---|
| `npm run start:dev` | Start with file watching |
| `npm run build` | Compile with the Nest CLI |
| `npm run start:prod` | Run `dist/main` |
| `npm run lint` | Oxlint (type-aware) |
| `npm run format` | Prettier |
| `npm test` | Unit tests (Jest) |
| `npm run test:e2e` | End-to-end tests |

## API Reference

All routes are prefixed with `/api`. Routes marked `[Auth]` need `Authorization: Bearer <token>`; `[Admin]` means Admin only.

### Auth

| Method | Route | Description |
|---|---|---|
| POST | `/auth/register` | Create account and send a verification code |
| POST | `/auth/verify-email` | Verify with the 6-digit code, returns a token |
| POST | `/auth/resend-code` | Resend the verification code |
| POST | `/auth/login` | Log in, returns `{ token, user }` |
| POST | `/auth/forgot-password` | Send a password reset code |
| POST | `/auth/reset-password` | Reset the password with the code |
| GET | `/auth/me` `[Auth]` | Current user |
| PATCH | `/auth/profile` `[Auth]` | Update name |
| PATCH | `/auth/password` `[Auth]` | Change password |

### Datasets

| Method | Route | Description |
|---|---|---|
| GET | `/datasets` `[Auth]` | List datasets |
| POST | `/datasets` `[Auth]` `[Admin]` | Upload a file (`multipart/form-data`, field `file`, optional `name`, `description`) |
| GET | `/datasets/:id` `[Auth]` | Dataset details and column profiles |
| DELETE | `/datasets/:id` `[Auth]` `[Admin]` | Delete a dataset (demo datasets are protected) |
| POST | `/datasets/:id/analytics` `[Auth]` | Chart data and KPIs |
| POST | `/datasets/:id/rows` `[Auth]` | Paginated, filtered rows |
| POST | `/datasets/:id/export` `[Auth]` `[Admin]` | Download filtered data as CSV |

Example analytics request:

```json
{
  "xColumn": "department",
  "yColumn": "rating",
  "aggregation": "avg",
  "filters": {
    "dateRange": "last30",
    "categories": [{ "column": "city", "values": ["Dhaka", "Khulna"] }],
    "numberRanges": [{ "column": "age", "min": 20, "max": 40 }]
  }
}
```

### Users

| Method | Route | Description |
|---|---|---|
| GET | `/users` `[Auth]` `[Admin]` | List users |
| PATCH | `/users/:id/role` `[Auth]` `[Admin]` | Change a user's role (not your own) |

## Deployment (Render + Neon)

1. Create a Neon project and copy both connection strings (pooled and direct).
2. Push the repo to GitHub, **including `prisma/migrations/`**.
3. On Render, create a **Web Service** from the repo:
   - **Build command:** `npm install --include-dev && npx prisma generate && npm run build && npx prisma migrate deploy`
   - **Start command:** `npm run start:prod`
   - **Environment:** every variable from the table above, plus `NODE_VERSION=24`.
4. After the frontend is deployed, set `FRONTEND_URL` to its URL and redeploy (needed for CORS).

## Notes

- Prisma 7 does not read `.env` by itself; `prisma.config.ts` loads it through `dotenv`.
- The Prisma client is generated into `src/generated/prisma` and is not committed. Run `npx prisma generate` after changing the schema.
- Roles are checked against the database on every request, so a role change takes effect immediately.
