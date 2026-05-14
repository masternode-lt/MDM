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
