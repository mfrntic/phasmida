---
title: "Phasmida Exotics — Product Requirements Document v1"
version: "1.1"
date: "2026-04-22"
status: "draft"
author: "Marko"
stepsCompleted: []
---

# Phasmida Exotics — PRD v1

## 1. Vision & Problem Statement

### Vision
Phasmida Exotics is a premium EU-native brand dedicated to exotic invertebrate keeping — focusing on stick insects, isopods, and springtails. It combines a smart IoT terrarium monitoring system, a curated bio shop, and an educational content platform into one cohesive product experience. It is built by an enthusiast, for enthusiasts — and made accessible to schools and beginners. Stick insects are the visual brand icon and primary photographic focus; isopods and springtails are core offerings with dedicated educational material.

### Problem Statement
Exotic invertebrate keeping (stick insects, isopods, springtails) in Croatia and the broader EU has a significant gap:
- No trustworthy, branded, local source for quality equipment and diverse livestock.
- No affordable smart monitoring solution tailored to small terrariums and invertebrates.
- Beginners and schools lack accessible, in-language educational material on multiple species.
- Existing solutions are either generic (Amazon, Temu — no expertise), overly complex (industrial-grade climate controllers), or unavailable in HR/EU.
- Isopods and springtails are often treated as afterthoughts; they deserve equal educational respect as main display species.

### Mission
Build a smart terrarium ecosystem that anyone can afford — hardware that talks to the cloud, a shop that solves real keeper problems, and content that educates and attracts.

### Brand Principles
- **Premium but accessible** — professional quality, not professional prices.
- **Authentic** — built by a real keeper, documented with real animals.
- **Multi-species inclusive** — stick insects are our visual brand icon; isopods and springtails are equally supported with dedicated educational content.
- **EU-native** — payments, infrastructure, and shipping rooted in Europe.
- **HR/EN** — dual-language from day one; Croatian market primary, EU within reach.
- **Tested** — nothing sold or recommended that hasn't been validated.

---

## 2. Target Personas

### Persona 1: Hobbyist Beginner (Primary)
**Name:** Luka (or his mother Ivana, the buyer)
**Age:** 9–14 (Luka); 30–45 (Ivana)
**Context:** Luka saw a stick insect (or isopod, or springtail) at school and wants one at home. Ivana searches online, finds nothing local and trusted. She worries it will die, it will be complicated, or no support will exist.
**Needs:** Trusted source, clear instructions, starter kit option, live chat or easy contact. Wants to explore multiple species beyond just stick insects.
**Trigger to buy:** Any combination of — "ships from Croatia", "instructions included", "someone actually knows about this", "different species to try".
**Pain Points:** Fear of doing it wrong, fear of the animal dying, language barrier on foreign sites, overwhelmed by species choice.

### Persona 2: Teacher / School (B2B)
**Name:** Maja, biology teacher, Zagreb primary school
**Age:** 35–55
**Context:** Wants a live specimen for classroom observation. Has done it informally before (borrowed from a parent). Wants something formal, packaged, curriculum-adjacent.
**Needs:** Ready classroom kit, care guide for teachers, reliable supply, invoice capability.
**Trigger to buy:** "Insektarij u učionici" packaged offer with lesson plan.
**Pain Points:** No time to research, needs to justify expense, school procurement bureaucracy.

### Persona 3: Smart Home Enthusiast (Early Adopter for IoT)
**Name:** Tomislav, hobbyist keeper, intermediate level
**Age:** 25–40
**Context:** Already keeps terrariums. Has multiple enclosures. Tired of manually checking temperature and humidity. Interested in tech. Willing to pay for convenience and data.
**Needs:** Affordable, easy-to-install sensor that sends data to an app or dashboard. Clean UI. Reliable cloud.
**Trigger to buy:** "Plug in, pair, see your data in minutes."
**Pain Points:** Most smart home solutions are generic (Xiaomi, Govee) — not terrarium-specific, poor EU support.

