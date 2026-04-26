---
title: "Phasmida Exotics — Public Frontend PRD v0"
version: "0.8"
date: "2026-04-26"
status: "draft"
author: "Marko + Copilot"
source: "Based on frontend blueprint v0.8, Smart Cloud-first directive, backend PRD v1.0, PM review hardening, detailed M5Stack procurement guardrails, API docs/monetization expansion, and platform scope broadening directive (v0.8)"
---

# Phasmida Exotics — Public Frontend PRD v0

## 1. Product Definition

### 1.1 Product in Scope
Public, non-authenticated Phasmida frontend website.

### 1.2 Product out of Scope
- Smart Cloud operational app UX (telemetry dashboards, stream controls, alert management)
- Internal/admin interfaces
- Partner/backoffice operations UI

### 1.3 Core Product Goal
Build a premium public frontend that:
- Establishes Smart Cloud as the primary value proposition
- Converts trust and education into product intent and purchase actions
- Communicates a science-grounded, authentic, holistic terrarium brand story
- Signals Smart Cloud's broader platform capability for controlled-environment monitoring beyond terrariums — indoor cultivation, commercial growing, and production-scale environments — without displacing the terrarium-first entry narrative

## 2. Strategic Positioning

### 2.1 Positioning Statement
Phasmida is a premium, practical, science-grounded smart terrarium brand where Smart Cloud is the hero product and education is the trust engine.

Smart Cloud is architected as a multi-environment monitoring platform. Terraristics is the primary market entry point and narrative anchor — but the platform is equally capable of serving indoor plant cultivation, commercial growing operations, and controlled-environment production facilities. This breadth is a deliberate capability signal, not a distraction from the core brand.

### 2.2 Strategic Locks
1. Smart Cloud is the primary narrative and conversion focus.
2. Shop is intentionally minimal and curated.
3. Blog is the single content hub (includes Knowledge categories).
4. Developers/API audience is explicitly supported through a dedicated navigation entry and documentation page.
5. Hardware messaging is premium and customer-outcome oriented.
6. M5Stack hardware foundation may be explicitly communicated in developer/component contexts.
7. Visuals may reflect the real hardware form factor and appearance, with brand ownership clearly Phasmida (packaging, firmware, QA, support).
8. Smart Components go-to-market model in v1 is pre-release waitlist capture, not direct pay-and-buy checkout.
9. Paid API + own hardware (BYOH) is a supported but secondary business model path.
10. Smart Cloud is communicated as a monitoring platform with deliberate beyond-terrarium applicability. Terrarium use case leads the narrative, but indoor cultivation and commercial/production environments are explicitly acknowledged as valid use cases — particularly on the Smart Cloud page and Developers section.

## 3. Target Audiences

1. Smart terrarium enthusiast
- Wants reliable sensing and useful monitoring outcomes.

2. Beginner hobbyist / parent
- Wants clarity, confidence, and practical guidance.

3. Teacher / school buyer
- Wants educational legitimacy and low-friction setup value.

4. Advanced hobbyist
- Wants deeper material and ecosystem-level detail.

5. Indoor cultivation operator (hobby or small commercial)
- Grows plants in controlled indoor environments (vegetables, herbs, specialty crops, medicinal plants).
- Wants reliable multi-sensor monitoring of temperature, humidity, light, and moisture across one or multiple grow spaces.
- Interested in data logging, threshold alerts, and remote monitoring without building custom infrastructure.

6. Commercial grower / facility operator
- Manages production-scale controlled environments (greenhouses, grow rooms, vertical farms, or similar facilities).
- Needs multi-node deployment with centralised telemetry oversight.
- Evaluates Smart Cloud via BYOH/API path or as a multi-device managed deployment.
- Requires platform reliability, data export, and operational transparency at scale.

## 4. Information Architecture

### 4.1 Top-Level Navigation
- Home
- Smart Cloud
- Developers
- Blog
- Shop
- About

### 4.2 Utility Navigation
- Login to Smart Cloud (prominent CTA to backend interface)
- HR/EN switch
- Contact
- Minimal external reference to Stetnici HR

### 4.3 Route Model
- /
- /smart-cloud
- /developers
- /developers/api
- /developers/getting-started
- /developers/docs
- /developers/pricing
- /developers/byoh
- /blog
- /blog/{slug}
- /shop
- /shop/category/{slug}
- /shop/smart-components/waitlist
- /platform/login (redirect to Smart Cloud backend interface)
- /about
- /contact

## 5. Functional Requirements

