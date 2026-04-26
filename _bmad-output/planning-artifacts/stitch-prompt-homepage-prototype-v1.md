---
title: "Phasmida Exotics — Google Stitch Prototype Prompt: HomePage"
version: "1.0"
date: "2026-04-26"
scope: "Single page prototype — HomePage only"
target-tool: "Google Stitch"
status: "ready-to-use"
---

# Google Stitch Prompt — Phasmida Exotics HomePage Prototype

## Instructions for Use

Paste the entire content of the **PROMPT** section below directly into Google Stitch. Do not include these instructions. The prompt is intentionally exhaustive so that Stitch has sufficient context to produce a high-fidelity, review-ready result on the first pass.

---

## PROMPT

---

### Overview and Scope

Design a single-page, high-fidelity interactive prototype of the **HomePage** for **Phasmida Exotics** — a premium, science-grounded smart terrarium brand. Do not create any additional pages. However, all navigation links, CTAs, and footer entries must exist as interactive elements within this one-page prototype, either as scroll anchors, visible placeholders, or clearly labeled inactive states. The goal is a prototype that is ready for a stakeholder review session and serves as the visual and structural foundation for the full product build.

This is not a wireframe. It should look and feel like a production-quality UI, with real-feeling copy, photography placeholders that convey the correct art direction, a complete color system, and full typographic hierarchy.

---

### Brand and Product Context

**Brand name:** Phasmida Exotics  
**Tagline direction:** Smart observation. Calm confidence.  
**Core product:** Smart Cloud — a terrarium-specific IoT monitoring platform and device ecosystem  
**Business model:**
- Primary path: Phasmida hardware + Smart Cloud subscription/service
- Secondary path: Paid API access (BYOH — Bring Your Own Hardware) for third-party integrations; manual onboarding only, not self-serve
- Smart Components (hardware devices) are in pre-release phase; conversion model is waitlist signup, not direct checkout
- Smart Components price floor is 99 EUR; never imply a price below this threshold
- Pre-release discount copy must include: "up to 50% for selected pre-release batches" — never remove the qualifier

**Brand philosophy:**  
Science-grounded, nature-rooted, premium but accessible. The brand does not chase trends. It positions itself as the serious choice for people who care about their terrariums deeply — from beginners learning their first species to teachers building curriculum to advanced hobbyists running multi-terrarium ecosystems.

**Voice:** Calm. Precise. Practical. Science-grounded. Never corporate. Never hyperbolic.  
**Copy rule:** Every section must answer the implicit user question: *"Why does this matter to me?"*

---

### Visual and Design System

#### Color Palette

| Role | Value | Usage |
|---|---|---|
| Background primary | `#F7F5F1` (off-white, warm stone) | Page base, section backgrounds |
| Background secondary | `#EFECE6` (warm sand) | Alternating sections, card backgrounds |
| Surface elevation | `#FFFFFF` | Cards, modals, nav |
| Text primary | `#1C1C1A` (near black, warm) | Headlines, body text |
| Text secondary | `#5A5A54` (mid warm gray) | Supporting copy, labels |
| Text muted | `#9A9A90` | Meta, timestamps, captions |
| Accent — Forest | `#3D5A3E` (muted forest green) | Primary CTAs, active states, highlights |
| Accent — Forest light | `#6B8F6C` | Hover states, secondary accent |
| Accent — Stone | `#B8A98A` | Decorative accents, dividers |
| Destructive / alert | `#8B3A3A` | Error or critical states (footer only) |

Do not use purple, electric blue, neon, or high-saturation colors. The palette should feel like a premium nature and science brand.

#### Typography

| Role | Font | Weight | Size (desktop) | Size (mobile) |
|---|---|---|---|---|
| Display headline | Fraunces or Canela | 300–400 | 56–80px | 36–48px |
| Section headline H2 | Fraunces or Canela | 400 | 36–44px | 28–34px |
| Sub-headline H3 | Manrope or Söhne | 500–600 | 22–26px | 18–22px |
| Body large | Manrope or Söhne | 400 | 18px | 16px |
| Body base | Manrope or Söhne | 400 | 16px | 15px |
| Caption / label | Manrope or Söhne | 500 | 12–13px | 12px |
| CTA button text | Manrope or Söhne | 600 | 14–15px | 14px |

