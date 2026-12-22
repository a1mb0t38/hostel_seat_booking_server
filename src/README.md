# Hostel Seat Booking

## Problem

Students need a clear way to find a hostel seat, apply for it and pay for it. Managers need to review applications without the same seat being given to two students. This system handles the whole process online.

## Live links and admin login

| Item | Value |
|---|---|
| Client | `<client-live-url>` |
| Server | `<server-live-url>` |
| Client repo | `<client-repo-url>` |
| Server repo | `<server-repo-url>` |
| Admin email | `<demo-admin-email>` |
| Admin password | `<demo-admin-password>` |

## Roles

| Role | Can do |
|---|---|
| Student | Browse hostels, apply for a seat, edit or delete own pending application, pay, view booking and payment history |
| Manager | Manage rooms and seats in own hostel, approve or reject applications, mark stays completed, view residents and payments |
| Admin | Manage hostels, view all users, change roles, block users, view all payments |

Each role lands on its own dashboard with its own menu and a stats overview.

## Features

- Email/password and Google login
- JWT verification and role checks on every private API
- Redirect back to the intended page after login
- Full CRUD on hostels and rooms
- Ownership checks on the server
- Server-side search, filter, sort and pagination
- Validation on client and server
- Stripe payment (test mode), verified by webhook
- No double booking
- Responsive layout with loading, empty and error states

## Tech stack

- **Client:** Next.js (App Router), React, TypeScript
- **Server:** Express, TypeScript
- **Database:** MongoDB
- **Auth:** Better Auth with the JWT plugin and Google provider
- **Payment:** Stripe Checkout (test mode)
- **Validation:** Zod
- **Hosting:** Vercel (client), Render or similar (server)

## Booking flow

`pending` → `approved` (seat `held`) → `paid` (seat `occupied`) → `completed` (seat `available`)

Other endings: `rejected`, `cancelled` and `expired`. An expired or cancelled hold frees the seat.

1. The student browses hostels, opens a details page and applies for a seat.
2. The manager approves or rejects the application.
3. The student pays through Stripe Checkout before the hold expires.
4. The webhook verifies the payment and marks the booking `paid`.
5. The manager marks the stay `completed`.

## Design decision: approval before payment

Students pay only after a manager approves. This avoids refunds for rejected applications. The trade-off is that an approved student may never pay, so the seat is held only until `paymentDueAt`.

## Authentication and token storage

1. After login, the client requests a JWT from `/api/auth/token`.
2. It sends the token as `Authorization: Bearer <token>`.
3. `verifyJWT` checks it against `/api/auth/jwks`, then `verifyRole` checks the role.
4. The server loads the user from the database, so blocks and role changes apply immediately.

The JWT is kept **in memory only**, so it is never stored in `localStorage`. The login session is an `httpOnly` cookie, which is used to get a new JWT after a reload or expiry. Secrets are stored in environment variables.

## Database

```mermaid
erDiagram
  USERS ||--o{ HOSTELS : manages
  HOSTELS ||--o{ ROOMS : has
  ROOMS ||--o{ SEATS : has
  USERS ||--o{ APPLICATIONS : submits
  SEATS ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o{ PAYMENTS : paid_by
  USERS {
    ObjectId _id PK
    string name
    string email UK
    string role "student manager admin"
    boolean isBlocked
    string gender
    string studentId
    string department
    string phone
  }
  HOSTELS {
    ObjectId _id PK
    ObjectId managerId FK
    string name
    string description
    string imageUrl
    string gender
    string address
    boolean isActive
  }
  ROOMS {
    ObjectId _id PK
    ObjectId hostelId FK
    string roomNumber
    int floor
    int capacity
    int seatFee "in poisha"
  }
  SEATS {
    ObjectId _id PK
    ObjectId roomId FK
    string label
    string status "available held occupied"
  }
  APPLICATIONS {
    ObjectId _id PK
    ObjectId studentId FK
    ObjectId seatId FK
    ObjectId reviewedBy FK
    string status
    int amount
    string rejectReason
    date paymentDueAt
  }
  PAYMENTS {
    ObjectId _id PK
    ObjectId applicationId FK
    int amount
    string currency
    string status
    string stripeSessionId UK
    string stripePaymentIntentId
    date paidAt
  }
```