### 5.1 Home
FR-HOME-01: Hero section must establish Smart Cloud-first brand positioning within first viewport.
FR-HOME-02: Hero must support large visual media (photo or video).
FR-HOME-03: Home must include Smart Cloud value summary (3-4 concise value pillars).
FR-HOME-04: Home must include curated educational highlights from Blog categories.
FR-HOME-05: Home must include minimal featured product strip with low visual density.
FR-HOME-06: Home must include founder credibility block (including forestry background context).
FR-HOME-07: Primary CTA must route to Smart Cloud page.

### 5.2 Smart Cloud Landing
FR-SC-01: Page must explain problem/solution gap between generic sensors and terrarium-specific monitoring.
FR-SC-02: Page must present Smart Cloud component narrative in customer language.
FR-SC-03: Page must include use-case scenarios covering the full spectrum of the platform: beginner terrarium keeper, classroom setup, multi-terrarium hobbyist, indoor cultivation operator, and commercial/production environment.
FR-SC-04: Page must describe pairing and activation simplicity.
FR-SC-05: Page must include trust layer (EU-native orientation, reliability intent, practical outcomes).
FR-SC-06: Page must include premium productization story (packaging, firmware, QA), without vendor-centric technical framing.
FR-SC-07: Page must drive to device/shop entry points via clear CTA.
FR-SC-08: Page must provide clear bridge CTA to Developers/API for technical audience.
FR-SC-09: Page must include a secondary messaging layer (e.g. a dedicated section or callout block) that explicitly signals Smart Cloud's applicability beyond terrariums — indoor cultivation, controlled growing environments, and production-scale monitoring — positioning it as a platform, not a single-niche product. This section must not compete with or dilute the terrarium-first hero narrative.

### 5.3 Developers / API
FR-DEV-01: Developers page must exist in top-level navigation.
FR-DEV-02: Developers page must summarize backend API value and integration entry path.
FR-DEV-03: Developers page must provide Swagger/API reference entry.
FR-DEV-04: Developers page must explain device auth concept at high level (API key + MAC binding).
FR-DEV-05: Developers page must include clear separation between public docs and protected admin operations.
FR-DEV-06: Developers page must explicitly state that admin device-key operations (issue/revoke/unbind) are not publicly exposed in v1.
FR-DEV-07: Developers docs hub must include minimum sections: Quickstart, Authentication, Request Examples, Error Catalog, Rate Limits, Changelog.
FR-DEV-08: Developers section must provide a dedicated API pricing/plan page.
FR-DEV-09: Developers section must provide a dedicated BYOH page describing paid API access for compatible third-party hardware.
FR-DEV-10: BYOH flow must include interest-to-qualification CTA (not instant self-serve key issuance in v1).
FR-DEV-11: Developers copy must position BYOH as secondary path while Phasmida devices remain primary recommended path.
FR-DEV-12: Developers pages must include explicit statement that admin endpoints are private and unavailable for public self-service.

### 5.4 Blog (Single Content Hub)
FR-BLOG-01: Blog index must support category filtering/navigation without route-heavy category trees.
FR-BLOG-02: Blog must support at least these categories: Knowledge, Species, Materials, Substrate & Soil, Sterilization Methods, Field Notes, Smart Cloud Insights.
FR-BLOG-03: Blog post template must support large hero image/video.
FR-BLOG-04: Blog post template must support concise summary block plus deeper sections.
FR-BLOG-05: Blog posts must support contextual CTA blocks toward Smart Cloud and relevant shop items.
FR-BLOG-06: Blog content must support bilingual publication workflow (HR/EN).

### 5.5 Shop (Minimal)
FR-SHOP-01: Shop index must present a compact curated catalog with clear category grouping.
FR-SHOP-02: Product detail pages must include practical educational context.
FR-SHOP-03: Shop UX must support split conversion path: regular goods use checkout, Smart Components use waitlist signup.
FR-SHOP-04: No advanced marketplace behavior is required in v0/v1 public frontend.
FR-SHOP-05: Smart Cloud-compatible items must be visually and textually highlighted.
FR-SHOP-06: Shop must include Smart Components category (probes, controllers, camera modules).
FR-SHOP-07: Smart Components pages must communicate M5Stack-based hardware foundation + Phasmida firmware + automatic Cloud connectivity path.
FR-SHOP-08: Smart Components pages must link to Smart Cloud and Developers/API context where relevant.
FR-SHOP-09: Smart Components pages must include compatibility matrix and setup prerequisites.
FR-SHOP-10: Smart Components conversion CTA must open pre-release waitlist form, not direct checkout.
FR-SHOP-11: Waitlist messaging may offer up to 50% pre-release discount for selected batches.
FR-SHOP-12: Smart Components promotional price floor must never be below 99 EUR.
FR-SHOP-13: Smart Components waitlist pricing copy must follow the approved mini pricing guardrail table from this PRD.
FR-SHOP-14: No-flash accessory components sold under Phasmida brand must target minimum 100% markup on landed cost.

