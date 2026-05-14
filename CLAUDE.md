# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project context

Multi-tenant Android MDM sprendimas Lietuvos kalėjimų tarnybai (LKT — NIS2 esminis subjektas). Sukurtas per tris autonomines fazes:

- **Fazė 1** (commit `46430f7`): pagrindinis multi-tenant skeleton — NestJS backend, Vue/React frontend, PostgreSQL schema-per-tenant, AMAPI mock/real, MFA, audit WORM, Caddy TLS
- **Fazė 2** (commit `a1aec2f`): SIEM (Sentinel + FortiSIEM dual forwarding), Entra ID OIDC SSO, KSRA matrica, LKT licencijų / tinklo dokumentai
- **Fazė 3** (commit `636b83c`): saugumo peržiūra (SAST/SCA/secrets/TLS), atestacijos paketas LT kalba, 32+ security regression testai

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
# Single e2e spec (per host npm; reikalauja backend deps + docker postgres/redis)
cd backend && npm run test:e2e -- --testPathPattern=sso-oidc-mock

# Single security test
cd backend && npm run test:e2e -- --testPathPattern=security.crypto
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

## Documentation map

- `PROMPT.md`, `FOLLOWUP.md`, `SECURITY-REVIEW.md` — trijų fazių užduočių aprašymai (referenciniai, nekeisti)
- `DECISIONS.md` — 31 ADR'as (architektūriniai sprendimai su pasekmėmis); **pridėk naują ADR po kiekvieno nemodifikalaus sprendimo**
- `RUNBOOK.md` — operacinės procedūros (Fazė 1 pagrindas + Fazės 2/3 papildymai 11–13 skiltyse)
- `docs/saugumas-nksc.md` — KSRA atitikties matrica (99 placeholder'iai laukia LRV Nr. 716 teksto — žr. ADR-026)
- `docs/atestacija/` — 5 dokumentai LT kalba LKT priėmimui (Fazė 3)
- `security-review/findings.md` — 13 detaliai dokumentuotų findings
- `reference/` — LKT TIS organizacinės politikos (14 .docx + .xlsx), cituojamos KSRA matricoje

## Working in this repo

- **PostgreSQL/Redis portai neeksponuoti host'ui** — backend container'is yra production-stripped (be `test/`, `src/`, `jest`). Lokalus e2e iš host'o reikalauja arba `docker-compose.override.yml` su portų eksponavimu, arba `make security-test` kuri runina viduje container'io.
- **Windows / Git Bash specifika:** `docker run -v /var/run/docker.sock:...` neveikia be `MSYS_NO_PATHCONV=1` + `//var/run/...` dvigubo slash'o. Žr. `Makefile` `security-review:` taisykles.
- **TypeScript strict mode** — TypeORM update'ų cast'inimas (`as any`) priimtinas mock režime; `@Optional()` injection naudojamas kai modulis gali nebūti pakrautas.
- **Lithuanian language consistency:** prieš pridedant naują terminą frontend'e ar dokumentacijoje — patikrink `docs/terminu-zodynas.md` (LT-EN-RU žodynas).
- **Komitai:** trumpa žinutė + `Co-Authored-By: Claude` trailer. Phase-level komitai naudoja `[Phase N] complete: ...` formatą.

## Known wiring issues + debugging cheat sheet

Fazė 1 backend ir frontend buvo sukurti **paraleliai sub-agent'ais**, todėl jų API kontraktai daug kur **neatitinka**. Pirmasis realus UI bandymas (2026-05-14 sesijoje) atskleidė kelias kritinas spragas. Jeigu vartotojas skundžiasi "mygtukas nieko nedaro" arba "404 ant endpoint'o" — pirmiausia patikrink šiuos paterns'us:

### A. Caddy strip'ina `/api/` prefix (FIXED commit `8a4e...`)

`caddy/Caddyfile` privalo turėti `handle /api/*` (NE `handle_path /api/*`). `handle_path` nuima prefix prieš proxy, bet backend turi `setGlobalPrefix('api')` — todėl gauna `/auth/login` vietoj `/api/auth/login` ir grąžina 404.

### B. `passwordHash` / `mfaSecret` su `select: false` (FIXED)

User entiteto `passwordHash` ir `mfaSecret` laukai turi `@Column({ select: false })`. `Repository.findOne({where:{email}})` jų **negrąžina** — `password.verify(password, undefined)` visada false → silent 401.

**Fix patternas:** naudok `createQueryBuilder` su `.addSelect(['u.passwordHash', 'u.mfaSecret'])` (žr. `auth.service.ts::resolveSubject`).

### C. Discriminated union response shape mismatch (PARTIALLY FIXED)

Frontend tipai (`frontend/src/types/*.ts`) dažnai naudoja **discriminated unions su `status` lauku**:

```ts
type LoginResponse =
  | { status: 'OK'; accessToken: string; user: AuthUser }
  | { status: 'MFA_REQUIRED'; challengeId: string }
  | { status: 'MFA_SETUP_REQUIRED'; challengeId: string };
```

Backend dažnai grąžina **be `status` lauko** → frontend'as `if (res.status === 'OK')` visada false, **silent failure**. Login pataisyta; tikriausiai panašios klaidos egzistuoja `mfaSetup`, `mfaVerify`, ir kituose auth flow'uose.

### D. Frontend ↔ backend endpoint surface mismatch

`security-review/smoke-test.sh` paleidimas (2026-05-14) atskleidė šiuos trūkstamus arba neatitinkančius endpoint'us:

| Frontend laukia | Backend yra | Veiksmas |
|---|---|---|
| `GET /auth/me` | ❌ neegzistuoja | Pridėti AuthController endpoint |
| `POST /auth/password` | ❌ neegzistuoja | Pridėti password change endpoint |
| `GET /platform/stats` | ❌ neegzistuoja (yra `/platform/tenants/:slug/stats`) | Pridėti aggregate platform stats |
| `GET /platform/tenants/:slug` | ❌ neegzistuoja (yra PATCH) | Pridėti GET endpoint |
| `PUT /platform/tenants/:slug` | yra PATCH | Pridėti PUT alias arba pakeisti frontend |
| `DELETE /platform/tenants/:slug` | ❌ neegzistuoja | Pridėti delete endpoint |
| `PUT /tenants/:slug/policies/:id` | yra PATCH | PUT alias |
| `PUT /tenants/:slug/devices/:id` | ❌ neegzistuoja | Pridėti device update endpoint |
| `DELETE /tenants/:slug/devices/:id` | ❌ neegzistuoja | Pridėti device delete endpoint |
| `PUT /tenants/:slug/users/:id` | yra PATCH | PUT alias |
| `POST /tenants/:slug/users/:id/disable-mfa` | ❌ neegzistuoja | Pridėti disable-mfa endpoint |
| `POST /tenants/:slug/enrollment/tokens` | yra, bet DTO atmeta `validDays` | Patikrinti EnrollmentTokenDto laukus |

### E. SUPER_ADMIN izoliacijos guard'as per griežtas

`TenantGuard` arba `RolesGuard` blokuoja SUPER_ADMIN nuo VISŲ `/platform/tenants/:slug/...` veiksmų (mutations + stats). Tai per griežta — SUPER_ADMIN turi mažiausiai matyti tenant'o metaduomenis (count'us, schemos versiją) net jei ne audit log'ą. Žr. ADR-012 (SUPER_ADMIN izoliacija) ir patikrink ar guard tinkamai atskiria "metadata" vs "tenant content".