Use generous line height: 1.5–1.65 for body, 1.1–1.2 for display type. Letter-spacing: +0.02em for headlines, 0 or -0.01em for body.

#### Spacing and Layout

- Base unit: 8px (all spacing must be multiples of 8)
- Section vertical padding: 96–128px desktop, 64px mobile
- Container max-width: 1200px centered, with 24px horizontal padding on mobile
- Grid: 12-column desktop, 4-column mobile, 24px gutters
- Card border-radius: 12px (standard), 6px (small/tag elements)
- Border style: 1px solid `rgba(28,28,26,0.08)` — subtle, not heavy
- Shadows: `0 2px 8px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.06)` — soft depth, not dramatic

#### Motion and Interaction

- Section entrance: `fade-up` reveal on scroll (translate Y +24px → 0, opacity 0 → 1, 500ms ease-out)
- Hero media: very subtle parallax on scroll (0.15x rate)
- CTA hover: background lightens 10%, slight translate-Y -1px, shadow intensifies
- Card hover: scale 1.01, shadow increases, smooth 200ms ease
- Navigation: sticky on scroll with blur backdrop `backdrop-filter: blur(12px)`, background `rgba(247,245,241,0.92)`
- No jarring or decorative-only animations; motion must serve clarity

---

### Page Structure — Section by Section

---

#### SECTION 0: Sticky Header and Navigation

**Layout:** Full-width sticky bar, 64px height desktop, 56px mobile  
**Backdrop:** Blurred semi-transparent on scroll; fully transparent over hero until scroll threshold  

**Left:** Phasmida wordmark — refined serif logotype in `#1C1C1A`. No icon or insect imagery in the header.  

**Center (desktop):** Primary navigation links  
- Home (active state)  
- Smart Cloud  
- Developers  
- Blog  
- Shop  
- About  

Active state: Forest green underline, 2px, sitting below text. Hover: text transitions to Forest green.  

**Right (utility nav):**  
- Language switcher: `HR / EN` — displayed as a minimal toggle pill, current language active in Forest green
- Contact: text link  
- **Login to Smart Cloud** — this is a prominent utility CTA button, not a text link. Style: filled pill, Forest green background, white text, "Login to Smart Cloud". This must be visible and clearly actionable at all times.

**Mobile:** Hamburger icon right-aligned. On open, full-height slide-in drawer with all nav links stacked, language toggle at bottom, Login CTA as large tappable bar at the bottom of the drawer.

---

#### SECTION 1: Hero — Full Viewport

**Height:** 100vh desktop, 90vh mobile  
**Layout:** Full-bleed background media with centered or left-aligned content overlay  

**Background media:**  
Generate or placeholder a premium lifestyle photography scene: a glass terrarium in a softly lit natural interior (wooden surfaces, diffused natural light). The terrarium contains live moss, bark substrate, and a walking stick insect or similar exotic species. A subtle sensor node (compact, modern, Phasmida-branded) is visible inside or clipped to the glass. The mood is calm, scientific observation — not dramatic.  
Overlay: `linear-gradient(to bottom, rgba(28,28,26,0.35) 0%, rgba(28,28,26,0.55) 60%, rgba(28,28,26,0.75) 100%)`

**Content block (max-width 760px, left-aligned with 10vw left offset on desktop, centered on mobile):**

Eyebrow label (uppercase, Manrope 500 12px, letter-spacing 0.12em, muted warm white):  
`SMART CLOUD — SMART TERRARIUM MONITORING`

Display headline (Fraunces 300, 68px desktop / 40px mobile, white):  
`Your terrarium, understood.`

Sub-headline (Manrope 400, 20px desktop / 17px mobile, `rgba(255,255,255,0.78)`):  
`Smart Cloud gives you reliable, terrarium-specific environmental data — so you can make confident decisions without guesswork.`

