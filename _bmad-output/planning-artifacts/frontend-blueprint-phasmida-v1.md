---
title: "Phasmida Exotics — Public Frontend Blueprint v1"
version: "0.8"
date: "2026-04-26"
status: "draft"
author: "Marko + Copilot"
source: "Derived from PRD v1.1, backend PRD v1.0, frontend workshop input, IA/design refinement, PM review hardening, detailed M5Stack pricing guardrails, and API docs/monetization expansion"
---

# Phasmida Exotics — Public Frontend Blueprint v1

## 1. Scope and Product Boundary

This document defines only the public-facing Phasmida frontend experience.

Included:
- Premium brand website
- Smart Cloud marketing and education pages
- Educational blog and species/material knowledge content
- Minimal, low-friction shop experience

Explicitly excluded:
- Authenticated Smart Cloud dashboard UX (device telemetry graphs, alerts UI, video stream control)
- Internal/admin management interfaces
- Backoffice operations tools

Working principle:
- Public frontend sells the vision, builds trust, educates deeply, and converts visitors into Smart Cloud buyers/users.
- Cloud operation UI is a separate software product and documented separately.

## 2. Frontend Mission

Primary mission:
- Position Phasmida as the premium, science-grounded, EU-native terrarium intelligence brand.

Secondary mission:
- Provide educational value that is genuinely useful even before purchase.

Commercial mission:
- Convert education and story-driven traffic into Smart Cloud interest and selected shop purchases.

## 3. Strategic Emphasis (Locked for v1)

1. Smart Cloud is the headline product on the public frontend.
2. Shop is intentionally minimal and selective.
3. Educational and popular-science content is a major differentiator.
4. Authenticity is visible: real terrarium footage, real founder expertise, real field/lab process.
5. Holistic terraristics: not only insects, but substrate, forest materials, bark preparation, sterilization, setup ecology, and care science.
6. Hardware story is premium productization: present finished Phasmida devices and outcomes with clear Phasmida ownership.
7. Component foundation can be openly communicated as M5Stack-based hardware with Phasmida firmware, packaging, and QA.
8. Developer audience is in-scope for public frontend via API/Developers entry (Swagger/API reference orientation).
9. Smart Components commercial model in v1 is pre-release waitlist and qualification, not direct checkout purchase.
10. Paid API + own hardware (BYOH) is a secondary monetization path, visible and documented but not the primary conversion push.

## 4. Experience Principles

1. Premium but human: high craft, no sterile corporate tone.
2. Science made practical: explain complex things in clear, usable language.
3. Show, then tell: original photos/video are first-class content.
4. Learn-by-building: each guide should help users improve a real terrarium setup.
5. Soft conversion: CTAs should feel like logical next steps, not aggressive ads.
6. Trust through depth: real protocols (e.g., collection, sterilization, humidity control) beat generic blog fluff.

## 5. Audience Prioritization for Public Frontend

1. Smart terrarium enthusiast (wants reliable monitoring + meaningful data)
2. Beginner hobbyist/parent (needs confidence and clear guidance)
3. Teacher/school (needs credible educational framing and practical material)
4. Advanced hobbyist (interested in nuanced setup details and ecosystem-level thinking)

## 6. Information Architecture (Public Frontend)

Top-level navigation (v1):
- Home
- Smart Cloud
- Developers
- Blog
- Shop
- About

Secondary utility items:
- Login to Smart Cloud (prominent utility CTA to backend app)
- HR/EN language switch
- Contact
- Reference link to "Stetnici HR" (minimal, low prominence)

Recommended URL structure:
- / (Home)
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

## 7. Page Intent and Content Requirements

### 7.1 Home (Premium Entry)
Intent:
- Establish brand authority and visual identity in first 5 seconds.

Required blocks:
- Hero: "Smart Cloud for living terrariums" with real media background
- Smart Cloud value summary (3 to 4 pillars)
- Featured educational topics (materials/species/science)
- Minimal featured products (not a dense catalog)
- Founder credibility block (forestry + practical terrarium work)
- Newsletter/updates CTA (optional)

Primary CTA:
- Explore Smart Cloud

