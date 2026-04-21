# Phasmida Burza — Delivery & Fulfillment Protocol v1

## Purpose

Define the delivery model for Phasmida Burza marketplace. The platform is a fully digital IT infrastructure that designs the entire fulfillment process, provides branded packaging with pre-generated QR tracking, and offers complete shipment visibility. Sellers pack and ship — that is their only physical responsibility.

This document aligns with the Burza Operating Model v1 (digital-only platform, seller responsibility, Mangopay settlement, founder governance).

---

## 1) Core Model

1. Phasmida is an IT platform. We design the fulfillment process end-to-end for sellers.
2. Seller must purchase Phasmida Shipping Kits before activating any live listing.
3. Each kit includes branded boxes + pre-printed QR labels (generated and printed by platform on Zebra printer).
4. Seller receives the physical kit, scans a QR code to activate it in the backend, and the system links everything to their seller account.
5. Seller sets their own prices, chooses delivery methods, packs, and ships.
6. Platform provides full digital tracking — every event is logged and visible to seller, buyer, and platform (immutable audit trail, blockchain-level transparency).
7. Buyer chooses only from delivery methods the seller has enabled.

---

## 2) Phasmida Shipping Kits

### What Seller Receives

Each kit is a physical package shipped to the seller containing:
- Branded Phasmida boxes (species-appropriate sizes)
- Pre-printed QR label sheets (one QR per box, printed on Zebra thermal printer by platform)
- Quick-start card with packing instructions and QR activation guide

### Kit Variants

| Kit | Contents | Use Case |
|-----|----------|----------|
| Standard | Boxes + QR labels + instructions | Normal conditions (spring/autumn) |
| Summer | Standard + heat-shield inserts + summer protocol | Hot weather shipping |
| Winter | Standard + insulation inserts + heat pack slots + winter protocol | Cold weather shipping |

### How It Works

1. Seller orders a kit through the platform (paid, prices TBD).
2. Platform generates unique QR codes for each box, prints labels on Zebra printer, packs kit, ships to seller.
3. Seller receives kit and scans the activation QR — this links all box QR codes to their seller account in the backend.
4. Each box QR is now a shipment identity: tied to seller, ready to be assigned to an order.

### Rules
- Kit purchase is mandatory for live insect/egg listings.
- QR codes are non-transferable — locked to purchasing seller's account.
- Seller can reorder kits at any time through the platform.
- One QR = one shipment. Used QR codes cannot be reused.

---

## 3) QR Tracking System

### QR Lifecycle

Each QR code goes through these states:

```
GENERATED → SHIPPED_TO_SELLER → ACTIVATED → ASSIGNED_TO_ORDER → PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED
```

| State | Triggered By | Description |
|-------|-------------|-------------|
| GENERATED | Platform | QR created and printed on Zebra label |
| SHIPPED_TO_SELLER | Platform | Kit dispatched to seller |
| ACTIVATED | Seller scans QR | Seller received kit, QR linked to account |
| ASSIGNED_TO_ORDER | Platform auto | Buyer places order, QR assigned to that shipment |
| PACKED | Seller confirms | Seller packed the order with the QR-labeled box |
| HANDED_OVER | Seller confirms | Seller handed package to carrier or started personal delivery |
| IN_TRANSIT | System/carrier | Package is in transit (manual or integrated update) |
| DELIVERED | Buyer confirms or timeout rule | Buyer confirms receipt, or the system treats delivery as accepted after 24h without dispute |

### Visibility

- **Seller dashboard**: sees all their QR codes, statuses, assigned orders, and delivery history.
- **Buyer order page**: sees shipment status from PACKED through DELIVERED.
- **Platform admin**: full audit trail of every QR event with timestamps. Immutable log — like blockchain transparency but without the blockchain.

### Dispute Trigger

If buyer opens a dispute before payout release, the payout is automatically placed on hold until resolution.

Settlement rule:
- Buyer confirm = payout release to seller
- No buyer action for 24h after DELIVERED = automatic payout release to seller
- Buyer dispute within that 24h window = payout hold until dispute resolution

---

## 4) Delivery Methods

Seller enables one or more methods on their listings:

| Method | Description | Who Handles |
|--------|-------------|-------------|
| Personal pickup | Buyer picks up from seller's location | Seller |
| Personal delivery | Seller delivers directly to buyer | Seller |
| Carrier / postal service | Seller ships via any carrier of their choice | Seller |

- Platform does **not** mandate or restrict which carrier the seller uses.
- Platform does **not** manage carrier contracts or logistics.
- All shipping responsibility (method choice, cost, timing, condition on arrival) is on the seller.
- Seller communicates delivery terms and costs clearly on their listing.

### Equipment-Only Fast Start (no live animals)

For equipment-only shipments in Croatia, the simplest launch path is:

1. **HP Paket24** for day-1 shipping without contracts (walk-in capable).
2. **Overseas Express (OEX)** as soon as volume is stable (better parcel-shop/paketomat convenience).
3. **DPD EasyShip** when process matures and label workflow needs tighter e-commerce flow.

