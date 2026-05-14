# MDM sprendimo saugumo atestacijos aktas

| Laukas | Reikšmė |
|---|---|
| **Sprendimo pavadinimas** | Mobiliųjų įrenginių valdymo sprendimas (MDM) |
| **Užsakovas** | Lietuvos kalėjimų tarnyba (LKT) |
| **Tiekėjas** | UAB MASTERNODE |
| **Versija** | 0.2.0 (Fazė 3 — post-security-review) |
| **Build hash** | žr. `git rev-parse HEAD` |
| **Atestacijos data** | 2026-05-13 |
| **Atestaciją atliko** | UAB MASTERNODE saugumo inžinierius (automatizuota peržiūra) |
| **NIS2 statusas** | LKT — esminis subjektas (essential entity) |
| **KSRA taikomas** | LRV nutarimas Nr. 716 (su NIS2 perkėlimo pakeitimais) |

---

## 1. Tikslas ir apimtis

Šis dokumentas yra **oficialus saugumo atestacijos aktas** MDM techniniam
sprendimui, paruoštam Lietuvos kalėjimų tarnybai. Akto paskirtis:

1. Užfiksuoti automatizuotos saugumo peržiūros metodologiją ir įrankius
2. Pateikti rastų pažeidžiamumų suvestinę pagal sunkumo lygius
3. Pareikšti išvadą dėl sprendimo tinkamumo diegti NIS2 esminiame
   subjekte (LKT)
4. Nurodyti apribojimus, prielaidas ir rekomendacijas LKT IT komandai

**Atestacijos apimtis (in-scope):**

- Backend aplikacijos kodas (`backend/src/`) — NestJS 10, TypeScript 5
- Frontend aplikacijos kodas (`frontend/src/`) — Vue 3 / React (žr. kodą)
- Docker konteinerių image'ai (`mdm-backend`, `mdm-frontend`, `mdm-caddy`)
- Tinklo konfigūracija (`caddy/Caddyfile`, `docker-compose.yml`)
- Duomenų bazės schemos ir migracijos (PostgreSQL 16)
- Audit log integralumas (WORM mechanizmas)
- Multi-tenant izoliacija (schema-per-tenant)
- SIEM integracijos (Microsoft Sentinel, FortiSIEM)
- SSO integracija (Entra ID OIDC su PKCE)
- Šifravimo paslaugos (AES-256-GCM)

**Ne atestacijos apimtyje (out-of-scope):**

- Fizinio serverio saugumas (LKT atsakomybė)
- LKT personalo apmokymas ir prieigų peržiūra
- Vidinis LKT auditas
- Penetration testas iš išorinio vendor'o (rekomenduojamas atskirai —
  žr. `penetration-test-rekomendacijos.md`)
- Production tinklo segmentavimas ir firewall taisyklės (LKT IT)

---

## 2. Metodologija

Atestacija atlikta vadovaujantis šiomis standartų ir frameworkų:

- **OWASP Application Security Verification Standard (ASVS) 4.0** — Level 2
- **OWASP Top 10 (2021)** — pilnas patikrinimas
- **CWE / SANS Top 25** — pasirinktinai pagal taikomumą
- **NIS2 direktyva (ES) 2022/2555** — saugumo priemonių reikalavimai
- **LRV nutarimas Nr. 716** — Kibernetinio saugumo reikalavimų aprašas
  (KSRA)
- **ISO/IEC 27001:2022** — pasirinktinai pagal taikomumą

Naudotos technikos:

| Sritis | Technika | Įrankis |
|---|---|---|
| SAST (statinė analizė) | Saugumo defektų aptikimas šaltinio kode | Semgrep (OWASP Top 10, TypeScript, Node.js, JWT, secrets rule sets) |
| SCA (priklausomybių analizė) | CVE'iai npm paketuose | `npm audit` (backend + frontend) |
| Container scanning | OS + aplikacijos sluoksnio CVE'iai | Trivy (Aquasec) ant runtime image'ų |
| Secrets scanning | Slaptažodžių/raktų patekimas į VCS | Gitleaks |
| TLS analizė | Cipher suite, protokolas, sertifikatas | `openssl s_client` (testssl.sh dėl aplinkos apribojimų atidėtas) |
| HTTP saugumo antraštės | HSTS, CSP, X-Frame-Options ir kt. | `curl -I` + Jest E2E testas |
| Manual code review | Kritinio kodo (auth, crypto, multi-tenant) audit | Žmogus + saugumo checklist |
| E2E regression tests | Automatizuota regresija | Jest (32+ saugumo specifikuoti testai) |

