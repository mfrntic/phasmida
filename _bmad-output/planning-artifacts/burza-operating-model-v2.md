# Phasmida Burza Operating Model v2 (Lite, Digital-Only, Single Channel)

## Purpose
Zakljucati poslovni i operativni model za Phasmida Burzu kao potpuno digitalni, kontrolirani marketplace sloj i jedini prodajni kanal platforme.

## Changelog v1 → v2
- Uklonjen Shipping Kit model (fizicka proizvodnja, QR kodovi, Zebra printer). Zamijenjeno digitalnim packing protokolom i foto-verifikacijom.
- Uklonjen multi-varijabilni fee/bonus model. Zamijenjeno flat 10% platformskim fee-om.
- Pojednostavljen shipment tracking (8 stanja → 3 stanja).
- Pojednostavljen seller onboarding (6-8 koraka → 3 koraka).
- Dodan minimum viable legal compliance okvir.
- Payment provider preporuka prosirena: Stripe Connect kao ravnopravna opcija uz Mangopay.
- Ocuvano: Burza kao jedini kanal, dual seller model, founder-led governance, taxonomy, Discord community.

---

## Decision Summary (v2)
- Burza je kontrolirano digitalno trziste, nije otvoreni oglasnik.
- Burza je jedini prodajni kanal: nema odvojene Direct trgovine.
- Discord Community kanal je sluzbeni community kanal za okupljanje zajednice (edukacija, podrska, announcements), ali nije prodajni kanal.
- Phasmida kao vlasnik nastupa kao seller unutar Burze (Phasmida Brand Seller).
- Partneri nastupaju kao zasebni verificirani selleri (Verified Partner Seller).
- Zivi kukci, jaja, oprema, gotovi terariji i branded dodaci prodaju se kroz Burza listinge.
- Founder governance ostaje centraliziran: odobrenja partnera, moderacija listinga, trust status i sankcije.
- Geografski fokus je EU-friendly model (EU trziste kao primarni scope), bez globalnog sirenja izvan EU.
- Payments i payout infrastruktura moraju biti EU-native, ne US-centric.
- Jezik: HR i EN su primarni jezici platforme.
- Platforma je potpuno digitalna: nema fizicke proizvodnje, nema skladista, nema kitova.

## What We Sell on Burza (Single Catalog)

### A) Phasmida Brand Seller listings
- Oprema za insektarij (kutije, supstrat, higrometar, rasprsivaci, dekoracije)
- Gotovi terariji (starter i premium varijante)
- Branded dodaci (upute, pakiranja, setovi dodataka)
- Po potrebi i testirani SKU-ovi iz nabave (npr. Temu) nakon internog QA procesa

### B) Verified Partner Seller listings
- Zivi kukci (nimfe, subadult, adult)
- Jaja (oothecae)
- Species-specific listings uz obavezne welfare i care podatke

### C) Allowed mix model
- Kukci i jaja nisu ekskluzivno vezani samo za partnere; mogu ih nuditi i Phasmida Brand Seller i Verified Partner Seller ako listing prolazi isti standard.
- Oprema i terariji takoder mogu nuditi i partneri ako zadovoljavaju standarde i kontrolu kvalitete.

## Why Burza Instead of Oglasnik
- Oglasnik monetizira vidljivost oglasa, ali ne gradi standardizirano povjerenje.
- Burza monetizira povjerenje i kvalitetu (verifikacija, pravila, statusi, sankcije).
- Burza smanjuje reputacijski rizik kroz governance i jasnu odgovornost po izvoru listinga.

## Roles and Responsibilities

### Phasmida (platform owner + brand seller)
- Definira i javno objavljuje Phasmida Standard Protocol.
- Verificira partnere digitalno i odobrava trial/verified status.
- Moderira listinge (approve/reject/needs changes).
- Vodi dispute i policy proces.
- Naplacuje flat proviziju kroz EU-native marketplace payment rail.
- Aktivno objavljuje vlastite Burza listinge kao Phasmida Brand Seller.
- Izdaje i odrzava digitalne Packing Protokole (besplatni PDF-ovi za standard/summer/winter pakiranje).
- Verificira kvalitetu pakiranja kroz mandatory foto-upload po narudzbi.