### Persona 4: Partner Breeder
**Name:** Ivan, advanced hobbyist breeder, Slavonija
**Age:** 20–35
**Context:** Has surplus of nymphs and eggs he can't sell locally. Sees Phasmida Exotics as a distribution channel with legitimacy and reach.
**Needs:** Simple process to list animals, clear rules, fair cut, trust badge.
**Trigger to join:** Invited or discovered through community. Low-friction onboarding.
**Pain Points:** Existing channels (Facebook groups, Njuškalo) are untrustworthy and have no standards.

---

## 3. Product Pillars

Phasmida Exotics is structured around four interconnected pillars:

| # | Pillar | Core Value Prop | MVP? |
|---|--------|----------------|------|
| 1 | **Phasmida Smart Cloud** | Monitor your terrarium from anywhere — live data, always-on | Beta (Sep 2026) |
| 2 | **Smart Gadgets (M5Stack IoT)** | Affordable plug & play hardware that connects to the cloud | Beta (Sep 2026) |
| 3 | **Bio Shop** | Curated, tested equipment + live animals from trusted sources | Yes (Sep 2026) |
| 4 | **Education Hub** | Species wiki, care guides, blog, school program | Yes (Sep 2026, partial) |

### Pillar Relationships
- Smart Gadgets are the hardware entry point → each gadget connects to Smart Cloud.
- Bio Shop sells equipment (including gadgets) and live animals → drives user acquisition.
- Education Hub is the SEO and trust engine → attracts organic traffic → converts to shop.
- Smart Cloud creates recurring revenue and user lock-in → subscription model.

---

## 4. Phasmida Smart Cloud v1

### Overview
A web-based dashboard where registered users can view real-time sensor data from their connected Phasmida gadgets. Account-based, device-paired, subscription-supported.

### v1 Feature Scope

#### User Accounts
- Register with email + password (EU GDPR compliant from day one)
- Email verification required
- Profile: display name, country, number of terrariums
- Device management: pair/unpair devices, name per terrarium

#### Dashboard (per device)
| Gadget Connected | Data Displayed |
|---|---|
| Temperature module | Current temp, min/max in last 24h, trend graph |
| Humidity module | Current humidity %, min/max in last 24h, trend graph |
| Combo module (temp + humidity) | Both above on single card |
| Camera module | Live stream (MJPEG or HLS), latest snapshot |

- Multi-device view: overview page showing all paired devices with current status
- Data retention: last 7 days for free tier, 30 days for subscribers
- Mobile-responsive web dashboard (no native app in v1)

#### Device Pairing Flow
1. User purchases gadget (comes with pairing code on label)
2. User logs into dashboard → "Add Device" → enters pairing code
3. Device connects to WiFi via setup mode (captive portal)
4. Device appears in dashboard within 60 seconds of pairing

#### Alerts (v1 — basic)
- Optional email alert when temperature or humidity exits configured range
- User sets range per device (e.g., temp 20–28°C, humidity 60–80%)
- No push notifications in v1 (web-only)

#### Camera Stream (v1 scope)
- MJPEG stream for low-latency live view
- Stream is private (only account owner can view)
- Resolution: 480p baseline for v1
- No recording or playback in v1

### Out of Scope (v1)
- Mobile app (iOS/Android)
- Advanced analytics / AI anomaly detection
- Sharing data publicly or with other users
- Automation / relay control (e.g., switching on heater)
- Multi-user account (e.g., share access with partner)

### Subscription Model
| Tier | Price | What's Included |
|---|---|---|
| **Free** | 0 €/mo | 1 device, 7-day history, no camera |
| **Keeper** | ~3–5 €/mo | Up to 5 devices, 30-day history, camera stream |
| **Advanced** | ~8–10 €/mo | Unlimited devices, 90-day history, camera, email alerts |

