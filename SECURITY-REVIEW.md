# Užduotis: MDM sprendimo saugumo peržiūra ir atestacija

## Kontekstas

Trečia ir paskutinė sesija ant projekto. Pirmosios dvi sesijos pastatė multi-tenant Android MDM sprendimą Lietuvos kalėjimų tarnybai (LKT — NIS2 esminis subjektas) su SIEM integracijomis ir Entra ID SSO. Dabar reikia atlikti **automatizuotą saugumo peržiūrą** ir paruošti atestacijos dokumentus, kuriuos bus galima pristatyti LKT prieš diegiant production aplinkoje.

Ši sesija yra **pigesnė** nei ankstesnės dvi — daugiausia darbo yra esamų įrankių paleidimas, ataskaitų rinkimas ir dokumentų rašymas. **Rekomenduojama vykdyti su Sonnet 4.6**, ne Opus.

Dirbk **autonomiškai**: paleisk įrankius, surink rezultatus, taisyk rastas problemas (jei aiškios ir lokalios), dokumentuok. Esminio architektūros perdarymo nedaryk — jeigu rasi fundamentalią problemą, fiksuok kaip `FINDING` ir tęsk.

---

## 0. Pirmas žingsnis — patikrink ar sprendimas dar veikia

```bash
docker compose ps                    # visi servisai turi būti up + healthy
make test                            # visi testai turi praeiti
curl -k https://localhost/healthz    # 200
curl -k https://localhost/readyz     # 200
```

Jei kažkas neveikia — sutaisyk pirmiausia. Saugumo peržiūra ant sulūžusio sprendimo neturi prasmės.

---

## 1. Įrankių paleidimas (SAST, SCA, secrets, container, DAST, TLS)

Sukurk `security-review/` katalogą, kuriame bus visos ataskaitos. Įrankius paleisk Docker konteineriuose, kad nereikėtų hosto modifikacijų.

### 1.1 Dependency scanning (SCA)

```bash
# Backend
cd backend && npm audit --json > ../security-review/npm-audit-backend.json
npm audit --audit-level=high  # exit code != 0 jei yra HIGH/CRITICAL

# Frontend
cd ../frontend && npm audit --json > ../security-review/npm-audit-frontend.json
```

Visos HIGH/CRITICAL pažeidžiamybės — **fix'ink iš karto** per `npm audit fix` arba paketo versijos atnaujinimą. Jei neišeina automatiškai — dokumentuok `security-review/findings.md` su žodžiais kodėl ir kokia kompensacija.

### 1.2 Container image scanning

```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD/security-review:/out \
  aquasec/trivy:latest image \
  --severity HIGH,CRITICAL \
  --format json \
  --output /out/trivy-backend.json \
  mdm-backend:latest

# Pakartok visiems custom images: mdm-frontend, mdm-backup, mdm-caddy (jei custom)
```

Jei rasti HIGH/CRITICAL — taisyk per:
- Base image atnaujinimą (`node:20-alpine` → naujesnė versija)
- Multi-stage build optimizacija (pašalink dev dependencies iš final image)
- `apk upgrade` / `apt-get upgrade` build metu

### 1.3 Static analysis (SAST)

```bash
# Semgrep su default + OWASP Top 10 rule set
docker run --rm -v $PWD:/src \
  returntocorp/semgrep:latest semgrep \
  --config=auto \
  --config=p/owasp-top-ten \
  --config=p/typescript \
  --config=p/nodejs \
  --config=p/react \
  --config=p/jwt \
  --config=p/secrets \
  --json --output=/src/security-review/semgrep.json \
  /src/backend /src/frontend
```

Peržiūrėk visus `ERROR` ir `WARNING` lygio findings. Tikriausi false positives — dokumentuok. Tikri findings — taisyk.

### 1.4 Secrets scanning

```bash
docker run --rm -v $PWD:/repo \
  zricethezav/gitleaks:latest detect \
  --source=/repo \
  --report-path=/repo/security-review/gitleaks.json \
  --report-format=json \
  --no-git
```

Jei rasi **bet kokį** secret commit'intą į repo — tai blocker. Sukurk:
- `security-review/findings.md` įrašą su prioritetu CRITICAL
- Pakeisk secret į `.env` referenciją
- Įrašyk į `DECISIONS.md` būtinybę pirmuoju paleidimu LKT'e rotuoti visus secrets

