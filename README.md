# Construction Budget System (MVP)

A web app for building construction budgets ("orçamentos de obras") in the format used by Brazilian public-works engineers: works → budgets → stages → line items, with automatic numbering and totals.

**Live version:** https://orcamento-obras-five.vercel.app/ *(access is by invitation only; accounts are created by the administrator)*
**Try it:** log in with `demo@orcamento-obras.com` / password `654321` (sample data, fictitious values).

> The user interface is in Brazilian Portuguese.

## What it does

- Log in with e-mail and password (no public sign-up).
- Register **works** (obras) with name and address.
- Create **budgets** (orçamentos) for each work.
- Organize each budget in **stages** (etapas), with one level only.
- Add **line items** with source (e.g. SINAPI), code, base date (MM/YYYY), description, unit, quantity and unit price.
- View the budget as a spreadsheet: automatic numbering (1, 1.1, 1.2…), item totals, stage subtotals and a grand total.

### Calculation rules

- Item total = `ROUND(quantity × unit price; 2)`, the same as Excel's `ARRED`.
- Subtotals and totals add up the **rounded** item totals.
- Totals and numbering are **never stored**. They are always calculated by the database.
- Each user sees only their own data. This is enforced by the database (Row Level Security), not just by the screen.

## Tech stack

| Layer | Tool |
|---|---|
| Frontend | React + Vite |
| Backend / database | Supabase (PostgreSQL, Auth, Row Level Security) |
| Hosting | Vercel |
| Version control | Git + GitHub |

## Project structure

```
orcamento-obras/
├── app/                  # React app (Vite)
│   ├── src/
│   │   ├── App.jsx       # chooses which screen to show
│   │   ├── supabase.js   # database connection
│   │   ├── formatar.js   # Brazilian number/currency format
│   │   └── telas/        # screens: Login, Obras, Obra, Orcamento
│   └── .env.local        # secret settings (NOT in Git)
├── supabase/
│   └── schema.sql        # tables, views, rules and permissions
├── spec.md               # WHAT the system must do (rules and acceptance criteria)
├── plan.md               # HOW it is built
├── tasks.md              # build order (T01–T20)
└── AGENTS.md             # rules for the AI coding agent
```

This project was built with **Spec-Driven Development**: the specification ([spec.md](spec.md)) came first, and every feature was tested against its acceptance criteria.

## How to run it locally

Requirements: [Node.js](https://nodejs.org) and access to the Supabase project.

1. Clone the repository and enter the app folder:
   ```
   git clone https://github.com/andre-nmachado/orcamento-obras.git
   cd orcamento-obras/app
   ```
2. Install the dependencies:
   ```
   npm install
   ```
3. Create a file called `.env.local` inside `app/` with:
   ```
   VITE_SUPABASE_URL=your-project-url
   VITE_SUPABASE_ANON_KEY=your-publishable-key
   ```
   Both values are in the Supabase dashboard. Never use the `service_role` key here.
4. Start the development server:
   ```
   npm run dev
   ```
5. Open http://localhost:5173.

To stop the server, press `Ctrl + C` in the terminal.

## Saving changes (Git)

Run these from the project root (`orcamento-obras`), not from `app`:

```
git status
git add .
git commit -m "T0X: short description"
git push
```

Every `git push` to `main` automatically publishes a new version on Vercel, so only push code that has been tested.

## Database

The full database setup is in [supabase/schema.sql](supabase/schema.sql). It runs in the Supabase SQL Editor. Works and budgets cannot be deleted through the system; this is by design.

## Out of scope (planned for v2)

SINAPI/ORSE import, BDI, cost compositions, user profiles and sharing, sub-stages, Excel/PDF export, schedules (cronograma, S-curve).

## Author

André Naves Machado, civil engineer.
