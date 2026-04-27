---
title: "Phasmida NextJS Public Platform — Epics and Stories v1"
version: "1.0-draft"
date: "2026-04-27"
status: "draft"
author: "Marko + Copilot"
relates-to: "prd-phasmida-nextjs-public-platform-v1.md"
---

# Phasmida NextJS Public Platform — Epics and Stories v1

## Epic 1: Platform Foundation and Boundaries

### Story 1.1: Setup NextJS App Baseline with App Router and Plain JS

**Objective:** Bootstrap a production-ready NextJS project with App Router, plain JavaScript (no TypeScript), and baseline folder structure for modular components and API routes.

**Acceptance Criteria:**
- NextJS project bootstrapped and runs locally with `npm run dev`
- No TypeScript dependency in source code; `.js` and `.jsx` files only
- Folder structure prepared:
  - `app/` — App Router pages and routes
  - `app/api/v1/` — backend API routes
  - `components/` — reusable React components
  - `lib/` — utilities and helpers
  - `lib/mongo.js` — MongoDB connection setup
  - `public/` — static assets
- `.env.local.example` file documents required environment variables
- Basic linting and formatting configured (ESLint, Prettier)
- Git initialized and first commit includes baseline structure

**Technical Notes:**
- Use Next.js 15.x with App Router (not Pages Router)
- Plain JavaScript: no `tsconfig.json`, `next.config.js` only
- Package dependencies: next, react, react-dom, mongodb client
- Avoid TypeScript types; use JSDoc comments for documentation

**Definition of Done:**
- Project runs without errors
- Can add a simple test page and see it render in browser
- Structure is ready for team collaboration

---

### Story 1.2: Define Architecture Boundary and Ownership Documentation

**Objective:** Create and approve explicit documentation that defines the separation between core API and NextJS backend, preventing auth model duplication and establishing data ownership rules.

**Acceptance Criteria:**
- `docs/ARCHITECTURE_BOUNDARY.md` document created with:
  - Clear ownership matrix showing which domain owns each responsibility
  - Explicit prohibition on auth/JWT/users logic in NextJS backend
  - Allowed collection list for NextJS backend (blog_posts, products, waitlist_entries, etc.)
  - Prohibited collection list (users, email_verification_tokens, devices, telemetry)
  - Example of correct vs. incorrect data ownership patterns
- Document approved by architecture owner
- PR template updated to include boundary check
- Code review checklist includes: "No auth duplication? No core API collection writes?"

**Technical Notes:**
- Document should reference exact core API routes and their ownership
- Include MongoDB collection naming conventions for clarity
- Add visual diagram of domain separation if possible

**Definition of Done:**
- Boundary document is in version control
- Team is aware of the rules via PR template
- No story can be marked done if it violates boundary

---

### Story 1.3: Implement Environment Configuration Strategy

**Objective:** Establish a robust environment variable strategy that supports dev/staging/production deployments and fails fast on missing required configuration.

**Acceptance Criteria:**
- `.env.local.example` file documents all required keys:
  - `NEXT_PUBLIC_SITE_URL` — public website base URL
  - `NEXT_PUBLIC_CORE_API_BASE_URL` — core API base URL
  - `NEXT_PUBLIC_SMART_CLOUD_APP_URL` — Smart Cloud dashboard URL
  - `MONGODB_URI` — MongoDB connection string (secrets not exposed to client)
  - `MONGODB_DB_NAME` — database name
  - `JWT_SECRET` — (if needed for any internal operations)
- Startup validation function checks for required env vars and exits with clear error message if missing
- Environment-specific config function returns correct URLs per env (dev/stage/prod)
- Build process fails if required env vars missing
- No secrets committed to version control

**Technical Notes:**
- Use `process.env` with `NEXT_PUBLIC_*` prefix for client-side variables
- Server-side variables kept secret in `.env` (not committed)
- Create `lib/config.js` export function that returns all env config
- Use `lib/config.js` everywhere instead of direct `process.env` access

**Definition of Done:**
- Deployment to dev/staging/production works without configuration errors
- Onboarding developer can follow `.env.local.example` and get running locally
- Secrets are never exposed in client bundles or logs

---

## Epic 2: NextJS Backend Public Data Layer

### Story 2.1: Create Mongo Connection Layer for NextJS Backend

**Objective:** Establish a stable MongoDB connection for the NextJS backend with proper lifecycle management, error handling, and retry strategy.

