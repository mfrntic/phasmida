---
title: "Onboarding Model Gap Analysis: Current vs API-Key-Only"
version: "1.0"
date: "2026-05-11"
status: "draft"
author: "Engineering"
relates-to:
  - "epic-camera-backend-v1.md"
  - "epic-camera-firmware-v1.md"
  - "spec-firmware-v1-3-camera-streaming.md"
---

# Onboarding Model Gap Analysis: Current vs API-Key-Only

## Svrha

Ovaj dokument daje jasan pregled:
- sto je **trenutno stvarno implementirano** (as-is)
- sto je **trazeni cilj** (to-be): model "samo API kljuc"
- koji su glavni gapovi, rizici i preporuceni put migracije

Kljucna poslovna odluka:
Trenutni model "admin unaprijed provisionira uredaj" nije prihvatljiv za proizvod namijenjen siroj publici.

---

## 1) As-Is: Trenutno stanje (realno po kodu)

### 1.1 CoreS3 (devices)

Trenutni onboarding:
1. Admin radi provision uredaja (`POST /admin/devices`).
2. Backend izdaje `api_key` i `pairing_code`.
3. Korisnik claima uredaj (`POST /devices/claim`) preko `pairing_code`.
4. Ownership se postavlja nakon claim koraka.

Bitno:
- Uredaj se ne kreira sam pri prvom bootu.
- API key bez postojeceg DB zapisa nije dovoljan.

### 1.2 Camera

Trenutni onboarding:
1. Admin provisionira kameru (`POST /admin/cameras`).
2. Backend kreira zapis s `status=unclaimed`, vraca `apiKey + pairingCode`.
3. Korisnik claima kameru (`POST /cameras/claim`) s `pairingCode + mac`.
4. Backend tek tada upisuje `mac`, derivira `slug`, postavlja `ownerId`, `claimedAt`, `status=offline`.
5. Kamera moze na WS ingest tek nakon claima.

Bitno:
- Kamera se ne moze sama registrirati samo s API kljucem.
- API key je vezan uz prethodno kreirani DB zapis.

### 1.3 Zakljucak as-is

Sustav trenutno koristi "admin-first provisioning" model.
To je operativno i UX nepogodno za masovni consumer onboarding.

---

## 2) To-Be: Trazeni model "samo API kljuc"

### 2.1 Cilj

Zeljeno ponasanje:
1. Uredaj ima svoj jedinstveni API key (device credential).
2. Pri prvom bootu uredaj se sam autentificira API key-em.
3. Ako key valja, backend automatski kreira/aktivira device zapis.
4. Korisnik radi claim/link korak bez rucnog rada s API keyevima.

Korisnik ne upravlja listom API kljuceva.

### 2.2 Ocekivani UX rezultat

- Nema potrebe da admin rucno pre-kreira svaki uredaj.
- Nema potrebe da korisnik zna/sprema "10 kljuceva".
- Onboarding je device-first i proizvodno skalabilan.

---

## 3) Usporedba modela

| Tema | As-Is (danas) | To-Be (zeljeno) |
|------|---|---|
| Inicijalni upis uredaja | Admin endpoint | Uredaj first-boot self-registration |
| Uloga API kljuca | Credential vezan uz vec postojeci DB zapis | Primarni bootstrap identitet uredaja |
| Potreba za manualnim admin korakom | Da | Ne (ili minimalna factory automatizacija) |
| Korisnicki onboarding | Pairing nakon admin provisioning-a | Pairing nakon auto-registracije uredaja |
| Skalabilnost za siroku publiku | Slaba do srednja | Visoka |
| Operativni overhead | Visok | Nizi |

---

## 4) Klijucni gapovi za prelazak

1. Identitetski model
- Danas API key pretpostavlja da zapis vec postoji.
- Novi model trazi da API key moze bootstrapati zapis.

2. Sigurnosni model
- Treba definirati lifecycle device kljuca (izdavanje, rotacija, revoke, reset).
- Treba sprijeciti zloupotrebu ako kljuc procuri.

3. Data model i statusi
- Potrebni novi statusi i auditi za first-seen, activated, claimed, revoked.
- Treba definirati ponasanje kad isti key dode s drugim MAC-om.

4. Firmware/backend handshake
- Potreban je jasan first-boot handshake endpoint/protokol.
- Potrebna su pravila idempotencije i retry-ja.

5. Migracija postojecih uredaja
- Treba podrska za legacy flow tijekom prijelaza.
- Treba plan kako prevesti postojeci inventory na novi model.

---

## 5) Rizik i kompleksnost (procjena)

Ukupna procjena:
- Rizik: **srednje-visok do visok**
- Kompleksnost: **visoka**

Zasto:
- Ovo nije endpoint tweak, nego promjena temeljnog onboarding i trust modela.
- Ukljucuje backend, firmware, testove, dokumentaciju i migracijski plan.

---

## 6) Preporuceni migration pristup

### Faza M1: Design freeze i security odluke

Definirati:
- format i porijeklo device API key-a (per-device obavezno)
- pravila za MAC binding/rebinding
- revoke i rotation mehanizam

### Faza M2: Paralelni backend path

Dodati novi self-registration flow (feature flag), bez trenutnog rusenja legacy modela.

### Faza M3: Firmware rollout

Firmware prelazi na first-boot self-registration handshake.

### Faza M4: Postepeni cutover

Novi uredaji koriste novi flow; legacy i admin provisioning ostaje privremeno kompatibilan.

### Faza M5: Deprecation

Kad je stabilno, postupno gasenje admin-first provisioning flowa za consumer kanal.

---

## 7) Jasna odluka i implikacija

Ako potvrdujemo milestone "API key je dovoljan", onda to znaci:
- mijenjamo arhitekturu onboardinga
- mijenjamo epice/story-e prema self-registration modelu
- legacy admin provisioning ostaje samo kao prijelazni ili enterprise servisni mode

Ovo je konzistentno s ciljem proizvoda za siroku publiku.

---

## 8) Executive summary

- Trenutni model je admin-first provisioning i nije idealan za mass-market onboarding.
- Trazeni model je device-first self-registration temeljen na per-device API kljucu.
- Promjena je izvediva, ali je arhitekturna i treba controlled migration.
- Preporuka: potvrditi milestone i odmah otvoriti migration plan kao poseban epic.