**Free period for gadget buyers:** Every physical gadget purchase includes a 6-month Keeper tier access code (printed on box insert). After 6 months, user converts to paid or downgrades to Free.

*Note: Exact subscription pricing to be validated before launch.*

---

## 5. Smart Gadgets v1 — Hardware Catalog

### Design Principles
- Plug & play: arrives configured, user only needs to add WiFi credentials.
- M5Stack-first hardware platform for v1: professional enclosure quality and modular Grove ecosystem.
- Each unit pre-flashed with Phasmida firmware, pre-assigned pairing code.
- Minimal custom electronics for MVP; assembly focuses on cable routing, mounting, labeling, QA, and packaging.
- Connectivity: WiFi 2.4 GHz via ESP32-based M5Stack controllers.

### v1 Hardware Platform Decision (Locked)

Phasmida Smart Cloud v1 will be built on M5Stack components. Hardware for v1 is ready-to-integrate, reducing custom PCB complexity and accelerating software-first delivery.

| Layer | Selected Components | Why This Matters |
|---|---|---|
| Edge controller | M5Stack CoreS3 SE + M5GO Battery Bottom3 | Production-grade base, battery-backed operation for setup and short outages |
| Environmental sensing | ENV III (SHT30 + QMP6988), ENV Pro (BME688), Earth Moisture Unit, Dlight Unit (BH1750) | Covers core terrarium climate and substrate signals with modular swaps |
| Imaging | ESP32 PSRAM Timer Camera Fisheye (OV3660) | Dedicated camera path for live visual monitoring |
| Signaling | RGB LED Unit (SK6812) | Local device status and setup guidance (pairing, online, alert states) |
| Expansion | 1-to-3 HUB Expansion Unit + Grove cables (100 cm, 50 cm) | Fast LEGO-like sensor topology changes during prototyping and support |

### Development Procurement (April 2026)

| Item | Qty | Line Cost (USD) |
|---|---|---|
| Unbuckled Grove Cable 100 cm (1 pcs pack) | 2 | 3.90 |
| Unbuckled Grove Cable 50 cm (2 pcs pack) | 2 | 3.90 |
| 1 to 3 HUB Expansion Unit | 1 | 3.50 |
| Dlight Unit (BH1750FVI-TR) | 1 | 5.50 |
| Earth Moisture Sensor Unit | 1 | 3.50 |
| ESP32 PSRAM Timer Camera Fisheye (OV3660) | 1 | 19.95 |
| ENV III Unit (SHT30 + QMP6988) | 1 | 5.95 |
| ENV Pro Unit (BME688) | 1 | 19.95 |
| M5GO Battery Bottom3 (CoreS3) | 1 | 8.95 |
| M5Stack CoreS3 SE IoT Controller | 1 | 38.90 |
| RGB LED Unit (SK6812) | 4 | 15.80 |
| **Total procurement** |  | **129.80** |

### Development Procurement Reality Check

Current purchase is a development starter set, not a production-ready MVP batch.

- Core controller with display is present (`M5Stack CoreS3 SE`), but quantity is 1 and only supports one primary edge prototype at a time.
- Camera is present as a separate component (`ESP32 PSRAM Timer Camera Fisheye`), but quantity is 1 and only supports one camera prototype.
- For parallel firmware work (cloud node + camera node + regression testing), v1 should plan at least 2 CoreS3 units and 2 camera units in development.

### MVP Hardware Quantity Estimate (Realistic)

Based on MVP targets (10 `GAD-CLIMATE-01`, 3 `GAD-CLIMATE-PRO-01`, 5 `GAD-CAM-01`):

| Component | Estimated Qty | Unit Cost (USD) | Est. Cost (USD) |
|---|---|---|---|
| M5Stack CoreS3 SE | 13-18* | 38.90 | 505.70-700.20 |
| M5GO Battery Bottom3 | 13-18* | 8.95 | 116.35-161.10 |
| ENV III | 10 | 5.95 | 59.50 |
| ENV Pro | 3 | 19.95 | 59.85 |
| Camera Fisheye (OV3660) | 5 | 19.95 | 99.75 |
| RGB LED Unit equivalent | 18 | 3.95 | 71.10 |
| Cables/HUB/mounting allowance | batch | — | 70-140 |
| **Estimated component subtotal** |  |  | **982.25-1,291.50** |