### Partner breeder
- Odrzava tocne podatke listinga (stadij, hatch date, broj jedinki, uvjeti).
- Postuje welfare i shipping pravila.
- Ispunjava SLA za odgovor i isporuku.
- Prihvaca sankcije kod ponovljenih prekrsaja.
- Uploadira foto pakiranja za svaku narudzbu prije slanja (mandatory).
- Pakira prema Phasmida Packing Protokolu (sezonske upute).
- Sam bira nacin dostave i snosi potpunu odgovornost za isporuku.

### Buyer
- Kupuje uz transparentan seller label i trust status.
- Moze otvoriti issue/dispute kroz standardizirani flow.

## Seller Onboarding (3 koraka)

### Korak 1: Register + basic info
- Ime, email, lokacija, breeding setup foto/video.
- Email verifikacija (mandatory).

### Korak 2: Founder review
- Async review (24-48h).
- Founder pregledava foto/video dokaze breeding setupa.
- Rezultat: trial_approved ili rejected.

### Korak 3: Terms acceptance + activation
- Seller prihvaca Terms + Welfare + Delivery odgovornost.
- Za live-insects/eggs: seller mora uploadati 3 foto-dokaza kvalitete pakiranja (prethodni shipmentovi ili staged demo).
- Founder odobrava packaging quality → seller dobiva "Verified Packer" badge.
- Trial mode: prvih 5 narudzbi pod pojacanom kontrolom (mandatory foto upload za svaku posiljku + founder spot-check).
- Listings unlocked.

### Trial → Verified prijelaz
- Nakon 5 uspjesnih narudzbi bez dispute-a, seller prelazi u Verified status.
- Verified status smanjuje kontrolu: foto upload ostaje mandatory ali founder spot-check postaje random (ne svaku narudzbu).

## Digital-Only Partner Verification (No Field Visits)
- KYC-lite onboarding: identitet, kontakt, lokacija, osnovni dokaz uzgoja.
- Obavezni foto/video dokazi: setup, uvjeti drzanja, pakiranje.
- Ne zahtijeva kupnju fizickih kitova — digitalni quality gate umjesto fizickog.
- Trial period: prvih 5 narudzbi pod pojacanom kontrolom.
- Verified status nakon praga KPI rezultata.
- Nema fizickih pregleda osim iznimno i opcionalno.

## Fulfillment Model (Digital-Only)

### Princip
Platforma dizajnira i dokumentira fulfillment proces ali nema nikakvu fizicku ulogu u isporuci.

### Packing Protocols (besplatni, digitalni)
- Platforma izdaje besplatne Packing Protocol PDF-ove:
  - **Standard Protocol**: osnovno pakiranje za proljetne/jesenske uvjete.
  - **Summer Protocol**: upute za heat-shield pakiranje (izolacija, gel-pakovi, ventilacija).
  - **Winter Protocol**: upute za cold-shield pakiranje (styrofoam, heat packovi, dvostruka izolacija).
- Protokoli su downloadable iz Seller Workspace-a.
- Seller koristi vlastitu ambalazu, pakira prema protokolu.

### Delivery Methods
Seller omogucuje jednu ili vise metoda na svojim listinzima:

| Metoda | Opis | Tko radi |
|--------|------|----------|
| Osobno preuzimanje | Kupac preuzima kod sellera | Seller |
| Osobna dostava | Seller dostavlja kupcu osobno | Seller |
| Kurir / posta | Seller salje preko bilo kojeg carriera | Seller |

- Platforma ne diktira niti ogranicava koji carrier seller koristi.
- Platforma ne upravlja carrier ugovorima niti logistikom.
- Sva odgovornost za isporuku (metoda, cijena, timing, stanje pri dolasku) je na selleru.

