# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project context

Multi-tenant Android MDM sprendimas Lietuvos kalėjimų tarnybai (LKT — NIS2 esminis subjektas). Sukurtas per keturias autonomines fazes:

- **Fazė 1** (commit `46430f7`): pagrindinis multi-tenant skeleton — NestJS backend, Vue/React frontend, PostgreSQL schema-per-tenant, AMAPI mock/real, MFA, audit WORM, Caddy TLS
- **Fazė 2** (commit `a1aec2f`): SIEM (Sentinel + FortiSIEM dual forwarding), Entra ID OIDC SSO, KSRA matrica, LKT licencijų / tinklo dokumentai
- **Fazė 3** (commit `636b83c`): saugumo peržiūra (SAST/SCA/secrets/TLS), atestacijos paketas LT kalba, 32+ security regression testai
- **Fazė 4** (commit'ai `d123863`..`b146aaf`): funkcinis QA — 133 test cases, 17 defektų rasta, 16 ištaisyta (auth/me, password change, DELETE tenant, disable-mfa, GET tenant, platform stats, CSRF guard, refresh cookie, timing attack, body limit, healthz throttle, MFA pending, **BUG-017 UI schema mismatch**). Žr. `docs/testavimas/test-ataskaita.md` ir `docs/testavimas/defektai.md`

Visa user-facing dokumentacija ir UI yra **lietuvių kalba**. Identifikatoriai kode — angliški (`tenantSlug`, `auditLog`), bet enum reikšmės ir error message'ai — lietuviški.

## Commands

Visi build/test/operate veiksmai vyksta per `make` ir `docker compose`. Host'inis Node naudojamas tik retiems atvejams (npm audit, lokalus build verification).

```bash
make help                 # parodo visus targets
make init                 # pirmas paleidimas: secrets + build + migracijos + super-admin
make up / make down       # paleisti / sustabdyti visus servisus
make ps                   # servisų būsena (visi turi būti healthy)
make migrate              # paleisti TypeORM migracijas
make seed                 # demo tenant + vartotojai
make test                 # backend unit + e2e (per docker compose run --rm backend)
make security-review      # Fazės 3 pilna saugumo įrankių grandinė
make security-test        # tik security regression suite
make atestacija           # PDF iš docs/atestacija/*.md (reikia pandoc+xelatex)
make backup / make restore F=backup-YYYYmmdd-HHMMSS.sql.gpg
```

Vienkartiniai testai:

```bash
# Pilnas Fazės 4 funkcinis API regression run'as (115 TC, ~2 min)
bash tests/functional/api/run-tests.sh

# Single backend e2e spec (per host npm; reikalauja docker-compose.override.yml su postgres/redis port'ais)
cd backend && npm run test:e2e -- --testPathPattern=sso-oidc-mock

# Single security e2e — saugiau per container, kad neprireiktų host'inio portų eksponavimo:
docker compose run --rm backend npm run test:e2e -- --testPathPattern=security.crypto
```

Saugumo įrankiai (žr. `Makefile` `security-review:`):
- `npm audit` host'e (Docker container neturi rimraf/jest)
- Trivy / Semgrep / Gitleaks per Docker su `MSYS_NO_PATHCONV=1` Windows path'ams
- Postgres/Redis portai **NEeksponuoti** host'ui — e2e iš host'o reikalauja `docker-compose.override.yml` su `ports:`

## Architecture

### Tenant izoliacija (ADR-001)

`schema-per-tenant` modelis: kiekvienam tenant'ui sukuriama atskira PostgreSQL schema `tenant_<slug>`. Bendros lentelės (`platform_tenants`, `platform_users`, `platform_audit_log`, `sso_configs`, `sso_group_mappings`) lieka `public` schemoje.

Užklausos vykdomos per `TenantContextService.runWithSchema(schema, em => ...)`, kuris pakeičia `search_path` per AsyncLocalStorage context'ą. **Nedirek `dataSource.query()` su raw schema — visada per `runWithSchema()`** kad neprasiveržtų cross-tenant data.

Naujam tenant'ui — `TenantSchemaService.provisionTenantSchema()` sukuria schemą + visas lenteles (users, devices, policies, app_catalog, audit_log su WORM REVOKE, siem_configs, siem_forward_log).

### Modules (`backend/src/modules/`)

- `auth/` — login, JWT, refresh tokens, MFA (TOTP), password policy. `auth/oidc/` — Entra ID OIDC su PKCE, JIT provisioning, group→role mapping. SUPER_ADMIN visada **lokalus**, ne SSO (break-glass).
- `tenants/` — platform-level tenant CRUD; `tenant-schema.service.ts` provisioning'as
- `tenant-context/` — `runWithSchema()` AsyncLocalStorage context (kritinis multi-tenant izoliacijai)
- `users/` — tenant-scoped users (`platform_users_in_tenant`) ir platform SUPER_ADMINs (`platform_users`)
- `devices/` — Android device registracija, commands queue (BullMQ), enrollment tokens. AMAPI integracija per `amapi/` modulį (mock vs real per `AMAPI_MODE`)
- `policies/` — AMAPI policy JSON validacija per embedded schema
- `audit/` — INSERT-ONLY service. `audit.service.ts` po DB insert'o **fire-and-forget** kviečia `SiemService.enqueueForward()`
- `siem/` — SIEM forwarding orchestrator. `ISiemAdapter` interface, tris implementacijos (`SentinelAdapter` mock/real per `@azure/monitor-ingestion`, `FortiSiemAdapter` mock/real per RFC 5424 syslog TCP/TLS, `NoopSiemAdapter`). `AuditForwardProcessor` (BullMQ worker) per-tenant buffer'ina, flushina pagal `SENTINEL_BATCH_SIZE` arba `SENTINEL_FLUSH_INTERVAL_SEC`, siunčia į VISUS aktyvius adapter'ius lygiagrečiai per `Promise.allSettled()`. DLQ — `siem-forward-dlq` queue
- `encryption/` — AES-256-GCM (`v1:<iv>:<tag>:<ct>` formatas) jautriems laukams (`mfaSecret`, `clientSecretEncrypted`, `serviceAccountJson`)

### Audit / WORM (ADR-010)

`AuditService.log()` — VIENINTELIS audit įrašymo entry point'as. Po DB INSERT'o (`audit_log` tenant schemoje arba `platform_audit_log`) optionaliai kviečia `SiemService.enqueueForward()` per `@Optional()` injection (kad audit veiktų be SIEM modulio).

WORM apsauga TRIJUOSE sluoksniuose: (1) `AuditService` neturi `update()`/`delete()`; (2) DB `REVOKE UPDATE,DELETE ... FROM PUBLIC`; (3) **production'e** aplikacija turi paleisti kaip ne-SUPERUSER role'as `mdm_app` (žr. `docs/atestacija/diegimo-saugumo-checklist.md` §6).

### SSO bypass apsauga

`OidcService.handleCallback()` BLOKUOJA SSO login SUPER_ADMIN email'ams (`isPlatformAdminEmail()`). Tai **sąmoningas saugumo sluoksnis** — net jei atakuotojas valdo Entra ID tenant'ą, jis negali pasiekti SUPER_ADMIN. Break-glass — tik lokalus `POST /api/auth/login`.

`JitProvisioningService.provisionOrUpdate()` patikrina `config.allowedGroups` (FORBIDDEN jei vartotojas ne leistinose grupėse) ir naudoja `GroupMappingService.resolveRole()` (parenka STIPRIAUSIĄ rolę jei vartotojas keliose grupėse).

### Module wiring critical pieces

- `SiemModule` ir `OidcModule` privalo būti importuoti `AppModule` / `AuthModule`'e — Fazės 2 reboot'e tai buvo praleista, todėl jei rasi naujus modulius be route'ų — patikrink imports.
- `BullModule.forRoot` yra `DevicesModule`'e; `SiemModule` registruoja `audit-forward` ir `siem-forward-dlq` queues. AppModule imports order: DevicesModule prieš SiemModule.
- `EncryptionModule`, `AuditModule`, `TenantContextModule`, `SiemModule` yra `@Global()` — providers pasiekiami visur be papildomo importo

### Frontend architektūra

- **Stack:** React 18 + Vite + TanStack Query + react-router-dom + i18next (LT/EN) + Tailwind + shadcn-ui komponentų rinkinys.
- **Bundling:** Vite generuoja **vieną main `index-*.js`** + **vieną chunk per puslapį** (`TenantsPage-*.js`, `DevicesPage-*.js`, etc.) per `React.lazy()` route splitting. `api/*.ts` moduliai turi savo chunk'us (`tenants-*.js`, `devices-*.js`). Pakeitus vieną `api/X.ts` failą — pasikeičia tik to modulio chunk hash'as, main bundle dažnai lieka identiškas (todėl `index-XXX.js` failo pavadinimas gali nesikeisti po build'o — tai NĖRA bug'as).
- **State:** TanStack Query cache'as su 5 min stale time. `useQuery({queryKey:['tenants']})` pattern'as; mutations'os naudoja `queryClient.invalidateQueries`.
- **Auth:** Access tokenas in-memory (`useAuth` hook'as), refresh tokenas httpOnly cookie. `apiClient` (axios) interceptor'ius pridėjo Bearer header + automatinį refresh prie 401. `withCredentials: true` reikalauja CORS allow + same-origin (Caddy proxy).
- **API mapper layer (BUG-017 fix):** kiekvienas `frontend/src/api/*.ts` turi `fromApi()` funkciją, kuri konvertuoja backend entity laukus į UI types (žr. „API contract mapper pattern" Working in this repo skiltyje).

## Documentation map

- `PROMPT.md`, `FOLLOWUP.md`, `SECURITY-REVIEW.md`, `TESTING.md` — keturių fazių užduočių aprašymai (referenciniai, **nekeisti**)
- `DECISIONS.md` — 31 ADR'as. **Pridėk naują ADR po kiekvieno nemodifikalaus sprendimo.**
- `RUNBOOK.md` — operacinės procedūros (Fazės 1 pagrindas + 2/3 papildymai 11–13 skiltyse)
- `docs/atestacija/` — 5 LT dokumentai LKT priėmimui (Fazė 3)
- `docs/testavimas/` — Fazės 4 ataskaitos (`test-ataskaita.md`, `defektai.md` 17 bug'ų, `test-planas.md`, `atidetos-problemos.md`)
- `docs/saugumas-nksc.md` — KSRA atitikties matrica (placeholder'iai laukia LRV Nr. 716, žr. ADR-026)
- `security-review/findings.md` — 13 saugumo findings (Fazė 3)
- `reference/` — LKT TIS .docx politikos, cituojamos KSRA matricoje

## Working in this repo

- **PostgreSQL/Redis portai neeksponuoti host'ui** — backend container'is yra production-stripped (be `test/`, `src/`, `jest`). Lokalus e2e iš host'o reikalauja arba `docker-compose.override.yml` su portų eksponavimu, arba `make security-test` kuri runina viduje container'io.
- **Windows / Git Bash specifika:** `docker run -v /var/run/docker.sock:...` neveikia be `MSYS_NO_PATHCONV=1` + `//var/run/...` dvigubo slash'o. Žr. `Makefile` `security-review:` taisykles.
- **TypeScript strict mode** — TypeORM update'ų cast'inimas (`as any`) priimtinas mock režime; `@Optional()` injection naudojamas kai modulis gali nebūti pakrautas.
- **Lithuanian language consistency:** prieš pridedant naują terminą frontend'e ar dokumentacijoje — patikrink `docs/terminu-zodynas.md` (LT-EN-RU žodynas).
- **Komitai:** trumpa žinutė + `Co-Authored-By: Claude` trailer. Phase-level komitai naudoja `[Phase N] complete: ...` arba `Phase N complete: ...` formatą. Bug fix'ai: `fix: BUG-XXX <description>`.
- **Throttling / body limit (Fazė 4):** default `THROTTLE_LIMIT=100/60s`, `LOGIN_THROTTLE_LIMIT=10/60s` (per-IP); `HealthController` su `@SkipThrottle({default:true, login:true})`; Express body parser `1mb` limit'as → 413 per LT žinute. Pakeisk per `.env` jei testavimo metu reikia daugiau.
- **CSRF guard:** TIK `/auth/refresh` route'ui per `@UseGuards(CsrfGuard)` (cookie-based flow). Bearer Token API endpoint'ai CSRF nenaudoja — neregistruok globaliai.
- **Frontend rebuild po TS pakeitimų:** `frontend/` container'is yra Nginx serve'inantis production build'ą (`/usr/share/nginx/html/`). `docker compose restart frontend` **NEUŽTENKA** — reikia `docker compose build frontend && docker compose up -d frontend`. Po build'o patikrink chunk hash'us: `curl -sk https://localhost/ | grep -oE 'index-[A-Za-z0-9_-]+\.js'`.
- **API contract mapper pattern (BUG-017 pamoka):** Frontend `Tenant`, `Device`, `Policy`, `AuditEntry`, `TenantUser` tipai naudoja UI-friendly schemas (`status`, `firstName/lastName`, `compliance`); backend entitetai naudoja `isActive`, `fullName`, `enrollmentState`, `complianceState`, `kioskMode`, snake_case audit, `displayName`. **Visi `frontend/src/api/*.ts` turi `fromApi()` mapper funkciją** — jei pridedi naują endpoint'ą ar laukus, **būtinai laikykis to paties pattern'o**. Komponentai pavyzdžiui daro `tnt.status.toLowerCase()` — be mapper'io tai `undefined.toLowerCase()` → runtime crash visiems sąrašo render'iams.
- **API testai ≠ UI testai:** Fazės 4 metu 100% API pass rate'as paslėpė BUG-017 crash'us — UI puslapiai sulūžo pirmu vartotojo klik'u, nors backend grąžino HTTP 200. **Prieš deklaruojant darbą baigtu, atidaryk bent vieną tenant/devices/policies/audit puslapį per browser**: `https://localhost/platform/tenants` ir patikrink, ar lentelė render'inasi be `Cannot read properties of undefined`.

## Known wiring issues + debugging cheat sheet

Fazė 1 backend ir frontend buvo sukurti **paraleliai sub-agent'ais**, todėl jų API kontraktai daug kur neatitiko. Fazė 4 (commit'ai `955371c`, `e2de00f`, `54cc20a`, `ea25ded`, `a19648a`, `d123863`) ištaisė 15 iš 16 atrastų defektų. Jeigu vartotojas skundžiasi "mygtukas nieko nedaro" arba "404 ant endpoint'o" — pirmiausia patikrink, ar tai NĖRA jau žinomas (FIXED) paternas:

### A–C. Žinomi (jau ištaisyti) patternai

- **Caddy `/api/` prefix** (FIXED `a163bfa`): `caddy/Caddyfile` privalo turėti `handle /api/*` (NE `handle_path /api/*` — jis nuima prefix'ą prieš proxy, bet backend turi `setGlobalPrefix('api')`).
- **`passwordHash` / `mfaSecret` su `select: false`** (FIXED `a163bfa`): User entiteto šie laukai turi `@Column({ select: false })`. `Repository.findOne()` jų **negrąžina** — `password.verify(password, undefined)` visada false → silent 401. Naudok `createQueryBuilder().addSelect(['u.passwordHash','u.mfaSecret'])` (žr. `auth.service.ts::resolveSubject`).
- **Discriminated union response shape** (FIXED `0fd5f7b`): Frontend tipai (`frontend/src/types/*.ts`) naudoja `{status:'OK'|...}` su discriminated union. Backend privalo grąžinti `status` lauką, kitaip `if(res.status==='OK')` visada false → silent failure. Login + refresh ištaisyta; jei pridedi naują auth-related endpoint'ą — visada įdėk `status` lauką.
- **MFA pending activation** (FIXED `a19648a`): jei `mfaSecret && mfaPendingActivation`, login flow NETURI eskaluoti į MFA_REQUIRED — vartotojas dar nepatvirtino TOTP'o ir negali jo įvesti. Sąlyga: `mfaConfigured = mfaSecret && !mfaPendingActivation`.
- **Timing attack** (FIXED `54cc20a`): jei `!subject` (vartotojas neegzistuoja), auth.service vykdo fake bcrypt verify prieš metant 401 — kad response time būtų toks pat kaip realiam login'ui.
- **UI schema mismatch su `.toLowerCase()` crash'as** (FIXED `10da1a5`): Frontend komponentai (TenantList:92, DeviceList:145, DeviceDetail:49) daro `entity.status.toLowerCase()`, bet backend grąžino `isActive: boolean` / `enrollmentState`. Sprendimas — **mapper'is `fromApi()` `frontend/src/api/*.ts`** sluoksnyje, kuris konvertuoja entity laukus į UI types. Backend taip pat grąžina enriched `status/userCount/deviceCount` `GET /platform/tenants` sąrašui. Audit endpoint'as gali grąžinti arba `ApiAuditRow[]` (snake_case) arba `{data, total, page, pageSize}` — `api/audit.ts::listAudit` handle'ina abu.

### D. Frontend ↔ backend endpoint surface mismatch — IŠTAISYTA Fazėje 4

Visi šie endpoint'ai ištaisyti per Fazės 4 fix sesiją (commit'ai `955371c`, `e2de00f`):

| Endpoint | Buvęs statusas | Fazės 4 fix |
|---|---|---|
| `GET /auth/me` | ❌ neegzistavo | ✅ Pridėtas (BUG-001) |
| `POST /auth/password` | ❌ neegzistavo | ✅ Pridėtas su password history (BUG-002) |
| `GET /platform/stats` | ❌ neegzistavo | ✅ Pridėtas `PlatformStatsController` (BUG-006) |
| `GET /platform/tenants/:slug` | ❌ neegzistavo | ✅ Pridėtas `findOne` (BUG-005) |
| `PUT /platform/tenants/:slug` | trūko alias | ✅ PUT alias (BUG-013) |
| `DELETE /platform/tenants/:slug` | ❌ neegzistavo | ✅ Pridėtas su schema drop (BUG-003) |
| `PUT /tenants/:slug/policies/:id` | trūko alias | ✅ PUT alias (BUG-013) |
| `PUT /tenants/:slug/devices/:id` | ❌ neegzistavo | ✅ Pridėtas su `UpdateDeviceDto` (BUG-013) |
| `DELETE /tenants/:slug/devices/:id` | ❌ neegzistavo | ✅ Pridėtas (BUG-013) |
| `PUT /tenants/:slug/users/:id` | trūko alias | ✅ PUT alias (BUG-013) |
| `POST /tenants/:slug/users/:id/disable-mfa` | ❌ neegzistavo | ✅ Pridėtas (BUG-004) |
| `POST /tenants/:slug/enrollment/tokens` | atmeta `validDays` | DTO laukai yra `ttlMinutes`/`oneTime` — frontend siunčia teisingai (CLAUDE.md klaida) |
| `BulkEnrollmentTokenDto` | tik `csvContent`/`policyId` | (be `count`/`ttlMinutes`) |

**TenantGuard fix:** SUPER_ADMIN dabar pasiekia `/platform/*` route'us (BUG-E commit `e2de00f`).

**CSRF guard:** `@UseGuards(CsrfGuard)` aktyvi TIK prie `/auth/refresh` (cookie-based). Bearer Token API endpoint'ai NEREIKALAUJA CSRF (industry standard).

### E. SUPER_ADMIN izoliacijos guard'as per griežtas — IŠTAISYTA Fazėje 4

`TenantGuard` (`backend/src/common/guards/tenant.guard.ts`) dabar leidžia SUPER_ADMIN prieš `/platform/*` route'us be tenant scope'o, bet vis dar blokuoja prieš `/tenants/:slug/<content>` (ADR-012 izoliacija). Žr. commit `e2de00f`.

### F. Test runner'iai ir UI smoke

**Fazės 4 funkcinis API regression** (rekomenduojamas pirmoji vieta pradėti):
```bash
bash tests/functional/api/run-tests.sh    # 115 TC, ~2 min, statistika PASS/FAIL/BLOCKED/DEFERRED
```
Reziumė rezultatus į `docs/testavimas/test-results-raw.txt`.

**Smoke test (API)** (greitesnis, tik kritiniai endpoint'ai):
```bash
bash security-review/smoke-test.sh
```

**UI smoke (PRIVALOMAS prieš deklaruojant darbą baigtu)** — atidaryk per browser ir patikrink, kad lentelės render'inasi:
- `https://localhost/platform/tenants` — SUPER_ADMIN
- `https://localhost/t/lkt-iso-a/devices`
- `https://localhost/t/lkt-iso-a/policies`
- `https://localhost/t/lkt-iso-a/audit`
- `https://localhost/t/lkt-iso-a/users`

Jei matai `TypeError: Cannot read properties of undefined (reading 'toLowerCase')` ar pan. — schema mismatch (BUG-017 paternas, žr. C skirsnio paskutinį bullet).

Abu shell runner'iai reikalauja `make up` + login token'us. `run-tests.sh` automatiškai gauna token'us; `smoke-test.sh` skaito iš `/tmp/admin-token` ir `/tmp/tenant-token`.

### G. Demo credentials (po `make init`)

- SUPER_ADMIN: `superadmin@mdm.local` / `TestAdmin#2026!Demo`
- TENANT_ADMIN (Iso A): `admin-lkt-iso-a@iso.local` / `NewTestAdmin#2026!Pass` ⚠️ (pakeista per Fazės 4 TC-045 password change test'ą iš `TenantAdmin#2026!Demo`)
- TENANT_ADMIN (Iso B): `admin-lkt-iso-b@iso.local` / `TenantAdmin#2026!Demo`

⚠️ **MFA seed:** SUPER_ADMIN gali turėti `mfa_secret` su `mfa_pending_activation=true` (sesijos artefaktas). Po BUG-016 fix'o login flow leidžia tokį user'į praeiti į MFA setup ekraną. Jei nori pilnos MFA bypass dev environment'e — direct DB `UPDATE platform_users SET mfa_secret=NULL WHERE email='superadmin@mdm.local'` (užblokuojama auto mode classifier'iaus — daryk manualiai per psql exec).

Jei 401 "Negaliojantys kredencialai":
1. Pirma — patikrink ar slaptažodis nepasikeitė (TC-045 testai keičia A admin'o slaptažodį).
2. Jei 429 — login throttle 10/60s/IP (Fazė 4), palauk minutę.
3. Reset password per CLI:
   ```bash
   docker compose exec backend node -e "
     const bcrypt=require('bcrypt');
     bcrypt.hash('NewSecure#2026!Pass',12).then(h=>console.log(h))
   "
   # Tada DB UPDATE su gauto hash'o reikšme:
   docker compose exec postgres psql -U mdm -d mdm -c \
     "UPDATE tenant_lkt_iso_a.users SET password_hash='<hash>' WHERE email='admin-lkt-iso-a@iso.local';"
   ```
4. MFA reset: `POST /api/tenants/:slug/users/:id/disable-mfa` (admin token) arba CLI `backend/src/scripts/admin-reset-mfa.ts`.