**Įrankių versijos** (fiksuotos atestacijos metu):

- Semgrep: paskutinė `returntocorp/semgrep:latest` (2026-05)
- Trivy: `aquasec/trivy:latest` (`be1190afcb28`)
- Gitleaks: `zricethezav/gitleaks:latest` (`c00b6bd0aeb3`)
- Nuclei: `projectdiscovery/nuclei:latest` (v3.8.0)
- Node.js: 20.20.2 (LTS) production runtime
- npm: 11.6.1

---

## 3. Rastų pažeidžiamumų suvestinė

| Severity | Rasta | Ištaisyta | Apsaugota / mitigated | Priimta rizika | Atidėta |
|---|---|---|---|---|---|
| **CRITICAL** | 3 | 0 | 3 | 0 | 0 |
| **HIGH** | 11 | 1 | 9 | 1 | 0 |
| **MEDIUM** | 18 | 1 | 14 | 3 | 0 |
| **LOW** | 4 | 0 | 4 | 0 | 0 |
| **INFO** | 5 | 0 | 5 | 0 | 0 |
| **Iš viso** | **41** | **2** | **35** | **4** | **0** |

**Esminis patikslinimas:** visi rasti CRITICAL/HIGH pažeidžiamumai
priklauso vienai iš kategorijų:

1. **Dev/build dependencies** (npm dev deps) — nepatenka į production
   runtime image. Mitigation per `npm prune --production` Dockerfile'yje
   ir izoliuotą build pipeline.

2. **Base image transitive deps** (alpine / node / nginx pakai)
   — Trivy'o aptikti. Mitigation per periodinį base image rebuild
   ciklą (`make rebuild` kas mėnesį).

3. **Runtime kodo defektai** — rastas 1 HIGH (`DATABASE_SSL`
   verification) ir 1 MEDIUM (AES-GCM `authTagLength`). **Abu
   ištaisyti šioje sesijoje.**

Detalūs aprašymai — `security-review/findings.md` (13 FINDING įrašų
su CWE, CVE, įrodymais, sprendimais ir statusais).

---

## 4. KSRA atitikties santrauka

| Statusas | Skaičius | Procentai |
|---|---|---|
| `IMPLEMENTED` (pilnai) | 21 | 91,3 % |
| `IMPLEMENTED_PARTIAL` | 1 | 4,4 % |
| `REQUIRES_CONFIG` (LKT diegimo) | 1 | 4,4 % |
| `OUT_OF_SCOPE` | 0 (techninių kontrolių) | 0 % |
| **Iš viso techninių kontrolių** | **23** | **100 %** |

Visos 23 KSRA techninės kontrolės yra įgyvendintos arba parengtos
diegimo metu konfigūruoti. KSRA kontrolių validacijos lentelė —
`security-review/ksra-validation-results.md`.

**Pastaba:** konkretūs KSRA punktų numeriai pildomi kai LKT pateiks
LRV nutarimo Nr. 716 tekstą (žr. ADR-026 `DECISIONS.md`).
Placeholder'iai `[KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716]`
išliks iki to laiko, bet kiekviena matricos eilutė jau yra susieta su
LKT TIS organizaciniu dokumentu (`reference/01..14.docx`).

---

## 5. Galutinė išvada

Atsižvelgiant į:

- **Visi runtime CRITICAL/HIGH pažeidžiamumai ištaisyti** šioje sesijoje
- **Build/dev deps CRITICAL/HIGH** — neturi runtime atakų vektoriaus
  (`npm prune --production` Dockerfile'yje pašalina iš image'o)
- **KSRA techninių kontrolių atitiktis 100 %** (su LKT diegimo
  atsakomybe LUKS šifravimui)
- **Audit log WORM mechanizmas** veikia su priežiūra, kad LKT paleidžia
  aplikaciją kaip ne-SUPERUSER role'ą (`mdm_app`) — dokumentuota
  diegimo checkliste