\* Lower bound assumes camera node operates as standalone camera hardware; upper bound assumes each camera SKU also includes a CoreS3-based controller/display path.

Planning allowance for real launch readiness:
- Add 10-15% buffer for failures, DOA, and replacements.
- Add assembly, QA, and packaging cost per unit before final retail pricing.

### v1 Gadget Catalog

| SKU | Name | Sensors / Modules | Cloud Data | Launch Price (est.) |
|---|---|---|---|---|
| `GAD-CLIMATE-01` | Phasmida Climate Node | CoreS3 SE + ENV III | Temperature, Humidity, Air Pressure | ~79–99 € |
| `GAD-CLIMATE-PRO-01` | Phasmida Climate Pro Node | CoreS3 SE + ENV Pro | Temperature, Humidity, Pressure, Gas Index | ~99–129 € |
| `GAD-SUBSTRATE-01` | Phasmida Substrate Node | CoreS3 SE + Earth Moisture + ENV III | Substrate moisture + ambient climate | ~89–119 € |
| `GAD-LUX-01` | Phasmida Light Monitor | CoreS3 SE + Dlight (BH1750) + ENV III | Ambient lux + climate correlation | ~89–115 € |
| `GAD-CAM-01` | Phasmida Live Camera | ESP32 Fisheye Camera + LED status (plus CoreS3 option) | Live video stream (480p baseline) | ~69–109 € |
| `GAD-STARTER-KIT` | Phasmida Smart Start Kit | `GAD-CLIMATE-01` + `GAD-CAM-01` | Climate + visual monitoring | ~149–199 € |

Pricing assumptions:
- Ranges include hardware BOM, assembly, QA, packaging, warranty reserve, and sustainable margin for low-volume v1 production.
- Camera SKU has two viable models: camera-only node (lower bound) or camera + CoreS3 display/control bundle (upper bound).

### v1 Firmware Features
- WiFi provisioning via captive portal (first boot)
- Automatic reconnect on WiFi drop
- MQTT over TLS to Phasmida Cloud broker
- OTA (over-the-air) firmware update capability
- Heartbeat signal every 60s (offline detection in dashboard)
- Sensor abstraction layer supporting ENV III / ENV Pro / Earth / Dlight module profiles
- LED state machine for on-device UX (pairing, healthy, warning, offline)

### Hardware Production Model (MVP)
- Marko assembles and flashes units manually for v1 (low volume, 10–50 units)
- Quality tested per unit before shipping
- Component sourcing: M5Stack official store for baseline modules; EU distributors as secondary path
- v2 consideration: partner with local electronics workshop for scale
- Mechanical scope in v1: cable management, mounting adapters, enclosure fit checks, and packaging standardization

---

## 6. Bio Shop v1

### Overview
A curated e-commerce shop selling tested equipment (physical goods) and live animals (via Phasmida Brand + Partner Breeders). No marketplace architecture — simple product catalog with orders.

### Shop Architecture
- Single storefront under Phasmida Exotics brand
- Products are either **Phasmida Brand** (sourced/labeled by Marko) or **Partner Listing** (fulfilled by partner under Phasmida standard)
- All listings visible equally — buyer doesn't interact with partner directly
- Partner fulfills the order by shipping from their location; Phasmida manages customer service

### Equipment Catalog v1

