# Barangay Maduya Portal

The online portal of Barangay Maduya, City of Carmona, Cavite. Residents can request documents, report complaints, reserve the barangay court and follow barangay news and projects without going to the barangay hall. Barangay staff handle all of it from the same app. An AI assistant answers residents' and staff's questions in Filipino or English.

## Features

### Public site

- Landing page with the barangay's hotlines, email and address
- News and announcements, and Transparency (the barangay's projects and their budgets)
- About Us: barangay and SK officials, goal, mission and vision
- How-To Guide: what to bring, the fee and the steps for each service at the Barangay Hall
- Privacy policy and terms of use

Signed-in users are sent to the portal version of each page. The site can be switched between English and Filipino, which uses Google Translate.

### Residents

- **Verification:** residents fill in their profile and upload a valid ID, which the AI checks. They can enter the portal once their name and email match a record in the barangay's registry (RBIM).
- **Document requests:** Barangay Clearance, Certificate of Residency, Certificate of No Objection, Certificate of Indigency, Solo Parent Certification, Medical / Lab Assistance and Additional Transactions (Tel Net Tower and Fiber Optic Cable). Paid ones are paid through GCash with an uploaded receipt, and a clearance is free for some purposes and for PWDs, senior citizens, 4Ps members, solo parents and pregnant residents who upload proof. Requests go from Pending to Processing to Ready for Pickup to Claimed, and a pickup expires if it isn't claimed within 7 days.
- **Complaints:** pinned on a map, with an AI-suggested category and priority. When a new report is close to an open complaint about the same thing, the resident can follow that complaint and get its updates instead of filing a duplicate.
- **Court reservations:** from 8:00 AM to 10:00 PM except Fridays, priced with the barangay's day and night rates and paid through GCash. One that isn't approved before its date expires, and the barangay refunds it.
- **Ayuda:** the assistance programs they're on the masterlist of, with their stub number and whether it was claimed
- **Community Hub:** a map and directory of local businesses. Residents submit their own businesses, and an admin verifies them before they're listed.
- **News and Transparency:** reactions, comments and Facebook sharing
- **Notifications** whenever the barangay updates or deletes one of their submissions, in the portal and on their phone or computer if they turn those on
- **How-To Guide** for doing things in person at the Barangay Hall
- Light and dark mode, saved per account

### Barangay staff (admins)

- Review and update every submission. Each page has a review queue that opens the next submission to work on, and the home page shows a Needs Attention list.
- **Walk-ins:** encode any type of submission for a resident at the barangay hall, chosen from the RBIM, paid in cash or through GCash, with the status it already has. It goes to their account if they have one.
- **Payment receipts** are read by the AI, which refuses ones that are unreadable, already used, for less than the amount due or sent to someone else, and points out other problems to staff
- **Ayuda distribution:** build a program's masterlist from the RBIM per person, household or family, print it with its stubs, and record who claimed
- Post news and transparency projects
- AI response planning for complaints
- **Analytics:** monthly trends and breakdowns of requests, complaints, reservations, businesses and new users
- **User management:** view users and their profiles, ban residents, and browse the archive of deleted users
- **Barangay settings:** the RBIM (uploaded as a spreadsheet), officials, GCash number and account name, document fees, court rates, goal/mission/vision, contact details and the AI assistant's knowledge base (PDFs)

Super admins can also change roles, ban admins, delete users and their data, and read the **audit logs** of every admin action.

### AI assistant

A chat widget on every portal page that:

- answers questions from the barangay's uploaded PDFs (retrieval with pgvector) and its current settings
- looks up live data: the user's own submissions, court availability and fees, local businesses (nearest first, with whether they're open now), news and projects. Admins can also ask about any submission, ayuda programs, RBIM totals, workload, analytics and audit logs.
- links to the right page or form, with the details the user already gave filled in
- does things for the user after they confirm on a card, such as requesting a certificate, or for admins, changing a submission's status, posting news and preparing ayuda programs
- drafts announcements, replies and complaint descriptions
- turns away insulting, hateful, profane, sexual or harmful messages and attempts to change its rules, while still helping people who report abuse
- accepts voice input

