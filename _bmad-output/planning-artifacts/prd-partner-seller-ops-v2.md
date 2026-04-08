# Phasmida Burza PRD v2 — Partner Seller Operations

## 1. Purpose
Ovaj PRD definira kompletan partner seller operativni flow za Burzu: od pristupa (login/register), preko onboardinga, listing moderationa, fulfillmenta i dispute-a, do payouta i admin governance sucelja.

Napomena:
- Scope je fokusiran na Verified Partner Seller model.
- Official vendor (Phasmida Brand Seller) nije predmet ovog PRD-a, osim gdje je potreban radi zajednickih pravila platforme.

## Changelog v1 → v2
- Uklonjen Shipping Kit purchase/activation gating. Zamijenjeno s foto-proof pakiranja.
- Uklonjen QR tracking (8 stanja). Zamijenjeno s 3-state tracking (SENT/DELIVERED/CLOSED).
- Uklonjen fee bonus model (box/personal delivery/clean delivery). Zamijenjeno flat 10% fee.
- Pojednostavljen onboarding: 3 koraka umjesto 6-8.
- Uklonjen Shipping Kit UI modul iz Seller Workspace. Dodan Packing Protocols modul.
- Dodan mandatory foto upload per order.
- Settlement timeout: 24h → 48h.
- Dodan legal compliance section.

## 2. Inputs i Source Dokumenti
- burza-operating-model-v2.md
- burza-fulfillment-v2.md
- burza-taxonomy-v1.md (nepromijenjeno)
- stitch-prompt-phasmida-ecommerce.md

## 3. Product Goal
Omoguciti partnerima da prodaju kroz Burzu u kontroliranom, trust-first modelu, uz jasne quality gateove i founder-led governance, bez fizickih terenskih procesa i bez fizicke platformske infrastrukture.

## 4. Scope

### In Scope
1. Partner auth i account access (register, login, reset lozinke)
2. KYC-lite onboarding (3 koraka) i statusi reviewa
3. Packaging proof gating za live-insects i eggs
4. Seller listing CRUD + submit to moderation
5. Moderation inbox i odluke (approve/reject/needs changes/pause/remove)
6. Mandatory foto upload pakiranja per order
7. Seller order operations (SENT) + tracking visibility
8. Buyer confirm delivery trigger za settlement
9. Partner payout lifecycle (pending, released, on hold)
10. Admin governance dashboard (trust statusi, penalties, disputes)
11. Audit log svih kriticnih akcija

### Out of Scope
1. In-app buyer-seller chat
2. Automatska legal/compliance provjera po drzavama
3. Napredni ML trust-score
4. Instant payout by default
5. Fizicka proizvodnja ili distribucija ambalaze (Shipping Kits)
6. QR tracking sustav
7. Carrier API integracije (v2 je manualni tracking; auto-carrier integration za buducu fazu)

## 5. Personas
1. Partner Seller (trial/verified/paused)
2. Founder Admin (platform owner, solo mode)
3. Buyer (touchpointi koji utjecu na partner settlement)

## 6. Core Rules
1. Burza je jedini sales channel.
2. Live-insects i eggs listing ne moze biti aktivan bez odobrenog packaging proofa.
3. Seller identity i trust oznake su uvijek vidljive.
4. Seller mora uploadati foto pakiranja za svaku narudzbu prije potvrde slanja.
5. Settlement release selleru se dogadja kada buyer potvrdi primitak ili kada buyer ne reagira unutar 48h od estimated delivery date.
6. Sve partner kriticne akcije idu u audit trail.
7. Otvoreni dispute prije payout releasea automatski stavlja payout na hold do rjesenja.
8. Flat 10% platform fee, bez bonusa i penala na fee razini.

## 7. End-to-End Partner Flow

### Phase A — Register + Identity
1. Partner otvara Register ekran.
2. Unosi osnovne podatke (ime, email, lozinka, lokacija, hobby/business status).
3. Email verification (mandatory) prije prvog login-a.
4. Login ekran omogucuje pristup Seller Workspace-u.
5. Ako account nije onboardan, user je automatski preusmjeren u Onboarding.

### Phase B — Onboarding (3 koraka)
1. **Korak 1: Profil + breeding proof**
   - Kontakt podaci, lokacija
   - Breeding setup informacije
   - Upload foto/video dokaza (setup, uvjeti drzanja)