Secondary CTA:
- Learn from the Blog

### 7.2 Smart Cloud Landing
Intent:
- Explain what Smart Cloud solves and why it is different.

Required blocks:
- Problem framing: generic sensors vs terrarium-specific thinking
- Component model overview (sensor nodes, cloud pipeline, visual monitoring concept)
- Use-case stories (beginner setup, classroom setup, multi-terrarium setup)
- Pairing simplicity narrative
- Trust signals: EU-native, data reliability goals, practical monitoring outcomes
- Premium product narrative: custom firmware, curated packaging, and reliability-focused QA process

Primary CTA:
- See compatible devices / start with a node

Secondary CTA:
- Open API and integration docs

### 7.3 Developers / API
Intent:
- Serve technical audience that wants to integrate devices and validate backend/API readiness.

Required blocks:
- API overview and auth model summary aligned with backend PRD
- Public developer onboarding path (auth header, first request, example payload)
- Swagger/API reference entry point
- Device identity and security concept summary (API key + MAC binding)
- Clear note on production boundaries and support expectations
- Explicit "not publicly exposed" list for admin operations (issue/revoke/unbind device keys)
- Documentation IA: quickstart, auth, request examples, error catalog, rate limits, changelog
- API access options: Phasmida device path vs BYOH paid API path
- BYOH commercial summary: paid API access for compatible third-party hardware, clearly secondary to core Phasmida device experience

Primary CTA:
- Open Swagger / API reference

Secondary CTA:
- See API access plans and BYOH terms

### 7.4 Blog (Single Content Hub)
Intent:
- Unite educational knowledge and authentic narrative into one publishing system.

Content lanes:
- Knowledge: species guides, materials, substrate/soil science, sterilization protocols
- Terrarium build diaries
- Monitoring insights from real data
- Field notes (materials, forest collection, seasonality)
- Lab/process notes (drying, sterilization, substrate blending)
- Founder perspective and lessons learned

Category model (v1):
- Knowledge
- Species
- Materials
- Substrate & Soil
- Sterilization Methods
- Field Notes
- Smart Cloud Insights

### 7.5 Shop (Minimal Experience)
Intent:
- Fast, clear, low-friction purchase for a small curated offering.

Rules:
- Keep categories short and explicit
- Avoid marketplace complexity in UI
- No feature bloat (no recommendation labyrinth, no noisy upsell walls)

Expected v1 shop architecture:
- Small number of categories
- Strong product pages with educational context
- Simple conversion paths by product type (direct checkout for regular goods; waitlist flow for Smart Components)

Component focus:
- Dedicated Smart Components category (probes, controllers, camera modules)
- Product messaging explains: M5Stack-based hardware foundation, Phasmida firmware, automatic Cloud connectivity path
- Product pages bridge directly to Smart Cloud value and API reliability story
- Smart Components conversion model: pre-release waitlist form instead of direct checkout
- Value proposition for waitlist: priority access and up to 50% launch discount for selected pre-release batches
- Hard pricing floor: Smart Components promotional price must never go below 99 EUR
- Pricing anchor ranges should align with ordered M5Stack component reality (CoreS3, Battery Bottom3, ENV III/ENV Pro, Camera Fisheye)
- No-flash accessories sold under Phasmida brand should follow minimum 100% markup rule on landed cost
- Product pages include compatibility matrix and setup prerequisites before waitlist signup

Key principle:
- Shop supports Smart Cloud and education; it is not the primary product theatre.

### 7.6 About
Intent:
- Humanize the brand with legitimate expertise.

Required points:
- Founder background (including forestry perspective)
- Why Phasmida exists
- What makes the approach different (holistic terraristics + smart monitoring)
- Brief and minimal link mention to Stetnici HR

## 8. Content Pillars (Public Frontend)

### Pillar A: Smart Cloud First
- Product explanation, architecture narrative, value scenarios, practical outcomes.

### Pillar A2: Developer Confidence
- Public API orientation, integration documentation, and Swagger visibility for technical users.
- Clear API business model explanation including secondary paid BYOH option.

### Pillar B: Holistic Terrarium Knowledge
- Species care + ecosystem context (substrate, humidity dynamics, microbiology basics, material behavior).