See [docs/ai-assistant.md](docs/ai-assistant.md) for how it works.

## Tech stack

| Area | Tools |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, server actions), React 19, TypeScript |
| UI | Tailwind CSS v4, [shadcn/ui](https://ui.shadcn.com), lucide-react, Recharts, Motion, sonner |
| Auth | [Clerk](https://clerk.com) |
| Database | [Neon](https://neon.tech) Postgres with pgvector, [Drizzle ORM](https://orm.drizzle.team) |
| Data fetching | TanStack React Query |
| Forms | React Hook Form, Zod |
| File storage | Cloudflare R2 (presigned URLs) |
| Maps | Google Maps through `@vis.gl/react-google-maps` |
| AI | [Vercel AI SDK](https://ai-sdk.dev) with OpenAI (`gpt-6-luna`, `text-embedding-3-small`, `gpt-4o-mini-transcribe`), LangChain text splitters, unpdf |
| Notifications | Web Push (`web-push` and a service worker) |
| Spreadsheets | SheetJS (`@e965/xlsx`) |
| Translation | Google Translate widget |
| Hosting | Vercel, with two daily cron jobs |

## Getting started

### Prerequisites

- Node.js 20 or later
- Accounts for Clerk, Neon, Cloudflare R2, Google Cloud (Maps) and OpenAI

### 1. Install

```bash
git clone https://github.com/FrancisAbainza/barangai.git
cd barangai
npm install
```

### 2. Environment variables

Create a `.env` file in the project root:

```bash
# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CLERK_WEBHOOK_SIGNING_SECRET=

# Neon Postgres
DATABASE_URL=

# Cloudflare R2
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=

# Google Maps
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=

# OpenAI
OPENAI_API_KEY=

# Phone notifications (Web Push)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=

# Cron jobs
CRON_SECRET=
```

- Generate the two VAPID keys with `npx web-push generate-vapid-keys`. Without them, notifications only appear inside the portal.
- `CRON_SECRET` is any long random string. Vercel sends it with each cron request, and the cron routes refuse to run without it.

### 3. Database

Enable pgvector in your Neon database (Neon's SQL editor works):

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Then create the tables from the schema in `src/db/schema.ts`:

```bash
npx drizzle-kit push
```

Tables are synced with `push`. Don't run `drizzle-kit generate`: the `drizzle/` folder only holds the pgvector migration, so `generate` would write a migration that recreates every table.

### 4. Clerk

1. **Session token:** in the Clerk Dashboard, go to **Sessions → Customize session token** and add the following, so the app can read each user's role:

   ```json
   {
     "metadata": "{{user.public_metadata}}"
   }
   ```

2. **Webhook:** add an endpoint at `https://<your-domain>/api/webhooks/clerk` subscribed to `user.created`, `user.updated` and `user.deleted`, and put its signing secret in `CLERK_WEBHOOK_SIGNING_SECRET`. It keeps the user archive that Analytics and the deleted-users list use, and rechecks a resident's verification when their name or email changes. For local development, expose port 3000 with a tunnel such as ngrok.
3. **First super admin:** sign up in the app, then set your user's public metadata in the Clerk Dashboard to:

   ```json
   { "role": "superadmin" }
   ```

   From then on, roles can be changed in the app's User Management page. Users without a role are residents.

If users signed up before the webhook was set up, add them to the archive once with:

```bash
npm run backfill:user-snapshots
```

### 5. Cloudflare R2

Create a bucket and an API token with read and write access to it. Files are uploaded straight from the browser with presigned URLs, so add a CORS rule to the bucket that allows `GET` and `PUT` from your app's origin (e.g. `http://localhost:3000`).

### 6. Google Maps

Enable the **Maps JavaScript API**, **Geocoding API** and **Routes API** (for the Community Hub's directions) for your API key, and create a **Map ID** in Google Cloud's Map Management.

### 7. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 8. Barangay Settings

Sign in as an admin and open **Barangay Settings** in the portal:

1. **Upload the RBIM workbook.** Until then, no resident can be verified, so none can enter the portal. The records go in a sheet named `Sheet1`, with the column names from `src/lib/excel/rbim.ts` in the first row. Each upload replaces all the records.
2. **Enter the GCash number and account name.** Payment receipts are checked against them.
3. Check the fees and court rates, add the officials, and upload the PDFs the assistant should answer from, such as the [user manual (knowledge base)](docs/barangay-maduya-portal-user-manual-knowledge-base.pdf).

## Deployment

The app runs on Vercel. Set the same environment variables there, and add the production domain to the R2 bucket's CORS rule and the Clerk webhook.

`vercel.json` schedules two daily cron jobs. Times are in UTC, and on the Hobby plan a job can start at any time within its hour.

| Route | Schedule | What it does |
|---|---|---|
| `/api/cron/expire-document-requests` | 00:00 (8:00 AM in the Philippines) | Marks pickup requests `Expired` after 7 days in Ready for Pickup |
| `/api/cron/expire-court-reservations` | 16:00 (midnight in the Philippines) | Marks court reservations `Expired` if they're still Pending when their date passes |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server on port 3000 |
| `npm run build` | Production build, which is also the type check |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run backfill:user-snapshots` | Copy existing Clerk users into `user_snapshots` (one-time) |
| `npx drizzle-kit push` | Sync the schema to the database |
| `npx drizzle-kit studio` | Open a database GUI |

`npm install` also runs `scripts/patch-next-themes.mjs`, which patches `next-themes` and fails if an upgrade changes the code it patches.

## Project structure

```
src/
├── app/
│   ├── (public)/        # Public pages
│   ├── (legal)/         # Privacy policy and terms of use
│   ├── portal/          # Pages for signed-in residents and staff
│   ├── verification/    # Where residents complete their profile before entering the portal
│   ├── ayuda-print/     # Printable ayuda masterlists and stubs
│   └── api/             # R2 files, chat, Clerk webhook and cron jobs
├── actions/             # Server actions: queries, Clerk lookups and authorization, one file per domain
├── components/          # UI, one folder per domain (dialogs, forms, tables, map views)
│   └── ui/              # shadcn/ui components
├── db/                  # Drizzle schema and Neon client
├── features/
│   └── assistant/       # The AI assistant: chat UI, prompts, tools and actions
├── hooks/
├── lib/                 # Shared helpers
│   ├── pages/           # Labels, badges, reference numbers and rules, one file per domain
│   └── excel/           # Reading the RBIM spreadsheet
├── schemas/             # Zod schemas for the forms
└── proxy.ts             # Clerk middleware: sign-in and role checks per route

docs/                    # Documentation and the user manuals
public/sw.js             # Service worker for phone notifications
scripts/                 # The user backfill and the next-themes patch
vercel.json              # Cron schedules
```

## Documentation

- [CLAUDE.md](CLAUDE.md): the architecture and the rules to follow when changing the code
- [Walkthroughs](docs/walkthroughs/): the main flows traced through the code in the order it runs: [document requests](docs/walkthroughs/document-requests.md), [complaints](docs/walkthroughs/complaints.md), [court reservations](docs/walkthroughs/court-reservations.md), [Community Hub businesses](docs/walkthroughs/community-hub-businesses.md), [ayuda distribution](docs/walkthroughs/ayuda-distribution.md), [phone notifications](docs/walkthroughs/phone-notifications.md) and [the assistant](docs/walkthroughs/ai-assistant.md)
- [AI features](docs/ai-features.md): every place the app uses OpenAI
- [User manual (PDF)](docs/barangay-maduya-portal-user-manual.pdf): a short manual with screenshots, for residents and admins to read
- [User manual (knowledge base) (PDF)](docs/barangay-maduya-portal-user-manual-knowledge-base.pdf): the detailed manual the AI Assistant answers from
- [AI assistant](docs/ai-assistant.md): how the assistant is put together and how to add forms, pages, tools and actions
- [AI assistant prompts](docs/ai-assistant-prompts.md): sample messages for testing the assistant

## Author

[Francis Rafael Abainza](https://francis-abainza-portfolio.vercel.app/)
