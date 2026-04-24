---
title: 'Backend v1.1 User Auth and Admin RBAC'
type: 'feature'
created: '2026-04-25'
status: 'done'
baseline_commit: '0e04f04bed8dddbd7e7d2e931a43f85718e0730c'
context:
  - '{project-root}/_bmad-output/planning-artifacts/prd-phasmida-backend-v1.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Backend v1 currently has no user registration/login/email verification/JWT session model, and admin device-management endpoints are not protected by user roles. This blocks secure operator access and future user-facing account flows.

**Approach:** Add a user authentication layer with registration, email verification, login, and JWT-based authorization, then enforce role checks (`admin` vs `user`) on `/admin/devices*` routes while preserving existing device-key authentication for device-facing routes.

## Boundaries & Constraints

**Always:** Keep existing device API key + MAC binding flow intact for `/telemetry` and other device routes. Hash user passwords before storage. Require verified email before issuing login JWT. Store role in user record and enforce `admin` role on all `/admin/devices*` endpoints. Return consistent HTTP error codes and machine-readable error bodies. Keep changes aligned with current Fastify plugin architecture and MongoDB collections.

**Ask First:** Choice of verification email delivery in this iteration (real SMTP provider vs development-mode link/token exposure in API response/logs). JWT lifetime and refresh strategy if requirements move beyond simple short-lived access tokens. Whether to seed/create the first admin account automatically or via manual DB bootstrap script.

**Never:** Do not remove or weaken current device-auth security checks. Do not expose plaintext passwords, verification tokens, or JWT secrets in logs. Do not add session storage/cookie auth in this iteration. Do not broaden scope to telemetry redesign, device-claim flow, or frontend implementation.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Register user | `POST /auth/register` with valid email/password, email not used | Creates `users` document with hashed password, `role: user`, `email_verified: false`; creates verification token; returns 201 with neutral confirmation | If email exists, return 409 with stable error code |
| Verify email success | `GET /auth/verify-email?token=...` with valid unexpired token | Marks user as verified, consumes token, returns 200 success payload | If token missing/invalid/expired, return 400 with reason |
| Login success | `POST /auth/login` with correct credentials and verified email | Returns 200 with signed JWT and token metadata | If credentials invalid return 401; if email not verified return 403 |
| Login blocked (unverified) | Correct email/password but `email_verified=false` | No JWT issued | Return 403 `EMAIL_NOT_VERIFIED` |
| Access admin endpoint as admin | JWT role `admin` to `GET /admin/devices` | Request passes auth and returns existing admin payload | N/A |
| Access admin endpoint as user | JWT role `user` to `GET /admin/devices` | Request denied before handler logic | Return 403 `INSUFFICIENT_ROLE` |
| Access admin endpoint without JWT | Missing/invalid Authorization header | Request denied | Return 401 `UNAUTHORIZED` |
| Reuse verification token | Token already consumed | Verification rejected | Return 400 `TOKEN_ALREADY_USED` |

</frozen-after-approval>

## Code Map

- `api/src/app.js` -- Central plugin and route registration order; integration point for new auth plugins/routes.
- `api/src/plugins/env.js` -- Environment schema; add JWT and email verification config keys.
- `api/src/plugins/mongodb.js` -- Collection bootstrap and indexes; add users/verification-token collections and required indexes.
- `api/src/plugins/device-auth.js` -- Existing device auth to preserve unchanged behavior boundaries.
- `api/src/routes/admin/index.js` -- Device admin endpoints requiring JWT + admin role guard.
- `api/src/server.js` -- Runtime startup path to validate env changes through existing app bootstrap.
- `api/package.json` -- Add auth/security dependencies and scripts if required for verification/testing.
- `api/src/routes/auth/index.js` -- New auth routes for register/login/verify-email.
- `api/src/plugins/user-auth.js` -- New JWT verification/decorator plugin (`verifyUserJwt`, `requireRole`).
- `api/src/services/auth-service.js` -- Shared user auth logic (password hashing, token issue/validation, login checks).
- `api/src/services/email-verification-service.js` -- Verification token lifecycle and delivery abstraction.
- `api/src/utils/http-errors.js` -- Shared typed error helpers for stable auth error responses.

## Tasks & Acceptance