### F. Smoke test toolas

`bash security-review/smoke-test.sh` — paleidžia visus frontend'o tikėtinus endpoint'us su gyvai įgytais token'ais ir paskelbia PASS/FAIL. Naudok prieš kiekvieną major commit'ą, kad anksti pamatytum contract regression'us.

Pre-reqs: paleisti `make up`, gauti token'us:
```bash
ADMIN=$(curl -sk -X POST https://localhost/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@mdm.local","password":"...password..."}' \
  | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).accessToken))")
echo "$ADMIN" > /tmp/admin-token
# (analogiškai /tmp/tenant-token)
bash security-review/smoke-test.sh
```

### G. Demo credentials (po `make init` su slaptažodžių reset'u)

Šios sesijos metu reset'inta — žr. git log'e `fix(auth)` commit'ą:
- SUPER_ADMIN: `superadmin@mdm.local` / `TestAdmin#2026!Demo`
- TENANT_ADMIN (Iso A): `admin-lkt-iso-a@iso.local` / `TenantAdmin#2026!Demo`
- TENANT_ADMIN (Iso B): `admin-lkt-iso-b@iso.local` / `TenantAdmin#2026!Demo`

Jei pasimato 401 "Negaliojantys kredencialai" — reset'ink per bcrypt + direct DB UPDATE (žr. paskutinį `fix(auth)` commit'ą — yra one-liner viduje docker compose exec).
