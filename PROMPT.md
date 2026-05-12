# Užduotis: Multi-tenant Android MDM sprendimas (NIS2 subjektui)

## Kontekstas

Sukurk pilnai veikiantį, Docker konteineryje diegiamą **Mobile Device Management (MDM)** sprendimą Android įrenginiams. Sprendimas bus diegiamas **Lietuvos kalėjimų tarnybai (LKT)** — tai NIS2 esminis subjektas (essential entity), kuriam taikomas Lietuvos **Kibernetinio saugumo reikalavimų aprašas (KSRA)**, patvirtintas LRV nutarimu Nr. 716. LKT NĖRA ypatingos svarbos informacinės infrastruktūros (YSI) subjektas — todėl YSI lygio papildomi reikalavimai (fizinis dviejų asmenų principas, vidinė sertifikuota CA ir pan.) netaikomi, bet bazinis KSRA atitikimas privalomas.

Dirbk **autonomiškai**: programuok, paleisk, testuok, taisyk klaidas, kartok kol veikia end-to-end. Klausimų neklausk — priimk sprendimus pats ir dokumentuok juos `DECISIONS.md` faile. Naudok paralelinį darbą per `Task` sub-agentus kur prasminga (žr. skiltį "Paralelinis darbas").

---

## 1. Technologijų rinkinys (nekeisk be būtinybės)

