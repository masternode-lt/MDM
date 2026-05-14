# Užduotis: Fazė 4 — Funkcinis testavimas, defektų atskleidimas ir taisymas

## Kontekstas

Tai ketvirta ir paskutinė pagrindinė projekto fazė. Pirmosios trys fazės pastatė multi-tenant Android MDM sprendimą Lietuvos kalėjimų tarnybai (LKT — NIS2 esminis subjektas) su SIEM integracijomis, Entra ID SSO ir saugumo audit'u. **Sprendimas niekada nebuvo pilnai funkcionaliai ištestuotas iš vartotojo perspektyvos.** Tai yra Fazės 4 darbas.

Dirbk **autonomiškai kaip QA inžinierius** ir tester'is: sukurk test planą, atlik testus iš vartotojo perspektyvos, dokumentuok defektus, taisyk juos iteratyviai, pakartok testus (regression), sugeneruok galutinę ataskaitą.

**Pirminis lūkestis:** šitas pirmas funkcinis testavimas tikriausiai atskleis **10-30 defektų**. Tai yra **NORMALU** ir reiškia kad testavimas veikia gerai. Tikslas — po taisymo turėti **< 3 known issues** ir 95%+ test pass rate.

Klausimų vartotojui neklausk — sprendimus priimk pats. Klausimas tinkamas **TIK** jei rasi 10+ CRITICAL defektų vienu metu — tada perspėk vartotoją prieš tęsiant taisymą.

---

## 0. Pirmas žingsnis — patikrink sprendimo būklę

```bash
cd /c/Code/MDM

# Patikrink git būklę
git log --oneline -10
git status

# Patikrink ar yra reference/ katalogas su LKT TIS dokumentais
ls reference/

# Paleisk sprendimą (jei dar neveikia)
make up
sleep 30
docker compose ps

# Sveikatos patikrinimai
curl -k https://localhost/healthz
curl -k https://localhost/readyz
```

Visi konteineriai turi būti `Up (healthy)`. Jei kažkur nesveika — pirma sutaisyk, tada eik prie testavimo.

---

## 1. Technologijų rinkinys testavimui

### 1.1 Pagrindiniai įrankiai (autonomiškai įsidiek)

| Įrankis | Paskirtis | Diegimas |
|---|---|---|
| **Playwright** | UI automatizacija (browser, click, type, screenshot) | `npm install -D @playwright/test`, `npx playwright install chromium firefox` |
| **Newman** | REST API testai (Postman collections runner) | `npm install -g newman` arba Docker `postman/newman` |
| **Jest** | Backend integraciniai testai (jau yra projekte) | — |
| **k6** | Performance testai (lengvi load testai) | Docker `grafana/k6` |
| **autocannon** | Quick HTTP benchmark | `npm install -g autocannon` |

### 1.2 Test katalogo struktūra

Sukurk:

```
tests/
├── functional/
│   ├── playwright/           # UI automation testai
│   │   ├── 01-onboarding.spec.ts
│   │   ├── 02-tenant-mgmt.spec.ts
│   │   ├── 03-policies.spec.ts
│   │   ├── 04-devices.spec.ts
│   │   ├── 05-audit.spec.ts
│   │   ├── 06-sso.spec.ts
│   │   ├── 07-localization.spec.ts
│   │   └── playwright.config.ts
│   ├── api/                  # REST API testai
│   │   ├── postman-collection.json
│   │   └── env.json
│   ├── integration/          # Multi-modulių integraciniai
│   │   ├── siem-forwarding.spec.ts
│   │   ├── audit-worm.spec.ts
│   │   └── backup-restore.spec.ts
│   └── performance/          # k6 testai
│       ├── load-100-devices.js
│       ├── audit-search-10k.js
│       └── concurrent-sessions.js
└── screenshots/              # Bug evidence
```

---

## 2. Test scenarijai (privalomi)