### 1.5 TLS konfigūracijos testas

```bash
# testssl.sh ant veikiančio Caddy
docker run --rm -ti \
  -v $PWD/security-review:/out \
  drwetter/testssl.sh:latest \
  --jsonfile-pretty /out/testssl.json \
  --severity HIGH \
  https://host.docker.internal:443
```

Reikalavimai (turi visi būti `OK`):
- TLS 1.2 ir 1.3 įjungti, TLS 1.0/1.1/SSL3 išjungti
- Strong ciphers tik (AES-GCM, ChaCha20-Poly1305)
- HSTS header `max-age >= 31536000; includeSubDomains; preload`
- Sertifikato grandinė valida
- OCSP stapling įjungtas (jei production profile)
- No CVE rasta (Heartbleed, ROBOT, POODLE ir t.t.)

### 1.6 DAST — OWASP ZAP baseline

```bash
docker run --rm -v $PWD/security-review:/zap/wrk:rw \
  -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://host.docker.internal:443 \
  -J zap-baseline.json \
  -r zap-baseline.html \
  -I  # ignore warnings (mums rūpi tik FAIL'ai)
```

Pastaba: baseline yra non-intrusive (jokio aktyvaus fuzzing). Aktyvų scan'ą paleisk **tik** atskirame staging environment, ne ant production duomenų.

### 1.7 Nuclei templates

```bash
docker run --rm \
  -v $PWD/security-review:/out \
  projectdiscovery/nuclei:latest \
  -u https://host.docker.internal:443 \
  -severity high,critical \
  -json-export /out/nuclei.json
```

---

## 2. Manualinė saugumo validacija (semi-automated)

Šiuos test case'us parašyk kaip Jest e2e testus `backend/test/security/` kataloge — jie tampa regression suite kiekvienam release'ui.

### 2.1 Autentifikacija ir sesijos

- `security.auth-bypass.e2e-spec.ts` — bandymas pasiekti protected endpoint be JWT → 401
- `security.auth-expired-token.e2e-spec.ts` — expired access token → 401
- `security.auth-revoked-refresh.e2e-spec.ts` — revoke'inti refresh token negali atnaujinti session
- `security.auth-jwt-tampering.e2e-spec.ts` — modifikuotas JWT signature → 401
- `security.auth-jwt-algorithm-confusion.e2e-spec.ts` — JWT su `alg: none` → 401
- `security.auth-mfa-bypass.e2e-spec.ts` — bandymas pasiekti admin endpoint po pirmo faktoriaus, prieš MFA → 401/403
- `security.account-lockout.e2e-spec.ts` — 5 nesėkmingi loginai → 6-tas blokuotas net su teisingu slaptažodžiu
- `security.password-policy.e2e-spec.ts` — password < 14 simbolių atmetamas; weak password (dictionary) atmetamas; password history honor'inamas

### 2.2 Autorizacija ir tenant izoliacija

- `security.tenant-isolation-direct.e2e-spec.ts` — Tenant A user su Tenant A JWT bando GET `/tenants/B/devices` → 403/404
- `security.tenant-isolation-id-tampering.e2e-spec.ts` — Tenant A user su `tenant_id=A` JWT bando keisti URL/body į `tenant_id=B` → 403
- `security.tenant-isolation-via-shared-resource.e2e-spec.ts` — Tenant A bando pasiekti politiką, sukurta Tenant B (žinodami ID) → 403/404
- `security.rbac-tenant-viewer-cannot-write.e2e-spec.ts` — TENANT_VIEWER rolė bando POST/PUT/DELETE → 403
- `security.rbac-tenant-admin-cannot-cross-tenant.e2e-spec.ts` — TENANT_ADMIN negali matyti kito tenant duomenų
- `security.rbac-super-admin-cannot-see-tenant-content.e2e-spec.ts` — SUPER_ADMIN GET `/tenants/X/devices` → 403 (gali matyti tik metaduomenis)

### 2.3 Input validation

