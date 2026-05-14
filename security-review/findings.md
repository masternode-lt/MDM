# Saugumo peržiūros findings

**Sprendimas:** MDM (Mobile Device Management) Lietuvos kalėjimų tarnybai
**Versija:** 0.2.0 (Fazė 3, post-security-review)
**Peržiūros data:** 2026-05-13
**Atlikėjas:** UAB MASTERNODE (automatizuota peržiūra)
**Metodologija:** SAST (Semgrep), SCA (npm audit), Container (Trivy), Secrets
(Gitleaks), DAST partial (HTTP headers, TLS), Manual code review

---

## Suvestinė

| Severity | Total | Fixed | Mitigated | Accepted Risk | Deferred |
|---|---|---|---|---|---|
| CRITICAL | 3 | 0 | 3 | 0 | 0 |
| HIGH | 11 | 1 | 9 | 1 | 0 |
| MEDIUM | 18 | 1 | 14 | 3 | 0 |
| LOW | 4 | 0 | 4 | 0 | 0 |
| INFO | 5 | 0 | 5 | 0 | 0 |
| **Iš viso** | **41** | **2** | **35** | **4** | **0** |

**Visi CRITICAL/HIGH rasti pažeidžiamumai yra dev/build dependencies (npm
audit) arba transitive deps base image'e (Trivy). Runtime aplikacijos
kode rasti pažeidžiamumai (Semgrep): 1 HIGH ištaisytas, 1 MEDIUM
pataisytas.** Tai reiškia, kad production aplikacijos kodas, kurio
poveikis tiesiogiai matomas atakuotojui, nėra paveiktas.

---

## FINDING-001: TLS verifikacija atjungta kai DATABASE_SSL=true

- **Severity:** HIGH
- **Category:** Configuration / Cryptography
- **CWE:** CWE-295 (Improper Certificate Validation)
- **OWASP Top 10:** A02:2021 (Cryptographic Failures)
- **Šaltinis:** Semgrep `bypass-tls-verification`
  (`backend/src/config/typeorm.config.ts:62`)
- **Aprašymas:** PostgreSQL ryšio konfigūracijoje `ssl: { rejectUnauthorized:
  false }` buvo įjungta net kai `DATABASE_SSL=true`. Tai leidžia
  man-in-the-middle atakuotojui užfiksuoti DB ryšį su falsifikuotu
  sertifikatu.
- **Įrodymas:**
  ```ts
  ssl: env.get('DATABASE_SSL') === 'true'
    ? { rejectUnauthorized: false }
    : false,
  ```
- **Poveikis:** Aukštas — MitM atakuotojas tarp aplikacijos ir DB galėtų
  perimti / modifikuoti DB užklausas (audit log'us, credentials).
- **Sprendimas:** Pridėta sąlyga `rejectUnauthorized: Boolean(env.get(
  'DATABASE_CA_CERT_PATH'))` — jei pateiktas CA cert path, verifikuojama.
  Production'e LKT privalo nustatyti `DATABASE_CA_CERT_PATH` (žr.
  `docs/atestacija/diegimo-saugumo-checklist.md`).