**CTA group (horizontal on desktop, stacked on mobile, 24px gap):**
- Primary CTA: `Explore Smart Cloud` — large filled pill, Forest green, white text, 52px height
- Secondary CTA: `See How It Works` — ghost pill, white border 1.5px, white text, 52px height

**Scroll indicator:** Minimal animated chevron-down at bottom center of viewport, fades out on scroll. Color: `rgba(255,255,255,0.5)`

---

#### SECTION 2: Smart Cloud Value Pillars

**Background:** `#F7F5F1`  
**Layout:** 4-column grid (2 columns on tablet, 1 column mobile stacked)  
**Section label (centered top):** `WHY SMART CLOUD` — uppercase, Manrope 500, 12px, Forest green, letter-spacing 0.1em  
**Section headline (centered):** `Monitoring that knows what matters in a terrarium.`

**4 Pillars — each with:**
- Minimal line-icon (2px stroke, Forest green, 32px, designed for precision — think measurement/science, not generic IoT)
- Title (H3, Manrope 600)
- 2-line description (Body, Manrope 400, text secondary)

Pillar content:

| Icon direction | Title | Description |
|---|---|---|
| Thermometer + leaf | Terrarium-specific sensing | Not generic room sensors. Calibrated for the micro-climate inside your enclosure. |
| Chart upward, soft curve | Reliable daily insights | Consistent readings, surfaced in a clear timeline — without log files or configuration headaches. |
| Plug and device | Easy pairing, zero friction | Power on, connect to Wi-Fi, and your device joins your Smart Cloud account automatically. |
| Clock / leaf cycle | Calm, continuous awareness | Not just alerts — a living picture of how your terrarium is doing, week over week. |

---

#### SECTION 3: The Problem This Solves

**Background:** `#EFECE6`  
**Layout:** Two-column split, 50/50 — left column text, right column visual  
**Visual:** A split comparison: left half shows a generic weather sensor stuck in a plant pot (cluttered, wrong context). Right half shows a Phasmida Smart Cloud node cleanly installed in a glass terrarium, screen rendering a clean data card. The dividing line between them is crisp and minimal.

**Text block (left column):**

Section label: `THE PROBLEM` — uppercase, Manrope 500, 12px, Forest green

H2: `Generic sensors weren't built for terrariums.`

Body (4-6 sentences):  
`Most sensing hardware is designed for rooms, gardens, or industrial environments. They measure what's convenient, not what's relevant. A terrarium has its own micro-climate logic — layered humidity gradients, substrate moisture, temperature differentials between basking zones and cool corners. Interpreting that data requires context that off-the-shelf devices simply don't provide. Smart Cloud is purpose-built for this. Not adapted. Built for it.`

CTA: `Learn how Smart Cloud is different →` (text link, Forest green)

---

#### SECTION 4: Use Case Scenarios

**Background:** `#F7F5F1`  
**Section label:** `WHO IT'S FOR`  
**Section headline:** `Smart Cloud fits where you are.`

**Layout:** 3 cards in a horizontal row (scroll-snap on mobile)

Each card:
- Large landscape photograph (16:10 ratio, rounded corners 12px)
- Tag pill (category label — Forest green background, white text, 11px Manrope 600)
- Card title (H3, Fraunces)
- 2-sentence benefit copy
- Subtle arrow icon link

**Card 1 — Beginner / Parent:**  
Photo direction: warm home setting, young adult checking a glass enclosure with a small insect inside, relaxed and curious atmosphere  
Tag: `NEW TO TERRARISTICS`  
Title: `Start confident. Stay informed.`  
Copy: `You don't need to be an expert to give your animal the right environment. Smart Cloud tells you what's actually happening — in plain language.`

**Card 2 — Teacher / Classroom:**  
Photo direction: school lab environment, children gathered around a classroom terrarium setup, teacher pointing at data on a small screen  
Tag: `EDUCATION & CLASSROOM`  
Title: `A living science lesson.`  
Copy: `Smart Cloud turns the terrarium into an active data source. Students observe cause and effect in real time — no extra sensors or lab equipment required.`