**Category: Substrate**
| SKU | Name | Format | Est. Price |
|---|---|---|---|
| `SUB-COCO-1L` | Coconut substrate 1 L | stand-up pouch | 4–5 € |
| `SUB-HUMUS-1L` | Sterilized forest humus 1 L | stand-up pouch | 4–5 € |
| `SUB-OAK-1L` | Dried oak leaf litter 1 L | stand-up pouch | 4–5 € |
| `SUB-VERM-1L` | Vermiculite 1 L | stand-up pouch | 3–4 € |
| `SUB-CHAR-05L` | Crushed charcoal 0.5 L | stand-up pouch | 3–4 € |

**Category: Enclosures**
| SKU | Name | Notes | Est. Price |
|---|---|---|---|
| `EQ-BOX-S` | Ventilated rearing box S | for nymphs / small colonies | 8–12 € |
| `EQ-BOX-M` | Ventilated insectarium box M | main beginner enclosure / isopod home | 12–18 € |
| `EQ-BOX-BIOACTIVE` | Bioactive terrarium container | for live soil + isopod/springtail substrate | 15–22 € |

**Category: Tools & Accessories**
| SKU | Name | Est. Price |
|---|---|---|
| `EQ-SPRAY-500` | Fine mist sprayer 500 ml | 5–7 € |
| `EQ-BRANCH-HOLDER` | Branch holder / feeding bottle | 4–6 € |
| `EQ-CLIMB-CORK` | Cork bark climbing panel | 6–9 € |
| `EQ-HIDE-CAVE` | Natural hide cave / shelter | 5–8 € |

**Category: Live Support Cultures**
| SKU | Name | Format | Est. Price |
|---|---|---|---|
| `CUL-SPRING-S` | Springtail culture S | small deli cup | 7–9 € |
| `CUL-SPRING-M` | Springtail culture M | medium deli cup | 12–15 € |

**Category: Bundles**
| SKU | Name | Contents | Est. Price |
|---|---|---|---|
| `BND-SUB-START` | Substrate Starter Bundle | Coco 1L + Humus 1L + Oak Leaf 1L | 10–13 € |
| `BND-SETUP-MEDEX` | Beginner Setup — Medauroidea | Box M + Coco 1L + Oak 0.5L + Branch holder + Sprayer | 29–39 € |
| `BND-SETUP-ISOPOD` | Beginner Setup — Isopod Colony | Box M + Humus 1L + Cork 1pc + Hide cave + Starter culture | 25–35 € |

**Category: Smart Gadgets** (cross-listed from Pillar 2)
All GAD-* SKUs also available in Bio Shop with prominent positioning.

### Live Animals — Phasmida Brand

**Stick Insects:**
- Medauroidea extradentata nymphs (L1–L3): seasonal availability, hatched from own colony
- M. extradentata eggs (oothecae): pre-order during off-season

**Isopods:**
- Porcellio scaber (Common rough woodlouse): year-round availability
- Armadillidium species (pill bugs): seasonal availability
- Pre-packaged starter colonies (10–20 individuals)

**Springtails:**
- Collembola mixed cultures: year-round availability
- Packaged in small deli cups, ready for bioactive setup or independent culture

- Available only when stock confirmed; no permanent listing when unavailable

### Live Animals — Partner Breeders
- Additional stick insect species, isopod species, or springtail strains (to be defined as partners onboard)
- Listed under Phasmida Exotics but marked "Partner Stock" in product detail
- Partner ships directly to buyer; order routed through Phasmida shop

### Shop Rules
- EUR only in v1
- Shipping: Croatia primary; EU shipping enabled from launch for dry goods; live animals HR-only in v1 (EU live shipping v2)
- Payment: EU-native processor (Stripe or equivalent); card, bank transfer
- Live animals: seasonal availability windows, clear welfare notes on listing
- No live animals shipped in extreme temperatures (summer policy); clearly communicated at checkout

---

## 7. Partner Breeder Model (Simplified)

### Model
Partners are vetted breeders who fulfill live animal orders under the Phasmida Exotics brand standard. No marketplace UI for partners — communication is manual/lightweight in v1.