- `security.sql-injection.e2e-spec.ts` — klasikiniai payload'ai (`' OR '1'='1`, `; DROP TABLE`) į visus search/filter parametrus → ne 500, ne data leak
- `security.nosql-injection.e2e-spec.ts` — Redis injection bandymai per cache key parametrus
- `security.xss-stored.e2e-spec.ts` — `<script>alert(1)</script>` į vartotojo vardą, tenant name, audit message → escape'inama UI'e
- `security.xss-reflected.e2e-spec.ts` — XSS per query parametrus
- `security.csrf.e2e-spec.ts` — state-changing POST be CSRF tokeno → 403
- `security.path-traversal.e2e-spec.ts` — `../../etc/passwd` payload'ai į file upload, audit export filename
- `security.xxe.e2e-spec.ts` — jeigu yra bet koks XML parsing — XXE payload → atmestas
- `security.ssrf.e2e-spec.ts` — bandymas priversti backend siųsti užklausą į vidinį IP (`http://169.254.169.254` — AWS metadata, `http://localhost:5432` — DB), pvz. per AMAPI proxy ar webhook URL → blokuojama

### 2.4 Audit log integralumas

- `security.audit-tampering.e2e-spec.ts` — bandymas UPDATE/DELETE audit įrašą per DB connection su `app_user` → permission denied (WORM veikia)
- `security.audit-export-manifest.e2e-spec.ts` — eksportuotas audit + SHA-256 manifest sutampa
- `security.audit-completeness.e2e-spec.ts` — kiekvienas privalomas event type generuoja audit įrašą (login, logout, MFA setup, role change, policy CRUD, device command)

### 2.5 Cryptography

- `security.encryption-at-rest.e2e-spec.ts` — jautrūs DB laukai (AMAPI service account, MFA secrets) DB lygmenyje šifruoti (raw SELECT grąžina ciphertext, ne plaintext)
- `security.encryption-key-rotation.e2e-spec.ts` — rotation procedūra veikia (perskaityk `docs/raktu-rotacija.md` ir patikrink)
- `security.tls-only.e2e-spec.ts` — bandymas HTTP request → redirect 301 į HTTPS
- `security.weak-cipher-rejected.e2e-spec.ts` — `curl --tls-max 1.1` → atmesta

### 2.6 Rate limiting ir DoS

- `security.login-rate-limit.e2e-spec.ts` — 10 login bandymų per sek → 429 po 5-to
- `security.api-rate-limit.e2e-spec.ts` — 200 API užklausų per minutę → 429
- `security.large-payload.e2e-spec.ts` — 100 MB body → 413 Payload Too Large
- `security.deep-json.e2e-spec.ts` — JSON su 1000 nested levels → atmestas (DoS prevention)

### 2.7 Headers ir cookies

- `security.security-headers.e2e-spec.ts` — patikrink kad atsako headeruose yra: HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy
- `security.cookie-flags.e2e-spec.ts` — refresh token cookie turi `Secure`, `HttpOnly`, `SameSite=Strict`

---

## 3. KSRA kontrolių validacija

Atidaryk `docs/saugumas-nksc.md` ir kiekvienam `IMPLEMENTED` statusui — atlik **konkrečią** validaciją:

| Kontrolė | Validacijos metodas |
|---|---|
| MFA privaloma admin'ams | E2E testas — sukurk TENANT_ADMIN, bandyk login be MFA setup → forced setup |
| Slaptažodžių politika | E2E — weak password atmetamas |
| Account lockout | E2E — 5 nesėkmingi → lockout |
| TLS 1.2+ | testssl.sh ataskaita |
| Audit WORM | DB lygyje DELETE bandymas |
| Tenant izoliacija | E2E iš 2.2 skilties |
| Audit retention | `make audit-export --before=$(date -d '550 days ago')` grąžina duomenis |
| Backup šifravimas | `file backup.gpg` grąžina "GPG symmetrically encrypted data" |

Rezultatus įrašyk į `security-review/ksra-validation-results.md` lentelės formatu:

| KSRA punktas | Kontrolė | Validacijos rezultatas | Įrodymas | Pastabos |

---

## 4. Findings dokumentavimas ir taisymas

`security-review/findings.md` — visi rasti findings struktūruoti:

