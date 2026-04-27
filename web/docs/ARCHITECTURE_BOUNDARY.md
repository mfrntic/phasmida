# Architecture Boundary Documentation

## Purpose

This document defines the strict separation of concerns between:
1. **Core Smart Cloud API** (existing, read-only reference)
2. **NextJS Public Platform** (new, public website + backend)

## System Boundary Matrix

### Core API Ownership (✅ Must-Have, ❌ Forbidden in NextJS Backend)

| Domain | Responsibility | Collections | Status |
|--------|-----------------|-----------|--------|
| **Authentication** | User registration, login, JWT verification | `users`, `email_verification_tokens` | ✅ Core API Only |
| **Device Management** | Device claiming, device identity | `devices` | ✅ Core API Only |
| **Telemetry Ingestion** | Raw telemetry data, time-series | `telemetry` | ✅ Core API Only |

### NextJS Public Platform Ownership (✅ Must-Have)

| Domain | Responsibility | Collections | Status |
|--------|-----------------|-----------|--------|
| **Blog Content** | Blog posts, categories, drafts | `blog_posts`, `blog_categories` | ✅ NextJS Backend Only |
| **Shop Content** | Product catalog, pricing | `products`, `product_categories` | ✅ NextJS Backend Only |
| **Public Forms** | Waitlist, contact, BYOH, newsletter | `waitlist_entries`, `contact_submissions`, `byoh_leads`, `newsletter_subscriptions` | ✅ NextJS Backend Only |
| **Web Events** | User funnel tracking, page views | `web_events` | ✅ NextJS Backend Only |

---

## Explicit Prohibitions

### ❌ FORBIDDEN in NextJS Backend

1. **No user authentication logic**
   - No password hashing
   - No JWT issuance or verification
   - No email verification token generation
   - All auth calls go directly from frontend to core API

2. **No writes to core API collections**
   ```javascript
   // ❌ FORBIDDEN
   const users = await db.collection('users').insertOne(user);
   const tokens = await db.collection('email_verification_tokens').findOne();
   ```

3. **No user/auth context duplication**
   - NextJS backend never stores or caches user sessions
   - User identity always comes from core API JWT
   - NextJS backend can read JWT from request, but never creates/signs/verifies it

4. **No password handling**
   ```javascript
   // ❌ FORBIDDEN
   const hashedPassword = await bcrypt.hash(password, 12);
   ```

---

## Correct Boundary Patterns

### ✅ Frontend Direct Calls to Core API (Authentication)

```javascript
// app/auth/login/page.js (CLIENT COMPONENT)
'use client';

async function handleLogin(email, password) {
  // Direct call to core API (NOT through NextJS backend)
  const response = await fetch(process.env.NEXT_PUBLIC_CORE_API_BASE_URL + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (response.ok) {
    const data = await response.json();
    // Store JWT securely (httpOnly cookie or encrypted storage)
    // Redirect to Smart Cloud dashboard
  }
}
```

### ✅ NextJS Backend Public Content APIs

```javascript
// app/api/v1/blog/posts/route.js (SERVER API)
import { getDatabase } from '@/lib/mongo';

export async function GET(request) {
  const db = await getDatabase();
  
  // Query ALLOWED collection (NextJS backend owns blog_posts)
  const posts = await db.collection('blog_posts')
    .find({ published: true })
    .toArray();

  return Response.json(posts);
}
```

### ✅ Server Components Using Core API with User Context

```javascript
// app/dashboard/page.js (SERVER COMPONENT)
import { getTokenFromRequest } from '@/lib/auth';

export default async function DashboardPage() {
  // Get JWT from request (user already authenticated via core API)
  const token = await getTokenFromRequest();

  // Call core API with user's token to fetch user-specific data
  const response = await fetch(process.env.NEXT_PUBLIC_CORE_API_BASE_URL + '/devices', {
    headers: { Authorization: `Bearer ${token}` },
  });

  const devices = await response.json();
  return <div>{/* render devices */}</div>;
}
```

---

## Collection Governance

### NextJS Backend Collections — Full CRUD
- `blog_posts` — Create, Read, Update, Delete by NextJS backend only
- `blog_categories` — Create, Read, Update, Delete by NextJS backend only
- `products` — Create, Read, Update, Delete by NextJS backend only
- `product_categories` — Create, Read, Update, Delete by NextJS backend only
- `waitlist_entries` — Create (forms), Read (admin), Delete by NextJS backend only
- `contact_submissions` — Create (forms), Read (admin) by NextJS backend only
- `byoh_leads` — Create (forms), Read (admin) by NextJS backend only
- `newsletter_subscriptions` — Create, Read, Update, Delete by NextJS backend only
- `web_events` — Create (tracking), Read (analytics) by NextJS backend only