### Shipment Tracking (pojednostavljen)
Tri stanja:

```
SENT → DELIVERED → CLOSED
```

| Stanje | Tko triggera | Opis |
|--------|-------------|------|
| SENT | Seller | Seller potvrdio da je posiljka poslana. Ako koristi carrier, unosi tracking broj. |
| DELIVERED | Buyer potvrdi ili 48h timeout | Buyer potvrdio primitak. Ako ne reagira 48h, sustav tretira kao prihvaceno. |
| CLOSED | System | Narudzba zatvorena, payout released. |

Dodatno stanje:
- **DISPUTED**: Buyer otvara dispute prije payout releasea → payout automatski na hold do rjesenja.

### Mandatory Foto Upload
- Seller mora uploadati **foto zapakirane posiljke** prije nego klikne SENT.
- Foto je vidljiv buyeru (na tracking stranici) i adminu (za dispute evidence).
- Ovo zamjenjuje QR tracking kao dokaz packaging kvalitete.

### Settlement pravila
- Buyer potvrdi primitak = payout release selleru.
- Buyer ne reagira 48h nakon SENT + tracking (ili SENT bez trackinga) = automatski payout release.
- Buyer dispute unutar 48h = payout hold do rjesenja.

Napomena: 48h umjesto 24h daje kupcu realniji prozor s obzirom da carrier dostava moze trajati 2-5 dana. Settlement timer krece tek od trenutka kada buyer moze realno ocekivati primitak (seller unosi expected delivery date ili carrier tracking pokazuje delivered).

## Listing Governance Model
- Svaki listing mora imati: species, life stage, hatch info, care difficulty, dostupnost, dostava, welfare napomene.
- Obavezni seller label: Phasmida Brand Seller ili Verified Partner Seller.
- Status listinga: pending, approved, paused, removed.
- Obavezna poveznica na relevantan care sadrzaj prije checkouta.

## Order and Settlement Model
- Checkout se odvija na Phasmida platformi.
- Fulfillment radi seller koji je naveden na listingu (Phasmida ili partner).
- Posiljka se prati kroz jednostavan tracking: SENT → DELIVERED → CLOSED.
- Settlement release selleru triggera: buyer potvrdi primitak ili buyer ne reagira unutar 48h od ocekivanog datuma dostave.
- Ako buyer otvori dispute prije releasea, payout se automatski stavlja na hold dok dispute nije rijesen.
- Payment split i payout orkestrira EU-native provider preko marketplace split-payment modela.
- Platform fee se uzima automatski pri transakciji.
- Za Phasmida Brand Seller listinge nema settlement prijenosa partneru (in-house prihod).

## Payment Infrastructure Principle
- Payment stack mora biti EU-native i uskladena s marketplace use caseom.
- Dvije ravnopravne opcije za evaluaciju:
  - **Stripe Connect** (Standard ili Express) — jednostavniji seller onboarding, hosted KYC, bolji DX, EU entity (Stripe IE). Pragmaticniji za mali volumen.
  - **Mangopay** — marketplace-native features (wallets, escrow), bolji za vece volumene i kompleksnije payout scenarije.
- Decision criteria: seller onboarding UX, minimum monthly volume, fee schedule za mikro-transakcije (€10-30 range).
- Fallback opcija: Lemonway ako niti Stripe niti Mangopay ne zadovoljavaju category policy.
- Payment provider mora podrzavati REST API, KYC onboarding partnera, split payments, payout scheduling, refunds, disputes i webhook evente.
- Ova odluka je i operativni i brand/messaging signal: Phasmida gradi EU-native trust-first infrastrukturu.

## Monetization
- **Flat platform fee: 10%** po uspjesnoj transakciji. Jedna brojka, jasna komunikacija.
- Za Phasmida Brand Seller listinge: 0% fee (in-house margin, nema provizije samom sebi).
- Optional uplift nakon sto model validira volumen: promoted listings i partner planovi.
- Marza na Phasmida Brand Seller listinge ostaje in-house profitni kanal.
- Nema fee bonusa niti penala na fee razini — quality enforcement ide kroz listing moderation i trust ladder.