**Card 3 — Advanced Hobbyist:**  
Photo direction: dim room with 4–6 terrariums of different sizes, a dedicated desk with monitors, professional-looking setup  
Tag: `MULTI-TERRARIUM SETUPS`  
Title: `Full visibility across every enclosure.`  
Copy: `Manage multiple terrariums from a single Smart Cloud workspace. Spot deviations before they become problems.`

---

#### SECTION 5: Educational Highlights — Blog Preview

**Background:** `#F7F5F1`  
**Section label:** `FROM THE KNOWLEDGE HUB`  
**Section headline:** `Education is how we earn trust.`  
**Sub-copy:** `Everything we build starts from deep, practical knowledge. Browse the topics that matter most.`

**Layout:** 2-row grid, 3 cards per row (scroll-snap carousel on mobile — show 1.2 cards to hint at more)

Each card:
- Full-width thumbnail image (4:3 ratio, photo-driven, natural materials and species)
- Category pill tag (category color-coded or Forest green uniform)
- Article headline (Fraunces, 500)
- 2-sentence teaser
- `Read article →` CTA link

**6 curated articles (representative — use as placeholder copy):**

| Category | Image direction | Headline |
|---|---|---|
| Species | Macro photo of a stick insect on bark | `Phasmida 101: What you actually need to know before getting your first walking stick.` |
| Substrate & Soil | Close-up of substrate layers in a glass container | `The substrate stack: how layering affects humidity retention in closed terrariums.` |
| Sterilization Methods | Clean laboratory aesthetic, substrate in oven tray | `Oven vs freezer: a practical guide to substrate sterilization for beginners.` |
| Smart Cloud Insights | Data dashboard on a small screen, soft light | `What your humidity readings are actually telling you (and how to act on them).` |
| Materials | Various bark, cork, and wood pieces laid flat | `Cork bark as a primary structural material: types, sourcing, and preparation.` |
| Field Notes | Outdoor forest scene, hands examining bark | `Field notes from Karst: hunting microhabitats for terrarium inspiration.` |

**Footer of section:** `Explore all articles →` — centered text link, Forest green

---

#### SECTION 6: Featured Smart Components Strip

**Background:** `#1C1C1A` (dark section — strong contrast, premium feel)  
**Section label:** `SMART COMPONENTS` — uppercase, Manrope 500, 12px, `#9A9A90`  
**Section headline (white, Fraunces 300):** `The hardware. Built for what's inside the glass.`  
**Sub-copy (text secondary warm white):** `Precision-engineered, Phasmida-firmware, Smart Cloud-ready. Pre-release — join the waitlist for early access.`

**Layout:** 4 product cards, horizontal scroll on mobile

Each product card (dark card, `#2A2A26` background):
- Clean studio product photograph on neutral background
- Product name (Manrope 600, white)
- 1-sentence capability description (Manrope 400, `rgba(255,255,255,0.65)`)
- Compatibility note (Manrope 500, 12px, Forest green): `Smart Cloud compatible`
- Price range tag (muted stone): e.g. `From 129 EUR — pre-release`
- CTA: `Join Waitlist` — ghost pill, Forest green border, Forest green text

**4 Product card directions:**

| Product | Image direction | Name | Description |
|---|---|---|---|
| Climate baseline node | Compact box device, clean white/gray studio, subtle Phasmida marking | Phasmida Climate Node | Temperature, humidity, and pressure sensing for terrarium micro-climate monitoring. |
| Climate pro node | Slightly larger device, ENV Pro sensor visible | Phasmida Climate Pro | High-precision environmental sensing for demanding or sensitive species. |
| Camera/visual node | Camera-facing angle, clean product shot | Phasmida Visual Node | Live visual monitoring with motion detection and cloud-connected snapshot logging. |
| Add-on / accessory | Grove cable and hub unit, minimal | Smart Accessories | Grove-compatible add-ons for extended sensing range and enclosure layouts. |

