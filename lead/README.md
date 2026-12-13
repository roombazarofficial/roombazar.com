# RoomBazar lead app

The app the restaurant sales team uses. A lead is a restaurant: it is added
and assigned to a field agent, the agent visits the owner and updates its
status, and once the owner takes one of the three website plans (Silver,
Gold, Platinum) the work is tracked to the finish, with the deposits taken on
the way and the agent's commission paid on it at the end. Lead admins run the
team and the plans. It uses the shared backend in `../backend`; there is no
separate API.

## Who signs in

Field agents and lead admins use the same sign-in page (`/login`). There is no
sign-up: every account is created by someone above it.

| Role | Created by | Can do |
| --- | --- | --- |
| `agent` (field agent) | a lead admin, in the **Agents** tab | Add leads; on **their own** leads, update the status, log visits, calls and notes, add documents, choose the plan and record work updates; see the plans and their own commission; dashboard of their own figures |
| `leadadmin` (lead admin) | a RoomBazar super admin, in the managing console (**Restaurant leads → Lead admins**) | Everything an agent can do, for **all** leads; add leads for themselves or any agent; reassign and delete leads; change a plan after the work has started; **edit the plans**; create, edit, reset and deactivate agent accounts; team dashboard with per-agent figures and commission |
| `superadmin` | (existing RoomBazar role) | Same as a lead admin |

A RoomBazar `admin` or `moderator` has no access to the lead app.

Deactivating an account, or resetting its password, signs that person out on
every device at once. Lead team sign-ins do not trigger the super admin login
alert emails.

## Statuses

| Status | Means |
| --- | --- |
| Pending | No decision yet: the owner has not been met, or is still thinking. New leads start here. |
| Interested | The owner is interested; the work has not started. |
| Open | The deal is agreed and the work has started. Track it with **Process**. |
| Closed | The work is finished. |
| Not interested | The owner said no. |

Pending, Interested and Open leads carry a follow-up date. The status changes
from the lead form, from **Update status** on the lead page (logging a visit,
call or note), or by closing the lead from Process at 100%.

## Plans and commission

Three website plans, on the **Plans** page and in a strip on the dashboard.
They start with this content, and a lead admin can change any of it (name,
badge, pitch, price, advance, commission, and the lines in each section):

| Plan | Price | Advance (50%) | Agent commission |
| --- | --- | --- | --- |
| Silver | ₹30,000 | ₹15,000 | 10% = ₹3,000 |
| Gold | ₹40,000 | ₹20,000 | 10% + ₹5,000 = ₹9,000 |
| Platinum | ₹50,000 | ₹25,000 | 15% = ₹7,500 |

Each plan lists what it includes under **Website**, **SEO**, **Digital
marketing**, **Deployment & hosting** and **Management & support**.
**Customer view** (`/plans?view=customer`) hides the commission, so an agent
can show the plans to the owner.

- **Choosing a plan**: in the lead form, or in the **Plan** card on the lead
  page. The lead keeps the plan's price, advance and commission as they were
  when it was chosen: editing a plan later changes it only for leads that
  choose it from then on. Choosing, changing or removing a plan is written
  into the lead's history.
- **Once the work has started** (Open or Closed), only a lead admin can
  change the plan, because it fixes the price and the commission. An agent can
  still add a plan to open work that has none.
- **Advance**: the Plan card and Process show the advance due against the
  deposits received, and the balance still to collect.
- **Commission** goes to the agent the lead is assigned to, and is earned when
  the lead is **Closed**. Until then it shows as pending.

## The lead form

Only the restaurant name is required. Everything else can be filled in later
from the lead's page:

- **Photos**: up to 8, shrunk on the phone to 1600 px and uploaded straight to
  Cloudinary.
- **Restaurant**: type, cuisine, seats.
- **Owner**: name, mobile (checked for duplicates), alternate number, email.
- **Location**: "Use my location" (GPS), address, area, city, pincode.
- **Documents**: FSSAI licence, GST certificate, trade licence, menu,
  agreement, owner ID proof, bank details / cheque, or other. A PDF or a photo
  (shrunk to 2400 px, so the print stays readable), up to 10 MB each and 20 per
  lead.
- **Status**: one of the five above, follow-up date, reason when not
  interested, notes.
- **Plan**: Not decided, Silver, Gold or Platinum, with the advance and the
  commission it means.
- **Assigned to**: lead admins only. The lead page also has a quick **Assign**
  box.

