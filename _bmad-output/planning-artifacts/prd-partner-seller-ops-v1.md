# Phasmida Burza PRD v1 - Partner Seller Operations

## 1. Purpose
Ovaj PRD definira kompletan partner seller operativni flow za Burzu: od pristupa (login/register), preko onboardinga, listing moderationa, fulfillmenta i dispute-a, do payouta i admin governance sucelja.

Napomena:
- Scope je namjerno fokusiran na Verified Partner Seller model.
- Official vendor (Phasmida Brand Seller) nije predmet ovog PRD-a, osim gdje je potreban radi zajednickih pravila platforme.

## 2. Inputs i Source Dokumenti
- burza-operating-model-v1.md
- burza-dostava-v1.md
- burza-taxonomy-v1.md
- stitch-prompt-phasmida-ecommerce.md

## 3. Product Goal
Omoguciti partnerima da prodaju kroz Burzu u kontroliranom, trust-first modelu, uz jasne quality gateove i founder-led governance, bez fizickih terenskih procesa.

## 4. Scope
### In Scope (v1)
1. Partner auth i account access (register, login, reset lozinke)
2. KYC-lite onboarding i statusi reviewa
3. Seller setup wizard
4. Shipping Kit purchase i QR activation gating za live-insects i eggs
5. Seller listing CRUD + submit to moderation
6. Moderation inbox i odluke (approve/reject/needs changes/pause/remove)
7. Seller order operations (PACKED, HANDED_OVER) + tracking visibility
8. Buyer confirm delivery trigger za settlement
9. Partner payout lifecycle (scheduled, hold, released)
10. Admin governance dashboard (trust statusi, penalties, disputes)
11. Audit log svih kriticnih akcija

### Out of Scope (v1)
1. In-app buyer-seller chat
2. Automatska legal/compliance provjera po drzavama
3. Napredni ML trust-score
4. Instant payout by default

## 5. Personas
1. Partner Seller (trial/verified/paused)
2. Founder Admin (platform owner)
3. Ops Moderator (moze biti founder role u solo mode)
4. Buyer (samo touchpointi koji utjecu na partner settlement)

## 6. Core Rules
1. Burza je jedini sales channel.
2. Live-insects i eggs listing ne moze biti aktivan bez aktiviranog Shipping Kita.
3. Seller identity i trust oznake su uvijek vidljive.
4. Settlement release selleru se dogadja kada buyer potvrdi primitak ili kada buyer ne reagira unutar 24h od DELIVERED statusa.
5. Sve partner kriticne akcije idu u immutable audit trail.
6. Otvoreni dispute prije payout releasea automatski stavlja payout na hold do rjesenja.

## 7. End-to-End Partner Flow

### Phase A - Access i Identity
1. Partner otvara Register ekran.
2. Unosi osnovne podatke (ime, email, lozinka, lokacija, business or hobby status).
3. Email verification (mandatory) prije prvog login-a.
4. Login ekran omogucuje pristup Seller Workspace-u.
5. Ako account nije onboardan, user je automatski preusmjeren u Onboarding Wizard.

### Phase B - Onboarding Wizard (KYC-lite)
1. Korak 1: Profil i kontakt
2. Korak 2: Breeding setup informacije
3. Korak 3: Upload foto/video dokaza (setup, uvjeti, pakiranje)
4. Korak 4: Prihvat Terms + Welfare + Delivery odgovornosti
5. Korak 5: Submit for review
6. Status reviewa: draft -> submitted -> under_review -> trial_approved ili rejected

### Phase C - Seller Activation Gating
1. Trial-approved seller vidi "Activation Checklist".
2. Checklist item A: kupnja Shipping Kita (Standard/Summer/Winter)
3. Checklist item B: dostava kita selleru
4. Checklist item C: QR activation scan
5. Nakon aktivacije dodjeljuje se badge: Verified Shipper
6. Tek tada se otkljucava create/publish za live-insects i eggs
7. Equipment i care-addons mogu ostati dostupni bez kit-gatea (po policy)

### Phase D - Listing Operations
1. Seller bira kategoriju i subtype po taxonomy v1
2. Obavezna polja validacije ovise o kategoriji
3. Seller moze spremiti Draft
4. Submit for moderation
5. Moderator odluke:
- approve -> listing_status = approved
- needs_changes -> listing_status = pending_changes
- reject -> listing_status = rejected
- pause/remove -> listing_status = paused/removed
6. Seller dobiva structured feedback i moze resubmit

### Phase E - Order Fulfillment Operations (Partner Side)
1. Order ulazi u seller queue
2. Seller assigna aktivirani QR na order (ili sustav auto-assigna)
3. Seller pakira i klikce status PACKED
4. Seller predaje dostavi ili osobno nosi i klikce HANDED_OVER
5. IN_TRANSIT je carrier/manual update
6. Buyer potvrduje DELIVERED
7. Ako buyer ne reagira 24h nakon DELIVERED, sustav automatski prihvaca delivery za settlement potrebe
8. Ako buyer otvori dispute prije releasea, payout ide na hold do rjesenja