**Important pricing copy rules (must appear in small print near or below the product strip):**  
`Pre-release pricing. Indicative only. Starting from 99 EUR. Up to 50% discount available for selected pre-release batches.`

**Section CTA (below cards):** `Browse Smart Components →` — ghost pill, Forest green border, white text

---

#### SECTION 7: Developers and API Teaser

**Background:** `#EFECE6`  
**Layout:** Two columns — left: text block, right: minimal code snippet card  
**Section label:** `FOR DEVELOPERS`  
**Section headline:** `Build on top of Smart Cloud.`  
**Body copy:**  
`Smart Cloud exposes a documented API for device data access, integration development, and third-party hardware onboarding (BYOH). Our public documentation covers quickstart flows, authentication, request examples, error catalog, rate limits, and changelog.`

`Admin key lifecycle operations (issue, revoke, unbind) are not publicly exposed. Device onboarding follows a controlled, manual review process.`

`BYOH API access is available as a secondary path for integrators with compatible hardware — not the recommended default. Onboarding is manual and reviewed.`

**Code card (right column):**  
Minimal dark code block card (`#1C1C1A` background, `#3D5A3E` syntax highlight, Manrope Mono or similar):

```
GET /v1/devices/{deviceId}/telemetry
Authorization: Bearer <api_key>

200 OK
{
  "temperature": 26.4,
  "humidity": 78.2,
  "timestamp": "2026-04-26T10:42:00Z"
}
```

**CTA group:**
- Primary: `Explore API Docs →` (Forest green text link)
- Secondary: `BYOH — Bring Your Own Hardware →` (text link, Forest green)
- Tertiary small print: `Admin operations are private and not publicly exposed in v1.`

---

#### SECTION 8: Founder Credibility Block

**Background:** `#F7F5F1`  
**Layout:** Two columns, 40/60 split — left: portrait photograph, right: text  
**Portrait:** Natural, honest portrait photograph in an outdoor or field-inspired setting. The founder is visible in a forest or outdoor environment. No studio white background. The mood is authentic, curious, knowledgeable — not startup-founder formal.

**Text block (right column):**

Section label: `THE STORY BEHIND PHASMIDA`

H2 (Fraunces): `Built by someone who actually keeps terrariums.`

Body (3–4 paragraphs):  
`Phasmida Exotics started not from a hardware idea, but from a species obsession and a forest background. Years of fieldwork, ecology studies, and hands-on terrarium keeping made the knowledge gaps obvious — and the standard tools clearly insufficient for the task.`

`Smart Cloud exists because existing monitoring solutions weren't built with the right assumptions. They were built for plants, rooms, or industrial spaces. A terrarium needs something more deliberate.`

`This is a brand built from the substrate up. Science-grounded, practically tested, and oriented around the animals and ecosystems that deserve proper care.`

**Credential tags (small Forest green pill tags, horizontal row):**  
`Forestry background` · `Species research` · `Terrarium ecology` · `10+ years hands-on`

**Optional external link (minimal):**  
`Stetnici.hr — Croatian terrarium community resource` (small text link, muted, at bottom of section)

---

#### SECTION 9: Trust and Quality Bar

**Background:** `#3D5A3E` (Forest green — strong brand moment)  
**Layout:** 4-column horizontal strip of trust signals  
**Text color:** White / `rgba(255,255,255,0.80)`

**4 trust signals (icon + label + micro-copy):**

| Icon | Label | Micro-copy |
|---|---|---|
| EU map outline | EU-native orientation | Built and operated from within the EU. |
| Firmware chip | Phasmida firmware | Every device ships with validated, tested Phasmida software. |
| QA badge | Quality process | Devices are tested before shipping. Not just assembled. |
| Headset / support | Real support | You're talking to the people who built it. |

---

#### SECTION 10: Final CTA Section

**Background:** `#1C1C1A`  
**Layout:** Centered, full-width, generous vertical padding (128px)  
**Background texture:** Very subtle grain overlay (5% opacity noise texture) to add tactile premium depth

**Content (all centered):**

Eyebrow: `GET STARTED` — uppercase, Manrope 500, 12px, `#9A9A90`