### 5.6 About and Contact
FR-ABOUT-01: About page must communicate founder story and authentic brand origins.
FR-ABOUT-02: About page must include holistic terraristics angle (species + materials + substrate + monitoring) and may briefly signal the broader platform vision — that Smart Cloud was built for terraristics first, but is ready for any environment that demands careful, reliable monitoring.
FR-ABOUT-03: About page may contain minimal reference/link to Stetnici HR.
FR-CONTACT-01: Contact page must provide simple direct contact options.

### 5.7 Cross-Cutting
FR-CC-01: Entire frontend must be responsive for mobile and desktop.
FR-CC-02: Entire frontend must support HR/EN language switching.
FR-CC-03: UI density must remain intentionally low (minimal, premium visual rhythm).
FR-CC-04: Media system must support high-quality imagery optimization.
FR-CC-05: Analytics events must be implemented for Smart Cloud conversion funnel.
FR-CC-06: Utility navigation must include a persistent and clearly visible Login to Smart Cloud CTA.
FR-CC-07: Login CTA must route users to backend Smart Cloud interface via /platform/login redirect.
FR-CC-08: /platform/login must map to environment-specific Smart Cloud URLs (local/staging/prod) via configuration.
FR-CC-09: Login redirect must include fallback behavior (error page + retry link) if backend app is unreachable.
FR-CC-10: Redirect flow must emit observability events for click, redirect success, and redirect failure.

## 6. Content Requirements

### 6.1 Launch Content Minimum
CR-01: 8-12 cornerstone educational posts across Blog categories.
CR-02: 3 founder/narrative posts.
CR-03: Smart Cloud landing core copy and visual set complete.
CR-04: Home page premium visual and messaging complete.
CR-05: About page story and credibility content complete.

### 6.2 Content Style Requirements
CR-06: Voice must be calm, precise, practical, and science-grounded.
CR-07: Text must be discreet and concise, but not vague.
CR-08: Every major section should answer why it matters.
CR-09: Keep top-level copy customer-centric while allowing explicit M5Stack reference on component and developers pages.
CR-10: Smart Components pages must clearly explain pre-release waitlist model and availability uncertainty without exposing internal build-to-order operations.
CR-11: Developers pages must use technically precise language with copy-ready code examples and clear operational boundaries.
CR-12: API pricing and BYOH pages must clearly communicate that paid API access exists, but is not the primary onboarding recommendation.

### 6.3 Mini Pricing Guardrail (Smart Components Pre-release)

Guardrail basis:
- Based on ordered M5Stack component basket from April 2026 procurement and current Smart Component architecture scope.
- Guardrail is for messaging and commercial discipline in waitlist/pre-release phase; final production pricing can evolve within these bounds.

Ordered component baseline (unit costs, USD):
- M5Stack CoreS3 SE: 38.90
- M5GO Battery Bottom3: 8.95
- ENV III: 5.95
- ENV Pro: 19.95
- Camera Fisheye OV3660: 19.95

Extended ordered component list (unit costs, USD):
- Unbuckled Grove Cable 100 cm: 3.90
- Unbuckled Grove Cable 50 cm (2-pack): 3.90
- 1-to-3 HUB Expansion Unit: 3.50
- Dlight Unit (BH1750): 5.50
- Earth Moisture Sensor Unit: 3.50
- RGB LED Unit (SK6812 equivalent): 3.95

Component classification for commercial modeling:

| Class | Components | Firmware Flash Required | Sales Model |
|---|---|---|---|
| A: Core flashed node | CoreS3 SE, Battery Bottom3, ENV III/ENV Pro bundles | Yes | Waitlist / pre-release |
| B: Camera flashed node | Camera-based node variants with Phasmida firmware profile | Yes | Waitlist / pre-release |
| C: No-flash accessories | Cables, HUB, RGB LED, Dlight, Earth sensor and similar add-ons | No | Direct accessory sale under Phasmida brand |