2. **Korak 2: Founder review**
   - Async review (24-48h)
   - Founder pregledava proofove
   - Rezultat: trial_approved ili rejected (s feedback razlogom)
3. **Korak 3: Terms + packaging proof**
   - Prihvat Terms + Welfare + Delivery odgovornosti
   - Za live-insects/eggs: upload 3 foto-dokaza packaging kvalitete
   - Founder odobrava packaging proof → "Verified Packer" badge
   - Trial mode aktivan: prvih 5 narudzbi pod pojacanom kontrolom

Status flow: `draft → submitted → under_review → trial_approved | rejected`

### Phase C — Listing Operations
1. Seller bira kategoriju i subtype po taxonomy v1.
2. Obavezna polja validacije ovise o kategoriji.
3. Seller moze spremiti Draft.
4. Submit for moderation.
5. Moderator odluke:
   - approve → listing_status = approved
   - needs_changes → listing_status = pending_changes
   - reject → listing_status = rejected
   - pause/remove → listing_status = paused/removed
6. Seller dobiva structured feedback i moze resubmit.

### Phase D — Order Fulfillment (Partner Side)
1. Order ulazi u seller queue (status: NEW).
2. Seller pakira prema relevantnom Packing Protokolu (Standard/Summer/Winter).
3. Seller **uploadira foto zapakirane posiljke** (minimum 1 foto, mandatory).
4. Seller klikce "Poslano / Mark as Sent" → status: SENT.
   - Sustav ne dopusta SENT bez uploadanog fota.
   - Seller unosi carrier tracking broj (opcionalan ali preporucen) ili estimated delivery date.
5. Buyer vidi foto pakiranja, tracking link, estimated delivery.
6. Buyer potvrduje primitak → status: DELIVERED → CLOSED.
7. Ako buyer ne reagira 48h od estimated delivery date → auto-DELIVERED → CLOSED.
8. Ako buyer otvori dispute → status: DISPUTED, payout on hold.

### Phase E — Settlement i Payout
1. Payment split se izvrsava na checkoutu.
2. Partner iznos ide u pending balance.
3. Settlement trigger A: buyer potvrdi primitak i nema otvorenog dispute-a.
4. Settlement trigger B: buyer ne reagira 48h od estimated delivery i nema dispute-a.
5. Payout release automatski kroz payment provider nakon settlement uvjeta.
6. Ako postoji otvoreni dispute, payout ostaje on hold do resolution eventa.
7. Flat fee: 10% na sve transakcije.
8. U payout reportu se vidi fee iznos i settlement timeline.

### Phase F — Trust, Penalty i Re-entry
1. Warning za prvi laksi prekrsaj.
2. Temporary pause za ponovljeni ili tezi incident.
3. Removal za teski/sustavni prekrsaj.
4. Re-entry samo kroz novi trial nakon cooling perioda.

### Trial → Verified prijelaz
- Nakon 5 uspjesnih narudzbi bez dispute-a → Verified status.
- Verified smanjuje kontrolu: foto upload ostaje mandatory ali founder spot-check postaje random.

## 8. Seller Workspace (UI Modules)

### 1. Dashboard
- KPI snapshot (orders, on-time rate, dispute rate)
- Onboarding status / checklist
- Alerts i tasks (new orders, pending actions)

### 2. Listings
- Drafts, Pending review, Approved, Paused, Removed
- Create/Edit/Submit
- Validation hints po kategoriji
- Moderation feedback prikaz

### 3. Orders
- New, Sent, Delivered, Closed, Disputed
- Foto upload interface (per order)
- Carrier tracking input
- Delivery method i estimated delivery date

### 4. Packing Protocols
- Download Standard/Summer/Winter Protocol PDF
- Trenutno aktivni sezonski protokol (highlighted)
- Pre-ship checklist

### 5. Payouts
- Pending, Released, On hold
- Fee breakdown (flat 10%)
- Payout history
- Settlement timer (48h countdown)

### 6. Compliance & Policies
- Accepted terms version
- Welfare checklist
- Delivery responsibility declaration

### 7. Support & Disputes
- Open issues
- Required evidence upload
- Resolution outcomes

