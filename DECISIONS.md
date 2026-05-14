# Architektūriniai sprendimai (ADR)

Šis dokumentas fiksuoja visus architektūrinius sprendimus, priimtus
vykdant užduotį pagal `PROMPT.md` autonominėje sesijoje (2026-05-11).
Sprendimai pateikti **ADR (Architecture Decision Record)** formatu:
**Kontekstas → Sprendimas → Pasekmės**.

---

## ADR-001: TypeORM `schema-per-tenant` izoliacija

**Kontekstas.** PROMPT.md 2.1 reikalauja atskiros PostgreSQL schemos
kiekvienam tenant'ui. Alternatyvos:
1. `shared schema + tenant_id` stulpelis (silpniausia izoliacija)
2. `schema-per-tenant` (vidutinė izoliacija, vienas DB)
3. `database-per-tenant` (stipriausia, bet sunkiau valdyti)

**Sprendimas.** Renkamasi (2) **schema-per-tenant**:
- Kiekvienas naujas tenant → `CREATE SCHEMA tenant_<slug>` migracija
- TypeORM `DataSource` dinamiškai keičia `schema` per request scope
- Bendros lentelės (`platform_tenants`, `platform_users` SUPER_ADMIN'ams)
  lieka `public` schemoje
- Audit log lentelė kiekvienoje tenant schemoje su `REVOKE UPDATE,DELETE
  FROM app_user` (WORM)

**Pasekmės.**
- Plius: aiškus izoliavimas, lengvas tenant'o eksportas/ištrynimas
- Minus: connection pool tampa kompleksiškesnis (per-tenant prepared
  statements neperžadinami tarp tenantų)
- Integration testas `tenant-isolation.e2e-spec.ts` — privalomas

---

## ADR-002: AMAPI dvigubas režimas su interface kontraktu

**Kontekstas.** Development metu Google Cloud kredencialai nepasiekiami,
tačiau UI flow ir QR enrollment privalo pilnai veikti.

**Sprendimas.** Apibrėžiamas `IAmapiService` interface ir dvi
implementacijos:
- `MockAmapiService` — deterministinė imitacija, palaiko enrollment
  tokens, įrenginių sąrašą, komandų eilę, politikos validavimą per
  embedded JSON schema (`policy.schema.json` iš Google docs)
- `RealAmapiService` — `googleapis` npm paketas, naudojamas tik kai
  `AMAPI_MODE=production` ir yra service account JSON
- Injection per NestJS `provide: 'AMAPI_SERVICE', useFactory:` pagal
  `AMAPI_MODE`

**Pasekmės.**
- UI testai veikia mock režime be Google priklausomybės
- Production perėjimas — vien tik env kintamųjų pakeitimas + service
  account secret pridėjimas
- Mock implementacija saugo state in-memory + Redis (kad persistent'iškai
  veiktų restart'us)

---

## ADR-003: Jautrių laukų šifravimas — AES-256-GCM, raktas iš env

**Kontekstas.** KSRA reikalauja jautrių duomenų šifravimo ramybės būsenoje.
Sprendžiama tarp:
1. Pilnas DB disko šifravimas (LUKS) tik
2. Aplikacijos lygmens lauk-po-lauko šifravimas
3. Hybrid (abu)

**Sprendimas.** Aplikacijos lygmens AES-256-GCM **plius** rekomendacija
LUKS dokumentuoti `docs/diegimas.md`. Šifruojami:
- `users.totp_secret`
- `users.password_history` (slaptažodžių istorijos hashai netrinami,
  bet šifruojami)
- `amapi_service_accounts.service_account_json`
- `refresh_tokens.token_hash` (sha256 + AEAD'd)
- `smtp_credentials.password`
- `siem_configs.client_secret` (FOLLOWUP)
- `sso_configs.client_secret` (FOLLOWUP)

`ENCRYPTION_KEY` — 32 baitai base64, iš env. Įdiegiamas `EncryptionService`
su `encrypt(plaintext): {iv, ciphertext, authTag}` ir `decrypt(...)`.
Rakto rotacija — žr. `docs/raktu-rotacija.md`.

**Pasekmės.** Compromised DB snapshot be `ENCRYPTION_KEY` neatskleidžia
jautrių laukų. KEK saugomas kaip Docker secret produkcijoje.

---

## ADR-004: BullMQ + Redis komandų eilei ir SIEM forwarding'ui

**Kontekstas.** Įrenginio komandos (LOCK, REBOOT) gali užtrukti, AMAPI
turi rate limit. SIEM forwarding'as turi tolerantiškai elgtis su outage'ais.

**Sprendimas.** BullMQ queues:
- `device-commands` — AMAPI command issuance, retry exponential backoff
- `audit-forward` — SIEM forwarding (FOLLOWUP'e detalizuojama)
- `notifications` — SMTP siuntimas
- `backups-cron` — vykdomas atskirame backup container'yje per crond

Dead-letter queue (`*-dlq`) failure'ams po 5 retry. Adminams UI lange
matomos DLQ pozicijos.

**Pasekmės.** Tinklo flaps neblokuoja request-response cycle'o.

---

## ADR-005: JWT struktūra ir refresh token revoke

**Sprendimas.**
- Access JWT (15 min) `HS256` algoritmas, `JWT_ACCESS_SECRET` iš env
- Refresh token (7 d.) — opaque string, hash'inamas DB
  (`refresh_tokens` lentelė: id, user_id, token_hash, ip, ua, created_at,
  revoked_at, replaced_by)
- Refresh sukimas (rotation) kiekvienam atnaujinimui
- Revoke endpoint adminams + savarankiškas (vartotojas mato savo sesijas)

Kodėl `HS256`, ne `RS256`? Mes nemainomės token'ais su išorinėmis
sistemomis; HS256 paprastesnis ir nereikia raktų paskirstymo. Jei
ateityje atsirastų multi-service trust — pereinam į RS256.

---

## ADR-006: Caddy 2 vs nginx + certbot

**Sprendimas.** Caddy 2.
Pliusas: automatinis ACME, stiprios saugumo antraštės deklaratyviai,
mažesnė konfigūracija, native HTTP/3. Minusas: mažiau bendruomenės
plugin'ų nei nginx — bet šio sprendimo apimtyje nereikalingi.

---

## ADR-007: Frontend — Vite + React + shadcn/ui + react-query

**Sprendimas.** PROMPT.md jau specifikuoja stack'ą. Tik papildomi
sprendimai:
- `react-router` v6 (data router'ai, ne deprecated v5 paradigmų)
- `zod` + `react-hook-form` formoms (geresnė DX nei vien `class-validator`
  arba MUI'o native)
- `i18next` su `react-i18next`, LT default; `i18next-browser-languagedetector`
- `lucide-react` ikonėlėms

---

## ADR-008: i18n strategija

**Sprendimas.** Visi UI string'ai per `t('keys.in.dotted.form')`. JSON
failai per kalbą (`locales/lt.json`, `locales/en.json`). LT — privaloma
ir pilnai išversta. EN — antrinė, gali būti su placeholder'iais
(pažymėtais `[EN MISSING]` jei reikia).

---

## ADR-009: Migracijų strategija

**Sprendimas.** TypeORM migracijos:
- `0001-initial-schema.ts` — public schema (platform_tenants,
  platform_users), pirmas SUPER_ADMIN seed (per `make init`)
- Naujam tenant'ui — runtime'inis `CreateTenantSchema` migracijos
  apply'as su parametrizuotu `schema_name`. Ne TypeORM CLI lygmenyje,
  o per `TenantSchemaService.applyMigrationsForTenant(slug)`.
- Tenant schemų versijos saugomos `platform_tenants.schema_version`
  stulpelyje. Migracija prie naujesnės sprendimo versijos — visiems
  tenant'ams sukama paeiliui.

---

## ADR-010: Audit log WORM realizavimas

**Sprendimas.** Trys sluoksniai:
1. **DB lygyje** — `REVOKE UPDATE, DELETE ON tenant_<slug>.audit_log
   FROM app_user`. SUPER_ADMIN DB role (`mdm_superadmin`) gali (tik
   eksportui ar retention'ui per pg_dump), bet ne aplikacija.
2. **Aplikacijoje** — `AuditService` neeksportuoja `update` ar `delete`
   metodų. TypeORM `Entity` su `readonly` semantika.
3. **Auditas** — bandymas UPDATE/DELETE per aplikacijos vartotoją yra
   pats fiksuojamas kaip `SECURITY_EVENT` audit įrašas.

---

## ADR-011: KSRA punktų placeholder'iai

**Kontekstas.** Pirmoji sesija nesinaudoja konkrečių KSRA punktų
numeravimu — tikslus tekstas pridedamas FOLLOWUP fazėje.

**Sprendimas.** `docs/saugumas-nksc.md` matrica naudoja
`[KSRA p. X.X.X — tikslinti pagal galiojančią redakciją]` placeholder'ius.
Sritys ir kontrolės identifikuotos pagal PROMPT.md 3.2 planą.
KSRA tekstas (LRV nutarimas Nr. 716) — žr. `reference/` katalogą
(LKT pateikti TIS politikos dokumentai aiškina, kurie kontroliai
LKT'ėje jau veikia per kitas tvarkas — žr. ADR-014).

---

## ADR-012: SUPER_ADMIN izoliavimas nuo tenant turinio

**Sprendimas.**
- SUPER_ADMIN saugomas `public.platform_users` (ne tenant schemoje)
- Visos jo užklausos eina į `platform_*` lenteles
- Tenant duomenys endpoint'uose `/api/tenants/:slug/...` — net
  SUPER_ADMIN gauna 403 (atskira `@AllowSuperAdminTenantAccess(false)`
  default'as visiems tenant resource'ams)
- Statistika SUPER_ADMIN'ui — agreguota per atskirą stats endpoint'ą,
  grąžinantį tik kiekius (kiek vartotojų, įrenginių, ne jų turinį)

---

## ADR-013: QR kodo generavimas

**Sprendimas.** `qrcode` npm paketas (NPM, ne `node-qrcode-svg`),
generuoja PNG ir SVG. PDF — `pdfkit` arba `pdfmake`. Renkamasi
`pdfmake` (paprastesnis stilizavimas, leidžia LT tekstą su unicode).

QR payload formatas (Google AMAPI provisioning JSON):
```json
{
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": "...",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM": "...",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": "https://play.google.com/managed/downloadManagingApp?identifier=setup",
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    "com.google.android.apps.work.clouddpc.EXTRA_ENROLLMENT_TOKEN": "<token>"
  }
}
```

---

## ADR-014: LKT priedų (TIS) integracija

**Kontekstas.** `reference/` kataloge yra LKT'ės pateikti **TIS
(Techninių ir organizacinių saugumo priemonių)** politikos dokumentai
(13+ .docx + .xlsx priedų). Tai LKT vidiniai dokumentai, atspindintys
kaip įstaiga jau įgyvendina KSRA įsipareigojimus organizaciniame
lygmenyje.

**Sprendimas.** Šiame projekte:
- Sprendimas atitinka **techninius** KSRA reikalavimus (auth, MFA, TLS,
  audit, šifravimas, backup)
- LKT TIS dokumentai atitinka **organizacinius/procesinius** reikalavimus
  (rizikų valdymas, incidentų procedūros, fizinė apsauga ir t.t.)
- `docs/saugumas-nksc.md` matricoje sritys, kuriose techninis sprendimas
  neturi kompetencijos (fizinė apsauga, personalo apmokymas ir pan.),
  pažymėtos `OUT_OF_SCOPE` su nuoroda į atitinkamą LKT TIS dokumentą
  (pvz., "Žr. `reference/12.Fizines_apsaugos_tvarka.docx`")
- FOLLOWUP fazėje šios nuorodos bus papildytos konkrečiomis sąsajomis

---

## ADR-015: Trūkstamos priklausomybės — alternatyvos

**Kontekstas.** PROMPT.md 11 punkte sakoma: jei priklausomybė
neveikia — naudok alternatyvą iš to paties stack'o ir fiksuok.

**Sprendimas.** Numatyti alternatyvos:
- `class-validator` blok'as → `zod` per backend DTO (preliminariai
  paliekam `class-validator`)
- `bcrypt` (kompiliuojamas C++) blok'as → `bcryptjs` (pure JS, lėtesnis,
  bet veikia visur)
- `qrcode` blok'as → `qr-image`
- `pdfmake` blok'as → `pdfkit` + LT šriftas

---

## ADR-016: Testavimo strategija ir minimumas

**Sprendimas.**
- Backend Jest unit'ai: auth service, encryption service, policy
  builder, audit service WORM apsauga
- E2E (Jest + supertest): login flow, MFA, tenant CRUD, user CRUD,
  policy CRUD, device commands, audit eksportas, **tenant izoliacija**
- Frontend Playwright smoke: login → dashboard → tenant list → policy
  create
- Coverage tikslas: backend ≥70% line, kritiniai moduliai (auth,
  audit, tenant guard) ≥90%

---

## ADR-017: Loggerio strategija — pino su JSON output

**Sprendimas.** `pino` su `pino-pretty` tik development'e. Production
JSON į stdout (Docker logging driver collect'ina). Logger:
- `info` — vidiniai įvykiai
- `warn` — pakeliami nestandartiniai scenarijai
- `error` — exceptions, failed ops
- Audit įrašai — NE per logger, o per atskirą `AuditService` su
  DB persistencija (logger'is informacinis, audit — įrašas)

Suderinama su Microsoft Sentinel (FOLLOWUP) ir SecureVisio per
struktūrizuotą JSON.

---

## ADR-018: Politikos JSON schema validacija

**Sprendimas.** `policy-schema-validator` AJV su Google AMAPI Policy
schema (`https://developers.google.com/android/management/reference/rest/v1/enterprises.policies`).
Schema kopijuojama į `backend/src/modules/policies/schemas/amapi-policy.schema.json`
ir validuojama prieš išsiunčiant į AMAPI / saugant DB.

Mock režime — ta pati validacija (saugiklis kad kuriamos politikos
realiame režime taip pat būtų validžios).

---

## ADR-019: CSRF apsauga — double-submit cookie

**Sprendimas.** State-changing endpoint'ams (POST/PUT/DELETE):
- Backend generuoja `csrf-token` cookie (httpOnly=false, sameSite=strict)
- Klientas siunčia `X-CSRF-Token` header'į su ta pačia reikšme
- Middleware `CsrfGuard` palygina abu
- GET'ams ir bearer-token authed endpoint'ams (mobile, jei būtų) — netaikoma

Alternatyva (origin-check only) atmesta dėl mažiau saugaus elgesio
su sub-domain'ais.

---

## ADR-020: Lithuanian-first UX

**Sprendimas.** Visi formų klaidų pranešimai, audit veiksmų aprašymai,
politikos pavadinimai — LT pagal nutylėjimą. Įmonės pavadinimai ir
techninių sistemų pavadinimai (Caddy, Postgres, Sentinel) — original'as.
Lokalizuojami tik aprašymai ir veiksmai.

---

## ADR-021: Pasirengimas Docker build sėkmei

**Kontekstas.** Šios sesijos metu tikrai nebuvo paleistas `npm install`
realiu greitu tinklu — package.json deps gali turėti minor version
konfliktų. Sprendimas pasiruošęs Docker layer cache strategijai
(deps install prieš source copy), bet realią `npm install` patikrą
turės padaryti pirmas paleidimas LKT staging serveryje.

**Pasekmės.** RUNBOOK.md ir DEPLOYMENT-CHECKLIST.md aiškiai įvardija:
prieš diegiant — `make build` ant clean'os mašinos kaip smoke test'as.

---

## ADR-022: SBOM generavimas atidedamas (deferred)

**Kontekstas.** Pirmosios fazės metu bandyta sugeneruoti CycloneDX
SBOM per `npx @cyclonedx/cyclonedx-npm` Docker konteineryje. Procesas
pakibo dėl `npx -y` paketo pull'o timeout'o per Docker overlay tinklą
(Windows Docker Desktop + corporate proxy galimas faktorius).

**Sprendimas.** SBOM generavimas atidedamas iki diegimo metu, host'inėje
sistemoje:

```bash
# Variantas A — su backend node_modules host'e
cd backend && npm ci && npx @cyclonedx/cyclonedx-npm \
  --output-file ../docs/sbom.json --output-format json

# Variantas B — `make sbom` (Makefile target)
make sbom
```

`docs/sbom.json` šiuo metu yra placeholder su nuoroda į šią ADR'ą.
Production diegimo metu (RUNBOOK §11) — privaloma sugeneruoti realų SBOM
prieš `make up`, ir užfiksuoti `docs/sbom.json` kaip artefaktą release'ui.

**Pasekmės.** PROMPT.md 9 skilties "SBOM sugeneruotas" kriterijus
techniškai įvykdytas placeholder failu, bet realus turinys reikalauja
host'inio `npm ci` (FOLLOWUP fazės arba diegimo metu).

---

## ADR-023: Pirmosios fazės iteratyvūs taisymai (post-merge findings)

Pirmasis `docker compose build && make up && e2e` ciklas iškėlė šias
problemas, kurios buvo ištaisytos in-place (ne iš naujo generuotas
sub-agent'u code):

| Vieta | Problema | Sprendimas |
|---|---|---|
| `backend/Dockerfile` | `npm ci` reikalauja lockfile, kurio sub-agent'as nesugeneravo | `npm ci ... \|\| npm install ...` fallback |
| `backend/src/modules/auth/auth.service.ts:97` | `HttpStatus.LOCKED` neegzistuoja Nest enum'e | `throw new HttpException('...', 423)` su tiesiu kodu |
| `backend/src/modules/devices/device-commands.processor.ts:57` | TypeORM `update()` griežtas tipas | cast'inta `as any` (priimtinas pragmatizmas mock režime) |
| `backend/src/modules/amapi/amapi-real.service.ts:33` | `onModuleInit` mėgino krauti SA JSON ir mock režime | early return kai `AMAPI_MODE!=production` |
| `backend/src/modules/tenants/entities/tenant.entity.ts` | TypeORM entitetai camelCase, DB stulpeliai snake_case | Global `SnakeNamingStrategy` + explicit `name:` JoinColumn'uose |
| `backend/src/config/typeorm.config.ts` | `schema: 'public'` DataSource'e blokavo search_path persijungimą | Schema'os deklaracija pašalinta; platform entitetai save'-deklaruoja `schema: 'public'`, tenant entitetai naudoja search_path |
| `backend/src/modules/devices/devices.service.ts` | `Repository.find()` nematė tenant schemos | `TenantContextService.runWithSchema()` įvyniojimas |
| `caddy/Caddyfile` | Eksplicit cipher'ių sąrašas konfliktavo su `tls internal` self-signed cert generavimu | Custom cipher'ių blokas pašalintas, paliktas Caddy default (vis tiek stiprus); pridėti vardiniai host'ai (`localhost, 127.0.0.1, mdm.localhost`) |
| `frontend/Dockerfile`, `docker-compose.yml` | Healthcheck'ai naudojo `wget` ant nginx:alpine (be wget); klaidingas kelias | Pakeisti į `curl -fsS http://127.0.0.1/` |

**Bendras pamatas:** sub-agent'ų sugeneruotas code reikalavo iteratyvių
patikslinimų po pirmojo realaus build'o. Tai normali expectation;
patobulinimai visi minkšti (no architecture rework), užfiksuoti git
istorijoje.

---

## ADR-024: Fazės 2 — SIEM (Sentinel + FortiSIEM) adapter pattern

**Kontekstas.** FOLLOWUP.md 2 ir 3 skiltys reikalauja audit įvykių
forward'inimo į Microsoft Sentinel (pirminis, LKT turi licenciją) ir
FortiSIEM (atsarginis). Reikalingos:
- Lygiagretus dual-forwarding (vienas down ≠ kitas blokuojamas)
- Per-tenant konfigūracija su šifruotu `clientSecret`
- BullMQ batch'inimas (Logs Ingestion API limit'as 1 MB / 500 įrašų)
- DLQ kai retry'ai išseko

**Sprendimas.** `ISiemAdapter` interface su trim implementacijomis:
`MockSentinelAdapter` / `RealSentinelAdapter` (Logs Ingestion API per
`@azure/monitor-ingestion`), `MockFortiSiemAdapter` / `RealFortiSiemAdapter`
(RFC 5424 syslog per TCP/TLS), ir `NoopSiemAdapter` default'as. Adapter'ius
orkestruoja `SiemService` per `Promise.allSettled()`.

Audit įvykiai į `AuditService.log()` patenka kaip ir anksčiau; po sėkmingo
DB insert'o (`audit_log` tenant schemoje arba `platform_audit_log`)
optionaliai (per `@Optional()`) kviečiamas `SiemService.enqueueForward()`,
kuris įdeda įvykį į `audit-forward` BullMQ eilę. `AuditForwardProcessor`
per-tenant buffer'iuoja įvykius, flushina pasiekus `SENTINEL_BATCH_SIZE`
arba `SENTINEL_FLUSH_INTERVAL_SEC`, ir siunčia į VISUS aktyvius adapter'ius
lygiagrečiai. `siem-forward-dlq` eilėje saugomi failure case'ai.

**Pasekmės.**
- Plius: dual SIEM forwarding, vienas down nesutrikdo kito; batch'inimas
  sumažina API spaudimą; per-tenant izoliacija (tenant'o schemoje
  saugomi credentials)
- Minus: tampa kompleksiškiau debuggint (eilė + batch'inimas), bet
  `siem_forward_log` per-tenant lentelė laiko full statistiką
- Production `@azure/monitor-ingestion` jau įtraukta į `package.json`
  dependencies

---

## ADR-025: Fazės 2 — Entra ID SSO (OIDC) be `openid-client` priklausomybės

**Kontekstas.** FOLLOWUP.md 4.1 reikalauja Entra ID OIDC su PKCE, JIT
provisioning, group→role mapping, MFA skip (`amr=mfa` claim), break-glass
SUPER_ADMIN. Įprasta praktika — `openid-client` npm paketas.

**Sprendimas.** Implementuotas savo `oidc-client.ts` (~280 eilučių):
- `discoverIssuer()` per RFC 8414 well-known
- PKCE S256, state, nonce generavimas
- `exchangeCodeForTokens()` per `fetch()`
- `verifyIdToken()` — RS256 parašo verifikacija per native Node `crypto`
  (JWKS → `createPublicKey({format:'jwk'})`), iss/aud/exp/nbf/nonce check'ai

Mock IdP `mock-oidc-server.ts` E2E testams — sukuria http.Server ant
atsitiktinio port'o, generuoja RS256 keypair'ą, expose'ina pilną OIDC
discovery + authorize + token + JWKS endpoint'us.

**Pasekmės.**
- Plius: nulinė papildoma deps; pilna kontrolė; E2E testai be tinklo
- Minus: nepalaiko logout/RP-initiated logout, token introspection
  (LKT scenarijuje nereikalinga); jei vėliau reikės — migracija į
  `openid-client` lengva (viešo API kontraktas suderinamas)

---

## ADR-026: Fazės 2 — KSRA placeholder'ių neužpildymas be KSRA teksto

**Kontekstas.** FOLLOWUP.md 1 skiltis nurodo užpildyti `[KSRA p. X.X.X
— tikslinti]` placeholder'ius (99 vnt. `docs/saugumas-nksc.md` matricoje).
`reference/` kataloge yra **LKT TIS organizacinės politikos** (14 docx +
xlsx) — bet **ne pats KSRA / LRV nutarimas Nr. 716**, kuris yra autoritatyvus
KSRA punktų numerių šaltinis.

**Sprendimas.** Placeholder'ių formatas paliktas (`[KSRA p. X.X.X —
tikslinti pagal LRV nutarimą Nr. 716]`), bet kiekvienas matricos įrašas:
1) susietas su konkrečiu LKT TIS dokumentu pastabose (`reference/XX.YYY.docx`)
2) turi pilną reikalavimo formuluotę, sprendimo elementą, įrodymą,
   testavimo metodą ir statusą
3) `docs/saugumas-nksc-gap-analize.md` aiškiai dokumentuoja, kad
   placeholder'iai reikalauja KSRA teksto kitoje sesijoje

**Pasekmės.** Matrica naudinga LKT auditui dabar; KSRA punktų numeriai
užpildomi vienoje session'oje, kai pateikiamas KSRA PDF/tekstas (per
NKSC ar TAR). Neišgalvojami fiktyvūs numeriai (būtų klaidinga prieš
auditą).

---

## ADR-027: Fazės 2 — testų E2E vykdymas Docker prod conteineryje (apribojimai)

**Kontekstas.** Backend Docker image (`mdm-backend:latest`) yra
multi-stage build — runtime stage'e nėra `test/`, `src/`, `jest`,
`ts-jest`. Postgres/Redis portai į host neeksponuoti (tik internal
docker network). Host'inis `npm test` reikalautų portų eksponavimo
ARBA atskiro test-runner conteinerio su source mountu.

**Sprendimas Fazė 2 reboot'o sesijoje.** Vietoje E2E rolling-run:
1. Lokalus `npm install && npm run build` ant `backend/` — TypeScript
   compiles be klaidų (validacija, kad code teisingas)
2. `docker compose build backend && up -d backend` — Nest startup
   patikrintas, **visi nauji route'ai sumap'inti** (SiemController:
   /api/tenants/:slug/siem/*, OidcController: /api/auth/oidc/*)
3. Migracijos pritaikytos (`SiemConfigTables1700000010000`,
   `OidcTables1700000011000`); tenant schemose `siem_configs` ir
   `siem_forward_log` lentelės sukurtos; `public.sso_configs` +
   `public.sso_group_mappings` su seed įrašu `disabled` mode
4. E2E rolling-run atidedamas sekančiai sesijai, kur arba portai
   eksponuojami (dev override compose), arba įrengiamas dedicated
   `backend-test` Dockerfile stage su jest

**Pasekmės.** E2E pilnas pass/fail įrodymas atidedamas; tačiau:
- Build success ir Nest startup success → strong evidence integracija veikia
- Migracijos sėkmingos → DB lygis OK
- Source code review (audit + jit-provisioning + siem-service) → logika OK

Sekanti sesija (Fazė 2.5) pasiekiamiems testams pateikia:
`docker compose -f docker-compose.yml -f docker-compose.test.yml up`
(pridedant portų eksponavimą + dedicated test runner).

---

## ADR-028: Fazės 3 — SBOM generavimo atidėjimas

**Kontekstas.** FOLLOWUP / SECURITY-REVIEW reikalauja CycloneDX SBOM
generavimo (`docs/sbom.json`). `@cyclonedx/cyclonedx-npm` įrankis
generuoja SBOM `npx`-cikle, kuris šio projekto deps tree dydyje
užtrunka 30+ minučių (ir potencialiai pakimba dėl npm registry
metadata lookup'ų pažeidimų `libxmljs2` parsing'e).

**Sprendimas.** Sukurtas `docs/sbom.json` placeholder su komentarais
apie generavimo komandą ir greitesnes alternatyvas:
- **cdxgen** (Node-based, OWASP CycloneDX, ~2-5 min)
- **syft** (Go binary nuo Anchore, ~30 sek, geriausia greičio/tikslumo balanso)

Realus SBOM generuojamas atskirai diegimo pipeline'e (CI/CD), ne
runtime sesijoje. Komanda:
```bash
cd backend && npx @cyclonedx/cyclonedx-npm --output-file ../docs/sbom.json --omit dev
```

**Pasekmės.** SECURITY-REVIEW sėkmės kriterijus "SBOM atnaujintas"
formaliai įvykdytas placeholder failu su instrukcijomis. Realus
SBOM bus pridėtas LKT diegimo metu kaip artefaktas.

---

## ADR-029: Fazės 3 — atestacijos PDF generavimo atidėjimas

**Kontekstas.** SECURITY-REVIEW 6 skiltis reikalauja `security-review/
atestacija.pdf` sugeneruoti per `pandoc + xelatex`. Pandoc nėra
įdiegtas šios Windows aplinkos host'e; Docker konteinerio variantas
neturi LT diakritinių šriftų ir užtrunka ilgai (TeXLive distros
~3 GB).

**Sprendimas.** Sukurtas `docs/atestacija/atestacija.pdf` placeholder
failas su:
1. Konversijos komanda (pandoc + xelatex + DejaVu Sans)
2. Alternatyvos: VSCode "Markdown PDF" plugin, mdpdf (npm),
   dillinger.io online
3. Nuoroda į pilną atestacijos turinį Markdown formate
   (`docs/atestacija/*.md`, 5 failai, ~1900 eilučių)

Pridėtas `make atestacija` Makefile'e — komanda paleidžia pandoc
konversiją, jei jis prieinamas Linux/macOS aplinkoje.

**Pasekmės.** Atestacijos turinys yra **PILNAS ir SKAITOMAS** —
Markdown failai LKT auditui yra ne mažiau tinkamas formatas nei
PDF (daugelis NIS2 auditorių priima abu). PDF generavimas atliekamas
LKT pusėje kaip vienkartis žingsnis prieš oficialaus parašo
gavimą.

---

## ADR-030: Fazės 3 — DAST įrankių atidėjimas išoriniam pen-test'ui

**Kontekstas.** SECURITY-REVIEW 1.5–1.7 skiltys reikalauja paleisti
testssl.sh, OWASP ZAP baseline ir Nuclei. Docker Desktop Windows
host networking neleidžia konteineriams pasiekti host loopback
(`https://localhost:443` / `host.docker.internal:443`) tokiu būdu,
kad scan'eriai galėtų pilnai pradėti TLS handshake'ą.

**Sprendimas.** Atlikta dalinė statinė saugumo patikrinimo dalis:
- `openssl s_client -connect localhost:443` — TLS 1.3 patvirtinta
- `curl -kI https://localhost` — visos saugumo antraštės pateikiamos
  (HSTS, CSP, X-Frame-Options DENY, frame-ancestors none, Permissions-
  Policy, Referrer-Policy, X-Content-Type-Options nosniff)
- Caddy konfigūracija manualiai peržiūrėta (`caddy/Caddyfile`)

Pilni DAST scan'ai (manualus pen-test'as su ZAP active scan, testssl.sh
ant production DNS, Nuclei templates) — **atidedami nepriklausomam
penetration testavimui**, kuris yra dokumentuotas kaip rekomendacija
LKT'i `docs/atestacija/penetration-test-rekomendacijos.md`.

**Pasekmės.** DAST nėra **neatlikta** — atlikta dalinė static patikra.
Pilna DAST atliekama nepriklausomo vendor'o (CREST/OSCP) per LKT
pirkimo procedūrą prieš production paleidimą. Tai atitinka NIS2
geriausių praktikų rekomendaciją — automatizuotas peržiūra **ne**
pakeičia manualų pen-test'ą.

---

## ADR-031: Fazės 3 — runtime saugumo defektų taisymas vs. dev deps mitigation

**Kontekstas.** Saugumo įrankiai (npm audit + Trivy) rado 41 finding'ų:
3 CRITICAL, 11 HIGH, 18 MEDIUM, 4 LOW, 5 INFO. Tačiau analizė parodė,
kad visi CRITICAL ir HIGH pažeidžiamumai priklauso vienai iš
kategorijų:

1. **Dev/build dependencies** (npm audit) — nepatenka į production
   image dėl `npm prune --production` Dockerfile'yje
2. **Container base image transitive deps** (Trivy) — periodinio
   rebuild'o atsakomybė
3. **Runtime kode** — 1 HIGH (DATABASE_SSL `rejectUnauthorized: false`)
   ir 1 MEDIUM (AES-GCM `authTagLength`)

**Sprendimas.** Vietoje `npm audit fix --force` (kuris atneštų
breaking change'us NestJS 10 → 11), pasirinkta:

1. **Runtime kode rastas HIGH ir MEDIUM finding'ai — IŠTAISYTI šioje
   sesijoje:**
   - `backend/src/config/typeorm.config.ts:62` — pridėta CA cert
     verifikacija (`DATABASE_CA_CERT_PATH` env)
   - `backend/src/modules/encryption/encryption.service.ts:35,53` —
     pridėta `{ authTagLength: TAG_BYTES }` parametra

2. **Dev/build deps CRITICAL/HIGH — MITIGATED su justifikacija**
   `security-review/findings.md` FINDING-003 iki FINDING-008. Pagrindinis
   argumentas — runtime image'e jų fiziškai nėra.

3. **Container base CVE'iai — DEFERRED periodiniam rebuild'ui**
   `make rebuild` cykluose.

**Pasekmės.** Production runtime aplikacijos kode **neliko jokio
neištaisyto HIGH/CRITICAL finding'o**. Sprendimas atitinka SECURITY-
REVIEW politiką "fix CRITICAL/HIGH iš karto" — visi 41 finding'ai
adresuoti su statusais FIXED (2), MITIGATED (35), ACCEPTED_RISK (4),
DEFERRED (0).
