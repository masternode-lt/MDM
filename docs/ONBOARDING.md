# Naujo darbuotojo onboarding'as

**Tikslinė auditorija:** naujas MASTERNODE inžinierius, LKT IT komandos narys, ar bet kuris kūrėjas, kuris prisijungia prie MDM projekto. Šis dokumentas turėtų padėti pereiti nuo "neprisilieta kodo" iki "pirmas commit" per ~1 darbo dieną.

---

## 1. Projekto kontekstas (5 min skaitymas)

**Kas tai per sprendimas:** Multi-tenant Android MDM (Mobile Device Management) Lietuvos kalėjimų tarnybai. LKT yra NIS2 esminis subjektas — todėl saugumas, audit log nepakeičiamumas (WORM), ir KSRA atitiktis yra projekto branduolys.

**Kodėl ne Microsoft Intune:** LKT turi M365 Business Premium licencijas (kurios apima Intune), bet sprendimas buvo užsakytas dėl: (a) multi-tenant izoliacijos reikalavimo (Intune tai turi tik per skirtingus Azure tenant'us), (b) on-prem audit log retention'o (NIS2 reikalavimas), (c) sovereign hosting LKT serveriuose. Pilnas paaiškinimas — `docs/lkt-licenciju-kontekstas.md`.

**Projekto kūrimo istorija:** trys autonomiškos sesijos (žr. `git log`):
- **Fazė 1** `46430f7` — pagrindinis skeleton (backend, frontend, infra)
- **Fazė 2** `a1aec2f` — SIEM + SSO + KSRA detalizavimas + LKT specifika
- **Fazė 3** `636b83c` — saugumo peržiūra + atestacijos paketas

Užduotys aprašytos `PROMPT.md`, `FOLLOWUP.md`, `SECURITY-REVIEW.md` (referenciniai, **nemodifikuojami**).

---

## 2. Pirma diena — environment setup

### 2.1 Prielaidos

- Windows 10/11 ar Linux/macOS development mašina
- Docker Desktop ≥ 24 (Windows) arba Docker Engine ≥ 24 + Compose v2.20+
- Git, VS Code (rekomenduojama) arba kitas editor su TypeScript palaikymu
- Node.js 20 LTS ir npm 11+ — *retam* lokaliam build'o verifikavimui
- 8 GB RAM laisvai (postgres, redis, backend, frontend, caddy, backup = 6 konteineriai)

### 2.2 Klonavimas ir pirmas paleidimas

```bash
git clone <repo> /opt/mdm  # arba C:\Code\MDM Windows'e
cd /opt/mdm

# 1) Sugeneruok .env su atsitiktiniais secrets (JWT, encryption key, DB password)
make env

# 2) Pirmas init — build + migracijos + super-admin bootstrap
make init

# 3) Paleisk visą stacką
make up

# 4) Verifikuok kad viskas veikia
make ps                            # visi servisai turi būti (healthy)
curl -k https://localhost/healthz  # 200 OK
```

**Pirmasis SUPER_ADMIN slaptažodis** vieną kartą spausdinamas `backend` container'io logą paleidimo metu:

```bash
docker compose logs backend | grep -i 'SUPER_ADMIN bootstrap'
```

Pažymėk jį (kitą kartą nematysi) ir nedelsiant prisijungęs pakeisk per UI.

### 2.3 Pirmasis veidas su UI

- Naršyklėje atidaryk `https://localhost` (priimsi self-signed cert pirmą kartą — tai dev tik)
- Login su `superadmin@mdm.local` + slaptažodis iš log'o
- Įjunk MFA (TOTP) per Profilis → Saugumas
- Sukurk pirmą test tenant'ą per Platform → Tenants

---

## 3. Pirma diena — code orientavimasis

Skaityk šia tvarka:

1. **`CLAUDE.md`** (5 min) — architektūros TL;DR
2. **`DECISIONS.md`** ADR-001 iki ADR-005 (15 min) — esminiai sprendimai (multi-tenant izoliacija, AMAPI mock, JWT strategy, AES-GCM, schema-per-tenant)
3. **`backend/src/app.module.ts`** (5 min) — modulių registracija
4. **`backend/src/modules/tenant-context/tenant-context.service.ts`** (15 min) — kritinis multi-tenant context'as
5. **`backend/src/modules/audit/audit.service.ts`** (10 min) — INSERT-ONLY pattern + SIEM forward
6. **`backend/src/modules/auth/auth.service.ts`** (20 min) — login, MFA, account lockout, refresh tokens
7. **`docker-compose.yml`** + **`caddy/Caddyfile`** (10 min) — tinklo architektūra

Iš viso ~1.5 val. — po to turėtum gebėti suprasti, kokia užduotis kur eitų.

---

## 4. Architektūros žemėlapis

```
                    ┌──────────────┐
        Browser ──→ │   Caddy 2    │ ──── TLS 1.2+ tik, auto-renew (Let's Encrypt prod)
                    │ (Reverse PX) │
                    └──────┬───────┘
                           │
              ┌────────────┴────────────┐
              │                         │
       ┌──────▼──────┐         ┌────────▼────────┐
       │  Frontend   │         │     Backend     │
       │  (Vite +    │         │ (NestJS 10)     │
       │   Vue/React)│         │                 │
       └─────────────┘         │  Modules:       │
                               │   auth/oidc     │
                               │   tenants       │
                               │   users         │
                               │   devices       │
                               │   policies      │
                               │   audit (WORM)  │
                               │   siem (dual)   │
                               │   amapi (mock)  │
                               │   encryption    │
                               └─┬──────┬────────┘
                                 │      │
                       ┌─────────▼─┐  ┌─▼────────┐
                       │ Postgres  │  │  Redis   │
                       │ schema-   │  │ (BullMQ) │
                       │ per-tenant│  │          │
                       └─────────┬─┘  └──────────┘
                                 │
                       ┌─────────▼─┐
                       │  Backup   │ ──── GPG asymmetric encrypted dump
                       │ (postgres)│       to /var/backups/
                       └───────────┘

  External:
    AMAPI (Google) ←──── outbound HTTPS (production), MockAmapiService (dev)
    Sentinel       ←──── Logs Ingestion API (per-tenant Service Principal)
    FortiSIEM      ←──── RFC 5424 syslog TCP/TLS (atsarginis)
    Entra ID OIDC  ←──── PKCE + JIT user provisioning
```

**Kas tenant izoliacijoje yra kritiška:** kiekviena užklausa per `TenantContextService.runWithSchema(schema, em => ...)` pakeičia PostgreSQL `search_path` per AsyncLocalStorage context'ą. **Niekada nedaryk `dataSource.query()` su raw schema vardais** — visada per `runWithSchema()`, kitaip užklausa nuteka iš tenant'o.

---

## 5. Pirma savaitė — uždaviniai

### Diena 1: Setup + skaitymas
- Aukščiau aprašyta

### Diena 2: Pirmas test'as
```bash
# Paleisk visus testus
make test

# Paleisk vieną e2e
cd backend && npm run test:e2e -- --testPathPattern=tenant-isolation

# Modifikuok testą — pakeisk vieną assert'ą — paleisk vėl
# Tikslas: suprasti kaip Test.createTestingModule veikia
```

### Diena 3: Pirmas feature mokomasis
Pridėk naują audit action enum'ą (`backend/src/modules/audit/enums/audit-action.enum.ts`) ir įsitikink, kad jis pasiekia Sentinel mock log'ą:

1. Pridėk `MY_TEST_ACTION = 'MY_TEST_ACTION'`
2. Kviesk `auditService.log({ action: MY_TEST_ACTION, ... })` iš bet kurio endpoint'o
3. `make up` + paleisk endpoint'ą
4. `docker logs mdm-backend | grep MOCK_SENTINEL` — turi matytis JSON su `Action: "MY_TEST_ACTION"`

### Diena 4: Saugumo įrankiai
```bash
make security-review     # Trivy + Semgrep + Gitleaks + npm audit
less security-review/findings.md  # peržiūrėk Fazės 3 findings
```

Bandyk patobulinti vieną finding'ą (pvz., LOW severity), commit'ink.

### Diena 5: KSRA matrica
Atidaryk `docs/saugumas-nksc.md`. 99 placeholder'iai `[KSRA p. X.X.X — tikslinti]` laukia LRV Nr. 716 teksto. Jei turi prieigą prie KSRA dokumento — pradėk pildyti (žr. ADR-026 dėl politikos).

---

## 6. Dažni keblumai (FAQ)

**Q: `make up` startuoja, bet backend container'is restart loop'e.**
A: 99% atvejų — `.env` trūksta privalomo kintamojo. `docker compose logs backend | grep error` parodys ką. Patikrink `backend/src/config/env.validation.ts` schema.

**Q: E2E testas mete `connection refused` ant postgres.**
A: Postgres / Redis portai **neeksponuoti** host'ui (security). E2E iš host'o reikalauja `docker-compose.override.yml` su `ports: ["5432:5432"]`. Arba paleisk testą viduje container'io per `docker compose run --rm backend npm run test:e2e`.

**Q: Trivy/Semgrep `docker run` fail'ina su path translation klaida.**
A: Windows Git Bash quirk'as. Naudok `MSYS_NO_PATHCONV=1` env'ą + `//var/run/docker.sock` (dvigubas slash'as). Žr. `Makefile` `security-review:` taisyklę.

**Q: Login UI mete "Account locked" net nors nepamiršau slaptažodžio.**
A: Brute-force apsauga aktyvi: 5 nesėkmingi → 15 min lockout. Atrakink:
```bash
docker compose exec backend node dist/scripts/admin-unlock-user.js <email>
```

**Q: Sentinel mock log'us matau, bet realus Sentinel negauna duomenų.**
A: `.env` `SENTINEL_MODE=production` reikalauja **realių** Service Principal credentials + DCE URL + DCR ID. Patikrink `docs/sentinel-setup.md` Azure pusės setup'ą. Test connection per UI: `/admin/siem` → "Testuoti ryšį".

**Q: Migracija nepritaikyta naujam tenant'ui.**
A: Migracijos veikia ant **esamų** tenant'ų. Naujam tenant'ui visas schemas sukuria `TenantSchemaService.provisionTenantSchema()` runtime'e per tenant CRUD endpoint'ą. Patikrink, kad pridėjai lentelę abiejose vietose — migracijoje (esamiems) IR `tenant-schema.service.ts` (naujiems).

**Q: Visus secrets accidentally commit'inau!**
A: STOP. **Nedaryk** force push'o. (1) Rotuok visus secrets per `make env` perregeneravimą; (2) jei push'inta — pranešk MASTERNODE security; (3) `git filter-repo --invert-paths --path .env` istorijai išvalyti; (4) NKSC notifikacija jei production secrets.

---

## 7. Komunikacijos kanalai

- **Code review:** GitHub PR'ai, kiekvienas su ne mažiau kaip vienu approve
- **Daily standup:** MASTERNODE Slack `#mdm-lkt-dev` 9:30 ryto (15 min)
- **Incident channel:** Slack `#mdm-lkt-incidents` — naudojamas tik P0/P1
- **LKT IT komunikacija:** per CISO arba IT vadovą, **niekada tiesiai** su LKT IT operatorium be projekto vadovo žinios
- **Saugumo klausimai:** Slack `#security-internal` MASTERNODE viduje

---

## 8. Privalomi mokymai prieš production prieigą

1. **NIS2 ir KSRA pagrindai** (LKT IT mokymai arba NKSC online kursai)
2. **Šio repo `RUNBOOK.md` 1–13 skiltys** — perskaitymas ir praktinis kartojimas
3. **`docs/atestacija/incident-readiness-cek.md`** — incident response procedūros
4. **GPG raktų valdymas** — kaip generuoti, saugoti privatų raktą, atstatyti backup'ą
5. **Postgres operacijos:** `psql` pagrindai, schema'os navigacija, audit query'iai

Prieš production prieigą — pasirašyk **konfidencialumo (NDA) sutartį** su MASTERNODE ir LKT.

---

## 9. Nuorodos

| Dokumentas | Paskirtis |
|---|---|
| `CLAUDE.md` | AI agent'ų navigacija (taip pat naudinga žmogui) |
| `DECISIONS.md` | 31 ADR'as — visi architektūriniai sprendimai su pasekmėmis |
| `RUNBOOK.md` | Operacinės procedūros (deployment, backup, audit export, SIEM, SSO) |
| `docs/architektura.md` | Komponentų išdėstymas (Fazė 1) |
| `docs/saugumas-nksc.md` | KSRA atitikties matrica |
| `docs/atestacija/*` | Atestacijos paketas LKT priėmimui (Fazė 3) |
| `docs/sentinel-setup.md` | Microsoft Sentinel Azure setup |
| `docs/sso-setup.md` | Entra ID OIDC SSO konfigūravimas |
| `docs/terminu-zodynas.md` | LT-EN-RU terminų žodynas |
| `docs/raktu-rotacija.md` | Secrets rotation procedūra |
| `security-review/findings.md` | Fazės 3 saugumo findings |
| `PROMPT.md`, `FOLLOWUP.md`, `SECURITY-REVIEW.md` | Trijų fazių užduočių aprašymai |
| `reference/` | LKT TIS organizacinės politikos (14 .docx + .xlsx) |

---

**Sveiki prisijungę prie MDM komandos.** Jeigu kažkas neaišku po pirmos savaitės — kontaktuok projekto vadovą Slack'e. Geriausias laikas klausti — kuo greičiau; pažėluotas mokymas yra pažėluotas progresas.