- **Backend:** Node.js 20 LTS + NestJS (TypeScript), TypeORM, class-validator, pino logger
- **Frontend:** React 18 + Vite + TypeScript, TailwindCSS, shadcn/ui, react-query, react-router, react-i18next (LT default, EN antrinė)
- **Duomenų bazė:** PostgreSQL 16, schema-per-tenant izoliacija
- **Cache / job queue:** Redis 7 + BullMQ
- **Android valdymo sluoksnis:** Google **Android Management API (AMAPI)**. NEKURK nuosavo DPC — naudok Google "Android Device Policy" agentą iš Play Store. Tai standartas su native kiosk, app whitelisting, QR enrollment palaikymu.
- **Autentifikacija:** JWT (access 15 min + refresh 7 d.), TOTP MFA (privaloma admin rolėms), bcrypt cost 12
- **Reverse proxy / TLS:** Caddy 2 (automatinis Let's Encrypt produkcijai + self-signed development režimui)
- **Orkestracija:** Docker Compose (vienas `docker-compose.yml`)
- **Migracijos:** TypeORM migrations
- **Testai:** Jest (backend unit + e2e), Playwright (frontend smoke)
- **API dokumentacija:** Swagger / OpenAPI per `/api/docs`
- **SBOM:** CycloneDX (`@cyclonedx/cyclonedx-npm`)

---

## 2. Funkciniai reikalavimai

### 2.1 Multi-tenancy

- `Tenant` entitetas su unikaliu `slug` ir **atskira PostgreSQL schema** kiekvienam tenantui
- Kiekvienas tenant izoliuotai turi: vartotojus, įrenginius, politikas, programų katalogą, audito žurnalą
- Rolės: `SUPER_ADMIN` (platform-level), `TENANT_ADMIN`, `TENANT_OPERATOR`, `TENANT_VIEWER`
- `SUPER_ADMIN` mato tik tenant metaduomenis (pavadinimas, sukūrimo data, statistika), NE tenant turinį
- Privalomas **integration testas tenant izoliacijai** — vartotojas iš tenant A neturi gauti tenant B duomenų jokiu endpoint'u (test case turi būti `tenant-isolation.e2e-spec.ts`)

### 2.2 Vartotojai ir saugumas

- RBAC ant kiekvieno API endpoint per `@Roles()` decorator
- MFA (TOTP, Google Authenticator suderinama) — privaloma `SUPER_ADMIN` ir `TENANT_ADMIN`
- Slaptažodžių politika: min 14 simbolių, kompleksiškumas (didžiosios, mažosios, skaitmenys, specialūs), history paskutiniai 5, rotacija 90 d.
- Account lockout: 5 nesėkmingi bandymai → 15 min užrakinimas
- Sesijų idle timeout: 15 min
- Rate limiting (`@nestjs/throttler`) login (5/min) ir API endpoint'ams (100/min default)

### 2.3 Įrenginių valdymas (per AMAPI)

- **Fully Managed Device** (Device Owner) režimas
- **Kiosk režimas:** vienintelė leidžiama programa — naršyklė (Chrome arba pasirinktinė per politiką); visa kita užblokuota; status bar paslėpta; navigation paslėpta; lock task mode
- **Programų katalogas:** admin renkasi iš managed Google Play; vartotojas negali diegti nieko kito; force install, force update palaikymas
- **Politikos elementai:**
  - Blokuoti: USB debugging, factory reset (vartotojui), kamera, mikrofonas, Bluetooth, location keitimas, screen capture, install unknown sources, safe boot, vartotojo pridėjimas
  - Device unlock: PIN min 6 skaitmenų, biometric leidžiamas pasirenkamai
  - Network: leistini Wi-Fi SSID per politiką, VPN konfigūracija
- **OS atnaujinimai:** `AUTOMATIC` / `POSTPONE` / `WINDOWED` (admin pasirenka, default `WINDOWED` 02:00–05:00)
- **Komandos:** `LOCK`, `REBOOT`, `RESET_PASSWORD`, `WIPE` (factory), `RELINQUISH_OWNERSHIP`, `CLEAR_APP_DATA`, `START_LOST_MODE`, `STOP_LOST_MODE`
- **Įrenginio būsena:** paskutinis sinchronizavimas, baterija, atmintis, OS versija, security patch level, compliance būsena, hardware info (model, IMEI, serial)

### 2.4 Onboardingas

- **QR kodas** iš web konsolės: AMAPI enrollment token → QR (PNG ir spausdinamas A4 PDF su instrukcija)
- **Zero-touch enrollment** palaikymas (jei tenant turi Google Zero-touch konsolę su prisirinkusiu rezelleriu)
- **Bulk tokens:** CSV upload su IMEI/serial sąrašu, batch token generavimas
- Enrollment token TTL (default 1 val.) ir one-time / multi-use vėliavos
- `afw#setup` provisioning instrukcija dokumentacijoje

### 2.5 Audito žurnalas

- Atskira `audit_log` lentelė kiekviename tenant schema
- Laukai: `id, timestamp, tenant_id, actor_user_id, actor_email, action, resource_type, resource_id, before_json, after_json, ip, user_agent, success, error_message`
- Fiksuoti: login (sėkmingi + nesėkmingi), logout, MFA setup/disable, tenant CRUD, user CRUD, policy CRUD, device CRUD, device commands, app catalog changes, settings changes, audit export
- **WORM principas:** per UI/API negalima `UPDATE` ar `DELETE` audit įrašų (PostgreSQL lygmenyje `REVOKE UPDATE, DELETE ON audit_log FROM app_user`)
- Eksportas: CSV ir JSON, su SHA-256 manifest failu (chain-of-custody)
- Retention konfigūruojama (default 550 d. ≈ 18 mėn.)
- Atskira kategorija `SECURITY_EVENT` saugumo įvykiams (failed login, lockout, MFA disabled, role change, privilege escalation)

---

## 3. NKSC / KSRA reikalavimai

Sprendimas bus diegiamas NIS2 esminiam subjektui (LKT) pagal KSRA, todėl įgyvendink:

### 3.1 Techniniai reikalavimai

- **TLS:** HTTPS only, HSTS (`max-age=31536000; includeSubDomains; preload`), TLS 1.2 minimumas (1.3 default), strong ciphers tik (AES-GCM, ChaCha20-Poly1305)
- **Saugumo antraštės:** CSP (strict, no inline scripts kur įmanoma), X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy
- **Šifravimas ramybės būsenoje:** jautrūs DB laukai (AMAPI service account JSON, MFA secrets, refresh tokens, SMTP passwords) — AES-256-GCM su KEK iš env (`ENCRYPTION_KEY`, 32 baitai base64)
- **Secrets:** jokių hardcoded; viskas per `.env`; pateik `.env.example` su placeholder reikšmėmis
- **Backup:** automatinis `pg_dump` kasdien per cron container, šifruotas GPG, retention 30 d. (konfigūruojama); `scripts/backup.sh` ir `scripts/restore.sh`
- **CSRF apsauga:** state-changing endpoint'ams (POST/PUT/DELETE) per double-submit cookie pattern
- **Input validation:** visi DTO per class-validator, `ValidationPipe` su `whitelist: true, forbidNonWhitelisted: true, transform: true`
- **SQL injection:** tik parametrizuotos TypeORM užklausos, jokio raw SQL su konkatenacija
- **Cookies:** `secure: true, httpOnly: true, sameSite: 'strict'`
- **Health endpoints:** `/healthz` (liveness — tik proceso), `/readyz` (readiness — DB + Redis ping)
- **Sesijų valdymas:** refresh token revoke endpoint, visų vartotojo aktyvių sesijų peržiūra ir nutraukimas adminui

### 3.2 KSRA atitikties matrica — `docs/saugumas-nksc.md`

Sukurk pilną atitikties matricą lentelės formatu su stulpeliais: **KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas**.

Konkretius KSRA punktų numerius palik placeholder formatu `[KSRA p. X.X.X — tikslinti pagal galiojančią redakciją]` — jų neišgalvok, juos vėliau užpildys atitikties auditorius. Sritis pildyk pagal šį planą:

**Valdymas ir politika**
- Saugumo politikos dokumentavimas → `docs/saugumas-nksc.md`, `docs/architektura.md`
- Atsakomybių paskirstymas → RBAC rolių aprašas
- Rizikų valdymas → rizikų registro šablonas `docs/rizikos-registras-sablonas.md`

**Priėjimo valdymas**
- Unikalūs identifikatoriai → vartotojų lentelė su unique email + UUID
- Stiprus autentifikavimas → JWT + privaloma TOTP MFA admin rolėms
- Slaptažodžių politika → 14 simb., bcrypt cost 12, history, rotacija
- Account lockout → 5 bandymai → 15 min
- Sesijų valdymas → 15 min idle, secure cookies, revoke endpoint
- Privilegijuotų paskyrų atskyrimas → SUPER_ADMIN izoliuotas nuo tenant turinio
- Privilege escalation auditas → rolės pakeitimas → audit_log

**Kriptografija**
- Duomenų perdavimo šifravimas → TLS 1.2+, HSTS preload
- Duomenų ramybės būsenoje → AES-256-GCM jautriems laukams; LUKS disko lygmenyje rekomendacija dokumentacijoje
- Raktų valdymas → `ENCRYPTION_KEY` rotacijos procedūra `docs/raktu-rotacija.md`
- Sertifikatų valdymas → Caddy ACME auto-renewal, sertifikato galiojimo monitoring

**Tinklo saugumas**
- Segmentavimas → Docker network izoliacija, expose tik Caddy (80/443)
- Firewall rekomendacijos → `docs/diegimas.md` "Tinklo konfigūracija" skiltis
- Rate limiting → throttler + Caddy
- Saugumo antraštės → CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy

**Auditas ir stebėsena**
- Įvykių registravimas → `audit_log` lentelė kiekviename tenant schema
- WORM principas → REVOKE UPDATE/DELETE ant audit_log
- Retention min 18 mėn → `AUDIT_RETENTION_DAYS=550` default
- Stebėsenos integracija → struktūrizuoti JSON logai į stdout (pino), suderinami su **Microsoft Sentinel** (LKT turi licencijas), SecureVisio, Graylog
- Saugumo įvykiai → kategorija `SECURITY_EVENT`
- Eksportas → CSV/JSON su SHA-256 manifest

**Pažeidžiamumų valdymas**
- Saugumo atnaujinimai → `docs/atnaujinimu-procedura.md`, Renovate konfigūracija (`renovate.json`)
- Konteinerio image scan → Trivy CI step, ataskaita `docs/security-scan-report.md`
- `npm audit` švarus HIGH/CRITICAL

**Veiklos tęstinumas (BCP/DR)**
- Backup → automatinis `pg_dump` kasdien, GPG šifruotas, retention 30 d.
- Restore → `scripts/restore.sh` su validacija, RTO ≤ 4 val., RPO ≤ 24 val. (default, konfigūruojama)
- DR planas → `docs/dr-planas.md` su žingsniais
- Backup testavimas → kas mėnesį, rezultatas `docs/backup-testing-log.md`

**Incidentų valdymas**
- Aptikimas → security event audit + monitoring rekomendacijos
- Registravimas → `docs/incidentu-procedura.md`
- Pranešimas NKSC → procedūra su 24 val. early warning (NIS2), 72 val. incident notification terminais; nuoroda į https://www.nksc.lt incident reporting
- Forensinė informacija → audit logų eksportas su chain-of-custody (SHA-256 hash, timestamp, eksportuotojas)

**Įrenginių valdymas (MDM specifika)**
- Galinių taškų apsauga → kiosk režimas, OS auto-update policy, security patch level monitoring
- Konfigūracijos valdymas → politikos versionavimas, change audit
- Atstatymas po praradimo → remote wipe, lost mode
- Programų whitelist → managed Google Play app catalog per tenant
- Compliance → automatinis non-compliant detection + notification

**Tiekimo grandinė**
- Trečiųjų šalių priklausomybės → SBOM (CycloneDX), `docs/sbom.json`
- Vendor risk → AMAPI naudojimo paaiškinimas; alternatyva (Headwind MDM) dokumentuota jei reikės sovereign sprendimo

**Asmens duomenys (GDPR / ADTAĮ)**
- Duomenų minimalizavimas → įrenginio duomenys: tik OS, model, IMEI/serial, compliance; ne asmeniniai
- Subjekto teisės → vartotojo duomenų eksportas (GDPR Art. 20) ir trinimo (Art. 17) endpoint
- Saugojimo terminai → audit 18 mėn., vartotojo duomenys kol aktyvūs + 12 mėn. po deaktyvavimo

### 3.3 Įrodymų katalogas

Sukurk `docs/irodymai/` su pavyzdiniais artefaktais auditui:
- `audit-log-sample.json`
- `policy-sample-kiosk.json` — AMAPI Policy pavyzdys
- `backup-log-sample.txt`
- `tls-config-test.txt` — `testssl.sh` ataskaitos pavyzdys (gali būti placeholder)
- `rbac-matrix.md` — pilna RBAC matrica (rolė × resource × veiksmas)

### 3.4 Out-of-scope pažymėjimas

Jeigu kažkurio KSRA reikalavimo techniškai neapima sprendimas (pvz., fizinis saugumas) — pažymėk `OUT_OF_SCOPE` ir paaiškink, kuriame lygmenyje turi būti adresuojamas.

---

## 4. AMAPI dvigubas režimas

Kadangi development metu Google Cloud credentials nėra prieinami:

- `AMAPI_MODE=mock` — `MockAmapiService` klasė pilnai imituoja AMAPI atsakymus (enrollment tokens, device states, command results, policy validation) per **tuos pačius interface'us** kaip `RealAmapiService`. Visi UI flow'ai, įskaitant QR generavimą ir komandų eilę, turi pilnai veikti mock režime.
- `AMAPI_MODE=production` — realios iškvietos per `googleapis` npm paketą.

Dokumentacijoje `docs/diegimas.md` aprašyk perėjimą į production: Google Cloud project, AMAPI enablinimas, service account, managed Google Play account binding (`enterprises.create`), Zero-touch (opcionalu).

---

## 5. Diegimo reikalavimai

- Vienas `docker-compose.yml` paleidžia: `postgres`, `redis`, `backend`, `frontend`, `caddy`, `backup` (cron container)
- Makefile su komandomis: `init`, `up`, `down`, `logs`, `migrate`, `seed`, `backup`, `restore`, `test`, `audit-export`
- `make init` (pirma kartą): sugeneruoja secrets į `.env` (jei dar nėra), paleidžia migracijas, sukuria pirmą `SUPER_ADMIN` (slaptažodį spausdina į stdout vieną kartą)
- Visi servisai: `restart: unless-stopped` + healthcheck
- Caddyfile su dviem profiliais (per `CADDY_PROFILE` env): `local` (self-signed) ir `production` (ACME su `ACME_EMAIL` ir `DOMAIN`)
- Sisteminiai reikalavimai dokumentuoti: min 4 vCPU, 8 GB RAM, 50 GB disko

### `.env.example`

```
# Database
DATABASE_URL=postgresql://mdm:CHANGE_ME@postgres:5432/mdm
POSTGRES_USER=mdm
POSTGRES_PASSWORD=CHANGE_ME
POSTGRES_DB=mdm

# Redis
REDIS_URL=redis://redis:6379

# JWT and encryption
JWT_ACCESS_SECRET=CHANGE_ME_32_BYTES_BASE64
JWT_REFRESH_SECRET=CHANGE_ME_32_BYTES_BASE64
ENCRYPTION_KEY=CHANGE_ME_32_BYTES_BASE64

# AMAPI
AMAPI_MODE=mock
AMAPI_PROJECT_ID=
AMAPI_SERVICE_ACCOUNT_JSON_PATH=/run/secrets/amapi-sa.json

# Public access
PUBLIC_URL=https://mdm.example.lt
DOMAIN=mdm.example.lt
CADDY_PROFILE=local
ACME_EMAIL=admin@example.lt

# SMTP for notifications
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=mdm@example.lt

# Operations
LOG_LEVEL=info
AUDIT_RETENTION_DAYS=550
BACKUP_RETENTION_DAYS=30
BACKUP_GPG_RECIPIENT=
```

---

## 6. Dokumentacija — `docs/`, lietuvių kalba (Markdown)

1. `docs/README.md` — sprendimo apžvalga, architektūros Mermaid diagrama, naudojami portai
2. `docs/diegimas.md` — žingsnis po žingsnio (prerequisites, Docker, Google Cloud AMAPI setup, TLS, pirmas paleidimas, tinklo konfigūracija)
3. `docs/administravimo-vadovas.md` — **detali web portalo administravimo instrukcija** — kiekvienas ekranas, kiekvienas veiksmas, scenarijai: sukurti tenant, pridėti vartotoją, įjungti MFA, sukurti politiką (kiosk, leidžiamos programos, atnaujinimai), generuoti QR onboardingui, masinis onboardingas, įdiegti programą, užrakinti įrenginį, atlikti factory wipe, peržiūrėti auditą, eksportuoti žurnalą. Pažymėk screenshot vietas `![PLACEHOLDER: aprašymas]`.
4. `docs/onboardingas.md` — QR scenarijus, Zero-touch scenarijus, bulk CSV scenarijus, `afw#setup` instrukcija galutiniam vartotojui
5. `docs/saugumas-nksc.md` — KSRA atitikties matrica (žr. 3.2), DR/backup procedūros, incident response žingsniai, NIS2 reporting procedūra
6. `docs/api.md` — REST API apžvalga + nuoroda į `/api/docs` Swagger
7. `docs/trikciu-salinimas.md` — dažnos problemos ir sprendimai
8. `docs/architektura.md` — komponentai, duomenų modelis (ER), sekos diagramos (Mermaid)
9. `docs/dr-planas.md` — disaster recovery planas
10. `docs/incidentu-procedura.md` — incidentų valdymo procedūra su NKSC pranešimo terminais
11. `docs/atnaujinimu-procedura.md` — sprendimo atnaujinimo procedūra
12. `docs/raktu-rotacija.md` — `ENCRYPTION_KEY` ir JWT secrets rotacijos procedūra
13. `docs/rizikos-registras-sablonas.md` — rizikų registro šablonas
14. `RUNBOOK.md` — operacinės komandos (paleisti, sustabdyti, backup, restore, perkrauti, peržiūrėti logus, eksportuoti auditą)
15. `DECISIONS.md` — visi tavo priimti architektūriniai sprendimai be konsultacijos (ADR formatas)

---

## 7. Paralelinis darbas su sub-agentais

Naudok `Task` įrankį paralelizuoti šias darbų grupes (kiekviena — atskiras sub-agent su aiškiu output):

- **Sub-agent A — Backend core:** NestJS skeleton, auth (JWT + MFA), tenants, users, RBAC, audit modulis
- **Sub-agent B — Frontend:** React skeleton, login + MFA, dashboard, tenant management, user management UI
- **Sub-agent C — AMAPI service:** mock ir real implementacijos su tais pačiais interface'ais, policy builder, command queue
- **Sub-agent D — Dokumentacija:** visi `docs/` failai lietuvių kalba (vykdoma paskutinė, po to kai code stabilus)

Pagrindinis agentas (tu) koordinuoji, darai integration tarp komponentų, paleidi testus, taisai. Sub-agentai grąžina rezultatus į pagrindinę šaką per failų sistemą. Po kiekvieno sub-agento grįžimo — paleisk `npm run lint && npm run test`.

---

## 8. Darbo eiga

1. Sukurk repo struktūrą (`backend/`, `frontend/`, `caddy/`, `docs/`, `scripts/`), `git init`
2. Paleisk **Sub-agent A** ir **Sub-agent C** paraleliai (backend core + AMAPI)
3. Po backend core užbaigimo — paleisk **Sub-agent B** (frontend)
4. Suintegruok backend + frontend, sukurk Docker Compose
5. Migracijos + seed (demo tenant "LKT-test", demo admin)
6. Paleisk `make init && make up`
7. Laukti healthcheckų žalio statuso
8. **End-to-end testai** (visi privalo praeiti):
   - `curl -k https://localhost/healthz` → 200
   - `curl -k https://localhost/readyz` → 200
   - Login flow: pirmas SUPER_ADMIN įsilogina, sukuria MFA, verifikuoja
   - SUPER_ADMIN sukuria tenant "LKT-test"
   - SUPER_ADMIN sukuria TENANT_ADMIN tenant'e
   - TENANT_ADMIN įsilogina, sukuria MFA
   - TENANT_ADMIN sukuria kiosk politiką (allowed app: Chrome)
   - TENANT_ADMIN sugeneruoja QR enrollment token (mock mode), gauna PNG
   - Imituotas įrenginys "registruojasi" per mock AMAPI, atsiranda sąraše
   - Komanda LOCK išsiunčiama, audit įrašas atsiranda
   - **Tenant izoliacijos testas:** sukurk antrą tenant "LKT-test-2", patikrink kad pirmojo tenant'o vartotojas NEGALI matyti antrojo duomenų jokiu endpoint'u
   - Audit eksportas į CSV veikia, SHA-256 manifest sugeneruojamas
9. Jei kažkas neveikia — `docker compose logs <service>`, taisyk, kartok kol viskas žalia
10. Paleisk paskutinį **Sub-agent D** dokumentacijai
11. Paleisk `npm audit` — jokių HIGH/CRITICAL; jei yra — taisyk arba dokumentuok `DECISIONS.md` su justification
12. Paleisk Trivy scan ant pagrindinių Docker images: `trivy image mdm-backend:latest`; ataskaitą įdėk į `docs/security-scan-report.md`
13. Sugeneruok SBOM: `npx @cyclonedx/cyclonedx-npm --output-file docs/sbom.json`
14. Pabaigoje atspausdink į galutinę žinutę:
    - Galutinę katalogo struktūrą (`tree -L 3 -I node_modules`)
    - `docker compose ps` išvestį
    - End-to-end testų rezultatus (visus PASS)
    - `DECISIONS.md` turinį
    - Sąrašą, kokie KSRA reikalavimai liko `OUT_OF_SCOPE` ir kodėl

---

## 9. Sėkmės kriterijai (visi privalomi)

- [ ] `make init && make up` paleidžia viską be klaidų
- [ ] HTTPS pasiekiamas, sertifikatas validus (self-signed dev režime arba ACME)
- [ ] Web UI lietuviškas (su LT/EN perjungimu, default LT)
- [ ] Multi-tenant izoliacijos integration testas praeina
- [ ] MFA veikia su Google Authenticator (TOTP RFC 6238)
- [ ] QR enrollment token generuojasi (mock mode), atsisiunčiamas kaip PNG ir PDF
- [ ] Kiosk politika generuoja **validų AMAPI Policy JSON** pagal Google schema (validacija per `policy-schema-validator`)
- [ ] Audit log fiksuoja login (sėkmingi + nesėkmingi), tenant/user/policy CRUD, device commands
- [ ] Audit log WORM apsauga veikia (bandymas UPDATE/DELETE per DB user grąžina permission denied)
- [ ] Audit eksportas su SHA-256 manifest veikia
- [ ] Jokių hardcoded secrets (patikrina `git grep` su žodynu)
- [ ] `npm audit` švarus (no HIGH/CRITICAL) arba dokumentuota išimtis
- [ ] Trivy scan švarus HIGH/CRITICAL ant base images
- [ ] Healthchecks praeina visiems servisams
- [ ] Visa dokumentacija (15 failų pagal 6 skiltį) sukurta lietuvių kalba
- [ ] `RUNBOOK.md`, `DECISIONS.md`, `docs/saugumas-nksc.md` užpildyti
- [ ] SBOM (`docs/sbom.json`) sugeneruotas
- [ ] Backup ir restore skriptai pademonstruoti veikiant (`make backup && make restore` ant testinės DB)

---

Pradėk dabar. Nesustosk kol visi sėkmės kriterijai įvykdyti. Jeigu kažkokia priklausomybė pasirodė neveikianti — pasirink alternatyvą iš to paties tech stack'o ir užfiksuok `DECISIONS.md`. Klausimų neklausk.