```markdown
## FINDING-001: <Trumpas pavadinimas>

- **Severity:** CRITICAL | HIGH | MEDIUM | LOW | INFO
- **Category:** Authentication | Authorization | Cryptography | Input Validation | Configuration | Dependencies | Other
- **CWE:** CWE-XXX (jei taikoma)
- **OWASP Top 10:** A01:2021 (jei taikoma)
- **Aprašymas:** kas yra problema
- **Įrodymas:** kaip rasta (tool output snippet, request/response, code reference)
- **Poveikis:** ką gali padaryti atakuotojas
- **Sprendimas:** kaip sutvarkyta (commit reference) arba kompensacinis kontrolis
- **Statusas:** FIXED | MITIGATED | ACCEPTED_RISK | DEFERRED
```

**Taisymo politika:**
- `CRITICAL`/`HIGH` — taisyk iš karto šioje sesijoje
- `MEDIUM` — taisyk jei greitas, kitaip dokumentuok `DEFERRED` su pasiūlymu kitam release'ui
- `LOW`/`INFO` — dokumentuok, neprivaloma taisyti

Jei `ACCEPTED_RISK` — privalomas paaiškinimas kodėl ir koks kompensacinis kontrolis.

---

## 5. Atestacijos dokumentai LKT

Sukurk šiuos dokumentus `docs/atestacija/` kataloge — tai bus oficialus paketas, kurį MASTERNODE pristatys LKT.

### 5.1 `docs/atestacija/saugumo-atestacijos-aktas.md`

Oficialaus stiliaus dokumentas (LT, dalykinis tonas) su skiltimis:

- Sprendimo pavadinimas, versija, build hash
- Atestacijos data, atlikėjas (MASTERNODE)
- Metodologija (SAST, SCA, DAST, manual review)
- Įrankių sąrašas su versijomis
- Rastų findings suvestinė (kiekio lentelė pagal severity)
- KSRA atitikties santrauka (% įgyvendinta, % out of scope, % requires config)
- Galutinė išvada: ar sprendimas tinkamas diegti NIS2 esminiame subjekte (LKT)
- Apribojimai ir prielaidos
- Rekomenduojamos sekančios peržiūros data (ne rečiau kaip 1x/metus arba po major release)
- Parašo vieta

### 5.2 `docs/atestacija/test-irodymu-katalogas.md`

Įrodymų katalogas su nuorodomis į `security-review/` ataskaitas:

- npm audit ataskaita (data, status)
- Trivy ataskaita
- Semgrep ataskaita
- Gitleaks ataskaita
- testssl.sh ataskaita
- OWASP ZAP baseline ataskaita
- Nuclei ataskaita
- KSRA validation lentelė
- E2E testų išvestis (visi PASS)

Kiekvienos ataskaitos SHA-256 hash dokumente — auditing'ui.

### 5.3 `docs/atestacija/penetration-test-rekomendacijos.md`

Šis sprendimas atliko **automatizuotą** saugumo peržiūrą, bet **ne pilną penetration testą**. Dokumentuok rekomendaciją:

- LKT prieš production diegimą turėtų užsakyti nepriklausomą penetration testą (CREST, OSCP arba lygiavertis sertifikuotas testuotojas)
- Scope siūlymas: external network, web app, authentication mechanisms, multi-tenant isolation, API
- Trukmė: 5-10 darbo dienų
- Periodiškumas: kas metus + po major release
- Lietuvos rinkoje galimi tiekėjai: Critical Security, NRD Cyber Security, ESET, BIP (nereklamuok konkretaus, tiesiog išvardink kategorijas — "Lietuvos rinkoje yra keletas akredituotų pen-test paslaugų teikėjų")

### 5.4 `docs/atestacija/incident-readiness-cek.md`

Incident response pasirengimo checklist'as LKT:

- [ ] NKSC kontaktinis asmuo LKT'ėje nustatytas
- [ ] 24 val. early warning procedūra dokumentuota
- [ ] 72 val. incident notification template paruošta
- [ ] Audit log eksporto procedūra atlikta praktikoje (dry-run)
- [ ] Backup restore procedūra atlikta praktikoje (dry-run)
- [ ] Forensic data preservation procedūra dokumentuota
- [ ] Communication plan (vidinis + išorinis) parengtas
- [ ] Lessons learned šablonas paruoštas

### 5.5 `docs/atestacija/diegimo-saugumo-checklist.md`

Diegimo dienos saugumo checklist'as:

- [ ] Disko šifravimas (LUKS) įjungtas
- [ ] OS atnaujinta (apt update && upgrade)
- [ ] Firewall sukonfigūruotas (UFW arba iptables, tik 80/443 inbound)
- [ ] SSH key-based auth, root login disabled, fail2ban veikia
- [ ] `.env` failo permisijos 600, owner root
- [ ] Secrets sugeneruoti (ne default'ai iš `.env.example`)
- [ ] TLS sertifikatas validus (Let's Encrypt arba LKT vidinė CA)
- [ ] HSTS preload submission (jei domain'as bus public)
- [ ] Backup target dedicated (atskira mašina/NAS)
- [ ] Backup šifravimo raktas saugomas atskirai nuo backup'o
- [ ] Sentinel DCR sukurtas, Service Principal turi tik `Monitoring Metrics Publisher` role
- [ ] Entra ID Application turi tik būtinas API permissions
- [ ] Pirmas SUPER_ADMIN slaptažodis pakeistas, MFA įjungta
- [ ] Monitoring/alerting aktyvus (Prometheus + Grafana arba Sentinel rules)
- [ ] Pirmas backup atliktas ir validuotas (restore dry-run)

---

## 6. Atestacijos PDF generavimas

`security-review/atestacija.pdf` — sujunk visus `docs/atestacija/*.md` failus į vieną PDF (dalykiniam pristatymui). Naudok `pandoc`:

```bash
pandoc docs/atestacija/saugumo-atestacijos-aktas.md \
       docs/atestacija/test-irodymu-katalogas.md \
       docs/atestacija/penetration-test-rekomendacijos.md \
       docs/atestacija/incident-readiness-cek.md \
       docs/atestacija/diegimo-saugumo-checklist.md \
  -o security-review/atestacija.pdf \
  --pdf-engine=xelatex \
  -V mainfont="DejaVu Sans" \
  -V geometry:margin=2cm \
  --toc \
  --metadata title="MDM Sprendimo Saugumo Atestacijos Aktas" \
  --metadata author="UAB MASTERNODE" \
  --metadata date="$(date +%Y-%m-%d)"
```

Jei `pandoc` neturi LT šriftų — naudok `DejaVu Sans` arba `Noto Sans` (palaikomi LT diakritiniai).

---

## 7. Sėkmės kriterijai

- [ ] Visi 7 saugumo įrankiai paleisti, ataskaitos `security-review/` kataloge
- [ ] Visi HIGH/CRITICAL findings ištaisyti arba dokumentuoti su justification
- [ ] Visi 30+ security e2e testai parašyti ir praeina
- [ ] KSRA kontrolių validacijos lentelė užpildyta
- [ ] `security-review/findings.md` sukurtas su visais rastais issues
- [ ] 5 atestacijos dokumentai (`docs/atestacija/`) sukurti LT kalba
- [ ] `security-review/atestacija.pdf` sugeneruotas
- [ ] Įrodymų katalogas su SHA-256 hash'ais visoms ataskaitoms
- [ ] `RUNBOOK.md` atnaujintas su komandomis: kaip pakartoti security review (`make security-review`)
- [ ] `Makefile` papildytas tikslu `security-review` kuris paleidžia visus įrankius vienu metu
- [ ] `DECISIONS.md` papildytas saugumo peržiūros išvadomis
- [ ] Galutinė žinutė turi: findings sąrašą pagal severity, KSRA atitikties %, kelias rekomendacijas LKT prieš production diegimą

---

## 8. Ką dėl `OUT_OF_SCOPE` reikalavimų

Šios sesijos metu **negali** padaryti — pažymėk aiškiai:

- Penetration testas — rekomenduojamas išorinis tiekėjas (žr. 5.3)
- Fizinio serverio saugumas — LKT atsakomybė
- Personalo apmokymas — MASTERNODE gali pasiūlyti atskirai
- Vidiniai audito vizitai — ne sprendimo lygmens
- LKT IT komandos prieigos peržiūra — LKT vidinė atsakomybė

---

Pradėk dabar. Dirbk autonomiškai. Jei kažkoks įrankis nepasiekiamas (Docker pull fail, registry block) — bandyk alternatyvą (pvz., `npm audit` → `yarn audit` → `pnpm audit`; `trivy` → `grype`; `semgrep` → `eslint-plugin-security`). Klausimų neklausk. Pabaigoje pateik full executive summary lentele ant findings ir KSRA atitikties.