### Phase F - Settlement i Payout
1. Payment split se izvrsava na checkoutu
2. Partner iznos ide u pending balance
3. Settlement trigger A: buyer potvrdi primitak i nema otvorenog dispute-a
4. Settlement trigger B: buyer ne reagira 24h nakon DELIVERED i nema otvorenog dispute-a
5. Payout release ne vodi platforma rucno; Mangopay automatski izvrsava isplatu selleru prema konfiguriranim payout pravilima nakon sto su settlement uvjeti zadovoljeni
6. Ako postoji otvoreni dispute, payout ostaje on hold do resolution eventa
7. Bonus fee pravila:
- base fee 12%
- box bonus -2pp
- personal delivery bonus -2pp
- clean delivery bonus -1pp
- fee floor 7%
8. U payout reportu se vidi effective fee i razlog bonusa/penala

### Phase G - Trust, Penalty i Re-entry
1. Warning za prvi laksi prekrsaj
2. Temporary pause za ponovljeni ili tezi incident
3. Removal za teski/sustavni prekrsaj
4. Re-entry samo kroz novi trial nakon cooling perioda

## 8. Seller Workspace (UI Modules)
1. Dashboard
- KPI snapshot (orders, on-time rate, dispute rate, effective fee)
- Activation checklist status
- Alerts i tasks

2. Listings
- Drafts, Pending review, Approved, Paused, Removed
- Create/Edit/Submit
- Validation hints po kategoriji

3. Orders
- New, Packed, Handed over, In transit, Delivered
- QR assignment status
- Delivery method i ETA podaci

4. Shipping Kits
- Buy kit
- Kit inventory
- QR statuses (generated, activated, used)

5. Payouts
- Pending, Released, On hold
- Fee breakdown i bonus breakdown
- Payout history
- Settlement timer (24h after DELIVERED)

6. Compliance & Policies
- Accepted terms version
- Welfare checklist
- Delivery responsibility declaration

7. Support & Disputes
- Open issues
- Required evidence upload
- Resolution outcomes

## 9. Founder Admin Console (UI Modules)
1. Partner Applications Queue
2. KYC Evidence Review
3. Listing Moderation Queue
4. Trust State Management (trial/verified/paused/removed)
5. Penalty Ladder Actions (warning/pause/removal)
6. Dispute Resolution Desk
7. Payout Rules & Exception Oversight
8. Audit Log Explorer
9. Policy Version Manager (Terms, Welfare, Dispute)
10. Operations Dashboard (SLA, approval cycle, complaint trend)

## 10. State Model (Canonical)

### Seller Trust State
1. trial
2. verified
3. paused
4. removed

### Listing Lifecycle
1. draft
2. submitted
3. pending_review
4. approved
5. paused
6. removed

### Shipment Lifecycle
1. generated
2. shipped_to_seller
3. activated
4. assigned_to_order
5. packed
6. handed_over
7. in_transit
8. delivered

## 11. Functional Requirements
1. FR-01: Register i login moraju biti preduvjet za Seller Workspace.
2. FR-02: Partner ne moze publishati live-insects/eggs bez aktiviranog kita.
3. FR-03: Listing forma mora provoditi taxonomy-based required fields.
4. FR-04: Moderation action mora biti auditirana (tko, kada, zasto).
5. FR-05: Seller mora imati jasan order status workflow.
6. FR-06: Buyer delivery confirmation mora biti settlement event.
7. FR-07: Ako buyer ne reagira 24h nakon DELIVERED, sustav mora automatski pokrenuti payout release selleru ako nema dispute-a.
8. FR-08: Payout report mora prikazivati base fee i sve bonuse/penale.
9. FR-09: Sustav mora omoguciti automatski payout hold kod aktivnog dispute-a, uz admin oversight za iznimke.
10. FR-10: Partner profile javno prikazuje seller label, trust status, Verified Shipper status.
11. FR-11: Svaka kriticna promjena statusa mora upisati audit log.

## 12. Non-Functional Requirements
1. Full HR/EN localization za sve partner i admin kriticne tokove
2. Role-based access control (seller vs admin)
3. Traceability: svaki order i listing event timestamped
4. Ops izvedivost za solo-founder mode (minimal click-path, queue-first UX)

## 13. KPI and Success Metrics
1. Partner onboarding completion rate
2. Time-to-first-live-listing
3. Listing approval cycle time
4. Kit activation rate
5. On-time fulfillment rate
6. Dispute rate per seller
7. Average effective fee rate
8. Payout hold ratio

## 14. Acceptance Criteria
1. Partner moze proci od register do prvog approved listinga bez manualnih workarounda.
2. Live listing publish je tehnicki blokiran bez kit activation gatea.
3. Admin moze odraditi end-to-end review i sanction flow iz jednog sucelja.
4. Buyer confirmation automatski pomice order prema payout release stanju ako nema dispute-a.
5. Ako buyer ne reagira 24h nakon DELIVERED, sustav automatski pomice order prema payout release stanju ako nema dispute-a.
6. Payout ekran transparentno prikazuje izracun efektivnog fee-a i settlement timer.
7. Audit log pokriva onboarding, moderation, order i payout kriticne evente.

## 15. Dependencies
1. Burza Terms, Welfare Policy, Dispute Policy (formal legal text)
2. Mangopay integration spec (wallet, split, payout, webhook mapping)
3. QR event ingestion spec
4. Taxonomy API enums i validation contract

## 16. Open Decisions
1. Exact wording and UX treatment for the 24h buyer action window
2. Mandatory evidence set po dispute tipu
3. Granular permissions ako founder delegira moderaciju

## 17. Suggested Next Artifacts
1. UX flow spec: Partner Auth + Onboarding Wizard + Seller Workspace
2. Admin IA spec: queues, filters, action panels
3. Event contract doc: listing/order/payout/audit events
4. API spec draft for partner portal
5. KPI dashboard definition and data model