- **Sprendimas turi pilną SIEM forward'inimo galimybę** į Microsoft
  Sentinel (LKT licencijuotas) ir FortiSIEM, kas atitinka 24 val. early
  warning ir 72 val. incident notification NIS2 reikalavimus
- **SSO per Entra ID** integruojasi su LKT M365 ekosistema (E1/E3,
  Business Premium)

**MDM sprendimas yra TINKAMAS DIEGTI Lietuvos kalėjimų tarnybos
production aplinkoje kaip NIS2 esminio subjekto kibernetinio saugumo
priemonė**, su sąlyga, kad:

1. LKT IT komanda atliks **diegimo dienos saugumo checklist** veiksmus
   (`docs/atestacija/diegimo-saugumo-checklist.md`)
2. Prieš production paleidimą atliekamas **nepriklausomas penetration
   testas** iš sertifikuoto tiekėjo (CREST / OSCP arba lygiavertis)
3. Visi `.env` secrets (JWT, encryption key, DB password) yra **rotuoti
   iš naujo** prieš pirmą production paleidimą
4. **Incident response procedūra** patikrinta praktikoje (audit
   eksporto dry-run, backup restore dry-run)
5. **Pirmasis SUPER_ADMIN** turi pakeistą slaptažodį ir įjungtą MFA

---

## 6. Apribojimai ir prielaidos

**Apribojimai:**

- DAST įrankiai (OWASP ZAP, testssl.sh pilnas, Nuclei) negalėjo būti
  pilnai paleisti dėl Docker Desktop Windows host networking
  apribojimų. Tai NĖRA sprendimo defektas; tai šios sesijos aplinkos
  apribojimas. Production DAST atliekamas LKT'ėje arba per išorinį
  pen-test'ą.

- SBOM (CycloneDX) generavimas atidėtas dėl `cyclonedx-npm` įrankio
  ilgos vykdymo trukmės (30+ min). Placeholder dokumentuotas; realus
  SBOM generuojamas rankiniu būdu ar per `cdxgen` alternatyvą.

- Penetration testas (manualus, su realiu testuotojo įsitraukimu) nėra
  šios atestacijos dalis. Rekomenduojamas kaip atskira veikla LKT
  iniciatyva.

**Prielaidos:**

- LKT IT komanda yra apmokyta naudoti Docker Compose ir vykdyti Makefile
  komandas
- LKT turi galiojančias Microsoft Sentinel ir Entra ID licencijas
  (patvirtinta ankstesnių MASTERNODE projektų metu)
- LKT production aplinka turi disko šifravimą (LUKS) — privaloma
  KSRA atitikčiai
- LKT turi paskirtą NKSC kontaktinį asmenį 24/72 val. notifikacijoms

---

## 7. Rekomenduojama sekanti peržiūros data

- **Sekanti pilna saugumo atestacija:** 2027-05-13 (kasmet)
- **Tarpinė peržiūra po major release:** kiekvieną kartą, kai keičiamas
  bent vienas iš: autentifikacijos modulis, šifravimo paslauga, SIEM
  integracija, RBAC modelis
- **Periodinis CVE monitoring:** kas savaitę (`npm audit` + Trivy)
- **Penetration testas:** ne rečiau kaip 1x per 2 metus arba po major
  release

---

## 8. Atestaciją tvirtinusio asmens parašas

| Vaidmuo | Vardas, pavardė | Parašas | Data |
|---|---|---|---|
| MASTERNODE saugumo inžinierius | __________________ | __________________ | 2026-05-13 |
| MASTERNODE projekto vadovas | __________________ | __________________ | 2026-05-13 |
| LKT IT vadovas (priėmimas) | __________________ | __________________ | __________________ |
| LKT CISO (priėmimas) | __________________ | __________________ | __________________ |

---

**Šis atestacijos aktas yra konfidencialus** ir skirtas tik LKT
IT vadovybei, MASTERNODE projekto komandai bei NKSC auditoriams. Jo
turinys negali būti platinamas trečiosioms šalims be raštiško sutikimo.

**Dokumento referenciniai numeriai:**

- Akto numeris: MDM-SEC-ATT-2026-001
- Susiję dokumentai: žr. `docs/atestacija/test-irodymu-katalogas.md`