H2 (Fraunces 300, white, 52px): `Where do you want to start?`

**3 CTA paths (horizontal row on desktop, stacked on mobile):**

CTA 1 — Primary:  
Button: `Explore Smart Cloud`  
Size: large filled pill, Forest green background, white text  
Sub-label: `The full Smart Cloud story →`

CTA 2 — Secondary:  
Button: `Join Smart Components Waitlist`  
Size: large ghost pill, white border 1.5px, white text  
Sub-label: `Pre-release hardware access →`

CTA 3 — Tertiary:  
Text link: `Developers & API Docs →`  
Size: regular text link, `rgba(255,255,255,0.60)`, Forest green on hover  
Sub-label: `Build with Smart Cloud →`

---

#### SECTION 11: Footer

**Background:** `#141412`  
**Layout:** 5-column grid on desktop, stacked on mobile  

**Column 1 — Brand:**  
Phasmida wordmark (white version)  
1-line brand descriptor: `Smart terrarium monitoring, rooted in ecology.`  
Language toggle: `HR / EN`

**Column 2 — Explore:**  
Home, Smart Cloud, Developers, Blog, Shop, About

**Column 3 — Developers:**  
API Docs, Quickstart, Authentication, Error Catalog, Rate Limits, Changelog, BYOH

**Column 4 — Shop:**  
Smart Components, Smart Accessories, Pre-release Waitlist

**Column 5 — Company:**  
About, Contact, Privacy Policy, Terms of Service  
External link: `Stetnici.hr` (small, muted)

**Bottom bar:**  
`© 2026 Phasmida Exotics. All rights reserved.` — Manrope 400, 12px, `rgba(255,255,255,0.35)`  
`Login to Smart Cloud` — retained as footer CTA link (Forest green)

---

### Image and Media Guidance Summary

All image placeholders must convey the correct visual direction — not generic tech or generic nature. Stitch should generate or select imagery matching these directions:

| Section | Art direction |
|---|---|
| Hero | Premium glass terrarium in a natural interior, diffused light, smart sensor node visible, walking stick insect or similar exotic species |
| Problem section | Split comparison: wrong generic sensor vs. correct Phasmida node in terrarium |
| Use case — Beginner | Warm home setting, person observing enclosure with curiosity |
| Use case — Classroom | Children gathered around terrarium with data on small screen, school lab feel |
| Use case — Advanced | Multiple terrariums, dedicated setup room, professional hobbyist |
| Blog thumbnails | Macro nature: bark, substrate layers, insects, field notes, data screens |
| Product strip | Clean studio shots of compact hardware devices on neutral backgrounds |
| Founder block | Outdoor field portrait, authentic natural environment, honest not staged |

---

### Interaction and Navigation Notes

Since this is a single-page prototype:

- All top navigation links should scroll to the corresponding section or display as "labeled inactive state" with a placeholder screen or overlay noting "Page: Smart Cloud — in prototype" etc.
- CTA buttons that lead to other pages (e.g. Explore Smart Cloud, Join Waitlist) should trigger a clear "Page prototype boundary" overlay note within Stitch.
- The `Login to Smart Cloud` button must have an explicit interactive state showing: `Redirecting to Smart Cloud backend…` with a short note.
- Language switcher must show an interactive toggle state between HR and EN.
- Blog `Read article →` links should show a placeholder article card overlay.
- All hover states must be implemented and visible in prototype interaction mode.

---

### Quality and Fidelity Expectations

- This is **not a wireframe**. Every section should look production-ready.
- Typography hierarchy must be fully implemented — no lorem ipsum, use the real copy provided.
- All CTAs must have defined default, hover, and active states.
- Responsive behavior (mobile breakpoint at 390px, tablet at 768px, desktop at 1280px) must be built in.
- Colors, spacing, and typography must match the design system defined above — no default Stitch templates or generic system colors.
- The prototype should be immediately usable in a stakeholder review session without further visual polish.

---

*Prompt version 1.0 — Phasmida Exotics Frontend — Google Stitch — April 2026*