**Acceptance Criteria:**
- `lib/mongo.js` module exports:
  - `async function getDatabase()` — returns connected MongoDB database object
  - Connection pooling configured for server runtime
  - Automatic retry on transient failures (up to 3 attempts with exponential backoff)
  - Error handling: logs connection errors, surfaces meaningful error messages
- Connection lifecycle:
  - Connects on first request (lazy connection)
  - Maintains single connection instance across requests
  - Graceful shutdown on server stop
- Tests verify:
  - Connection succeeds with valid URI
  - Connection fails with clear error if URI invalid
  - Retry logic works on transient failures
  - Singleton behavior (multiple calls return same connection)

**Technical Notes:**
- Use `mongodb` npm package (not ODM like Mongoose)
- Implement singleton pattern to avoid connection pool exhaustion
- Add health check endpoint `/api/v1/health` that tests Mongo connectivity

**Definition of Done:**
- Backend API routes can call `getDatabase()` and query collections
- Health check endpoint available and working
- No connection pool leaks or "too many open connections" errors

---

### Story 2.2: Implement Public Content Read APIs for Blog and Products

**Objective:** Deliver REST endpoints for frontend to fetch blog posts, categories, and product data needed for homepage and content pages.

**Acceptance Criteria:**
- Endpoints implemented:
  - `GET /api/v1/blog/categories` — returns all blog categories with metadata
  - `GET /api/v1/blog/posts?category=Knowledge&locale=en&limit=10` — list blog posts with optional filters
  - `GET /api/v1/blog/posts/[slug]` — fetch single blog post by slug
  - `GET /api/v1/products?category=smart-components&locale=en` — list products
  - `GET /api/v1/products/[id]` — fetch single product
- Response schema:
  - Status 200 on success with JSON data
  - Status 404 if resource not found
  - Status 500 with error message on server error
  - Schema validation ensures consistent response structure
- Performance:
  - Queries use indexes on common filters (locale, category, slug)
  - Response time < 200ms for 95th percentile
  - Caching strategy documented (ETags or Cache-Control headers)
- Localization:
  - All content fields include locale-specific versions
  - Fallback to EN if HR translation missing

**Technical Notes:**
- No authentication required for read endpoints (public content)
- Implement schema validation for responses using zod or joi
- Add query parameter validation (prevent injection)
- Use MongoDB projection to exclude internal fields from responses

**Definition of Done:**
- Frontend can fetch and display blog posts and products
- Requests complete within performance targets
- No N+1 query problems or missing indexes
- Schema validation passes on all responses

---

### Story 2.3: Implement Public Form Write APIs with Validation and Rate Limiting

**Objective:** Deliver POST endpoints for public form submissions (waitlist, contact, BYOH, newsletter) with input validation, anti-spam, and rate limiting.

**Acceptance Criteria:**
- Endpoints implemented:
  - `POST /api/v1/forms/waitlist` — submit Smart Components waitlist entry
  - `POST /api/v1/forms/contact` — submit contact form
  - `POST /api/v1/forms/byoh-interest` — submit BYOH API interest
  - `POST /api/v1/forms/newsletter` — subscribe to newsletter
- Request validation:
  - Email format validation
  - Required fields enforced
  - String length limits enforced
  - HTML/script injection prevention (sanitization)
- Rate limiting:
  - 10 requests per minute per IP address
  - 429 Too Many Requests response when limit exceeded
  - Rate limit headers included in response