Vykdyk **VISUS** žemiau išvardintus test cases. Kiekvienam — užfiksuok rezultatą (PASS / FAIL / BLOCKED / SKIPPED) ir jei FAIL — sukurk Bug Report.

### 2.1 Onboarding flow (TC-001 → TC-008)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-001 | `make init` pirmas paleidimas | SUPER_ADMIN sukurta, slaptažodis spausdintas |
| TC-002 | SUPER_ADMIN login (be MFA) | Priverstinis MFA setup ekranas |
| TC-003 | MFA setup su Google Authenticator suderinama (TOTP QR scan + 6 skaitm.) | Sėkmingas login po MFA |
| TC-004 | Login su neteisingu slaptažodžiu | Klaidos pranešimas, ne 500 |
| TC-005 | 5 nesėkmingi login bandymai | Account lockout 15 min |
| TC-006 | Sesijos timeout po 15 min idle | Auto logout |
| TC-007 | Logout veikia, sesija revoke'inta | Token nebeveikia |
| TC-008 | Password reset flow | Email siunčiamas (mock SMTP OK) |

### 2.2 Multi-tenant izoliacija (TC-010 → TC-019)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-010 | Sukurti tenant "LKT-test-A" (slug, name) | Sukurta, schema sukurta DB |
| TC-011 | Sukurti tenant tuo pačiu slug | Validation error, neleidžia |
| TC-012 | Sukurti TENANT_ADMIN tenant A | Sukurta, gali įsiloginti |
| TC-013 | Sukurti tenant B + TENANT_ADMIN B | Sukurta |
| TC-014 | Tenant A admin bando URL `/api/tenants/B/devices` | 403 Forbidden |
| TC-015 | Tenant A admin manipuliuoja JWT su tenant_id=B | 403 (server validuoja) |
| TC-016 | SUPER_ADMIN bando matyti tenant A turinį (devices) | 403 (ADR-012) |
| TC-017 | SUPER_ADMIN gali matyti tenant metaduomenis | 200 OK |
| TC-018 | Trinant tenant A — visas turinys izoliuotai pašalintas | Schema drop'inama, B nepaliesta |
| TC-019 | Audit log atskirtas per tenant | A nemato B audit'o |

### 2.3 Politikos valdymas (TC-020 → TC-029)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-020 | Sukurti kiosk politiką (Chrome only) | Generuojamas validus AMAPI Policy JSON |
| TC-021 | Politika su neteisingu JSON | Validation error, aiškus pranešimas |
| TC-022 | Editing politikos — versionavimas | Saugoma nauja versija, sena pasiekiama |
| TC-023 | Export politikos į JSON failą | Atsisiunčiamas validus failas |
| TC-024 | Import politikos iš JSON | Sėkmingas import, validation pirma |
| TC-025 | Pridėti programą iš managed Google Play katalogo (mock) | Atsiranda app catalog'e |
| TC-026 | Politikos priskyrimas įrenginių grupei | Įrenginiai gauna naują politiką |
| TC-027 | Network politika (Wi-Fi SSID whitelist) | JSON correct format |
| TC-028 | OS update politika (WINDOWED 02:00-05:00) | Validūs AMAPI laukai |
| TC-029 | Politikos trynimas — įrenginiai grįžta į default | Default politika taikoma |

### 2.4 Įrenginių valdymas (TC-030 → TC-039)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-030 | QR enrollment token generavimas | PNG + spausdinamas PDF atsisiunčiama |
| TC-031 | Token TTL (1 val.) baigias | Nebeveikia po expiration |
| TC-032 | Token one-time use vs multi-use | Vienkartinis blocked po panaudojimo |
| TC-033 | Bulk enrollment 10 įrenginių CSV | Visi tokens generuojami |
| TC-034 | Bulk enrollment 100 įrenginių CSV | < 30 sek, visi sukuriami |
| TC-035 | Bulk CSV su klaidomis (blogi IMEI) | Skipped invalid rows, sėkmingi sukurti |
| TC-036 | Mock device "registration" per AMAPI mock | Įrenginys atsiranda sąraše |
| TC-037 | Komanda LOCK — audit log fiksuoja | Log įrašas yra |
| TC-038 | Komanda WIPE (factory reset) | Patvirtinimo dialog, audit |
| TC-039 | Įrenginio statusas (baterija, OS, patch level) | Rodomas UI (mock data) |