Other collections: `session`, `account`, `verification` and `jwks` (Better Auth), plus `stripeEvents` to stop a webhook being processed twice.

## API routes

| Route | Access |
|---|---|
| `GET /api/hostels?search=&gender=&minFee=&maxFee=&sort=&page=&limit=` | Public |
| `GET /api/hostels/:id` | Public |
| `POST /api/hostels`, `PATCH`/`DELETE /api/hostels/:id` | Admin |
| `POST /api/rooms`, `PATCH`/`DELETE /api/rooms/:id` | Manager (own hostel) |
| `POST /api/applications`, `GET /api/applications/mine` | Student |
| `PATCH`/`DELETE /api/applications/:id` | Student (own, pending) |
| `PATCH /api/applications/:id/approve`, `/reject`, `/complete` | Manager (own hostel) |
| `POST /api/payments/checkout` | Student (own application) |
| `POST /api/payments/webhook` | Stripe (signature check) |
| `GET /api/payments/mine` | Student |
| `GET /api/payments` | Admin |
| `GET /api/users`, `PATCH /api/users/:id/role`, `/block` | Admin |
| `GET /api/stats/student`, `/manager`, `/admin` | Matching role |

## Business rules

- Users cannot choose their own role (`input: false` on the `role` field).
- A seat is held only if it is still `available`, using one atomic update.
- A student can have only one active (`pending`, `approved` or `paid`) application.
- A student can apply only to a hostel that matches their gender.
- The payment amount is read from the database, never from the browser.
- Only the webhook can mark a booking `paid`.
- The Checkout session expires with the seat hold.
- `paymentDueAt` is also checked on reads, in case the scheduled job was missed.
- Hostels and rooms with active bookings cannot be deleted.
- Seeded demo accounts cannot be blocked or demoted.
- The `next` redirect parameter accepts only paths within this site.

## Folder structure

### Server