- Data persistence:
  - Submissions stored in appropriate Mongo collections (waitlist_entries, contact_submissions, byoh_leads, newsletter_subscriptions)
  - Timestamp and source IP recorded
  - Duplicate detection (don't store same email twice in 24 hours for newsletter)
- Response:
  - 201 Created on success with confirmation message
  - 400 Bad Request with field-level error messages on validation failure
  - 429 Too Many Requests on rate limit exceeded
  - 500 Internal Server Error if database write fails

**Technical Notes:**
- Use zod or joi for schema validation
- Implement rate limiting middleware (e.g., express-rate-limit ported to Next.js)
- Email sanitization using library like email-validator
- HTML escape all text inputs before storage

**Definition of Done:**
- Form submissions persist to database correctly
- Invalid inputs rejected with clear error messages
- Rate limiting works and prevents spam
- Team can review submissions in MongoDB

---

## Epic 3: Core API Auth Integration

### Story 3.1: Implement Register/Login/Verify Integration in Frontend Flows

**Objective:** Integrate direct calls to existing core API auth endpoints in NextJS frontend, handling success and error states appropriately.

**Acceptance Criteria:**
- Register flow:
  - Frontend form collects email and password
  - `POST /auth/register` called directly to core API (no proxy)
  - Success: confirmation message shown, redirect to verify email page
  - Error 409: "Email already registered" message shown
  - Error 5xx: fallback message with retry option
- Login flow:
  - Frontend form collects email and password
  - `POST /auth/login` called to core API
  - Success: JWT stored securely (httpOnly cookie or encrypted storage), redirect to dashboard or home
  - Error 401: "Invalid email or password" message
  - Error 403: "Email not verified" message with link to verification page
  - Error 429: rate limit message with cool-down guidance
  - Error 5xx: fallback unavailable message
- Email verification flow:
  - `GET /auth/verify-email?token=xyz` called from email link
  - Success: confirmation shown, option to proceed to login
  - Error: retry option and support contact provided
- UI error states:
  - Centralized error state model (not scattered across forms)
  - Consistent error message styling and placement
  - Clear error classification (validation vs. rate limit vs. server error)

**Technical Notes:**
- Direct calls from client (use Next.js server actions or fetch from client)
- CORS properly configured on core API to allow public domain
- No auth logic implemented in NextJS backend (all calls direct)
- Use React state or context to manage auth state

**Definition of Done:**
- User can register, verify email, and login via public website
- All error scenarios handled gracefully
- No auth credentials stored in frontend code or exposed in logs

---

### Story 3.2: Implement Login CTA and Fallback Behavior Across Pages

**Objective:** Ensure login entry point is persistent across all pages and handles core API unavailability gracefully.

**Acceptance Criteria:**
- Login CTA visible in:
  - Header navigation (all pages)
  - Mobile drawer menu
  - Footer (optional secondary placement)
- Behavior when core API available:
  - Click navigates to `/[locale]/login` page
  - Login form submission goes to core API
- Behavior when core API unavailable:
  - Click shows message: "Smart Cloud is currently unavailable. Please try again in a few minutes."
  - Manual retry button provided
  - Status page link provided (if available)
- Redirect after successful login:
  - User redirected to Smart Cloud dashboard app at configured URL
  - JWT sent securely (cookie or URL param if needed)
- UI/UX:
  - Login button is always prominent and accessible
  - Error message is non-blocking and dismissible
  - Loading state shown during submission

**Technical Notes:**
- Health check function pings core API at startup and periodically
- Cached availability status prevents constant failed requests
- Use React state to toggle fallback UI
- Consider adding offline detection for better UX

**Definition of Done:**
- Login CTA works when core API available
- Fallback message shows when core API unavailable
- User can retry after service recovers
- No CORS errors or mixed content warnings

---

### Story 3.3: Add Auth Observability Events

**Objective:** Instrument the authentication flow to capture key events for conversion funnel analysis and troubleshooting.

**Acceptance Criteria:**
- Events captured:
  - `login_page_viewed` — user navigates to login page
  - `login_form_submitted` — user clicks submit on login form
  - `login_success` — user successfully logged in (redirect initiated)
  - `login_failed` — login request failed (includes error code)
  - `login_redirect_initiated` — redirect to Smart Cloud dashboard started
  - `login_redirect_success` — redirect completed successfully
  - `login_redirect_failed` — redirect failed or timed out
  - `register_page_viewed`
  - `register_form_submitted`
  - `register_success`
  - `register_failed` — includes error code
  - `verify_email_page_viewed`
  - `verify_email_success`
  - `verify_email_failed`
- Event schema (consistent across all events):
  - `event_name` — string
  - `timestamp` — ISO 8601 datetime
  - `user_id` — null until login (then set)
  - `session_id` — unique session identifier
  - `error_code` — null on success, error code on failure
  - `metadata` — additional context (form field that failed, redirect destination, etc.)
- Transmission:
  - Events sent to `/api/v1/events` endpoint (NextJS backend)
  - Batched if possible (don't fire per keystroke)
  - Failures don't block user experience (async, no await)

**Technical Notes:**
- Implement events in UI forms and redirect logic
- Use library like `segment` or custom wrapper for event tracking
- Ensure event data doesn't leak PII
- Log events to MongoDB `web_events` collection

**Definition of Done:**
- Login funnel can be analyzed from captured events
- Team can troubleshoot auth failures using event logs
- No PII exposed in event logs

---

## Epic 4: Homepage Modularization

### Story 4.1: Build Shared UI Primitives

**Objective:** Create a set of reusable, low-level React components that form the foundation for homepage sections and other pages.

**Acceptance Criteria:**
- Components implemented:
  - `Button` — variants: primary, ghost-light, ghost-dark, small; sizes and hover states
  - `Card` — wrapper with border, shadow, padding; optional image slot
  - `Section` — page section wrapper with padding and optional dark background
  - `SectionHeader` — label + h2 title + optional description
  - `Grid` — responsive grid that adapts columns: 4 → 2 → 1 on desktop → tablet → mobile
  - `Image` — optimized image wrapper with next/image and lazy loading
  - `Pill` — badge component with background and text styling
  - `InlineLink` — text link with icon and hover effect
- Styling:
  - CSS Modules or Tailwind (per team choice) with design tokens
  - Design tokens for colors, spacing, typography, breakpoints
  - All components export CSS modules per component
  - No hardcoded colors or spacing
- Documentation:
  - Each component has JSDoc comments
  - Visual guide or Storybook available for team reference
- Testing:
  - Snapshot tests for each component
  - Prop validation tests (e.g., button variant prop only accepts valid values)

**Technical Notes:**
- Use plain JavaScript, no TypeScript
- Avoid CSS-in-JS (use CSS Modules for scoping)
- Keep components small and composable
- No external UI library dependency (build custom primitives)

**Definition of Done:**
- Primitives are reusable across multiple pages without modification
- Designer can review and approve visual appearance
- Team has reference for using primitives correctly

---

### Story 4.2: Build Homepage Sections as Independent Modules

**Objective:** Extract homepage sections from prototype into modular React components that accept data props instead of having hardcoded content.

**Acceptance Criteria:**
- Components implemented (one per story acceptance or as sub-tasks):
  - `Hero` — hero section with background image, title, subtitle, CTA buttons
  - `SmartCloudPillars` — 4-card grid showcasing Smart Cloud value
  - `ProblemSplit` — 2-column split with text and visual panes
  - `UseCases` — 3-card grid for use case scenarios
  - `BlogHighlights` — featured blog posts carousel or grid
  - `SmartComponents` — product grid for Smart Components
  - `BioShop` — product grid for Bio Shop items
  - `DevelopersTeaser` — developer section teaser with code example
  - `AboutFounder` — about section with photo and founder story
  - `TrustBar` — metrics/trust indicators
  - `FinalCTA` — call-to-action buttons (3-option layout)
- Props-based rendering:
  - Each component accepts data via props (no inline content)
  - Localization: each component accepts content in current locale
  - Image props include alt text and src
  - CTA buttons accept target URLs and labels
- Styling:
  - Components preserve visual appearance from prototype
  - Responsive behavior matches prototype (4 col → 2 → 1, etc.)
  - Hover effects and animations preserved
- Testing:
  - Snapshot tests with sample data
  - Responsive behavior tested on multiple breakpoints

**Technical Notes:**
- Components export a main component and a data shape definition (JSDoc)
- Use prototype CSS as reference for styling (migrate to CSS Modules)
- Keep animation logic simple (CSS animations over Framer Motion if possible)
- Accessibility: ensure WCAG compliance (alt text, focus, keyboard nav)

**Definition of Done:**
- All prototype sections have corresponding React components
- Components render correctly with different content
- No hardcoded content in components

---

### Story 4.3: Compose Homepage from Modules and API-Backed Content

**Objective:** Assemble the homepage from modular section components, pulling real content from MongoDB and handling localization.

**Acceptance Criteria:**
- Homepage routes:
  - `/en` → English homepage
  - `/hr` → Croatian homepage
  - `/` → detects locale from headers, redirects to appropriate `/[locale]` route
- Rendering pipeline:
  - Fetch required data from NextJS backend APIs at build time (ISR) or runtime (SSR)
  - Compose sections in order: Header, Hero, SmartCloudPillars, ProblemSplit, UseCases, BlogHighlights, SmartComponents, BioShop, DevelopersTeaser, AboutFounder, TrustBar, FinalCTA, Footer
  - Pass fetched data as props to each section component
  - Handle missing data gracefully (show fallback or skip section)
- Language switching:
  - User can toggle between HR/EN via header language toggle
  - Selection persists across navigation
  - URL updates to reflect locale
- Responsive behavior:
  - Mobile: single column, stacked sections
  - Tablet: 2-column grids where applicable
  - Desktop: full width with 3-4 column grids
- Performance:
  - Page renders within 3 seconds on 4G network
  - Images lazy loaded below the fold

**Technical Notes:**
- Use Next.js `generateStaticParams` for localized homepage variants
- Use ISR (Incremental Static Regeneration) to keep content fresh
- Implement error boundary for component failures
- Add loading skeleton if content fetch is slow

**Definition of Done:**
- Homepage displays correctly in both languages
- All sections render with real content from Mongo
- Mobile and desktop layouts work as expected
- Performance targets met

---

## Epic 5: Public Routes and Content Experience

### Story 5.1: Build Smart Cloud, Developers, Blog, Shop, About, Contact Routes

**Objective:** Create the main public pages with proper routing, localization, and navigation consistency.

**Acceptance Criteria:**
- Routes implemented under both `/en` and `/hr` prefixes:
  - `/[locale]/smart-cloud` — Smart Cloud landing page
  - `/[locale]/developers` — Developer overview page (links to API docs, BYOH)
  - `/[locale]/blog` — blog listing page with category filter
  - `/[locale]/shop` — shop listing page with product categories
  - `/[locale]/about` — about/founder page
  - `/[locale]/contact` — contact form page
- Shared layout:
  - Header navigation consistent across all routes
  - Footer consistent across all routes
  - Mobile menu functional on all routes
  - Language toggle works on all routes
- Navigation:
  - Main nav links (Home, Smart Cloud, Developers, Blog, Shop, About)
  - Breadcrumb or page title for context
  - Active link indicator in nav
  - Mobile drawer shows same links as header nav
- Localization:
  - Page titles and headings localized
  - Form labels and placeholder text localized
  - All content fetched in user's locale
  - Fallback to EN if HR missing

**Technical Notes:**
- Use Next.js App Router for dynamic route segments `[locale]`
- Create reusable `Layout` component for shared header/footer/nav
- Implement language detection in root layout
- Use middleware for locale redirect logic

**Definition of Done:**
- All main routes accessible and render correctly
- Navigation works consistently across all pages
- No dead links or 404s on intended routes

---

### Story 5.2: Implement Blog Listing and Detail Page Content Flow

**Objective:** Deliver full blog experience with listing, filtering, and detail page views.

**Acceptance Criteria:**
- Blog listing page (`/[locale]/blog`):
  - Display paginated list of blog posts (10 per page)
  - Category filter (dropdown or tabs): Knowledge, Species, Materials, Substrate & Soil, Sterilization Methods, Field Notes, Smart Cloud Insights
  - Search by title or excerpt (optional)
  - Each post shows: thumbnail, category badge, title, excerpt, author, publish date
  - Pagination links (prev/next)
- Blog detail page (`/[locale]/blog/[slug]`):
  - Post title, author, publish date, category badge
  - Featured image
  - Full post body (rich text or markdown)
  - Related posts carousel or sidebar (3 related posts)
  - CTA sections linking to Smart Cloud or Shop
  - Comment section placeholder (or disabled for v1)
- Localization:
  - Blog posts have HR and EN versions
  - Listing shows posts only in current locale
  - Detail page shows localized content
- Performance:
  - Listing page loads < 2s
  - Detail page loads < 2s
  - Images optimized and lazy loaded

**Technical Notes:**
- Use `next/image` for image optimization
- Implement ISR for blog pages (revalidate every 3600 seconds)
- Store blog content as JSON or Markdown in Mongo (or CMS)
- Use URL slug as unique identifier for detail pages

**Definition of Done:**
- Blog listing shows all published posts
- Filtering by category works
- Detail page loads full article with related posts
- Performance targets met

---

## Epic 6: Quality, Security, and Verification

### Story 6.1: Add API and UI Test Coverage Baseline

**Objective:** Establish automated test coverage for critical flows to ensure reliability and catch regressions.

**Acceptance Criteria:**
- Test types:
  - Unit tests for utilities and helpers
  - Component tests for shared UI primitives (render correctly, props work)
  - API integration tests for critical endpoints (happy path + error cases)
  - E2E tests for critical user flows (login, form submission, homepage navigation)
- Coverage targets:
  - API endpoints: 80%+ coverage
  - Shared components: 75%+ coverage
  - Critical user flows: E2E tests pass
- Test framework:
  - Jest for unit and component tests
  - Playwright or Cypress for E2E tests
- CI/CD:
  - Tests run on every PR
  - Build fails if tests fail
  - Coverage reports generated

**Technical Notes:**
- Use React Testing Library for component tests (not Enzyme)
- Mock external dependencies (core API calls)
- Keep tests fast (< 5 minutes total)
- Test database interactions with test MongoDB instance

**Definition of Done:**
- Test suite runs and all tests pass
- Coverage reports show > 75% for critical paths
- CI/CD integration working

---

### Story 6.2: Validate Security and Boundary Compliance

**Objective:** Verify that the system adheres to security requirements and maintains data ownership boundaries.

**Acceptance Criteria:**
- Boundary validation:
  - Code review checklist verifies no NextJS backend writes to core API collections
  - No auth/JWT logic in NextJS backend codebase
  - Mongo collections owned correctly (NextJS backend collections never touched by core API)
- Security checks:
  - No secrets hardcoded in code or config files
  - Environment variables properly managed
  - CORS configured correctly (only allow public domain)
  - Rate limiting working on all public write endpoints
  - Input validation and sanitization applied to all form endpoints
- Dependency security:
  - `npm audit` passes with no critical vulnerabilities
  - Dependency updates tracked and applied regularly
- Data protection:
  - No PII logged in application logs
  - Newsletter emails encrypted in storage
  - SQL injection impossible (using parameterized queries)
  - XSS prevention verified (input sanitized, output escaped)

**Technical Notes:**
- Use OWASP checklist as reference
- Run static code analysis tools (e.g., ESLint security plugin)
- Manual security review by team or external auditor
- Document security decisions and mitigations

**Definition of Done:**
- Security checklist passes with all items checked
- No open vulnerabilities in dependencies
- Team approves security posture

---

### Story 6.3: Performance and Accessibility Hardening

**Objective:** Ensure the website meets performance and accessibility standards across all devices and browsers.

**Acceptance Criteria:**
- Performance:
  - Lighthouse score: > 90 on mobile, > 95 on desktop
  - Core Web Vitals: LCP < 2.5s, FID < 100ms, CLS < 0.1
  - First Contentful Paint < 1.5s
  - Time to Interactive < 3.5s
  - Bundle size: main JS < 200KB gzipped
- Accessibility (WCAG 2.1 AA):
  - All images have descriptive alt text
  - Form fields have associated labels
  - Color contrast ratio > 4.5:1 for text
  - Keyboard navigation works on all interactive elements (Tab, Enter, Escape)
  - Focus indicators visible and clear
  - Screen reader tested (NVDA or similar)
  - No hidden content without proper ARIA labels
- Browser compatibility:
  - Tested on Chrome, Firefox, Safari, Edge (latest 2 versions)
  - Mobile tested on iOS Safari and Chrome
  - Responsive design works on all viewport sizes (320px - 2560px)
- Mobile:
  - Touch targets > 48px
  - Mobile menu works with touch
  - No horizontal scroll on mobile

**Technical Notes:**
- Use Lighthouse CI in CI/CD
- Use axe DevTools for accessibility audits
- Test with real screen readers (not just simulator)
- Performance: use Chrome DevTools to profile and optimize

**Definition of Done:**
- Lighthouse scores meet targets
- Accessibility audit passes
- Team manually tests on multiple devices
- No performance regressions from baseline

---

## Story Sequencing and Dependencies

### Critical Path:
1. **Epic 1 (Foundation)** must complete first — all other work depends on baseline setup
2. **Epic 2 (Backend Data Layer)** and **Epic 3 (Auth Integration)** can run in parallel after Epic 1
3. **Epic 4 (Homepage Modularization)** depends on completion of:
   - Story 1.1 (NextJS setup)
   - Story 2.2 (content read APIs)
   - Story 3.1 (auth integration)
4. **Epic 5 (Public Routes)** depends on Epic 4 completion
5. **Epic 6 (Quality)** runs in parallel throughout but final validation after all functionality

### Parallelization:
- Stories 2.1, 2.2, 2.3 can be worked in parallel (all independent backend features)
- Stories 4.1, 4.2 can be worked in parallel (UI primitives vs. sections)
- Stories 5.1, 5.2 can be worked in parallel (different page routes)

---

## Definition of Done (per story)

All stories must satisfy:
1. ✅ Acceptance criteria met and verified
2. ✅ Code review approved
3. ✅ Boundary compliance check passed (for backend/auth changes)
4. ✅ Tests written and passing
5. ✅ Documentation updated
6. ✅ No performance regressions
7. ✅ Accessibility verified (for UI changes)