### 2.5 Vartotojai ir teisės (TC-040 → TC-049)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-040 | TENANT_VIEWER bando POST/PUT/DELETE | 403 (read-only) |
| TC-041 | TENANT_OPERATOR gali matyti viską, keisti politikas | Veikia |
| TC-042 | TENANT_ADMIN gali sukurti vartotojus | Veikia |
| TC-043 | Slaptažodis < 14 simbolių | Reject |
| TC-044 | Slaptažodis be didžiosios/skaitmens | Reject |
| TC-045 | Password history (paskutiniai 5) | Negalima reuse |
| TC-046 | Vartotojo deaktyvavimas | Login blocked, sesija revoked |
| TC-047 | Rolės pakeitimas — audit įrašas | Yra audit log |
| TC-048 | Vartotojo trinimas | Soft delete, audit'as išlieka |
| TC-049 | TOTP MFA reset by admin | Naujas QR generojamas |

### 2.6 Audit log (TC-050 → TC-059)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-050 | Visi reikšmingi veiksmai fiksuojami | UI, login, CRUD, komandos |
| TC-051 | WORM apsauga: UPDATE/DELETE tiesiogiai DB | Permission denied |
| TC-052 | Filtravimas pagal datą (last 24h, 7d, 30d) | Veikia |
| TC-053 | Filtravimas pagal actor user | Tik to vartotojo veiksmai |
| TC-054 | Filtravimas pagal action type | Tik konkretus action |
| TC-055 | CSV eksportas | Failas + SHA-256 manifest |
| TC-056 | JSON eksportas | Validus JSON, manifest |
| TC-057 | Pagination (didelis log) | 50 įrašų per puslapį, navigacija |
| TC-058 | Search pagal resource ID | Konkretaus resource istorija |
| TC-059 | SECURITY_EVENT kategorijos atskyrimas | Atskira sekcija/filter |

### 2.7 SIEM integracija (mock) (TC-060 → TC-069)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-060 | Konfigūruoti Sentinel mock per UI | Saugoma, encrypted DB |
| TC-061 | Test connection mygtukas | Mock atsako sėkmingai |
| TC-062 | Sukelti audit event, mock Sentinel gauna payload | Validus Logs Ingestion formatas |
| TC-063 | Konfigūruoti FortiSIEM mock | Saugoma |
| TC-064 | Audit event → mock syslog server gauna | RFC 5424 + JSON MSG |
| TC-065 | Dual forwarding (abu aktyvūs) | Abi gauna |
| TC-066 | Vienas adapter failina (mock klaidą) | Kitas tęsia, DLQ įrašas |
| TC-067 | DLQ įrašai matomi UI | Sąrašas su retry mygtuku |
| TC-068 | Batch size konfigūracija | 100 events per batch (default) |
| TC-069 | Flush interval (30s default) | Buffer flush'inamas |

### 2.8 SSO (mock Entra ID) (TC-070 → TC-079)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-070 | SSO_MODE=enabled — login button atsiranda | "Prisijungti su LKT paskyra" |
| TC-071 | OIDC flow per mock IdP | Sėkmingas authorization code |
| TC-072 | Callback su valid token | Login sėkmingas |
| TC-073 | JIT provisioning naujam vartotojui | Sukurtas su default role |
| TC-074 | Group mapping → TENANT_ADMIN role | Teisinga rolė priskirta |
| TC-075 | amr=mfa claim — MFA praleistas | Tiesiai į dashboard |
| TC-076 | Neleistinos grupės narys | Access denied su pranešimu |
| TC-077 | SUPER_ADMIN local login (break-glass) | Veikia nepriklausomai nuo SSO |
| TC-078 | SSO_MODE=disabled — local login only | OIDC button paslėptas |
| TC-079 | Token expiration — refresh flow | Veikia |