```
server/
├── src/
│   ├── config/          env.ts, db.ts, stripe.ts
│   ├── lib/             auth.ts
│   ├── middleware/      verifyJWT.ts, verifyRole.ts, validate.ts, errorHandler.ts
│   ├── modules/
│   │   ├── user/        user.routes.ts, user.controller.ts, user.service.ts, user.schema.ts
│   │   ├── hostel/      hostel.model.ts, hostel.routes.ts, hostel.controller.ts,
│   │   │                hostel.service.ts, hostel.schema.ts
│   │   ├── room/        room.model.ts, seat.model.ts, room.routes.ts,
│   │   │                room.controller.ts, room.service.ts, room.schema.ts
│   │   ├── application/ application.model.ts, application.routes.ts, application.controller.ts,
│   │   │                application.service.ts, application.schema.ts
│   │   ├── payment/     payment.model.ts, stripeEvent.model.ts, payment.routes.ts,
│   │   │                payment.controller.ts, payment.service.ts, payment.webhook.ts
│   │   └── stats/       stats.routes.ts, stats.controller.ts, stats.service.ts
│   ├── jobs/            expireHolds.ts
│   ├── utils/           ApiError.ts, asyncHandler.ts, queryBuilder.ts
│   ├── routes.ts
│   ├── app.ts
│   └── server.ts
├── scripts/             seed.ts
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

### Client

```
client/
├── src/
│   ├── app/
│   │   ├── layout.tsx, page.tsx, globals.css, loading.tsx, error.tsx, not-found.tsx
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   └── complete-profile/page.tsx
│   │   ├── (public)/hostels/
│   │   │   ├── page.tsx
│   │   │   └── [hostelId]/page.tsx
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx
│   │   │   ├── student/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── applications/page.tsx
│   │   │   │   ├── applications/[applicationId]/page.tsx
│   │   │   │   ├── payments/page.tsx
│   │   │   │   └── profile/page.tsx
│   │   │   ├── manager/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── applications/page.tsx
│   │   │   │   ├── applications/[applicationId]/page.tsx
│   │   │   │   ├── rooms/page.tsx
│   │   │   │   ├── rooms/[roomId]/page.tsx
│   │   │   │   ├── residents/page.tsx
│   │   │   │   └── payments/page.tsx
│   │   │   └── admin/
│   │   │       ├── page.tsx
│   │   │       ├── users/page.tsx
│   │   │       ├── hostels/page.tsx
│   │   │       ├── hostels/new/page.tsx
│   │   │       ├── hostels/[hostelId]/edit/page.tsx
│   │   │       └── payments/page.tsx
│   │   └── payment/
│   │       ├── success/page.tsx
│   │       └── cancel/page.tsx
│   ├── components/
│   │   ├── ui/          Button, Input, Select, Table, Dialog, Badge
│   │   ├── layout/      Navbar.tsx, Sidebar.tsx
│   │   ├── auth/        LoginForm.tsx, RegisterForm.tsx, GoogleButton.tsx
│   │   ├── dashboard/   StatCard.tsx, StatsChart.tsx
│   │   ├── hostel/      HostelCard.tsx, HostelForm.tsx, RoomForm.tsx, SeatGrid.tsx,
│   │   │                SearchBar.tsx, Filters.tsx, Pagination.tsx
│   │   ├── application/ ApplyForm.tsx, ApplicationTable.tsx, ReviewDialog.tsx, StatusBadge.tsx
│   │   ├── payment/     PayButton.tsx, PaymentTable.tsx, HoldCountdown.tsx
│   │   └── states/      Skeleton.tsx, EmptyState.tsx, ErrorState.tsx
│   ├── lib/             api.ts, auth-client.ts, utils.ts, validations.ts
│   ├── types/           index.ts
│   └── proxy.ts
├── .env.local
├── next.config.ts       rewrites /api/* to the Express server
├── package.json
├── tsconfig.json
└── README.md
```

## Environment variables

**Server (`.env`)**

```
PORT=5000
MONGODB_URI=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
CLIENT_URL=http://localhost:3000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

`BETTER_AUTH_URL` is the client URL because auth requests go through the Next.js rewrite.

**Client (`.env.local`)**

```
API_URL=http://localhost:5000
```

## Run locally

1. In both `server` and `client`, run `npm install`.
2. Fill in the environment variables.
3. In `server`, run `npm run seed`, then `npm run dev`.
4. In `client`, run `npm run dev`.
5. Forward Stripe webhooks: `stripe listen --forward-to localhost:5000/api/payments/webhook`

## Seed data

- 1 admin, 2 managers and 6 students, created through Better Auth
- "Shapla Hall" (female) and "Meghna Hall" (male)
- 3 rooms per hostel, with 2 to 4 seats each
- Fees from ৳3,000 to ৳6,000, stored in poisha, currency `bdt`
- Applications in every status
- Stripe test card: `4242 4242 4242 4242`, any future date, any CVC

## Deployment

- Set the environment variables on both hosts, using the live URLs.
- Add `<client-live-url>/api/auth/callback/google` as a Google redirect URI.
- Add `<server-live-url>/api/payments/webhook` as a Stripe webhook endpoint.
- Reload a private route on the live site to confirm it still works.

## Build checklist

- [ ] Create both public repos, and commit after each working feature
- [ ] Auth, JWT and roles
- [ ] Hostels, rooms and seats
- [ ] Listing search, filter, sort and pagination
- [ ] Applications and approval
- [ ] Stripe payment and webhook
- [ ] Dashboards and stats
- [ ] Responsive states and deployment