Boxme is **not** recommended for this stage or geography (designed for SEA fulfillment operations). For Phase 0 and low volume, direct local carriers are simpler, cheaper, and faster to start.

#### Default Decision Rules (equipment-only)

| Situation | Recommended Choice | Why |
|-----------|--------------------|-----|
| 0-20 shipments/month | HP Paket24 + OEX | No heavy setup, immediate operations |
| 20-100 shipments/month | OEX primary, HP backup | Better pickup network and predictable routine |
| 100+ shipments/month | Negotiate B2B rates (OEX/DPD/GLS) | Unit economics improve only at sustained volume |

#### Customer-Facing Shipping Offer (simple)

- Home delivery (carrier standard)
- Pickup point / paketomat delivery
- Personal pickup (local)

Keep checkout options minimal. Avoid too many carrier choices until order volume justifies extra complexity.

#### Equipment Packaging SOP (minimal)

1. Use double-wall carton for fragile gear where possible.
2. Keep 3-5 cm cushioning space from all box edges.
3. Prevent internal movement (paper fill / bubble wrap / foam).
4. For glass parts: separate with dividers and wrap individually.
5. Add "Fragile" and orientation stickers when needed.
6. Capture one packing photo before handover (useful for claims).

---

## 5) Responsibilities

### Seller
- Purchase Phasmida Shipping Kit before listing live insects/eggs.
- Activate QR codes upon receiving the kit.
- Pack orders using Phasmida boxes with QR labels affixed.
- Choose delivery method and manage the shipment.
- Communicate with buyer about timing and delivery details.
- Bear full responsibility for package contents and live animal condition on arrival.
- Update shipment status in the platform (PACKED → HANDED_OVER).

### Platform
- Design and document the entire fulfillment process (SOPs, protocols, guides).
- Generate QR codes, print labels (Zebra), assemble and ship kits to sellers.
- Provide the digital tracking system with full event audit trail.
- Provide seller dashboard, buyer tracking page, and admin oversight.
- Sell shipping kits as a platform product via Mangopay.
- Handle dispute workflow and enforce trust/penalty ladder.
- Provide seasonal packing protocols (summer heat, winter cold).

### Buyer
- Select delivery method at checkout from seller's offered options.
- Confirm delivery (DELIVERED status) upon receipt.
- Open dispute if there is an issue with the shipment.

---

## 6) Fee & Bonus Model

Goal: reward sellers who follow the process and deliver successfully.

| Component | Effect | Condition |
|-----------|--------|-----------|
| Base platform fee | 12% | All transactions |
| Phasmida Box bonus | -2 pp | Order shipped in purchased Phasmida box (QR verified) |
| Personal delivery bonus | -2 pp | Seller delivers personally (no carrier) |
| Clean delivery bonus | -1 pp | Order closed without dispute or complaint |
| **Fee floor** | **7%** | Minimum fee regardless of bonuses |

### Examples
- No bonuses: 12%
- Phasmida box only: 10%
- Phasmida box + personal delivery: 8%
- Phasmida box + personal delivery + clean delivery: 7% (floor)
- Phasmida box + carrier + clean delivery: 9%

---

## 7) Seller Activation Flow

A seller can publish live insect/egg listings only after completing all steps:

1. **Registration** — create seller account, complete KYC-lite verification (as per Operating Model v1).
2. **Kit Purchase** — buy at least one Phasmida Shipping Kit through the platform.
3. **Kit Activation** — receive physical kit, scan activation QR to link boxes to account.
4. **Badge Earned** — system grants "Verified Shipper" badge on seller profile (visible to buyers).
5. **Terms Accepted** — seller explicitly accepts delivery responsibility terms.
6. **Live listings unlocked** — seller can now create and publish live insect/egg listings.

Note: Equipment and non-live product listings do not require kit purchase.

---

## 8) What the Buyer Sees

On the listing page:
- Seller's offered delivery methods and costs
- Seller's stated shipping timeframe
- Seller's "Verified Shipper" badge (if active)
- Note: "Seller handles packaging and delivery using Phasmida certified shipping kits"

On the order tracking page:
- Real-time shipment status (PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED)
- QR-based shipment identity
- Confirm delivery button
- Open dispute option
- Clear 24h countdown after DELIVERED before automatic payout release to seller

---

## 9) Open Questions

- Final pricing for Standard / Summer / Winter kits
- Kit sizing: how many boxes per kit (e.g. 5-pack, 10-pack, 20-pack)
- Exact threshold for "Clean delivery" bonus eligibility (e.g. rolling 30-day window?)
- Seller Terms text — exact legal wording for delivery responsibility acceptance
- Exact UX wording for the 24h buyer confirmation/dispute window
- Zebra printer model and label format specification
- Kit shipping logistics: who ships kits to sellers (platform direct or third-party fulfillment?)