### 2.9 Lokalizacija (TC-080 → TC-085)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-080 | LT default kalba | Visi UI elementai LT |
| TC-081 | EN perjungimas | Pilnas perjungimas, jokių mišinių |
| TC-082 | LT diakritiniai simboliai | ą, č, ę, ė, į, š, ų, ū, ž rodomi |
| TC-083 | Datų formatas LT (2026-05-14) | ISO format, ne US |
| TC-084 | Valiutos/skaičių formatai LT (1 000,50) | Lietuviškas formatavimas |
| TC-085 | Klaidos pranešimai LT | Aiškūs, ne developer žargonas |

### 2.10 UI/UX (TC-090 → TC-099)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-090 | Responsive 1920x1080 (desktop) | Pilnai veikia |
| TC-091 | Responsive 1366x768 (laptop) | Pilnai veikia |
| TC-092 | Responsive 1024x768 (tablet) | Pilnai veikia, gal sidebar collapsed |
| TC-093 | Tab navigacija per visus laukus | Loginis ordering |
| TC-094 | Loading states (spinner) | Rodoma per ilgas operacijas |
| TC-095 | Error messages aiškūs ir LT | Ne "Internal Server Error" |
| TC-096 | Success notifications (toast) | 3 sek, dingsta |
| TC-097 | Browser back button | Navigacija veikia |
| TC-098 | Refresh page mid-task | State išsaugomas arba aiškiai prarandamas |
| TC-099 | Chrome + Firefox + Edge | Veikia visose (Playwright multi-browser) |

### 2.11 Backup/Restore (TC-100 → TC-104)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-100 | `make backup` paleidžia pg_dump | Backup failas sukurtas |
| TC-101 | Backup GPG šifravimas | `file backup.gpg` → "GPG encrypted" |
| TC-102 | `make restore` su backup'u | DB atstatyta |
| TC-103 | Restore validacija (po atstatymo) | Tenant'ai egzistuoja |
| TC-104 | Backup retention (30 d. default) | Seni backup'ai išvalomi |

### 2.12 Performance ir scale (TC-110 → TC-114)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-110 | 100 įrenginių sąraše | UI < 2 sek load |
| TC-111 | 10,000 audit įrašų filter | Atsako < 2 sek |
| TC-112 | 50 concurrent users (k6) | Be klaidų, p95 < 500ms |
| TC-113 | API rate limit (100 req/min) | 101'as → 429 |
| TC-114 | Memory baseline po 1 val. | < 1GB backend container |

### 2.13 Negative scenarios (TC-120 → TC-129)

| ID | Scenarijus | Tikimasi |
|---|---|---|
| TC-120 | SQL injection bandymas search'e | Atmesta, ne SQL error |
| TC-121 | XSS `<script>` vartotojo varde | Escape'inta UI'e |
| TC-122 | CSRF be tokeno | 403 |
| TC-123 | Large payload (100 MB) | 413 |
| TC-124 | Deeply nested JSON | Atmesta |
| TC-125 | Negaliojantis JWT signature | 401 |
| TC-126 | Expired JWT | 401 |
| TC-127 | Negaliojantis URL `/api/foo/bar` | 404, ne stack trace |
| TC-128 | Concurrent edit (race condition) | Optimistic locking arba last-write-wins |
| TC-129 | Network drop mid-request | UI atstatomas |

---

## 3. Bug Report formatas

Visus rastus defektus rašyk į `docs/testavimas/defektai.md`:

```markdown
## BUG-001: <Trumpas pavadinimas>

- **Severity:** CRITICAL | HIGH | MEDIUM | LOW | TRIVIAL
- **Priority:** P1 (blocker) | P2 (must fix) | P3 (should fix) | P4 (nice to fix)
- **Test Case:** TC-XXX
- **Component:** Frontend | Backend | Database | DevOps | Documentation
- **Environment:** Browser/OS/Docker versions

**Steps to reproduce:**
1. ...
2. ...
3. ...

**Expected behavior:**
...

**Actual behavior:**
...

**Screenshot:** `tests/screenshots/bug-001.png`

**Relevant logs:**
```
... log fragment ...
```

**Root cause analysis (po analizės):**
...

**Fix applied:**
- File(s): ...
- Commit: <hash>

**Status:** OPEN | IN_PROGRESS | FIXED | DEFERRED | WONTFIX | DUPLICATE
**Regression test:** PASS | FAIL | PENDING
```

### 3.1 Severity klasifikacija

- **CRITICAL** — Sprendimas neveikia, duomenų praradimas, saugumo spraga, multi-tenant izoliacija sulaužyta
- **HIGH** — Pagrindinė funkcija neveikia, work-around sunkus
- **MEDIUM** — Funkcija veikia su klaidomis, work-around galimas
- **LOW** — Kosmetinė klaida, neaiškumas, prastas UX
- **TRIVIAL** — Tipografika, formuluotės, neminor UI niuansai

### 3.2 Taisymo politika

- **CRITICAL** — taisyk iškart, nelaikink kitų testų
- **HIGH** — taisyk po dabartinio test bloko
- **MEDIUM** — taisyk po visų test case'ų pabaigos
- **LOW/TRIVIAL** — taisyk jei greitai, kitaip dokumentuok DEFERRED

---

## 4. Vykdymo planas

### Fazė 4.1 — Setup ir test plan (30-60 min)

1. Įdiek įrankius (Playwright, Newman). Patikrink ar Docker'is leidžia browser headless mode.
2. Sukurk `docs/testavimas/test-planas.md` su VISŲ test cases sąrašu (133 TC), kiekvienas su statusu "NOT_STARTED".
3. Sukurk `tests/functional/` katalogo struktūrą (žr. skiltį 1.2).
4. Sukurk Playwright config'ą su 3 browser'iais (Chromium, Firefox, WebKit jei veikia).
5. Sukurk pirmąjį "smoke test" — login flow per Playwright. Užtikrink kad veikia prieš pradedant masinį testavimą.

### Fazė 4.2 — Test vykdymas (3-6 val.)

Vykdyk test cases **eilės tvarka** (TC-001 → TC-129). Kiekvienam:

1. **Atlik veiksmus** (UI per Playwright, API per Newman, integracija per Jest)
2. **Užfiksuok screenshot** kritinėse vietose
3. **Žymėk PASS/FAIL** test-planas.md
4. **Jei FAIL** — sukurk bug report iškart
5. **Tęsk** prie kito test case (NEtaisyk dabar, nebent CRITICAL ir blokuoja kitus testus)

**Time-boxing:** jei vienas test case užtrunka > 15 min — žymėk BLOCKED su priežastimi ir tęsk. Negali užstrigti vienam dalyke.

**Status update kas 20 test cases:** trumpa žinutė į `docs/testavimas/progress.md`:
```
TC-020 atlikta. Pass: 15, Fail: 4, Blocked: 1. Tęsiu prie TC-021.
```

### Fazė 4.3 — Defektų taisymas (3-6 val.)

Prioritetas: **CRITICAL → HIGH → MEDIUM → LOW**

Kiekvienam defektui:

1. **Root cause analysis** — kur ir kodėl problema
2. **Pataisyk kodą** su minimal change
3. **Pakartok susijusį test case** — verify fix
4. **Pažymėk BUG kaip FIXED** + commit hash
5. **Git commit** atskirai kiekvienam fix'ui:
   ```
   fix: BUG-007 audit log filter sulauzdo, kai ivedami specialus simboliai
   ```

**Jei rastas defektas nesutaisomas (architektūrinė problema):**
- Žymėk DEFERRED su justification
- Dokumentuok DECISIONS.md su naujum ADR
- Pridėk į `docs/testavimas/atidetos-problemos.md` su workaround