Markup and margin guardrails:
- Class A and B (flashed nodes): use tiered launch positioning from the guardrail table below, with hard floor 99 EUR.
- Class C (no-flash accessories): minimum 100% markup on landed cost (target sell price >= 2.0x landed cost).
- Landed cost definition for markup rules: component purchase cost + shipping allocation + packaging allocation + payment fee allocation.
- Public copy should communicate premium quality and compatibility, not internal flashing operations.

Illustrative no-flash accessory pricing (EUR, guardrail examples):

| Component | Baseline Cost (USD) | Pricing Logic | Indicative Minimum Sell Range (EUR) |
|---|---|---|---|
| 1-to-3 HUB Expansion | 3.50 | >=100% markup on landed cost | from 9-12 |
| Earth Moisture Unit | 3.50 | >=100% markup on landed cost | from 9-12 |
| Dlight Unit | 5.50 | >=100% markup on landed cost | from 12-16 |
| RGB LED Unit | 3.95 | >=100% markup on landed cost | from 9-13 |
| Grove Cable 100 cm | 3.90 | >=100% markup on landed cost | from 9-13 |
| Grove Cable 50 cm (2-pack) | 3.90 | >=100% markup on landed cost | from 9-13 |

Note:
- EUR ranges are commercial anchors for frontend messaging and can be revised after FX and shipping updates.
- 100% markup requirement is mandatory for no-flash accessories sold under Phasmida brand.

Pricing guardrail table (EUR, public messaging):

| Offer Tier | Product Scope | Public Price Message | Hard Floor | Discount Rule |
|---|---|---|---|---|
| P1 | Climate baseline class (Core + battery + ENV III family) | Starting from 129-149 EUR | 99 EUR | Pre-release offer may go up to 50% only if final price remains >= 99 EUR |
| P2 | Climate Pro class (Core + battery + ENV Pro family) | Starting from 149-179 EUR | 99 EUR | Pre-release offer may go up to 50% only if final price remains >= 99 EUR |
| P3 | Camera/visual monitoring class (camera node variants) | Starting from 119-159 EUR | 99 EUR | Pre-release offer may go up to 50% only if final price remains >= 99 EUR |

Guardrail enforcement rules:
- Never publish or imply Smart Components pre-release price below 99 EUR.
- If a campaign copy mentions "up to 50%", it must also include "selected pre-release batches" and floor-safe wording.
- Pricing shown on waitlist pages is indicative pre-release positioning, not guaranteed final retail list.
- No-flash accessory listings must not be published below the 100% markup threshold.

### 6.4 API Access and BYOH Monetization Guardrail

Business model intent:
- Primary model: Phasmida hardware + Smart Cloud experience.
- Secondary model: paid API access for users who want to install on compatible third-party hardware (BYOH).
- BYOH is enabled as strategic option, but not aggressively pushed over first-party devices.

Public API docs scope (v1 frontend):
- Quickstart flow using non-sensitive sample path
- Authentication format and header examples
- Request/response examples and common error cases
- Rate-limit and reliability notes suitable for external integrators
- Changelog and versioning policy
- Explicit "private/admin operations" exclusion list

BYOH access flow (v1 frontend):
1. User lands on Developers > BYOH.
2. User sees compatibility expectations and support boundaries.
3. User submits paid API access interest/qualification form.
4. Phasmida performs manual review and onboarding.
5. API access is provisioned through controlled backoffice process (not public self-serve admin endpoint).

Indicative API access positioning (pricing communication):
- API Starter: entry-level paid access for evaluation and limited integration scope.
- API Builder: broader integration scope with higher limits/support.
- API Partner: negotiated plan for advanced integrations.

Guardrail rules for API monetization copy:
- Always present BYOH as secondary option, not default CTA across the site.
- Never imply immediate automated key issuance for public users in v1.
- API pricing pages must include compatibility disclaimer and onboarding review step.
- API terms must reference private admin operation boundaries from backend PRD.

## 7. Visual and UX Direction Requirements

### 7.1 Design Direction
UX-01: Style must be minimalist and ultra-modern with premium restraint.
UX-02: Large photography/video must be dominant visual driver.
UX-03: Typography and spacing must prioritize clarity and calm confidence.
UX-04: Motion must be subtle and purpose-driven.
UX-05: Component count per viewport should remain low to preserve focus.

### 7.2 Brand-Visual Hardware Treatment
UX-06: Hardware visuals should reflect the actual look and physical reality of shipped devices.
UX-07: Public messaging should frame devices as Phasmida products with Phasmida firmware and quality process.
UX-08: Do not let internal platform/vendor naming dominate hero-level visual hierarchy; use it where technically relevant.

## 8. Analytics and KPI Requirements

