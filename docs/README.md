# MDM sprendimas — dokumentacijos pradžia

**Versija:** 1.0.0
**Data:** 2026-05-11
**Užsakovas:** Lietuvos kalėjimų tarnyba (LKT)
**Tiekėjas:** MASTERNODE
**Sprendimo tipas:** Multi-tenant Android Mobile Device Management (MDM)
**Atitiktis:** NIS2 esminiams subjektams pagal Kibernetinio saugumo reikalavimų aprašą (KSRA, LRV nutarimas Nr. 716)

---

## Apie sprendimą

Šis sprendimas — Lietuvos kalėjimų tarnybai skirta **Mobile Device Management
(MDM)** platforma, valdanti Android įrenginius per Google Android Management
API (AMAPI). Sprendimas yra **multi-tenant** — viename diegime gali veikti
keli izoliuoti klientai (organizaciniai vienetai); kiekvieno tenant'o
duomenys atskirti PostgreSQL schemos lygmenyje (žr.
[architektura.md](./architektura.md) ir ADR-001 `DECISIONS.md` faile).

Pagrindinės funkcijos:

- Android įrenginių inventorius ir realaus laiko būsenos stebėsena
- Konfigūracijos politikos (kiosk režimas, leidžiamos programos, OS
  atnaujinimų langas, slaptažodžio politika, draudžiamos funkcijos)
- Onboardingas: QR kodas, Zero-touch, masinis CSV, `afw#setup`
- Komandos įrenginiams: `LOCK`, `REBOOT`, `RESET_PASSWORD`, `WIPE`,
  `START_LOST_MODE`, `CLEAR_APP_DATA`, `RELINQUISH_OWNERSHIP`
- Programų katalogas iš managed Google Play su force-install / force-update
- WORM principu apsaugotas audito žurnalas su SHA-256 chain-of-custody
- Šifruoti automatiniai atsarginių kopijų ciklai (GPG, 30 d. retencija)
- Web administravimo portalas lietuvių kalba (anglų kalba — antrinė)

---

## Architektūros apžvalga

```mermaid
flowchart LR
  subgraph "Išorinis tinklas"
    Admin[Administratorius / naršyklė]
    Device[Android įrenginys]
    Google[(Google AMAPI / managed Play)]
  end

  subgraph "LKT infrastruktūra (DMZ + LAN)"
    Caddy[Caddy 2<br/>:80 → :443<br/>TLS 1.2/1.3]
    subgraph "backend-net (Docker bridge)"
      FE[Frontend SPA<br/>React + Vite]
      BE[Backend API<br/>NestJS / Node 20]
      PG[(PostgreSQL 16<br/>schema-per-tenant)]
      RD[(Redis 7<br/>BullMQ)]
      BK[Backup cron<br/>pg_dump + GPG]
    end
  end

  Admin -->|HTTPS 443| Caddy
  Caddy -->|HTTP 80 vidinis| FE
  Caddy -->|HTTP 3000 vidinis| BE
  BE --> PG
  BE --> RD
  BE -->|HTTPS outbound| Google
  Device -->|enrollment / sync| Google
  BK --> PG
```

---

## Naudojami portai

| Portas | Protokolas | Pusė       | Servisas             | Skirtas                                  |
|--------|------------|------------|----------------------|------------------------------------------|
| 80     | TCP        | Išorinis   | Caddy                | HTTP → HTTPS redirect, ACME HTTP-01      |
| 443    | TCP        | Išorinis   | Caddy                | HTTPS administravimo portalas + REST API |
| 3000   | TCP        | Vidinis    | Backend (NestJS)     | API, `/healthz`, `/readyz`               |
| 80     | TCP        | Vidinis    | Frontend (nginx)     | Statinis SPA failas iš Caddy             |
| 5432   | TCP        | Vidinis    | PostgreSQL           | DB ryšys iš backend                      |
| 6379   | TCP        | Vidinis    | Redis                | Cache ir BullMQ eilė                     |
| 443    | TCP        | Outbound   | googleapis.com       | AMAPI API kvietimai (kai production)     |

Visi vidiniai portai prieinami **tik** per `backend-net` Docker bridge
tinklą. Iš išorės publikuojami **tik** 80 ir 443. Žr.
[diegimas.md](./diegimas.md) tinklo segmentavimo skiltyje.