## 9. Founder Admin Console (UI Modules)
1. Partner Applications Queue (onboarding review)
2. Packaging Proof Review
3. Listing Moderation Queue
4. Trust State Management (trial/verified/paused/removed)
5. Penalty Ladder Actions (warning/pause/removal)
6. Dispute Resolution Desk
7. Payout Oversight (holds, exceptions)
8. Audit Log Explorer
9. Policy Version Manager (Terms, Welfare, Dispute)
10. Operations Dashboard (SLA, approval cycle, dispute trend)
11. Packaging Foto Spot-Check Queue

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
5. pending_changes
6. paused
7. removed

### Order Lifecycle
1. new
2. sent
3. delivered
4. closed
5. disputed

## 11. Functional Requirements
1. FR-01: Register i login moraju biti preduvjet za Seller Workspace.
2. FR-02: Partner ne moze publishati live-insects/eggs bez odobrenog packaging proofa.
3. FR-03: Listing forma mora provoditi taxonomy-based required fields.
4. FR-04: Moderation action mora biti auditirana (tko, kada, zasto).
5. FR-05: Seller ne moze potvrditi SENT bez uploadanog foto pakiranja.
6. FR-06: Buyer delivery confirmation mora biti settlement event.
7. FR-07: Ako buyer ne reagira 48h od estimated delivery date, sustav mora automatski pokrenuti payout release selleru (ako nema dispute-a).
8. FR-08: Payout report mora prikazivati fee iznos i settlement timeline.
9. FR-09: Sustav mora omoguciti automatski payout hold kod aktivnog dispute-a.
10. FR-10: Partner profile javno prikazuje seller label, trust status, Verified Packer badge.
11. FR-11: Svaka kriticna promjena statusa mora upisati audit log.
12. FR-12: Packing Protocol PDF-ovi moraju biti dostupni za download iz Seller Workspace.

## 12. Non-Functional Requirements
1. Full HR/EN localization za sve partner i admin kriticne tokove.
2. Role-based access control (seller vs admin).
3. Traceability: svaki order i listing event timestamped.
4. Ops izvedivost za solo-founder mode (minimal click-path, queue-first UX).
5. Foto upload: max 5MB po slici, podrzani formati JPG/PNG/WebP.
6. Privacy: foto uploads vidljivi samo buyeru, selleru i adminu na tom orderu.

## 13. KPI and Success Metrics
1. Partner onboarding completion rate (register → first approved listing)
2. Time-to-first-live-listing
3. Listing approval cycle time
4. On-time fulfillment rate
5. Dispute rate per seller
6. Dispute resolution time
7. Payout hold ratio
8. Trial → Verified conversion rate

## 14. Acceptance Criteria
1. Partner moze proci od register do prvog approved listinga bez manualnih workarounda.
2. Live listing publish je tehnicki blokiran bez odobrenog packaging proofa.
3. SENT status je tehnicki blokiran bez uploadanog foto pakiranja.
4. Admin moze odraditi end-to-end review i sanction flow iz jednog sucelja.
5. Buyer confirmation automatski pomice order prema payout release stanju (ako nema dispute-a).
6. Ako buyer ne reagira 48h od estimated delivery date, sustav automatski pomice prema payout release (ako nema dispute-a).
7. Payout ekran transparentno prikazuje fee i settlement timer.
8. Audit log pokriva onboarding, moderation, order i payout kriticne evente.

## 15. Dependencies
1. Burza Terms, Welfare Policy, Dispute Policy, Privacy Policy (formal legal text)
2. Payment provider integration spec (Stripe Connect ili Mangopay — wallet, split, payout, webhook mapping)
3. Taxonomy API enums i validation contract (burza-taxonomy-v1.md)
4. Packing Protocol PDF content (Standard/Summer/Winter)
5. Species legality provjera za launch species

## 16. Open Decisions
1. Payment provider final choice: Stripe Connect vs Mangopay (evaluacija potrebna)
2. Exact UX wording za 48h buyer action window
3. Mandatory evidence set po dispute tipu
4. Granular permissions ako founder delegira moderaciju
5. Carrier tracking: potpuno manualno ili basic carrier link integration?
6. Foto retention policy: koliko dugo cuvamo packaging foto uploads?

## 17. Suggested Next Artifacts
1. UX flow spec: Partner Auth + Onboarding + Seller Workspace
2. Admin IA spec: queues, filters, action panels
3. Event contract doc: listing/order/payout/audit events
4. API spec draft for partner portal
5. Payment provider evaluation matrix (Stripe Connect vs Mangopay)
6. Packing Protocol content (Standard/Summer/Winter PDF drafts)
7. Legal document drafts: Terms, Privacy Policy, Welfare Policy