### Fazė 4.4 — Regression testing (1-2 val.)

Po **visų fix'ų**:

1. Paleisk **VISUS** test cases iš naujo (ne tik tuos kurie buvo FAIL)
2. Verify kad taisymai nesulaužė kažko kito
3. Užtikrink kad nauji failures nesusiję su fix'ais
4. Jei regression rasta — taisyk ir kartok

### Fazė 4.5 — Test reportai (45 min)

Sukurk **du dokumentus**:

**`docs/testavimas/test-ataskaita.md`** (detali, 10-20 psl.):
1. Vykdomoji santrauka
2. Test environment (versijos, hardware, browser'ai)
3. Test coverage lentelė (visi 133 TC su statusu)
4. Defektų suvestinė pagal severity
5. Defektų gyvavimo ciklas (rasta → fix → regression PASS)
6. Žinomi apribojimai (mock mode ribos, deferred items)
7. Performance baseline (k6 rezultatai)
8. Rekomendacijos prieš production diegimą
9. Test artefaktai (screenshot, log, video sąrašas)
10. Sąrašas atidėtų bug'ų su justify

**`docs/testavimas/test-ataskaita-santrauka.md`** (executive summary, 1-2 psl.):
- LKT vadovybei
- LT, dalykinis stilius
- Pass rate, CRITICAL fix'inta, deferred count
- Bendras vertinimas: ar tinka production diegimui?

### Fazė 4.6 — Git commit ir baigtis

```bash
git add .
git commit -m "Phase 4 complete: functional testing + bug fixes ($(date +%Y-%m-%d))"
git log --oneline -10
```

Pateik **galutinę ataskaitą** žinutėje:
- Test cases: X/133 PASS, Y FAIL → Z FIXED, W DEFERRED
- Defektų rasta: A CRITICAL, B HIGH, C MEDIUM, D LOW
- Defektų ištaisyta: vis su commit hash'ais
- Pass rate prieš fix'us: X%
- Pass rate po fix'ų: Y% (siekiama 95%+)
- /cost rezultatas

---

## 5. Sėkmės kriterijai

- [ ] Visi 133 test cases įvykdyti (PASS/FAIL/BLOCKED dokumentuoti)
- [ ] **≥ 95% PASS rate** po fix'ų (siekiamas)
- [ ] **Visi CRITICAL** defektai ištaisyti
- [ ] **HIGH** defektai ištaisyti arba dokumentuoti su workaround
- [ ] `docs/testavimas/test-planas.md` užpildyta
- [ ] `docs/testavimas/defektai.md` su visais radiniais
- [ ] `docs/testavimas/test-ataskaita.md` ir `test-ataskaita-santrauka.md` LT
- [ ] Screenshot'ai `tests/screenshots/` su bug evidence
- [ ] Visi taisymai užfiksuoti git commit'ais (viena fix = vienas commit)
- [ ] Regression testai PASS po fix'ų
- [ ] Performance baseline užfiksuotas
- [ ] CLAUDE.md atnaujintas su Fazė 4 informacija

---

## 6. Apribojimai ir žinomos ribos

### 6.1 Mock mode ribos

- **AMAPI mock** — realių Android įrenginių testavimas neįmanomas. Mock'as imituoja enrollment + commands, bet realaus device behavior nepamatysi. Test cases TC-036, TC-037, TC-038 tikrina TIK kad backend siunčia teisingas komandas, ne kad device jas vykdo.
- **Sentinel mock** — payload validacija OK, bet realus ingestion į Azure netestuojamas.
- **Entra ID OIDC mock** — flow logika OK, bet su realiu Entra ID gali atsirasti niuansų.
- **Email/SMTP mock** — TC-008 password reset email mocked.

### 6.2 Self-signed TLS

Browser rodys "Not secure" įspėjimą. Playwright config'e nustatyk `ignoreHTTPSErrors: true`.

### 6.3 Performance ribos

- k6 testai bus simuliuojami iš tos pačios mašinos — realistinis tinklo latency netestuojamas
- 50 concurrent users yra **simuliuotas** load, ne real production load
- Memory baseline gali skirtis kitam hardware

### 6.4 LKT realių duomenų nėra

Test'ai naudoja sintetinius duomenis. Real LKT vartotojų valdymas, real device fleet, real Sentinel tenant — atidėta production diegimui.

---

## 7. Specifinė pastaba — apriboti kontekstą efektyviai

Šis projektas dabar yra **didelis** (52k+ eilučių kodo, 4 fazės, 30+ docs). Kontekstas pildysis greitai.

**Optimizacijos:**

1. **Nerašyk testus į vieną didelį failą** — skirstyk pagal funkcionalumą
2. **Naudok sub-agentus** test vykdymui kategorijomis (Playwright agent, API agent, k6 agent paraleliai)
3. **Jei context pildosi** — `/compact` kai pereiname tarp Fazės 4.X žingsnių
4. **Bug fix sesijos** — viena sesija = viena bug kategorija, nesumaišyk

**Sub-agent paraleliam darbui (per Task tool):**

- **Sub-agent A:** UI Playwright testai (TC-001 → TC-099)
- **Sub-agent B:** API Newman testai (visi REST endpoint'ai)
- **Sub-agent C:** Integration testai (SIEM, SSO, audit)
- **Sub-agent D:** Performance testai (k6)
- **Sub-agent E:** Bug fix'ų implementacija (po test vykdymo)

Pagrindinis agentas (tu) koordinuoji, agreguoji rezultatus, palaiko bug tracking.

---

## 8. Apytikslis biudžetas

- **Trukmė:** 8-14 val. wall time (priklauso nuo defektų kiekio)
- **Kaina:** $40-100 (priklauso nuo iteracijų)
- **Tokens:** ~500k-1M (didelis projektas)

**Jei kaina viršija $100** ir dar nebaigtas darbas — sustabdyk, perspėk vartotoją, pasiūlyk:
- (a) tęsti su Sonnet 4.6 (pigiau)
- (b) sumažinti scope (atsisakyti TC-110+ performance)
- (c) baigti čia su esama būkle

---

## 9. Kritiniai stop conditions

**SUSTOK ir praneški vartotojui jei:**

1. **10+ CRITICAL defektai** vienoje sesijoje — sprendimas tikriausiai turi gilesnių problemų, ne tik bug'ų
2. **Multi-tenant izoliacija sulaužyta** (TC-014, TC-015, TC-016 fail) — saugumo blocker, reikia rimto sprendimo
3. **Audit WORM nepadeda** (TC-051 fail) — KSRA compliance broken
4. **Build sulūžęs po fix'o** ir negali atstatyti — riski production
5. **Kaina viršijo $150** — biudžeto saugiklis

Kitais atvejais — tęsk autonomiškai pagal planą.

---

## 10. Po Fazės 4 — kas toliau

Po sėkmingo Fazės 4 užbaigimo, LKT pristatymo paketas bus pilnai paruoštas:

- ✅ Veikianti sprendimo versija (Fazės 1-3)
- ✅ Saugumo audit'as (Fazė 3)
- ✅ Funkcinis QA validavimas (Fazė 4)
- ✅ Atestacijos dokumentai (Fazės 3-4)
- ✅ Pilna LT dokumentacija
- ✅ Defektų ir taisymų istorija git'e

**LKT pristatyme galima drąsiai sakyti:** "Sprendimas pereit pilną funkcinį QA — X% pass rate, Y defektai ištaisyti, Z žinomi apribojimai dokumentuoti."

---

**Pradėk dabar.** Sekos: 0 → 4.1 → 4.2 → 4.3 → 4.4 → 4.5 → 4.6. Nesustok kol visi sėkmės kriterijai įvykdyti (arba pasiektas stop condition).
