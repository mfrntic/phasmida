---
title: "Phasmida Public Platform — NextJS Frontend and Backend PRD v1"
version: "1.0-draft"
date: "2026-04-27"
status: "draft"
author: "Marko + Copilot"
relates-to: "prd-phasmida-frontend-v0.md, prd-phasmida-backend-v1.md"
---

# Phasmida Public Platform — NextJS Frontend and Backend PRD v1

## 1. Product Definition

### 1.1 In Scope
- Public multilingual website on NextJS (HR/EN route prefixes)
- Public content and commerce-support backend APIs on NextJS
- MongoDB data storage for public content and public forms
- Immediate authentication integration with existing Smart Cloud core API (direct frontend calls)

### 1.2 Out of Scope
- Smart Cloud operational dashboard UX
- Core API admin interfaces
- Reimplementation of users/auth/JWT issuing in NextJS backend

### 1.3 Goal
- Deliver premium modular public web experience
- Keep strict separation of ownership between core API auth domain and public website domain
- Enable gradual expansion toward login-connected screens without breaking boundaries

## 2. System Boundary and Ownership

### 2.1 Core API Ownership (Existing)
- Register, login, email verification, JWT signing and JWT verification
- User protected device endpoints and claim flow
- All user identity and authentication state

### 2.2 NextJS Backend Ownership (New)
- Blog content delivery and indexing
- Shop catalog and product read models for public pages
- Public form submissions: waitlist, contact, BYOH interest, newsletter
- Public analytics event intake for website funnel telemetry

### 2.3 Shared Infrastructure
- MongoDB technology is shared, but data ownership is separated by collections
- No data sharing between core API collections and NextJS backend collections

## 3. Integration Contract with Core API

### 3.1 Direct Frontend to Core API
- Auth routes are called directly from frontend client/server components where appropriate
- NextJS backend does not proxy auth in v1

### 3.2 Core Auth Endpoints Used
- `POST /auth/register` — user registration with email and password
- `GET /auth/verify-email` — email verification with one-time token
- `POST /auth/login` — user authentication, returns JWT access token
- Authenticated user device routes for later connected screens

### 3.3 Error Handling Contract
- `401 Unauthorized` — invalid credentials or invalid/expired token: show auth error UI state
- `403 Forbidden` — email not verified: show verify-email guidance state
- `429 Too Many Requests` — rate limited: show retry and cool-down guidance
- `5xx` — service unavailable: show service unavailable fallback and retry option

## 4. Functional Requirements

### 4.1 Homepage and Public Pages
- Homepage is componentized from current prototype into reusable modules
- Smart Cloud, Developers, Blog, Shop, About, Contact routes in both languages
- Navigation keeps persistent login CTA
- Mobile drawer and responsive behavior preserved from prototype

### 4.2 NextJS Public Backend APIs
- Public content read APIs for pages and card blocks
- Public write APIs for forms with validation and anti-spam controls
- All endpoints follow REST conventions and return structured JSON

### 4.3 Login and Redirect UX
- Login entry on public pages must route toward core API login flow
- Fallback UX for backend unreachable scenarios must exist
- Redirect success and failure events captured for observability

## 5. Data Model and MongoDB Collections (NextJS Backend)

### 5.1 Collections Owned by NextJS Backend
- `blog_categories` — blog post category definitions and metadata
- `blog_posts` — localized blog post content, author, publish dates
- `products` — product catalog with pricing, descriptions, SKU, inventory status
- `product_categories` — product category hierarchy
- `waitlist_entries` — Smart Components waitlist form submissions
- `contact_submissions` — general contact form submissions
- `byoh_leads` — BYOH (bring your own hardware) API interest inquiries
- `newsletter_subscriptions` — newsletter subscriber emails and preferences
- `web_events` — analytics events for funnel and user behavior tracking

### 5.2 Collections NOT Owned by NextJS Backend
- `users` — core API only
- `email_verification_tokens` — core API only
- `devices` — core API only
- `telemetry` — core API only

### 5.3 Data Ownership Rules
- NextJS backend must never write to or read from core API collections
- Core API must never write to NextJS backend collections
- No cross-collection queries between domains

## 6. Internationalization

### 6.1 Supported Locales
- HR (Croatian)
- EN (English)

### 6.2 Routing Strategy
- Path-based: `/hr/...` and `/en/...` prefixes for all public routes
- Default locale negotiation via Accept-Language header on root `/`

### 6.3 Content Model
- All user-facing text stored with locale field in Mongo
- Blog posts, products, form labels, success/error messages support localization
- Fallback to EN if translation missing for HR

## 7. Non-Functional Requirements

### 7.1 Performance
- Mobile-first responsive behavior across all screen sizes
- Fast initial page load with optimized media handling
- Core Web Vitals targets: LCP < 2.5s, FID < 100ms, CLS < 0.1

### 7.2 Reliability
- Input validation and sanitization on all write APIs
- Rate limiting for public submission endpoints (10 requests/minute per IP for forms)
- Graceful degradation when core API is unreachable
- Observability for conversion and auth flow events

### 7.3 Accessibility
- WCAG 2.1 Level AA compliance minimum
- Keyboard navigation support
- Focus management and visible focus indicators
- Skip-to-main-content link on all pages