### Core API Collections — Core API Only
- `users` — Core API only, NextJS backend NEVER reads/writes
- `email_verification_tokens` — Core API only, NextJS backend NEVER reads/writes
- `devices` — Core API only, NextJS backend NEVER reads/writes
- `telemetry` — Core API only, NextJS backend NEVER reads/writes

---

## Enforcement Mechanisms

### 1. Code Review Checklist

Every PR touching authentication or data access must verify:

```
☐ No new code calls '/auth' routes from backend
☐ No writes to: users, email_verification_tokens, devices, telemetry collections
☐ No password hashing (bcrypt) imports in backend
☐ No JWT.sign() or JWT.verify() calls in backend
☐ Public write endpoints have input validation
☐ Public write endpoints have rate limiting
☐ Boundary ownership documented in PR description
```

### 2. ESLint Rules (Optional but Recommended)

```javascript
// .eslintrc.mjs - no-restricted-imports rule
{
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: ['**/users', '**/email*', '**/password*', '**/jwt*'],
        message: 'Auth logic forbidden in NextJS backend',
      },
    ],
  },
}
```

### 3. Mongo Schema Documentation

Store owner field in collection metadata:

```javascript
// lib/collections.js
const COLLECTIONS = {
  'blog_posts': { owner: 'NextJS Backend', mode: 'full-crud' },
  'products': { owner: 'NextJS Backend', mode: 'full-crud' },
  'users': { owner: 'Core API', mode: 'core-api-only' },
  'devices': { owner: 'Core API', mode: 'core-api-only' },
};
```

---

## API Integration Contract

### Direct Frontend → Core API Calls

| Endpoint | Method | Auth | Owned By |
|----------|--------|------|----------|
| `/auth/register` | POST | None | Core API |
| `/auth/login` | POST | None | Core API |
| `/auth/verify-email` | GET | None | Core API |
| `/devices` | GET | JWT | Core API |
| `/devices/claim` | POST | JWT | Core API |

### Frontend → NextJS Backend → Mongo

| Endpoint | Method | Auth | Owned By | Collection |
|----------|--------|------|----------|-----------|
| `/api/v1/blog/posts` | GET | None | NextJS | blog_posts |
| `/api/v1/products` | GET | None | NextJS | products |
| `/api/v1/forms/waitlist` | POST | None | NextJS | waitlist_entries |
| `/api/v1/forms/contact` | POST | None | NextJS | contact_submissions |
| `/api/v1/events` | POST | Optional JWT | NextJS | web_events |

---

## Decision Log

**Decision**: Why direct frontend calls for auth instead of NextJS proxy?
- **Rationale**: Prevents auth logic duplication, reduces attack surface, keeps core API as single source of truth for identity
- **Trade-off**: Frontend must handle CORS and error states, but this is preferable to maintaining dual auth systems

**Decision**: Why separate MongoDB collections instead of shared database?
- **Rationale**: Clear ownership, prevents accidental overwrites, enables independent scaling and backup strategies
- **Trade-off**: No transactional joins between domains (acceptable for v1)

---

## Review Schedule

- **Reviewed**: 2026-04-27
- **Next Review**: After each major phase (Epic completion)
- **Owner**: Architect (Marko)

---

## Violations and Remediation

If a boundary violation is discovered:

1. **Document** the violation in a GitHub issue
2. **Assess** impact (data integrity, security, performance)
3. **Remediate** by moving logic to correct domain
4. **Test** to ensure no regression
5. **Review** PR with mandatory approval before merge

### Common Violations and Fixes

| Violation | Fix |
|-----------|-----|
| NextJS backend calls `/auth/login` | Move logic to client component, call directly from frontend |
| NextJS backend writes to `users` collection | Move data to NextJS-owned collection, create new collection if needed |
| NextJS backend stores JWT and signs tokens | Remove, fetch JWT from request header instead |
| NextJS backend does password hashing | Remove, let core API handle auth, NextJS only validates input |

---

## Questions?

- **"Can NextJS backend read from core API collections?"** No, never. All user data must come from frontend token + core API calls.
- **"Can NextJS backend cache auth tokens?"** No, tokens come with request, not stored server-side.
- **"What if we need to denormalize user data?"** Create a new NextJS-owned collection (e.g., `user_profiles`) if needed, but never write to core API collections.
- **"How does NextJS backend know about logged-in users?"** Via JWT in request headers, verified by core API, not by NextJS backend.