---

## Greitas pradžiai (3 komandos)

```bash
git clone <repo-url> mdm && cd mdm
make init      # sugeneruoja .env su atsitiktiniais secrets, paleidžia migracijas, sukuria pirmą SUPER_ADMIN
make up        # paleidžia visus servisus (postgres, redis, backend, frontend, caddy, backup)
```

Po `make init` pirmasis SUPER_ADMIN slaptažodis bus atspausdintas į stdout
**vieną kartą** — jį būtina iškart išsaugoti slaptažodžių saugykloje
(LKT TIS Prieigų valdymo tvarka — žr. `reference/14.Prieigu_valdymo_tvarka.docx`).

Po `make up` portalas pasiekiamas adresu `https://localhost` (local
profilis, self-signed sertifikatas) arba `https://<DOMAIN>` (production
profilis su ACME Let's Encrypt).

---

## Dokumentacijos struktūra

| Failas                                                            | Tikslinė auditorija          |
|-------------------------------------------------------------------|------------------------------|
| [diegimas.md](./diegimas.md)                                      | Diegimo inžinierius          |
| [administravimo-vadovas.md](./administravimo-vadovas.md)          | LKT IT administratorius      |
| [onboardingas.md](./onboardingas.md)                              | Onboarding'o vykdytojas      |
| [saugumas-nksc.md](./saugumas-nksc.md)                            | NKSC auditorius, CISO        |
| [api.md](./api.md)                                                | Integracijos kūrėjas         |
| [trikciu-salinimas.md](./trikciu-salinimas.md)                    | L1/L2 palaikymas             |
| [architektura.md](./architektura.md)                              | Architektas, auditorius      |
| [dr-planas.md](./dr-planas.md)                                    | BCP/DR koordinatorius        |
| [incidentu-procedura.md](./incidentu-procedura.md)                | Saugumo budėtojas            |
| [atnaujinimu-procedura.md](./atnaujinimu-procedura.md)            | Palaikymo komanda            |
| [raktu-rotacija.md](./raktu-rotacija.md)                          | Saugumo administratorius     |
| [rizikos-registras-sablonas.md](./rizikos-registras-sablonas.md)  | CISO, rizikų valdytojas      |
| [security-scan-report.md](./security-scan-report.md)              | Saugumo auditorius           |
| [sbom.json](./sbom.json)                                          | Tiekimo grandinės auditas    |
| [irodymai/](./irodymai/)                                          | NKSC auditorius              |

Operacinės komandos — `../RUNBOOK.md`.
Architektūriniai sprendimai — `../DECISIONS.md` (ADR-001 iki ADR-021).

---

## Sąsaja su LKT TIS dokumentais

LKT vidinės **TIS (Techninių ir organizacinių saugumo priemonių)** politikos
yra organizacinis sluoksnis, o šis MDM sprendimas — techninis sluoksnis.
Sąsajos su konkrečiais LKT dokumentais aprašytos
[saugumas-nksc.md](./saugumas-nksc.md) matricoje. Pavyzdžiai:

- Slaptažodžių politika (techninis įgyvendinimas) ↔ `reference/14.Prieigu_valdymo_tvarka.docx`
- Atsarginės kopijos (techninis šifravimas + retencija) ↔ `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`
- Žurnalinių įrašų valdymas (audit log) ↔ `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`
- Kriptografija ↔ `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`
- Incidentų procedūra ↔ `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx`

---

## Kontaktai

| Vaidmuo                   | Atsakomybė                                | Kontaktas (placeholder)     |
|---------------------------|-------------------------------------------|-----------------------------|
| LKT CISO                  | Saugumo politikos savininkas              | ciso@kaldep.lt              |
| LKT IT vadovas            | Operacinis savininkas                     | it@kaldep.lt                |
| MASTERNODE diegimo lyderis| Diegimas, atnaujinimai, L3 palaikymas     | mdm@masternode.lt           |
| NKSC                      | Incidentų pranešimai (NIS2)               | https://www.nksc.lt         |
| ADTAĮ inspekcija          | Asmens duomenų incidentai (GDPR)          | https://vdai.lrv.lt         |