### Pillar C: Material Intelligence
- Real guidance for materials such as bark, cones (e.g., Pinus mugo), leaf litter, and substrate blends.
- Collection ethics, contamination risk, and preparation protocols.

### Pillar D: Authentic Visual Documentation
- Original terrarium footage and photography integrated into key pages.

## 9. Tone, Voice, and Visual Direction

Tone:
- Confident, calm, precise, and educational.
- Enthusiast-expert voice, not influencer hype.

Visual direction:
- Minimalist, ultra-modern Apple-style discipline adapted to terrarium context
- Large, immersive photography and video as the dominant visual layer
- Discreet text blocks: short, clear, high-signal copy with enough explanation
- Premium natural-science aesthetic with precise spacing and restrained UI chrome
- Controlled color system inspired by forest, bark, mineral, and lab-clean neutrals
- Real imagery over stock imagery

Layout behavior:
- Fewer sections per page, each with strong visual hierarchy
- Generous whitespace and strict rhythm
- Card and component density kept intentionally low
- Motion and transitions subtle, smooth, and purposeful

UX writing rules:
- Avoid buzzwords
- Prefer concrete claims and practical outcomes
- Explain "why this matters" in every major section
- Keep hero-level language customer-centric and brand-first, while allowing M5Stack reference in component and developer contexts

## 10. Conversion Model (Public Frontend)

Primary funnel:
- Discover content -> trust expertise -> understand Smart Cloud value -> visit Smart Cloud page -> view devices/shop -> convert

Secondary funnel:
- Discover via product/shop -> consume guide content -> retain trust -> return for Smart Cloud adoption

Micro-conversion events to track:
- Smart Cloud CTA clicks
- Login CTA clicks and successful redirect-to-app events
- Blog article depth (scroll/time)
- Product page visits from educational content
- Smart Components waitlist submissions
- Developers docs page depth and quickstart completion events
- API plan inquiry or BYOH intent submissions
- Return visits within 7 and 30 days

## 11. MVP Page Set (Public Frontend Only)

Must-have at launch:
- Home
- Smart Cloud landing
- Developers/API page with Swagger entry
- Developers docs hub (quickstart, auth, examples, errors)
- Developers pricing/BYOH page with secondary monetization framing
- Blog index with category navigation
- 8 to 12 cornerstone educational posts inside Blog categories
- 3 narrative/founder posts
- Minimal shop index + product/category pages for curated items
- Smart Components category page and at least 3 Smart Component product pages
- Smart Components waitlist flow page and form
- About
- Contact

Can wait:
- Advanced taxonomy explorer
- Interactive comparison tools
- Community features
- Rich personalization

## 12. Non-Goals (to Prevent Scope Drift)

1. No dashboard-like complexity in public frontend.
2. No attempt to replicate full SaaS app UX in marketing pages.
3. No oversized e-commerce feature set.
4. No broad lifestyle brand detour that weakens Smart Cloud focus.

## 13. Open Decisions to Resolve Before PRD Draft

1. Final top-level nav wording (especially Shop label and About label in HR/EN)
2. Final content cadence (monthly publishing commitment)
3. Initial hero narrative variant (technology-first vs ecosystem-first)
4. Depth of school-oriented content in v1 public frontend
5. Exact level of Stetnici HR cross-linking
6. Public scope boundary for Developers section (read-only docs vs key issuance workflow)
7. Login redirect environment map (local/staging/prod) and error fallback behavior

## 14. Definition of Done for Frontend Blueprint Phase

This blueprint phase is complete when:
- Public frontend scope is explicitly separated from backend Smart Cloud app UX.
- Smart Cloud-first emphasis is reflected in IA and conversion model.
- Minimal shop strategy is accepted.
- Knowledge/blog pillar and material-science content direction are accepted.
- Open decisions are either locked or moved to PRD assumptions.

## 15. Next Artifact

Recommended next step:
- Create "Public Frontend PRD v0" from this blueprint with:
  - functional requirements
  - content requirements by page template
  - analytics/KPI requirements
  - launch acceptance criteria