### P&L napomena (obavezno za validaciju prije launcha)
- Prosjecna transakcija: €10-35.
- Platform prihod po transakciji (10%): €1.00 - €3.50.
- Payment processor fee (procjena): €0.25-0.50 po transakciji.
- Neto prihod po transakciji: ~€0.75 - €3.00.
- **Minimalni mjesecni volumen za pokrivanje baznih troskova (hosting, payment fees) mora biti izracunat prije launcha.**
- RevenueDriveri: Phasmida Brand Seller margine (oprema, terariji) su vjerovatno primarni prihod u ranoj fazi, ne marketplace fee.

## Trust and Penalty Ladder
- Warning: prvo krsenje ili niska tezina incidenta.
- Temporary pause: ponovljena krsenja ili veci quality fail.
- Removal: teski ili sustavni prekrsaji.
- Re-entry moguc samo kroz novi trial nakon cooling perioda.

## KPI Framework (Minimum)
- Partner approval rate
- Partner onboarding completion rate (register → first approved listing)
- Time-to-first-live-listing
- Listing approval cycle time
- On-time fulfillment rate
- Dispute rate per seller
- Dispute resolution time
- Repeat purchase rate
- Discord join rate (web → Discord invite conversion)
- Community response time za pocetnicka pitanja

## Community Channel (Discord) Scope
- Uvodi se sluzbeni Discord server kao community layer za okupljanje i retention.
- Primarne svrhe: Q&A za pocetnike, edukativni sadrzaj, community showcase i announcements.
- Discord nije checkout ni listing kanal; sve kupnje i listing transakcije ostaju na Burza flowu.
- Minimalni kanal set:
	- #dobrodosli-pravila
	- #announcements
	- #pocetnicka-pitanja
	- #setup-showcase
	- #burza-obavijesti
- Moderacija: founder-led + jasno istaknuta pravila dobrobiti i ponasanja.
- Onboarding: Discord invite CTA na webu (homepage + footer + help) i kratki onboarding message.

## Product Configurator (Burza Listing Builder) Scope
Jednostavan konfigurator gotovog terarija kao Burza listing flow:
- Inputi:
	- velicina terarija (S, M, L)
	- ciljna vrsta (launch: Medauroidea extradentata)
	- starost/stadij (nimfa/subadult/adult)
	- dodaci (rasprsivac, higrometar, dekor, extra supstrat)
- Output:
	- ukupna cijena
	- sto je ukljuceno
	- procjena tezine odrzavanja
- Lagana gamifikacija:
	- care readiness score (npr. 0-100)
	- friendly hintovi za missing essentials

## UX and Messaging Rules
- Burza nije pozicionirana kao oglasnik nego kao Verified Exchange.
- Kupac uvijek vidi tko prodaje i tko isporucuje.
- Povjerenje mora biti vidljivo uz svaku konverzijsku tocku.
- Edukacija je kontekstualna, ne skrivena.
- Platform messaging mora biti single-channel: "Sve kupnje idu kroz Burzu".

## Minimum Legal Compliance (Launch Blockers)

### GDPR
- Privacy policy obavezna prije launcha.
- Cookie consent mehanizam.
- Lawful basis za obradu osobnih podataka sellera i buyera.
- Data retention policy.

### Digital Services Act (DSA)
- Seller traceability: seller mora dati ime/adresu, vidljivo buyeru (cl. 30).
- Notice-and-action mehanizam za prijavu ilegalnog sadrzaja.
- Transparentnost prema potrosacima.

### EU Consumer Rights (Directive 2011/83/EU)
- ToS mora sadrzavati pravni temelj za izuzece od prava odustanka za zive zivotinje (cl. 16e — roba koja se brzo kvari).
- Jasna komunikacija na checkout stranici.