## 8. Security Requirements

### 8.1 Secret Management
- No secrets exposed to client bundles
- Environment-based configuration for API endpoints and keys
- Secret rotation strategy documented

### 8.2 API Security
- CORS and origin policy explicitly configured for core API calls
- Request schema validation for each endpoint
- Rate limiting on all public write endpoints
- Input sanitization for all user-provided data

### 8.3 Data Protection
- PII storage minimized and access controlled
- Newsletter emails encrypted at rest
- Compliance with EU data retention requirements
- No personal data logged in application logs

## 9. Frontend Modularization Plan (from homepage prototype)

The public homepage is decomposed from the monolithic prototype into these reusable module components:

- Header and Navigation component
- Mobile Drawer component
- Hero section
- SmartCloud Pillars grid section
- Problem/Solution Split layout section
- Use Cases card grid section
- Blog Highlights section
- Smart Components product section
- Bio Shop product section
- Developers Teaser section
- About Founder section
- Trust Bar metrics section
- Final CTA section
- Footer component

Each section is data-driven, accepting props from Mongo or static config, enabling reuse across multiple page contexts.

## 10. Acceptance Criteria

- Boundary ownership documented and testable in PR checks
- Auth integration works with core API without auth duplication
- Public backend APIs available for all required public content and forms
- Homepage and core public routes are modular, reusable, and localized
- Error states and fallback UX defined and implemented for all critical paths
- Analytics event schema defined and events captured for login, form submissions, and page views

## 11. Risks and Mitigations

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Accidental auth logic duplication in NextJS backend | High | Explicit architecture rule in PR template, mandatory code review for auth-related changes |
| Mixed data ownership in Mongo | High | Collection namespace governance enforced in schema, collection listing documented with owner field |
| Auth error UX inconsistency | Medium | Centralized UI error state model, shared error mapping function, visual guide document |
| Core API unavailability | Medium | Fallback UI state for login flow, cached redirect URL, user notification messaging |
| Rate limiting bypass on forms | Medium | IP-based rate limiting plus optional email/account-based limiting, CAPTCHA optional for escalation |

## 12. Success Metrics

- Authentication integration completes without auth model duplication
- Public form submission endpoints handle > 100 requests/min without performance degradation
- Blog content delivery API response time < 200ms for 95th percentile requests
- Conversion funnel tracking events captured for 95%+ of user interactions
- Zero security findings related to boundary violations in first security audit

## 13. Timeline and Phases

### Phase 1: Foundation (Week 1)
- NextJS scaffolding and baseline architecture
- Boundary documentation and ownership matrix
- Environment configuration strategy

### Phase 2: Backend and Data (Week 2–3)
- Mongo integration for NextJS backend
- Public read APIs for blog and products
- Public form write APIs with validation

### Phase 3: Auth Integration and UI (Week 3–4)
- Direct core API auth integration in frontend
- Login flow and error state UX
- Observability event capture

### Phase 4: Homepage and Public Routing (Week 4–5)
- Shared UI primitives
- Homepage section modularization
- Multilingual route structure

### Phase 5: Quality Hardening (Week 5–6)
- Test coverage for critical flows
- Security and boundary validation
- Performance and accessibility checks

## 14. Deployment and Operations

### 14.1 Deployment Strategy
- NextJS deployed on Vercel or self-hosted container
- MongoDB Atlas for managed database (separate from core API)
- Environment-specific configuration via CI/CD pipeline

### 14.2 Monitoring and Observability
- Application performance monitoring via Sentry or similar
- Analytics event tracking via GA4 or custom backend
- Error rate alerts and health checks for core API availability
- Log aggregation for debugging and compliance

### 14.3 Content Management
- Blog publishing workflow requires manual approval
- Product catalog updates via admin API (out of scope for v1)
- Newsletter list maintained in MongoDB with subscription management

## Appendix A: Route Map

```
/
├── /[locale] (hr, en)
│   ├── / (homepage)
│   ├── /smart-cloud
│   ├── /developers
│   │   ├── /api
│   │   ├── /getting-started
│   │   ├── /docs
│   │   ├── /pricing
│   │   └── /byoh
│   ├── /blog
│   │   └── /[slug]
│   ├── /shop
│   │   ├── /category/[category]
│   │   └── /smart-components/waitlist
│   ├── /about
│   └── /contact
```

## Appendix B: API Endpoints (NextJS Backend)

### Content Read APIs
- `GET /api/v1/blog/categories` — list blog categories
- `GET /api/v1/blog/posts` — list blog posts with optional filters
- `GET /api/v1/blog/posts/[slug]` — fetch single blog post
- `GET /api/v1/products` — list products
- `GET /api/v1/products/[id]` — fetch single product

### Form Submit APIs
- `POST /api/v1/forms/waitlist` — submit Smart Components waitlist entry
- `POST /api/v1/forms/contact` — submit contact form
- `POST /api/v1/forms/byoh-interest` — submit BYOH API interest
- `POST /api/v1/forms/newsletter` — subscribe to newsletter

### Analytics APIs
- `POST /api/v1/events` — record user interaction events