### Onboarding (v1 — manual)
1. Partner contacts Phasmida (email or Discord community)
2. Marko reviews breeding setup (photos/video shared async)
3. Agreement signed (simple PDF — species offered, welfare rules, shipping rules, revenue split)
4. Species card created in shop; partner listed as fulfillment source internally
5. Trial: first 5 orders monitored (partner sends shipping photo before dispatch)

### Operations
- Order notification: automated email to partner when their species is ordered
- Fulfillment: partner ships within 2 business days, provides tracking number
- Tracking: partner sends tracking to Phasmida; Phasmida relays to buyer
- Revenue: agreed % split per order (suggested: 70% partner / 30% Phasmida); settled monthly via bank transfer
- Quality issues: Phasmida handles customer; partner responsible for replacement if proven DOA

### v1 Limits
- Maximum 3–5 partner breeders in v1 (keep it manageable; multiple species per partner acceptable)
- HR-based only in v1 (EU partners in v2)
- No partner self-serve dashboard in v1 — all coordination via email/Discord
- Partner species supported in v1: stick insects, isopods, springtails (and documented variants thereof)

---

## 8. Education Hub

### Purpose
SEO engine, trust builder, and community anchor. All content is authentic — written and photographed by the founder using real animals.

### Content Architecture

#### Species Wiki
- Species page template: taxonomy, origin, appearance, care difficulty, temperature, humidity, lifespan, feeding, breeding, legal status in EU
- **Launch species (visual focus):** Medauroidea extradentata (complete page, rich photography, authentic visual documentation)
- **v1 secondary species (educational content):** Common isopod species (Porcellio, Armadillidium), springtail care guide
- **v2 additions:** Additional Phasmatodea species, expanded isopod/springtail species profiles

#### Care Guides
- "How to set up your first stick insect terrarium" (beginner guide)
- "Feeding your stick insect — what plants work" (with photos)
- "Understanding molting — what to expect and what to do"
- "Temperature and humidity — why it matters and how to monitor" → natural bridge to Smart Gadgets
- "Getting started with isopods — setup and care" (dedicated guide)
- "Isopod species profiles — Porcellio vs. Armadillidium" (educational deep-dive)
- "All about springtails — keeping and culturing" (isopod companion species)
- School guide: "Insektarij u učionici — vodič za nastavnike" (includes stick insects, isopods, springtails)

#### Blog
- Founder diary format: authentic, personal, documented with original photos/video
- Topics: colony updates, molting time-lapses, IoT build log, ordering process transparency
- Posting cadence: 1–2 posts/month (sustainable for solo operation)

#### SEO Strategy
- Primary HR terms: "paličnjak", "kupiti paličnjaka", "terarij za paličnjaka", "njega paličnjaka"
- Primary EN terms: "stick insect care", "Medauroidea extradentata care", "terrarium smart monitor"
- Long-tail domination: no competition in HR; target all relevant queries
- Schema markup: species pages use structured data (animal taxonomy)

### School Program — "Insektarij u učionici"
**Package contents:**
- Ventilated classroom terrarium (Box M equivalent)
- Starter substrate bundle
- 10–15 nymphs (class observation quantity)
- Printed teacher guide (A4, laminated) with curriculum notes
- 1-month email support
**Pricing:** 59–79 € (B2B invoice, PDV)
**Acquisition:** direct outreach to biology teachers via school email lists + teacher Facebook groups

---

## 9. Tech Architecture Overview

### System Components

```
[M5Stack Edge Device]
     │
     │ MQTT over TLS (WiFi 2.4GHz)
     ▼
[Phasmida Cloud Broker] ─── MQTT Broker (Mosquitto or HiveMQ CE)
     │
     ▼
[Backend API] ─── Node.js or Python (FastAPI) running on own server
     │
     ├── PostgreSQL (user data, device registry, subscription state)
     ├── TimescaleDB or InfluxDB (time-series sensor data)
     └── MinIO or local storage (camera snapshots)
     │
     ▼
[Web Dashboard] ─── React / Next.js (SSR for SEO on Education Hub)
     │
     └── Served from own hosting (EU server, Hetzner or equivalent)

[Camera Module]
     │ HLS/MJPEG stream
     ▼
[Stream Relay / Media Server] ─── mediamtx or similar; self-hosted
```

