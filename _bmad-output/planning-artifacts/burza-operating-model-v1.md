# Phasmida Burza Operating Model v1 (Digital-Only, Single Channel)

## Purpose
Zakljucati poslovni i operativni model za Phasmida Burzu kao potpuno digitalni, kontrolirani marketplace sloj i jedini prodajni kanal platforme.

## Decision Summary (v1)
- Burza je kontrolirano digitalno trziste, nije otvoreni oglasnik.
- Burza je jedini prodajni kanal: nema odvojene Direct trgovine.
- Discord Community kanal je sluzbeni v1 kanal za okupljanje zajednice (edukacija, podrska, announcements), ali nije prodajni kanal.
- Phasmida kao vlasnik nastupa kao seller unutar Burze (Phasmida Brand Seller).
- Partneri nastupaju kao zasebni verificirani selleri (Verified Partner Seller).
- Zivi kukci, jaja, oprema, gotovi terariji i branded dodaci prodaju se kroz Burza listinge.
- Founder governance ostaje centraliziran: odobrenja partnera, moderacija listinga, trust status i sankcije.
- Geografski fokus v1 je EU-friendly model (EU trziste kao primarni scope), bez globalnog sirenja izvan EU.
- Payments i payout infrastruktura u v1 moraju biti EU-native, ne US-centric.
- Mangopay je preferirani payment/payout provider za v1 kao marketplace split-payment rail.
- Jezik v1: HR i EN su primarni jezici platforme.

## What We Sell on Burza (Single Catalog)

### A) Phasmida Brand Seller listings
- Oprema za insektarij (kutije, supstrat, higrometar, rasprsivaci, dekoracije)
- Gotovi terariji (starter i premium varijante)
- Branded dodaci (upute, pakiranja, setovi dodataka)
- Po potrebi i testirani SKU-ovi iz nabave (npr. Temu) nakon internog QA procesa

### A2) Phasmida Shipping Kits (B2B — sold to sellers)
- Branded kutijice s unaprijed generiranim QR naljepnicama (isprintano na Zebra pisacu).
- Kit varijante: Standard, Summer (heat-shield), Winter (insulation + heat pack slots).
- Kupnja kita je obavezna za aktivaciju live insect/egg listinga.
- Kit je fizicki proizvod koji platforma sastavlja i salje selleru; QR kodovi se aktiviraju skeniranjem.
- Detalji procesa: vidi [burza-dostava-v1.md](burza-dostava-v1.md).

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
- Naplacuje proviziju kroz EU-native marketplace payment rail i definira payout pravila koja provider (preferirano Mangopay) automatski provodi.
- Aktivno objavljuje vlastite Burza listinge kao Phasmida Brand Seller.
- Dizajnira i dokumentira cijeli fulfillment proces za sellere (SOP-ovi, protokoli, upute).
- Generira QR kodove, printa naljepnice (Zebra pisac), sastavlja i salje Shipping Kite sellerima.
- Pruza digitalni QR tracking sustav s potpunim audit trailom (imutabilan log, blockchain-level transparentnost).

### Partner breeder
- Odrzava tocne podatke listinga (stadij, hatch date, broj jedinki, uvjeti).
- Postuje welfare i shipping pravila.
- Ispunjava SLA za odgovor i isporuku.
- Prihvaca sankcije kod ponovljenih prekrsaja.
- Kupuje Phasmida Shipping Kit prije aktivacije live listinga.
- Aktivira QR kodove skeniranjem po primitku kita.
- Pakira narudzbe u Phasmida kutijice s QR naljepnicama i azurira status u platformi.
- Sam bira nacin dostave i snosi potpunu odgovornost za isporuku.

### Buyer
- Kupuje uz transparentan seller label i trust status.
- Moze otvoriti issue/dispute kroz standardizirani flow.

## Digital-Only Partner Verification (No Field Visits)
- KYC-lite onboarding: identitet, kontakt, lokacija, osnovni dokaz uzgoja.
- Obavezni foto/video dokazi: setup, uvjeti drzanja, pakiranje prije slanja.
- Obavezna kupnja Phasmida Shipping Kita i aktivacija QR kodova — gating uvjet za live insect/egg listinge.
- Po zavrsetku aktivacije seller dobiva "Verified Shipper" badge vidljiv kupcima.
- Trial period: prvih 5-10 narudzbi pod pojacanom kontrolom.
- Verified status nakon praga KPI rezultata.
- Nema fizickih pregleda u v1 osim iznimno i opcionalno.

## Listing Governance Model
- Svaki listing mora imati: species, life stage, hatch info, care difficulty, dostupnost, dostava, welfare napomene.
- Obavezni seller label: Phasmida Brand Seller ili Verified Partner Seller.
- Status listinga: pending, approved, paused, removed.
- Obavezna poveznica na relevantan care sadrzaj prije checkouta.

## Order and Settlement Model (v1)
- Checkout se odvija na Phasmida platformi.
- Fulfillment radi seller koji je naveden na listingu (Phasmida ili partner).
- Svaka posiljka se prati kroz QR tracking sustav: ASSIGNED_TO_ORDER → PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED.
- Settlement release selleru triggera jedan od dva uvjeta: buyer potvrdi primitak/ispravno stanje posiljke ili buyer ne reagira unutar 24h od statusa DELIVERED.
- Ako buyer otvori dispute prije releasea, payout se automatski stavlja na hold dok dispute nije rijesen.
- Payment split i payout orkestrira EU-native provider (preferirano Mangopay) preko marketplace wallet / split-payment modela.
- Platform fee se uzima automatski pri transakciji, a seller dio ide na partner wallet/balance prema payout pravilima konfiguriranima u provideru.
- V1 payout model nije instant-by-default na checkoutu; release partneru se dogadja automatski kroz provider nakon settlement uvjeta i eventualnog dispute/risk hold prozora.
- Za Phasmida Brand Seller listinge nema settlement prijenosa partneru (in-house prihod).
- Prodaja Shipping Kitova sellerima takoder ide kroz Mangopay kao zasebna B2B transakcija.

