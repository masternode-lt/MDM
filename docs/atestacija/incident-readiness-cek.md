# Incident response pasirengimo checklistas

**Atestacijos numeris:** MDM-SEC-ATT-2026-001
**Dokumentas:** LKT Incident Readiness Checklist
**Data:** 2026-05-13
**Tikslinė auditorija:** LKT IT vadovybė, CISO, MASTERNODE service delivery

---

## 1. NIS2 incident response reikalavimai

Pagal NIS2 direktyvos (ES) 2022/2555 reikalavimus, perkeltus į LR
teisę, **esminiai subjektai** privalo:

- **24 val. — early warning** NKSC apie reikšmingą incidentą
- **72 val. — incident notification** su poveikio vertinimu
- **1 mėn. — final report** su sprendimu ir lessons learned

Tai LKT vidinė atsakomybė kaip NIS2 esminio subjekto. MDM sprendimas
teikia **techninius įrankius** šiai atsakomybei palaikyti, bet
**procedūrinis incident response yra LKT IT komandos darbas**.

---

## 2. Pasirengimo checklistas

### 2.1 Organizaciniai elementai

- [ ] **NKSC kontaktinis asmuo LKT'ėje paskirtas** ir užregistruotas
      NKSC sistemose
- [ ] **24/7 incident response budėjimo grafikas** parengtas (CISO +
      pavaduotojas + atsarginis)
- [ ] **Eskalavimo matrica** dokumentuota (kas, kam, per kiek laiko)
- [ ] **NKSC notifikacijos templates** paruošti (LT kalba):
  - [ ] 24 val. early warning template
  - [ ] 72 val. notification template
  - [ ] 1 mėn. final report template
- [ ] **Komunikacijos planas** parengtas:
  - [ ] Vidinis (LKT direkcija, IT komanda, susiję padaliniai)
  - [ ] Išorinis (NKSC, ADA, žiniasklaida, jei reikės)
- [ ] **Lessons learned šablonas** parengtas po-incident review'ams
- [ ] **Kasmetinis incident response pratybų grafikas** sudarytas
      (ne rečiau kaip 1x/metus tabletop exercise)

### 2.2 Techniniai elementai (MDM specifika)

- [ ] **Audit eksporto procedūra** patikrinta praktikoje (dry-run):
  - [ ] `make audit-export TENANT=<slug>` veikia
  - [ ] CSV + JSON manifestas su SHA-256 patikra
  - [ ] Eksportuotas failas atidaromas Excel'yje (UTF-8 BOM)
- [ ] **Backup restore procedūra** patikrinta praktikoje (dry-run):
  - [ ] `make restore F=backup-YYYYmmdd-HHMMSS.sql.gpg`
  - [ ] GPG raktas saugomas atskirai nuo backup'o (HW token ar
        offline seif'as)
  - [ ] Atstatytas duomenų bazės snapshot'as funkciškai veikia
- [ ] **Forensic data preservation procedūra** dokumentuota:
  - [ ] Stop containers (`make down`), bet nelies volumes
  - [ ] Postgres dump'as išsaugomas atskirai
  - [ ] Container logs eksportuojami (`docker logs mdm-backend > evidence-YYYY-MM-DD.log`)
  - [ ] Filesystem snapshot'as (LVM/ZFS) — jei prieinamas
- [ ] **SIEM forwarding būsena** stebima:
  - [ ] Microsoft Sentinel analytics rules aktyvuotos (12 rules iš
        `docs/sentinel-analytics-rules.yaml`)
  - [ ] DLQ stebėjimas — `siem-forward-dlq` eilė tuščia / mažoje apimtyje
  - [ ] FortiSIEM correlation rules (jei naudojamas) — aktyvuotos

### 2.3 Praktinės pratybos

- [ ] **Tabletop exercise 1x/metus** — scenarijai:
  - [ ] Phishing → SUPER_ADMIN credentials kompromituoti
  - [ ] Tenant izoliacijos defektas — duomenų leak'as
  - [ ] Ransomware ant MDM serverio
  - [ ] Backup'o korupcija
  - [ ] SIEM forwarding sutrikimas su 24 val. blind spot
- [ ] **Live drill 1x/2 metai** — visas backup restore + audit export
      ne dev'e
- [ ] **Pratybų ataskaita** įtraukiama į kasmetinę NIS2 ataskaitą NKSC

---

## 3. Incident'o klasifikacija (vidinė matrica)

LKT vidinis incident'ų klasifikavimas (rekomendacija):