### Infrastructure Principles
- **Self-hosted on EU hardware** (aligns with brand + existing Marko infra)
- Hetzner Cloud (Germany) as preferred cloud layer if own server capacity insufficient
- No US-based cloud services for primary data (no AWS, no GCP, no Azure for core storage)
- GDPR compliance: EU data residency enforced by default

### Edge Device Stack (M5Stack)
- **MCU baseline:** ESP32-S3 (CoreS3 SE family for primary node)
- **Sensor modules:** ENV III, ENV Pro, Earth Moisture, Dlight, RGB LED via Grove
- **Camera module:** ESP32 PSRAM Timer Camera Fisheye (OV3660) for visual stream node
- **Firmware SDK:** Arduino framework on M5Unified / M5GFX stack for rapid delivery; migration path to ESP-IDF if needed
- **Comms:** MQTT telemetry + secure device identity for per-device pairing and ownership binding
- **OTA:** Signed OTA package flow with rollback-safe update policy

### Security Considerations
- MQTT: TLS required (port 8883); device uses unique client cert or token per device
- API: JWT auth; HTTPS only
- Dashboard: CSRF protection, rate limiting on auth endpoints
- GDPR: account deletion cleans all sensor data; data export on request
- No sensor data accessible without authenticated session

---

## 10. Monetization Model

### Revenue Streams

| Stream | Type | Est. v1 Revenue Potential |
|---|---|---|
| Smart Gadget sales | One-time physical | 15–65 € per unit |
| Smart Cloud subscription | Recurring monthly/annual | 3–10 €/month per user |
| Bio Shop — equipment | One-time physical | avg. basket 20–40 € |
| Bio Shop — live animals | Seasonal, one-time | 15–35 € per order |
| School B2B packages | Project-based | 59–79 € per school kit |

### Financial Model Principles
- Gadget sales drive user acquisition into the subscription funnel
- 6-month free Keeper tier for gadget buyers converts to subscription (or free tier retention)
- Bio shop is standalone revenue, not dependent on Smart Cloud adoption
- School B2B is high-value, low-volume — treated as bonus revenue in v1

### MVP Revenue Target (Sep–Dec 2026)
- Bio shop: 10–20 orders/month → ~200–600 € monthly revenue
- Gadgets: 5–15 units sold in first quarter → ~300–900 € one-time
- School kits: 2–5 kits → ~150–400 €
- Subscription: negligible in v1 (free period active for all early gadget buyers)
- **Conservative total v1 revenue: ~1,000–2,500 €** (side-hustle justified)

---

## 11. MVP Scope — September 2026 Launch

### Must Be Live (Day 1)

#### Smart Cloud (beta)
- [ ] User registration + email verification
- [ ] Device pairing flow (pairing code + WiFi setup)
- [ ] Dashboard: temperature + humidity display per device
- [ ] Basic email alerts (temp/humidity out of range)
- [ ] Subscription management (6-month free code redemption)
- [ ] Camera stream (if GAD-CAM-01 ready; otherwise defer to v1.1)

#### Smart Gadgets (beta)
- [ ] GAD-CLIMATE-01 (CoreS3 + ENV III) — 10 units assembled and tested
- [ ] GAD-CLIMATE-PRO-01 pilot batch — 3 units assembled and tested
- [ ] GAD-CAM-01 — 5 units assembled and tested (if firmware stable)
- [ ] Pairing code system functional
- [ ] OTA update mechanism live
- [ ] Grove cable routing standard documented (50 cm default, 100 cm extension option)

