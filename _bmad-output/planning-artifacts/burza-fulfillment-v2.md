# Phasmida Burza — Fulfillment Protocol v2 (Digital-Only)

## Purpose

Define the delivery and fulfillment model for Phasmida Burza marketplace. The platform is a fully digital IT infrastructure: it designs, documents, and enforces the fulfillment process through digital packing protocols, mandatory photo verification, and simplified shipment tracking. Sellers pack and ship — that is their only physical responsibility. Platform has zero physical operations.

This document replaces burza-dostava-v1.md and aligns with burza-operating-model-v2.md.

## Changelog v1 → v2
- Uklonjen Shipping Kit model (brandirana ambalaza, Zebra printer, QR naljepnice).
- Uklonjen QR tracking sustav (8 stanja). Zamijenjeno s 3-state tracking + carrier tracking integration.
- Uklonjen fee bonus model. Zamijenjeno flat 10% fee-om.
- Dodani besplatni digitalni Packing Protocols (Standard/Summer/Winter).
- Dodana mandatory foto verifikacija pakiranja po narudzbi.
- Settlement timeout povecen s 24h na 48h.
- Seller activation gating pojednostavljen: foto-dokazi pakiranja umjesto kit purchase.

---

## 1) Core Model

1. Phasmida je IT platforma. Dizajniramo i dokumentiramo fulfillment proces za sellere.
2. Platforma nema fizicku ulogu: ne proizvodi ambalazu, ne printa naljepnice, ne salje kitove.
3. Seller koristi vlastitu ambalazu, pakira prema Phasmida Packing Protokolu (besplatni PDF).
4. Seller uploadira foto zapakirane posiljke prije svake isporuke (mandatory).
5. Seller sam bira nacin dostave, sam snosi troskove i odgovornost za isporuku.
6. Buyer vidi status posiljke, potvrduje primitak, moze otvoriti dispute.
7. Platforma vodi audit trail svih order eventa (timestamped, admin-visible).

---

## 2) Packing Protocols (Digital, Free)

### What Seller Gets

Besplatni downloadable PDF-ovi iz Seller Workspace-a:

| Protokol | Sadrzaj | Sezona |
|----------|---------|--------|
| Standard | Upute za osnovno pakiranje: ventilacija, stabilnost, hrana za put, materijal za amortizaciju | Proljece/jesen |
| Summer | Standard + heat-shield upute: izolacija od topline, gel-pakovi, izbjegavanje direktnog sunca, optimalno vrijeme slanja | Ljeto (>25°C) |
| Winter | Standard + cold-shield upute: styrofoam izolacija, heat packovi, dvostruko pakiranje, izbjegavanje vikend slanja | Zima (<10°C) |

### Rules
- Protokoli su besplatni i dostupni svim trial/verified sellerima.
- Platforma azurira protokole prema potrebi (sezonski ili na temelju feedbacka).
- Seller je odgovoran za postivanje relevantnog protokola — platform ga ne provjerava fizicki, ali foto upload sluzi kao evidence.
- Protokoli ukljucuju checklist za sellera (pre-ship self-check).

---

## 3) Shipment Tracking (Simplified)

### States

```
SENT → DELIVERED → CLOSED
```

Plus stanje za sporove:
```
DISPUTED (moze nastati iz bilo kojeg stanja prije CLOSED)
```

| Stanje | Tko triggera | Opis |
|--------|-------------|------|
| SENT | Seller | Seller uploadirao foto paketa + potvrdio slanje. Carrier tracking broj (opcionalan ali preporucen). |
| DELIVERED | Buyer potvrdi ili 48h timeout | Buyer potvrdio primitak i zadovoljstvo. Ako buyer ne reagira 48h od ocekivanog datuma, sustav automatski prihvaca. |
| CLOSED | System | Narudzba zatvorena, payout released selleru. |
| DISPUTED | Buyer | Buyer otvorio dispute. Payout automatski na hold do rjesenja. |

### Expected Delivery Date
- Seller pri potvrdi SENT unosi **estimated delivery date** (ili sustav izracuna iz dispatch window + delivery method).
- 48h timeout za auto-delivery pocinje od estimated delivery date, ne od datuma slanja.
- Ako seller unese carrier tracking broj i carrier API vrati "delivered" signal, sustav automatski postavlja DELIVERED bez cekanja buyer confirmacije (buyer i dalje ima 48h za dispute).

### Visibility
- **Seller dashboard**: vidi sve narudzbe, statuse, tracking brojeve, foto evidenciju.
- **Buyer order page**: vidi status posiljke (SENT/DELIVERED), foto pakiranja, tracking link (ako postoji), estimated delivery date, confirm/dispute opcije.
- **Admin**: vidi sve order evente s timestampovima, foto evidenciju, dispute historiju.

---

## 4) Mandatory Photo Verification

### Per-Order Flow
1. Buyer placa narudzbu → order status: NEW.
2. Seller pakira narudzbu prema relevantnom Packing Protokolu.
3. Seller **uploadira foto zapakirane posiljke** u Seller Workspace (minimum 1, preporuceno 2-3 sa razlicitih kuteva).
4. Seller klikce "Poslano / Mark as Sent" — sustav ne dopusta SENT bez uploadanog fota.
5. Foto je vidljiv buyeru na tracking page-u i adminu za dispute evidence.