### 8.1 Primary KPIs
KPI-01: Smart Cloud CTA click-through rate from Home and Blog.
KPI-02: Visits to Smart Cloud page from Blog and Developers flows.
KPI-03: Product detail visits attributable to Smart Cloud, Blog, and Developers flows.
KPI-04: Returning visitors (7-day and 30-day) on Smart Cloud-centered journeys.
KPI-05: Login CTA click-through rate from utility navigation.
KPI-06: Login redirect success rate to backend app.
KPI-07: Login redirect failure rate and recovery click rate.
KPI-08: Developers docs engagement rate (quickstart start/completion events).
KPI-09: API pricing page visits and intent submissions.
KPI-10: BYOH qualification form submission rate.

### 8.2 Secondary KPIs
KPI-11: Blog depth metrics (scroll/time).
KPI-12: Ratio of Smart Cloud page exits vs CTA progression.
KPI-13: Share of sessions interacting with at least one educational article and one product/smart-cloud page.
KPI-14: Smart Components waitlist submission rate.

## 9. Non-Goals

1. No authenticated dashboard functionality on public frontend.
2. No high-complexity ecommerce features beyond curated minimal shop.
3. No community/social platform features in v0.
4. No broad expansion into unrelated lifestyle editorial direction.
5. No dedicated frontend product lines, landing pages, or content hubs for non-terrarium verticals in v0. Beyond-terrarium use cases are acknowledged and signalled on the Smart Cloud page and Developers section — but are not built out as separate product narratives, shop categories, or blog categories in v0 scope.

## 10. Assumptions and Dependencies

### Assumptions
A-01: Existing Smart Cloud concept and hardware scope from PRD v1.1 remains valid.
A-02: Sufficient owned image/video material exists for launch narrative.
A-03: HR/EN content operations can support initial bilingual publishing.

### Dependencies
D-01: Copy and legal review for public claims.
D-02: Media preparation pipeline (selection, editing, optimization).
D-03: Final navigation labels and terminology lock.
D-04: Swagger endpoint/public docs exposure policy confirmation.
D-05: Login redirect configuration per environment (local/staging/prod).
D-06: Legal/commercial approval for pre-release discount claim and pricing floor policy.
D-07: Quarterly review of component-cost deltas (USD to EUR impact) to keep guardrail table realistic.
D-08: Monthly landed-cost refresh for no-flash accessories to enforce 100% markup rule.
D-09: Legal and contractual template for paid API/BYOH onboarding.
D-10: API docs maintenance owner and release process for changelog/version updates.

## 11. Acceptance Criteria (PRD v0 Baseline)

AC-01: Top-level nav contains exactly Home, Smart Cloud, Developers, Blog, Shop, About (+ utility nav).
AC-02: Blog acts as unified content hub; no separate top-level Knowledge nav item exists.
AC-03: Smart Cloud page clearly leads public narrative and conversion hierarchy.
AC-04: Shop experience is minimal and curated; no feature bloat implemented.
AC-05: Visual system demonstrates minimalist ultra-modern style with large media and discreet copy.
AC-06: Hardware story is premium Phasmida-branded, with explicit M5Stack reference allowed in component/developer contexts.
AC-07: Launch content minimum is defined and mapped to page templates.
AC-08: Developers/API section with Swagger entry exists and is discoverable.
AC-09: KPI instrumentation requirements are documented for implementation.
AC-10: Utility navigation contains visible Login to Smart Cloud CTA that redirects to backend interface.
AC-11: Developers page explicitly marks admin key lifecycle operations as non-public in v1.
AC-12: Smart Components use waitlist conversion flow (no direct checkout) and display compatibility prerequisites.
AC-13: Waitlist offer language enforces promotional floor at >= 99 EUR.
AC-14: Login redirect supports environment mapping and failure fallback instrumentation.
AC-15: Mini pricing guardrail table is present in PRD and referenced by Smart Components waitlist copy.
AC-16: No-flash accessory pricing model in PRD explicitly enforces minimum 100% markup on landed cost.
AC-17: Developers docs hub includes quickstart, auth, examples, errors, limits, and changelog.
AC-18: API pricing and BYOH pages exist with secondary-path framing and manual onboarding boundary.
AC-19: PRD explicitly forbids public self-serve admin key lifecycle operations in BYOH flow.

## 12. Next Step After This PRD v0

1. Create page-by-page UX specification v1 (section wireframe intent + copy hierarchy).
2. Create content production backlog for first 12 educational posts and 3 founder posts.
3. Create implementation-ready frontend story list (epics/stories with acceptance tests).