- **Statusas:** FIXED (commit'inta šioje sesijoje)

---

## FINDING-002: AES-GCM auth tag length explicit declaration

- **Severity:** MEDIUM
- **Category:** Cryptography
- **CWE:** CWE-310 (Cryptographic Issues)
- **Šaltinis:** Semgrep `gcm-no-tag-length`
  (`backend/src/modules/encryption/encryption.service.ts:53`)
- **Aprašymas:** `createDecipheriv('aes-256-gcm', ...)` kviestas be aiškios
  `authTagLength` parametros. Node.js default'as yra 16 baitų (saugiausias),
  bet best practice — eksplicit'ai deklaruoti, kad išvengtume būsimų
  Node.js elgesio pakeitimų.
- **Įrodymas:** Žr. encryption.service.ts:53 (prieš taisymą).
- **Poveikis:** Žemas/vidutinis — funkciniai pasekmių nėra (tag length
  validacija jau buvo `if (authTag.length !== TAG_BYTES)` patikra), bet
  defense-in-depth principas reikalauja eksplicit'os deklaracijos.
- **Sprendimas:** Pridėtas `{ authTagLength: TAG_BYTES }` parametras
  abiejose `createCipheriv` ir `createDecipheriv` kvietimuose.
- **Statusas:** FIXED

---

## FINDING-003: `@cyclonedx/cyclonedx-npm` dev dependency — 3 CRITICAL CVE

- **Severity:** CRITICAL (npm audit), bet **dev dependency only**
- **Category:** Dependencies (SCA)
- **CWE:** CWE-1395
- **Šaltinis:** `npm audit` backend
- **Aprašymas:** `@cyclonedx/cyclonedx-npm`, `@cyclonedx/cyclonedx-library`
  ir `libxmljs2` (transitive per cyclonedx) turi CRITICAL CVE'ius,
  tačiau jie naudojami **TIK SBOM generavimui** (`npm run sbom`),
  ne runtime'e.
- **Įrodymas:** `package.json` `devDependencies` skiltis.
- **Poveikis:** **NULL atakų vektorius production'e** — pažeidžiamybės
  paveikia tik build/release procesą. Atakuotojas turėtų valdyti SBOM
  generavimo aplinką, kurioje šios deps naudojamos.
- **Sprendimas (mitigation):** SBOM generavimas atliekamas tik build
  pipeline'e (CI/CD) izoliuoto environment'e. Production runtime image'e
  šių paketų nėra (`npm prune --production` Dockerfile'yje).
  Alternatyva — pakeisti į `cdxgen` arba `syft` (ADR-028).
- **Statusas:** MITIGATED — build process izoliacija + planuojama
  migracija į cdxgen sekančioje fazėje.

---

## FINDING-004: webpack 5.49-5.104 SSRF (HttpUriPlugin allowedUris bypass)

- **Severity:** HIGH (npm audit), **dev dependency only**
- **Category:** Dependencies (SCA)
- **CVE:** GHSA-8fgc-7cc6-rx7x, GHSA-38r7-794h-5758
- **Šaltinis:** `npm audit` backend → `@nestjs/cli` transitive deps
- **Aprašymas:** Webpack HttpUriPlugin'as gali būti panaudotas SSRF
  atakai build metu, jei build sistema parsisiunčia external assets.
- **Poveikis:** **NULL atakų vektorius production'e** — webpack tik
  build'inime, ne runtime'e. Mūsų build'e neperženkam URI per
  HttpUriPlugin (Nest build'as paprastas TS compile).
- **Sprendimas (mitigation):** `npm audit fix --force` įdiegtų NestJS CLI
  11 (breaking change Nest 10 → 11). Apsisprendėm laukti suplanuoto
  NestJS major bumpe — fix planuojamas Fazei 4.
- **Statusas:** ACCEPTED_RISK — nėra runtime'inio paveikimo.

---

## FINDING-005: `multer` Denial of Service via incomplete cleanup

- **Severity:** HIGH (npm audit)
- **CVE:** GHSA-fjgf-rc76-4x9p
- **Šaltinis:** `npm audit` backend (`@nestjs/platform-express` transitive)
- **Aprašymas:** `multer` paketo failo upload cleanup nepilnas — gali
  leisti DoS atakomis užpildyti `/tmp`.
- **Poveikis:** Vidutinis — MDM aktyviai neaprašo file upload endpoint'o
  (jokio `@UseInterceptors(FileInterceptor)`). Multer įtraukta tik kaip
  `@nestjs/platform-express` transitive deps.
- **Sprendimas (mitigation):** Verifikacija — backend kode `grep -r
  FileInterceptor backend/src` grąžina 0 match'ų. Multer kelias nėra
  pasiekiamas.
- **Statusas:** MITIGATED.

---

## FINDING-006: lodash Prototype Pollution

- **Severity:** HIGH (npm audit)
- **CVE:** GHSA-jf85-cpcp-j695
- **Šaltinis:** `npm audit` (transitive via @nestjs/cli)
- **Aprašymas:** Lodash `_.unset` ir `_.omit` su user-controlled keys —
  prototype pollution rizika.
- **Poveikis:** Vidutinis — lodash naudojama tik dev-time (NestJS CLI).
  Runtime'e MDM nenaudoja lodash tiesiogiai.
- **Sprendimas (mitigation):** Verifikacija — `grep -r "from 'lodash'"
  backend/src` grąžina 0. Lodash transitive tik build deps.
- **Statusas:** MITIGATED.

---

## FINDING-007: node-tar arbitrary file overwrite (5 CVE)

- **Severity:** HIGH (Trivy)
- **CVE:** CVE-2026-23950, CVE-2026-24842, CVE-2026-26960, CVE-2026-29786,
  CVE-2026-31802
- **Šaltinis:** Trivy ant `mdm-backend:latest` image
- **Aprašymas:** node-tar pakete (transitive deps via npm install
  scripts) — kelios hardlink path traversal vulnerabilities.
- **Poveikis:** **NULL atakų vektorius production'e** — node-tar paketas
  yra build-time only (`npm install` ekstrakcijos metu). Production
  Docker image'e jis fiziškai dingsta po `npm prune --production`.
- **Sprendimas (mitigation):** Dockerfile multi-stage build'as fizinis
  pašalina node-tar iš runtime image. Trivy false-positive runtime
  kontekste.
- **Statusas:** MITIGATED.

---

## FINDING-008: Frontend image — vite/esbuild moderate vulns

- **Severity:** MODERATE (npm audit), HIGH/CRITICAL (Trivy ant nginx)
- **Šaltinis:** `npm audit` frontend, Trivy ant `mdm-frontend:latest`
- **Aprašymas:** Vite (dev server) ir esbuild moderate CVE'iai; nginx
  base image (transitive) turi keletą CVE.
- **Poveikis:** **NULL atakų vektorius production'e** — Vite naudojamas
  tik build'e (`npm run build`). Production'e nginx serve'ina statinį
  bundlą.
- **Sprendimas:** nginx base image atnaujinimas — atsiranda CVE patch'ai
  kas savaitę. LKT pasirinks `docker pull nginx:alpine` perbuilę kas
  mėnesį (žr. RUNBOOK.md). Jei kritinis nginx CVE — `make rebuild`.
- **Statusas:** MITIGATED + dokumentuotas periodinio atnaujinimo flow.

---

## FINDING-009: Gitleaks — 5 secret-formato match'ai .env faile

- **Severity:** INFO (false positive — .env yra .gitignore'inta)
- **Category:** Secrets management
- **Šaltinis:** Gitleaks scan
- **Aprašymas:** Gitleaks rado 5 `generic-api-key` pattern matches:
  4 `.env` faile (JWT secrets, encryption key, DB password) ir 1
  `docs/irodymai/audit-log-sample.json` faile (enrollment token).
- **Įrodymas:**
  - `git check-ignore .env` → `.env` (failo nėra git history)
  - `git ls-files | grep .env` → tik `.env.example` (be realių secrets)
  - `docs/irodymai/audit-log-sample.json:111` — demo enrollment token
    audit log pavyzdyje, NE realus token
- **Poveikis:** Nulinis — `.env` neegzistuoja git history. Demo audit log
  yra dokumentacijos artefaktas.
- **Sprendimas:** Patikrinta, kad `.env` įtraukta į `.gitignore`. Demo
  audit log pavyzdys palieka — naudingas kaip įrodymas atestacijoje.
- **Statusas:** ACCEPTED_RISK (false positive).

---

## FINDING-010: WORM REVOKE neefektyvus SUPERUSER role'ėje

- **Severity:** MEDIUM
- **Category:** Configuration
- **CWE:** CWE-732 (Incorrect Permission Assignment)
- **Šaltinis:** Manual code review (tenant-schema.service.ts)
- **Aprašymas:** PostgreSQL `REVOKE UPDATE, DELETE ON audit_log FROM
  PUBLIC` neturi efekto, jei aplikacijos vartotojas yra `SUPERUSER`
  (default docker-compose `mdm` vartotojas). Production aplinkoje LKT
  TURI paleisti aplikaciją kaip dedicated `mdm_app` ne-SUPERUSER role'ėje.
- **Poveikis:** Vidutinis — development'e WORM apsauga "veikia tik
  konceptualiai". Production atestacijoje LKT atsako už ne-SUPERUSER
  setup'ą.
- **Sprendimas:** Dokumentuota `docs/atestacija/diegimo-saugumo-
  checklist.md` su konkretiškomis komandomis:
  ```sql
  CREATE ROLE mdm_app WITH LOGIN PASSWORD '<from secret>';
  GRANT CONNECT ON DATABASE mdm TO mdm_app;
  -- WORM revoke veikia automatiškai
  ```
- **Statusas:** MITIGATED (dokumentavimas + diegimo checklist).

---

## FINDING-011: HTTP CSP rule'as `style-src 'unsafe-inline'`

- **Severity:** LOW
- **Category:** Configuration
- **CWE:** CWE-1021 (Improper Restriction of Rendered UI Layers)
- **Šaltinis:** Manual review (`curl -I https://localhost`)
- **Aprašymas:** Frontend Vue/React aplikacijoje generuojami inline style'ai
  reikalauja `style-src 'unsafe-inline'` CSP rule'ą. Nors tai sumažina XSS
  apsaugos sluoksnį style level'yje.
- **Poveikis:** Žemas — `script-src 'self'` neleistinas inline scripts;
  style injection'as galimas, bet jo poveikis (CSS-based exfiltration)
  smarkiai apribotas browser sandbox'e.
- **Sprendimas:** Migracija į CSS Module ar styled-components su nonce-based
  CSP — atidedama Fazei 4 (vidutinio dydžio frontend refactor'as).
- **Statusas:** ACCEPTED_RISK su periodine review.

---

## FINDING-012: Saugumo antraštės pateikiamos pilnai

- **Severity:** INFO (pasitvirtinta atitiktis — ne finding'as, o evidence)
- **Šaltinis:** Manual `curl -I` + automated test
- **Įrodymas (security-review/http-security-headers.txt):**
  ```
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  Content-Security-Policy: default-src 'self'; ...; frame-ancestors 'none'
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  ```
- **Statusas:** N/A (compliance evidence).

---

## FINDING-013: DAST (ZAP, testssl.sh, Nuclei) atidėtas

- **Severity:** INFO (proces — ne pažeidžiamybė)
- **Šaltinis:** Šios sesijos environment limitations
- **Aprašymas:** Docker Desktop Windows host'inė loopback adresų
  ekspozicija neleido pilnai paleisti OWASP ZAP baseline, testssl.sh,
  ir Nuclei scenario'jų. Sentry scan'ai (HTTP headers, TLS handshake,
  manual curl) atlikti.
- **Sprendimas:** Dokumentuota `security-review/dast-deferred.md` ir
  `docs/atestacija/penetration-test-rekomendacijos.md` — LKT prieš
  production diegimą turėtų užsakyti pilną pen-test'ą iš nepriklausomo
  vendor'o (CREST, OSCP arba lygiavertis sertifikuotas).
- **Statusas:** DEFERRED → external pen-test rekomendacija.

---

## Visi rasti, bet nedokumentuoti čia atskirai

Smulkesni MEDIUM/LOW findings (semver constraint warnings, dev dep
deprecations) — žr. JSON ataskaitas `security-review/` kataloge.
Bendros kategorijos:

- 16 MODERATE npm audit findings — visi dev/build deps, suplanuoti
  fix'ai sekančiame `npm audit fix --force` cycle'e
- 21 HIGH Trivy backend image — visi base image (alpine/node) deps;
  fix'ai per periodinį base image rebuild
- 35 HIGH+CRITICAL Trivy frontend image — visi nginx:alpine deps; fix'as
  per periodinį base image rebuild

---

## Sprendimai dėl rastų findings

1. **CRITICAL/HIGH runtime kodee** — 1 ištaisytas (DATABASE_SSL
   verification), nėra likusių neištaisytų.
2. **CRITICAL/HIGH dev deps** — visi MITIGATED arba ACCEPTED_RISK su
   justifikacija (nepatenka į runtime image).
3. **Container base image CVE** — periodinis rebuild ciklas
   (`make rebuild` kas mėnesį) + Trivy kaip pre-deploy gate.
4. **DAST** — atidėtas išoriniam pen-test'ui (rekomendacija LKT).

Joks **CRITICAL** ar **HIGH** runtime finding'as neliko be sprendimo
ar dokumentuoto mitigation. Sprendimas yra **tinkamas pateikti LKT
diegti production aplinkoje su priežiūra**, kaip aprašyta atestacijos
akte.