## Process: work updates

On an open lead, **Process** (on the lead page, and at the top of its edit
form) opens the work update form:

- **Work done now**: 0 to 100%, with a slider or 25 / 50 / 75 / 100.
- **Deposit received** (optional): whole rupees, paid by **Cash**, **Card** or
  **UPI**.
- **Receipt**: required for card and UPI (a slip photo, a screenshot or a PDF),
  optional for cash.
- **Note**, and at 100% **Work finished: close this lead**, which sets the
  status to Closed.

Every update goes into the lead's history. The lead page shows the latest
percent, the deposit total, and each payment with its method and receipt.
With a plan chosen, Process also shows how much of the advance is still due,
and warns before closing a lead whose price is not fully collected.

## Dashboard

- **Follow-ups due**: today's and overdue follow-ups.
- **Website plans**: price, advance and commission of each plan. Lead admins
  get the link to edit them.
- **Range and agent filters**: last 7, 30 or 90 days, or all time. Lead admins
  can also pick one agent.
- **Stat tiles**: leads added, visits and calls, interested, work started
  (now open or closed), deposits collected and commission earned (on leads
  closed in the range, with what open work will still earn), compared with
  the previous period.
- **Plans sold**: Silver, Gold and Platinum sold in the range (counted when
  the work starts) and what they sold for.
- **Commission by agent**: lead admins see each agent's commission earned in
  the range and pending on their open work.
- **Trend chart**: leads added and conversations per day. Longer ranges switch
  to weeks or months.
- **Breakdowns**: leads added by their status now, and visits and calls by
  the status they set.
- **Team**: lead admins see figures for each agent, including work started,
  deposits and commission.

Every chart has a table view. Days are counted in India Standard Time.

## Run locally

```bash
cp .env.example .env
npm install
npm run dev          # http://localhost:3200
```

The backend must be running, with `http://localhost:3200` in its
`CORS_ORIGINS`, and the schema pushed (`npm run db:push` in `backend/`) so
the lead collections and indexes exist, including `lead_plans` and its unique
index on the tier. The three plans are created with their default content the
first time anyone opens them; there is nothing to seed.

**Leads saved before the statuses changed** (new / follow-up / converted) no
longer load until they are moved over. After `db:push`, run once in
`backend/`:

```bash
npm run db:migrate-lead-statuses
```

It turns new and follow-up into Pending and converted into Open, and fills in
the new work fields. It is safe to run again.

Uploads (photos, documents, receipts) need the backend's Cloudinary settings,
the same ones listing photos use. Cloudinary can block PDF delivery on some
accounts: if an uploaded PDF does not open, turn on **Allow delivery of PDF and
ZIP files** under **Settings → Security** in the Cloudinary console.

First account: a super admin creates a lead admin in the managing console
(`/lead-admins`). The lead admin signs in here and creates the agents.

## API

All paths are under `/api` and use the cookie session (`rb_session`), like the
rest of RoomBazar. In the table, "team" means agents, lead admins and super
admins. Agents only ever see their own leads.

| Method | Path | Who |
| --- | --- | --- |
| GET | `/restaurant-leads?status=&query=&agentId=&due=1&page=&pageSize=` | team |
| GET | `/restaurant-leads/summary` | team |
| GET | `/restaurant-leads/stats?range=7\|30\|90\|all&agentId=` | team |
| POST | `/restaurant-leads/uploads/signature` (body `{ "purpose": "photo" \| "document" \| "receipt" }`) | team |
| POST | `/restaurant-leads` | team |
| GET / PATCH | `/restaurant-leads/:id` (`planTier` sets the plan) | team (reassigning, and changing the plan of open or closed work: lead admin) |
| DELETE | `/restaurant-leads/:id` | lead admin |
| POST | `/restaurant-leads/:id/activities` (visit, call or note; sets the status) | team |
| POST | `/restaurant-leads/:id/progress` (work update; open leads only) | team |
| GET | `/lead-plans` | team |
| PUT | `/lead-plans/:tier` (`silver`, `gold` or `platinum`; the whole plan) | lead admin |
| GET / POST | `/lead-agents` | lead admin |
| PATCH | `/lead-agents/:id` | lead admin |
| POST | `/lead-agents/:id/password` | lead admin |
| GET / POST | `/superadmin/lead-admins` | super admin |
| PATCH | `/superadmin/lead-admins/:id` | super admin |
| POST | `/superadmin/lead-admins/:id/password` | super admin |