## Payment Infrastructure Principle (v1)
- Payment stack mora biti EU-native i uskladena s marketplace use caseom.
- Preferirani provider za v1 je Mangopay.
- Fallback opcija je Lemonway ako provider fit ili category policy zahtijevaju promjenu.
- Payment provider mora podrzavati REST API, KYC onboarding partnera, split payments, payout scheduling, refunds, disputes i webhook evente.
- Ova odluka je i operativni i brand/messaging signal: Phasmida gradi EU-native trust-first infrastrukturu.

## Monetization (v1)
- Bazni platform fee: 12% po uspjesnoj transakciji.
- Bonus model smanjuje fee za sellere koji koriste Phasmida kutijice (-2pp), rade osobnu dostavu (-2pp) i zatvaraju isporuke bez reklamacija (-1pp). Minimalni fee floor: 7%.
- Prihod od prodaje Phasmida Shipping Kitova (B2B) — dodatni revenue stream.
- Optional uplift nakon v1: promoted listings i partner planovi.
- Marza na Phasmida Brand Seller listinge ostaje in-house profitni kanal.
- Detalji fee modela: vidi [burza-dostava-v1.md](burza-dostava-v1.md).

## Trust and Penalty Ladder
- Warning: prvo krsenje ili niska tezina incidenta.
- Temporary pause: ponovljena krsenja ili veci quality fail.
- Removal: teski ili sustavni prekrsaji.
- Re-entry moguc samo kroz novi trial nakon cooling perioda.

## KPI Framework (Minimum v1)
- Partner approval rate
- Listing approval cycle time
- On-time fulfillment rate
- Complaint rate po seller tipu (Phasmida vs Partner)
- Dispute resolution time
- Repeat equipment purchase rate nakon prve Burza kupnje
- Discord join rate (web -> Discord invite conversion)
- Community response time za pocetnicka pitanja
- Kit purchase rate (postotak registriranih sellera koji kupe kit)
- QR activation rate (postotak kupljenih kitova koji se aktiviraju)
- Clean delivery rate (isporuke bez dispute-a, per seller)
- Average effective fee rate (koliko fee zapravo naplatimo nakon bonusa)

## Community Channel (Discord) - v1 Scope
- Uvodi se sluzbeni Discord server kao community layer za okupljanje i retention.
- Primarne svrhe: Q&A za pocetnike, edukativni sadrzaj, community showcase i announcements.
- Discord nije checkout ni listing kanal; sve kupnje i listing transakcije ostaju na Burza flowu.
- Minimalni kanal set v1:
	- #dobrodosli-pravila
	- #announcements
	- #pocetnicka-pitanja
	- #setup-showcase
	- #burza-obavijesti
- Moderacija: founder-led + jasno istaknuta pravila dobrobiti i ponasanja.
- Onboarding: Discord invite CTA na webu (homepage + footer + help) i kratki onboarding message.

## Product Configurator (Burza Listing Builder) - v1 Scope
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

## Out of Scope (v1)
- Napredni trust-score ranking algoritam
- In-app chat izmedu kupca i partnera
- Full Discord bot automatizacija i napredna role automation logika
- Multi-country tax/shipping automatizacija
- Global expansion izvan EU
- Full country-by-country legality automation engine

## Acceptance Criteria
- Svi prodajni tokovi (kukci, jaja, oprema, terariji, dodaci) idu kroz Burzu.
- Seller tip je eksplicitno vidljiv na svim listing detail stranicama.
- Partner onboarding, listing moderation i payout flow rade end-to-end digitalno.
- Seller trust status i "Verified Shipper" badge su vidljivi na svim listing detail stranicama.
- Shipping Kit purchase i QR aktivacija rade end-to-end (narudzba kita → dostava → scan → aktivacija u backendu).
- QR tracking flow radi end-to-end (ASSIGNED_TO_ORDER → PACKED → HANDED_OVER → DELIVERED).
- Kupac moze pratiti status posiljke i potvrditi primitak.
- Operativni workload je izvediv za solo-founder mode.
- Discord community kanal je live s definiranim pravilima i osnovnim kanalima.
- Na webu postoji jasan Discord invite entry point bez mijesanja s checkout flowom.

## Next Document Dependencies
- Delivery & Fulfillment Protocol: [burza-dostava-v1.md](burza-dostava-v1.md) — definira kit model, QR tracking, fee bonuse i seller activation flow.
- Update [stitch-prompt-phasmida-ecommerce.md](stitch-prompt-phasmida-ecommerce.md) da odrazi single-channel Burza model.
- Keep taxonomy source of truth in [burza-taxonomy-v1.md](burza-taxonomy-v1.md).
- Dodati policy dokument: Burza Terms, Welfare Policy, Dispute Policy.
- Dodati tehniku specifikaciju: pricing formula i rules za konfigurator.
- Dodati Community guideline dokument za Discord (pravila, moderacija, escalation flow).