### EU Online Dispute Resolution (Regulation 524/2013)
- ODR link obavezan u footer i ToS.

### Species Legality
- Prije launcha: provjeriti legalnost launch species (Medauroidea extradentata) u HR + top 5 ciljnih EU zemalja.
- Za svaku novu species, legalnost provjera je obavezna prije nego listing može biti approved.
- Biti svjestan EU Uredbe 1143/2014 o invazivnim stranim vrstama — species matrix treba razvijati kako se dodaju nove vrste.

### Animal Health Law (Regulation 2016/429)
- Vidljiva napomena o sellerovoj odgovornosti za cross-border compliance.
- Legal review s veterinarskim/fitosanitarnim pravnikom preporucen prije cross-border transakcija.

### VAT
- v1 model: seller je odgovoran za vlastiti VAT obracun i prijavu.
- Platforma ne obracunava VAT u ime sellera.
- Ova odluka mora biti eksplicitna u ToS i na seller onboardingu.

## Solo-Founder Capacity Model
- Realistican max-capacity za solo mode: **max 15 aktivnih sellera, max 80 narudzbi mjesecno**.
- Iznad tog praga potrebna eskalacija: delegirana moderacija ili part-time ops pomoc.
- Queue-first UX u admin konzoli za minimalni click-path.
- Sve founder-kriticne akcije moraju biti moguce odraditi iz jednog sucelja.

## Out of Scope
- Napredni trust-score ranking algoritam
- In-app chat izmedu kupca i partnera
- Full Discord bot automatizacija i napredna role automation logika
- Multi-country tax/shipping automatizacija
- Global expansion izvan EU
- Full country-by-country legality automation engine
- Fizicka proizvodnja ili distribucija ambalaze (Shipping Kits) — razmatra se za v3 kad postoji volumen
- Branded packaging program — razmatra se za v3

## Acceptance Criteria
- Svi prodajni tokovi (kukci, jaja, oprema, terariji, dodaci) idu kroz Burzu.
- Seller tip je eksplicitno vidljiv na svim listing detail stranicama.
- Partner onboarding, listing moderation i payout flow rade end-to-end digitalno.
- Seller trust status i "Verified Packer" badge su vidljivi na svim listing detail stranicama.
- Seller mora uploadati foto pakiranja prije potvrde slanja.
- Kupac moze pratiti status posiljke (SENT → DELIVERED) i potvrditi primitak.
- Payout release radi automatski na temelju buyer confirmacije ili 48h timeout pravila.
- Operativni workload je izvediv za solo-founder mode.
- Discord community kanal je live s definiranim pravilima i osnovnim kanalima.
- Na webu postoji jasan Discord invite entry point bez mijesanja s checkout flowom.
- Minimum legal compliance (GDPR, DSA, consumer rights, ODR, species legality) je pokriveno prije launcha.

## Next Document Dependencies
- Fulfillment Protocol: [burza-fulfillment-v2.md](burza-fulfillment-v2.md) — definira packing protokole, foto verifikaciju, tracking i settlement.
- Update [stitch-prompt-phasmida-ecommerce.md](stitch-prompt-phasmida-ecommerce.md) da odrazi v2 model.
- Keep taxonomy source of truth in [burza-taxonomy-v1.md](burza-taxonomy-v1.md) (bez promjena za v2).
- Dodati policy dokument: Burza Terms, Welfare Policy, Dispute Policy, Privacy Policy.
- Dodati Community guideline dokument za Discord (pravila, moderacija, escalation flow).
- Prije launcha: P&L projekcija i break-even analiza.
- Prije launcha: species legality provjera za ciljne EU zemlje.

## v2 → v3 Upgrade Path (buduca razmatranja)
Kad volumen opravda:
- Branded Phasmida Shipping Kit program (fizicke kutijice sa QR naljepnicama).
- QR-based granularni tracking (PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED).
- Fee bonus model vezan uz kit usage i delivery performance.
- Outsourced kit production (treca strana, ne solo-founder).