**Execution:**
- [x] `api/package.json` -- Add dependencies for JWT signing/verification and password hashing; ensure versions are compatible with Node runtime -- Enables secure credential and token handling.
- [x] `api/src/plugins/env.js` -- Extend env schema with JWT secret, JWT expiry, verification token TTL, and optional email transport settings -- Prevents boot with incomplete security config.
- [x] `api/src/plugins/mongodb.js` -- Add `users` and `email_verification_tokens` collections and indexes (`users.email` unique, token hash unique, token expiry index) -- Establishes persistence and lookup performance for auth flows.
- [x] `api/src/services/auth-service.js` -- Implement registration, password hash/compare, login validation, and JWT issue methods -- Centralizes auth domain logic outside route handlers.
- [x] `api/src/services/email-verification-service.js` -- Implement verification token generation, hashed token storage, consume-once verification, expiration checks, and delivery adapter interface -- Supports secure and testable email verification workflow.
- [x] `api/src/plugins/user-auth.js` -- Add Fastify decorators/middleware to validate JWT and enforce role-based guards -- Reusable authorization layer for protected endpoints.
- [x] `api/src/routes/auth/index.js` -- Add `POST /auth/register`, `GET /auth/verify-email`, `POST /auth/login` endpoints with validation and stable error mapping -- Delivers user-facing auth API for v1.1.
- [x] `api/src/routes/admin/index.js` -- Protect all admin handlers with `verifyUserJwt` + `requireRole('admin')`; keep business logic unchanged -- Secures device-management operations per scope.
- [x] `api/src/app.js` -- Register new auth plugin/routes in deterministic order without breaking existing plugin dependencies -- Integrates auth subsystem safely.
- [x] `api/src/routes/test/index.js` -- Keep public diagnostics behavior explicit (or intentionally protect it with documented decision) to avoid accidental regressions -- Clarifies operational access policy.
- [x] `api/src/utils/http-errors.js` -- Create/standardize reusable auth and authorization error payload shapes -- Keeps API contract consistent across endpoints.
- [x] `api/tests/auth.integration.test.js` -- Add integration tests for registration, verification, login, admin role checks, and failure edge cases from matrix -- Proves end-to-end behavior and prevents auth regressions.

**Acceptance Criteria:**
- Given a new email and valid password, when `POST /auth/register` is called, then the user is persisted with hashed password and unverified state and a verification token workflow is created.
- Given an unexpired verification token for an unverified user, when `GET /auth/verify-email` is called, then the user becomes verified and the token cannot be reused.
- Given verified credentials, when `POST /auth/login` is called, then the API returns a signed JWT containing user identity and role claims.
- Given valid credentials for an unverified user, when `POST /auth/login` is called, then no JWT is returned and the API responds with forbidden due to unverified email.
- Given a non-admin JWT, when any `/admin/devices*` endpoint is called, then access is denied with insufficient-role response.
- Given an admin JWT, when any existing `/admin/devices*` endpoint is called, then existing endpoint behavior remains functionally intact.
- Given requests to device-authenticated routes using API keys, when v1.1 auth changes are deployed, then existing device auth behavior and MAC binding rules remain unchanged.

## Spec Change Log

## Design Notes

Authentication and authorization are split into plugin + service layers to match current Fastify conventions and keep route handlers thin. Existing route business logic should remain mostly unchanged, with preHandler guards doing protection work.

Verification tokens should be stored hashed (not plaintext) and consumed atomically to prevent replay conditions. A delivery adapter abstraction allows switching from dev transport to SMTP provider without changing route contracts.

JWT should remain stateless in v1.1 with short expiry and no refresh-token subsystem to keep blast radius low. If refresh/session revocation is later required, it can be introduced in a dedicated iteration without reworking registration/verification core.

## Verification

**Commands:**
- `cd api && npm install` -- expected: dependencies installed without vulnerabilities blocking runtime.
- `cd api && npm run dev` -- expected: Fastify boots with extended env validation and registers new routes/plugins.
- `cd api && npm test` -- expected: auth integration suite passes (or equivalent test command configured).

**Manual checks (if no CLI):**
- Validate that `GET /admin/devices` returns 401 without JWT, 403 with non-admin JWT, and 200 with admin JWT.
- Validate register -> verify-email -> login flow in sequence and confirm login is blocked before verification.

## Suggested Review Order

**Integration Entry Point**

- Start here to see how auth is wired into existing app bootstrap flow.
  [`app.js:15`](../../api/src/app.js#L15)

**Auth Contract & Guard Rails**

- Review auth endpoint contracts and error mapping first.
  [`index.js:11`](../../api/src/routes/auth/index.js#L11)

- Confirm login gate for verified accounts and JWT response shape.
  [`index.js:82`](../../api/src/routes/auth/index.js#L82)

- Validate JWT verification and role-guard decorators used by protected routes.
  [`user-auth.js:13`](../../api/src/plugins/user-auth.js#L13)

**Domain Services**

- Check password hashing, credential verification, and token signing internals.
  [`auth-service.js:20`](../../api/src/services/auth-service.js#L20)

- Verify token lifecycle and atomic consume behavior preventing replay races.
  [`email-verification-service.js:67`](../../api/src/services/email-verification-service.js#L67)

**Admin Security Retrofit**

- Inspect RBAC enforcement on all admin device lifecycle endpoints.
  [`index.js:9`](../../api/src/routes/admin/index.js#L9)

- Confirm API key masking and unified error payloads on admin reads/errors.
  [`index.js:56`](../../api/src/routes/admin/index.js#L56)

**Persistence & Configuration**

- Verify required auth env vars and defaults for deployment safety.
  [`env.js:8`](../../api/src/plugins/env.js#L8)

- Validate users and verification-token collection/index bootstrap.
  [`mongodb.js:48`](../../api/src/plugins/mongodb.js#L48)

**Operations & Verification**

- Review first-admin provisioning path used outside API runtime.
  [`bootstrap-admin.js:36`](../../api/scripts/bootstrap-admin.js#L36)

- Confirm integration coverage for RBAC and masked key behavior.
  [`auth.integration.test.js:117`](../../api/tests/auth.integration.test.js#L117)

- Verify npm scripts for test execution and admin bootstrap operations.
  [`package.json:9`](../../api/package.json#L9)
