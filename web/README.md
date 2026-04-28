# Phasmida Public Platform — NextJS Frontend & Backend

A modular, multilingual NextJS application serving as the public face of Phasmida Smart Cloud.

## Features

- ✅ **Multilingual** — Path-based routing: `/hr` and `/en`
- ✅ **Modular Components** — Reusable UI primitives and homepage sections
- ✅ **Public APIs** — Content delivery and form submissions
- ✅ **Direct Auth Integration** — Calls core Smart Cloud API directly from frontend
- ✅ **MongoDB Backend** — Separate data ownership from core API
- ✅ **Plain JavaScript** — No TypeScript, simple and maintainable

## Quick Start

### Prerequisites

- Node.js 18+ and npm
- MongoDB running locally (for backend APIs)
- Core Smart Cloud API running (for auth integration)

### Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```

   Contact form notifications require SMTP configuration in `.env`:
   `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, and `CONTACT_SUPPORT_EMAIL`.

3. **Start development server:**
   ```bash
   npm run dev
   ```

   Open http://localhost:3000 in your browser.

4. **Verify health:**
   ```bash
   curl http://localhost:3000/api/v1/health
   ```

## Project Structure

```
web/
├── app/                      # NextJS App Router
│   ├── api/v1/              # Backend API routes
│   ├── [locale]/            # Locale-specific routes (hr, en)
│   └── layout.js            # Root layout
├── components/              # Reusable React components
├── lib/                     # Utilities
│   ├── config.js            # Environment configuration
│   └── mongo.js             # MongoDB connection
├── docs/                    # Documentation
│   └── ARCHITECTURE_BOUNDARY.md
└── .env                    # Local config (don't commit)
```

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Build for production
- `npm start` — Start production server
- `npm run lint` — Run ESLint

## Internal API Protection

- Routes under `/api/internal/*` are protected by a shared secret.
- Set `INTERNAL_API_KEY` in your `.env`.
- Send header `x-internal-api-key: <INTERNAL_API_KEY>` when calling internal routes.
- Example internal endpoint: `/api/internal/health`.

## Architecture

**Core API owns:** Authentication, users, devices, telemetry
**NextJS owns:** Blog, products, forms, analytics events

See `docs/ARCHITECTURE_BOUNDARY.md` for complete boundary rules.

## Resources

- [Architecture Boundary Documentation](./docs/ARCHITECTURE_BOUNDARY.md)
- [NextJS Documentation](https://nextjs.org/docs)
- [MongoDB Node Driver](https://www.mongodb.com/docs/drivers/node/)