### Foto zahtjevi
- Mora biti vidljiva zatvorena posiljka spremna za slanje.
- Mora biti vidljiv adresni label ili carrier nalog (ako koristi carrier).
- Za live insects/eggs: mora biti vidljiva sezonska zastita (insulation/heat pack) ako je Summer/Winter protokol aktivan.

### Kontrola
- **Trial selleri (prvih 5 narudzbi)**: founder-admin spot-checks svaki foto.
- **Verified selleri**: spot-check sampling (random, ne svaku narudzbu).
- Neadekvatna packaging fotodokumentacija = warning u trust ladderu.

---

## 5) Delivery Methods

Seller omogucuje jednu ili vise metoda na listinzima:

| Metoda | Opis | Tko radi |
|--------|------|----------|
| Osobno preuzimanje | Kupac preuzima kod sellera | Seller |
| Osobna dostava | Seller dostavlja kupcu osobno | Seller |
| Kurir / posta | Seller salje preko bilo kojeg carriera | Seller |

- Platforma ne diktira niti ogranicava koji carrier seller koristi.
- Platforma ne upravlja carrier ugovorima niti logistikom.
- Sva odgovornost za isporuku (metoda, cijena, timing, stanje pri dolasku) je na selleru.
- Seller komunicira delivery terms i troskove jasno na svom listingu.

---

## 6) Responsibilities

### Seller
- Pakirati prema relevantnom Phasmida Packing Protokolu.
- Uploadirati foto pakiranja za svaku narudzbu (mandatory).
- Odabrati delivery metodu i upravljati isporukom.
- Unijeti carrier tracking broj (preporuceno) ili estimated delivery date.
- Komunicirati s buyerom o timingu i detaljima dostave.
- Snositi potpunu odgovornost za sadrzaj paketa i stanje zive zivotinje pri dolasku.
- Potvrditi SENT status u platformi.

### Platform
- Dizajnirati i odrzavati Packing Protocols (Standard/Summer/Winter PDF-ovi).
- Pruziti shipment tracking sustav (SENT → DELIVERED → CLOSED).
- Pruziti seller dashboard, buyer tracking page, i admin oversight.
- Provesti dispute workflow i trust/penalty ladder.
- Spot-check foto evidenciju pakiranja (osobito za trial sellere).
- Voditi audit trail svih order eventa.

### Buyer
- Odabrati delivery metodu pri checkoutu iz seller-ovih ponudenih opcija.
- Potvrditi primitak (DELIVERED status) po primitku.
- Otvoriti dispute ako postoji problem s posiljkom.

---

## 7) Settlement Rules

| Scenarij | Ishod | Timing |
|----------|-------|--------|
| Buyer potvrdi primitak | Payout release selleru | Odmah |
| Buyer ne reagira | Auto-delivery + payout release | 48h od estimated delivery date |
| Buyer otvori dispute | Payout on hold | Do dispute resolution |
| Dispute rijesena u korist sellera | Payout release | Odmah nakon rezolucije |
| Dispute rijesena u korist buyera | Refund buyeru | Odmah nakon rezolucije |

---

## 8) Fee Model

- **Flat 10% platform fee** na sve partner seller transakcije. Jedna brojka, bez bonusa, bez varijabli.
- **0% fee** za Phasmida Brand Seller listinge (in-house margin).
- Quality enforcement ne ide kroz fee mehaniku nego kroz listing moderation + trust ladder.

---

## 9) Seller Activation Flow (za live insects/eggs)

1. **Registracija** — create seller account, submit breeding proof.
2. **Founder review** — async review (24-48h), trial_approved ili rejected.
3. **Packaging proof** — seller uploada 3 foto-dokaza kvalitete pakiranja (prethodni shipmentovi ili staged demo).
4. **Terms accepted** — seller eksplicitno prihvaca delivery responsibility terms.
5. **Badge earned** — sustav dodjeljuje "Verified Packer" badge na seller profile (vidljiv buyerima).
6. **Live listings unlocked** — seller moze kreirati i publishati live insect/egg listinge.

Napomena: Equipment i non-live product listings ne zahtijevaju packaging proof.

---

## 10) What the Buyer Sees

Na listing stranici:
- Sellerove delivery metode i troskovi
- Sellerov dispatch timeframe
- Seller "Verified Packer" badge (ako aktivan)
- Napomena: "Seller pakira prema Phasmida standardima pakiranja"

Na order tracking stranici:
- Status posiljke (SENT → DELIVERED)
- Foto pakiranja (uploadana od sellera)
- Carrier tracking link (ako postoji)
- Procijenjeni datum dostave
- Potvrdi primitak button
- Otvori dispute opcija
- Jasan 48h countdown do automatskog prihvata

---

## 11) Open Questions
- Exact UX wording za 48h buyer confirmation/dispute window
- Carrier tracking API integracije (koje carriere podrzavamo za auto-status u v2? ili sve manualno?)
- Seller Terms text — exact legal wording za delivery responsibility acceptance
- Fotodokumentacija storage i retention policy (koliko dugo cuvamo foto uploads?)
- Seasonal protocol activation triggers (automatski po datumu/temperaturi ili manualno?)