| Lygis | Pavyzdžiai | Notifikacija NKSC | Eskalavimas |
|---|---|---|---|
| **P0 — Catastrophic** | Visas MDM neveikia, audit log'as sugadintas, masyvus duomenų leak'as | Iškart (24 val. early warning + 72 val. notification + 1 mėn. final) | CISO + IT vadovas + direktorius |
| **P1 — High** | Vienas tenant'as neveikia, kompromituotas admin'as | 24 val. (jei "reikšmingas" pagal NIS2 kriterijus) | CISO + IT vadovas |
| **P2 — Medium** | Performance degradacija, atskirų funkcijų sutrikimai | Nepranešama (jei nepatenka į NIS2 kriterijus), bet logginama | CISO |
| **P3 — Low** | Lokalūs vartotojo skundai, minor bug'ai | Nepranešama | Service desk |

NIS2 "reikšmingo incidento" kriterijai (LR kibernetinio saugumo
įstatymas):

- Paveikti **≥ 50 vartotojų** arba paslaugos prieinamumas sumažėjęs
  **≥ 4 val.**
- Pavojus gyvybei ar sveikatai (LKT specifika — laisvės atėmimo vietos)
- Reikšminga finansinė žala (≥ 100 000 EUR)
- Reputacijos ar visuomenės pasitikėjimo praradimas

---

## 4. Incident response playbook (high-level)

### 4.1 Detection (T+0 iki T+1 val.)

1. Aliarmas iš Sentinel/FortiSIEM analytics rules arba vartotojo skundas
2. CISO/IT budėtojas patvirtina incident'ą (ne false positive)
3. Pradedamas **incident log'as** (laikas, simptomai, paveikti
   sistemos komponentai)

### 4.2 Containment (T+1 iki T+4 val.)

1. **Identify scope:** kurie tenant'ai, kokie vartotojai, kokie duomenys
2. **Isolate:** jei reikia — `make down` (visas MDM offline) arba
   konkretaus tenant'o `is_active=FALSE`
3. **Preserve evidence** prieš bet kokius taisymus (žr. 2.2)

### 4.3 Eradication & Recovery (T+4 iki T+24 val.)

1. **Root cause analysis** — `git log`, audit log peržiūra, SIEM query
2. **Fix įgyvendinimas** (jei techninis defektas) arba **forensic team
   įsitraukimas** (jei kompromitacija)
3. **Backup restore** jei reikalingas (paskutinis švarus snapshot'as)
4. **Re-verify** integralumą prieš grįžimą į production

### 4.4 Post-incident (T+24 val. iki T+1 mėn.)

1. **24 val. early warning** NKSC su žinoma informacija
2. **72 val. notification** su tikslesniu poveikio įvertimu
3. **Communications** vidiniai/išoriniai pagal komunikacijos planą
4. **1 mėn. final report** su priežastiniu paaiškinimu, sprendimu,
   prevencijos priemonėmis
5. **Lessons learned** retrospektyva su komandomis, atnaujinami
   playbook'ai

---

## 5. Kontaktiniai duomenys (template — pildo LKT)

| Vaidmuo | Vardas, pavardė | Tel. | El. paštas |
|---|---|---|---|
| LKT CISO | ________________ | ________________ | ________________ |
| LKT IT vadovas | ________________ | ________________ | ________________ |
| LKT pavaduojantis | ________________ | ________________ | ________________ |
| MASTERNODE service delivery | ________________ | ________________ | ________________ |
| MASTERNODE 24/7 oncall (jei kontraktinis) | ________________ | ________________ | ________________ |
| NKSC oficialus kanalas | (info iš NKSC svetainės) | (info iš NKSC svetainės) | nksc.lt incident form |

---

## 6. Susiję dokumentai

- `docs/incidentu-procedura.md` — detali incident handling procedūra
- `docs/saugumas-nksc.md` — KSRA atitikties matrica
- `docs/sentinel-kql-queries.md` — SOC analitikų pre-defined queries
- `docs/atestacija/diegimo-saugumo-checklist.md` — diegimo dienos
  checklist (susijęs su pasirengimo punktais)

---

**Pasirašymas:**

Šį incident readiness checklist'ą peržiūrėjo ir patvirtino LKT IT
vadovybė. Visi punktai privalo būti įgyvendinti **prieš MDM
sprendimo paleidimą production'e**.

| Vaidmuo | Vardas, pavardė | Parašas | Data |
|---|---|---|---|
| LKT IT vadovas | ________________ | ________________ | ________________ |
| LKT CISO | ________________ | ________________ | ________________ |