#### Bio Shop
- [ ] 10–14 equipment SKUs listed and orderable (including bioactive containers)
- [ ] Substrate bundle + stick insect setup bundle + isopod setup bundle
- [ ] M. extradentata nymphs listed (seasonal window Sep–Nov)
- [ ] Isopod starter colonies available (year-round or seasonal)
- [ ] Springtail cultures available (year-round)
- [ ] EU-native payment processor live (Stripe)
- [ ] Shipping to HR; flat rate for dry goods
- [ ] Basic order confirmation emails

#### Education Hub (partial)
- [ ] Medauroidea extradentata full species page (visual brand focus, original photography)
- [ ] Isopod species overview + care guide (Porcellio, Armadillidium)
- [ ] Springtail care and culturing guide
- [ ] 5–6 core care guides live (stick insect setup, feeding, molting, isopod setup, springtail basics)
- [ ] Homepage + About page with authentic founder story

### Can Wait (v1.1 or v2)
- Mobile app
- Camera stream (if not stable by Sep)
- EU shipping for live animals
- Partner breeder self-serve portal
- Advanced subscription tiers / automated billing
- Additional stick insect species and advanced Phasmatodea profiles
- Expanded isopod and springtail species catalog
- School program formal launch (outreach starts Oct 2026)
- ML anomaly detection / smart alerts

### Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Cloud stability issues in beta | Medium | High | Soft-launch with limited users; manual monitoring |
| Gadget firmware bugs | Medium | Medium | Beta label; OTA updates; manual testing every unit |
| M5Stack module supply volatility | Medium | Medium | Keep secondary distributor list; maintain 4-week safety stock for CoreS3 and key sensors |
| Single-controller prototype bottleneck | Medium | Medium | Prioritize automated test harness and add second CoreS3 dev unit before integration freeze |
| Live animal mortality in shipping | Medium | High | Ship HR-only; strict temperature window; clear welfare policy |
| Low initial bio shop traffic | High | Low | SEO content published 6–8 weeks before launch; Instagram started earlier |
| Temu/AliExpress supply quality | Medium | Medium | Sample every SKU before listing; only list tested products |
| School program traction slow | High | Low | Not in MVP; soft launch Oct/Nov with 2–3 target schools |
| Isopod/springtail stock availability | Medium | Medium | Ensure own breeding stock is stocked before MVP; monitor partner pipeline |

### Launch Checklist (Sep 2026)
- [ ] Domain + SSL configured
- [ ] GDPR privacy policy and cookie notice live
- [ ] Payment provider KYC completed
- [ ] At least 10 gadgets assembled + tested
- [ ] CoreS3 + ENV III reference firmware validated on 72h continuous run
- [ ] At least 10–14 bio shop SKUs with own photography
- [ ] Medauroidea extradentata species page live (primary visual focus)
- [ ] Isopod and springtail species/care pages live with own photography or authentic sourcing
- [ ] 5–6 core care guides published
- [ ] Social media (Instagram) active with 15+ posts pre-launch (mix of stick insects, isopods, springtails, behind-the-scenes)
- [ ] Cloud infrastructure stress-tested (10 concurrent devices minimum)
- [ ] Email support address configured and monitored

---

## Appendix: Key Decisions Log

| Decision | Rationale |
|---|---|
| Self-hosted EU infrastructure | Existing Marko infra, zero cost, brand signal, GDPR simplicity |
| Plug & play gadgets (assembled by Marko) | Lower barrier to entry for buyers; premium feel; manageable at low volume |
| Subscription with gadget free period | Drives cloud adoption; revenue deferred is acceptable at side-hustle scale |
| Bio shop: Phasmida Brand + simplified partner model | Trust control without marketplace complexity |
| HR primary + EU reach | Croatian market = zero competition; EU reach via EN content and EU-native payments |
| No marketplace architecture | Eliminated complexity: no trust score, seller dashboard, dispute/payout engine |
| September 2026 MVP target | Timing aligned with egg hatching cycle (April eggs → Sep nymphs) |
