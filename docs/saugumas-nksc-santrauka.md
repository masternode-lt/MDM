# KSRA atitikties vykdomoji santrauka

**Skirta:** LKT generaliniam direktoriui, LKT CISO, LKT IT vadovui,
LKT DPO, MASTERNODE projekto vadovui

**Susijusi pilna matrica:** [saugumas-nksc.md](./saugumas-nksc.md)
**Gap analizė:** [saugumas-nksc-gap-analize.md](./saugumas-nksc-gap-analize.md)
**Diegimo checklist'as:** [saugumas-nksc-deployment-checklist.md](./saugumas-nksc-deployment-checklist.md)

**Versija:** 2.0.0
**Data:** 2026-05-12

---

## 1. Bendra išvada

MDM sprendimas, sukurtas MASTERNODE komandos pagal LKT specifikaciją,
**atitinka esminius KSRA reikalavimus** Lietuvos kalėjimų tarnybai
(NIS2 esminis subjektas). Atitikties matrica padalinta į **13 sričių**
ir aprėpia **88 atskirus reikalavimus**, kurie susieti su konkrečiais
techniniais artefaktais ir LKT TIS organizaciniais dokumentais.

### 1.1 Atitikties statistika

| Statusas              | Eilučių sk. | Procentas |
|-----------------------|-------------|-----------|
| `IMPLEMENTED`         | 58          | 65,9%     |
| `IMPLEMENTED_PARTIAL` | 9           | 10,2%     |
| `REQUIRES_CONFIG`     | 9           | 10,2%     |
| `OUT_OF_SCOPE`        | 9           | 10,2%     |
| `LKT_PROVIDED`        | 3           | 3,4%      |
| **VISO**              | **88**      | **100%**  |

**Bendras techninis padengimas** (IMPLEMENTED + IMPLEMENTED_PARTIAL):
**76,1%**

**Pilnai techniškai dengiama** po LKT konfigūracijos diegimo metu
(IMPLEMENTED + IMPLEMENTED_PARTIAL + REQUIRES_CONFIG): **86,3%**

Likę **13,7%** dengiami:
- 10,2% (`OUT_OF_SCOPE`) — LKT TIS organizaciniais dokumentais
- 3,4% (`LKT_PROVIDED`) — LKT vadovybės sprendimu (CISO paskyrimas,
  NKSC kontaktinis asmuo, DNS administravimo patvirtinimas)

### 1.2 Esminiai sėkmės faktoriai

1. **Multi-tenant izoliacija pagal PostgreSQL schemas** užtikrina
   griežtą duomenų atskyrimą tarp LKT padalinių (jei naudosis MDM
   keletas LKT institucijų).
2. **Audit log WORM principas** garantuoja, kad saugumo įvykiai
   nepakeičiami net SUPER_ADMIN paskyros — atitinka KSRA reikalavimą
   nemodifikuojamų žurnalų.
3. **Microsoft Sentinel integracija per Logs Ingestion API**
   užtikrina, kad visi saugumo įvykiai pasiekia LKT SOC ir gali būti
   stebimi pagal LKT TIS Stebėsenos tvarką.
4. **Entra ID SSO** sutampa su LKT M365 ekosistema (Office 365 E3,
   M365 Business Premium), centralizuoja identitetą.
5. **Šifravimas trijuose sluoksniuose**: TLS 1.2/1.3 perdavime,
   AES-256-GCM jautriems DB laukams, LUKS pilnas disko šifravimas,
   GPG asimetrinis backup'ams.

### 1.3 Likę pagrindiniai rizikų taškai

Net po IMPLEMENTED įgyvendinimo lieka šios rizikų sritys, kurios
**negali būti pilnai padengtos techniniu sprendimu**:

1. **Fizinis serverio saugumas** — LKT atsakomybė (žr. LKT TIS
   `reference/12.Fizines_apsaugos_tvarka.docx`).
2. **Personalo apmokymas ir kibernetinė higiena** — LKT TIS
   `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx`.
3. **Tiekėjų valdymas** — LKT viešųjų pirkimų skyrius,
   `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx`.
4. **Periodinis vartotojų prieigų peržiūros vykdymas (kas 6 mėn.)** —
   LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx`.
5. **NKSC incidentų pranešimo terminų laikymasis** — LKT CISO
   procedūrinis vykdymas (techninė pagalba — `docs/incidentu-procedura.md`).

---

## 2. Sritys ir jų statusas

### 2.1 Pilnai techniškai padengtos sritys (≥ 90% IMPLEMENTED)

- **Priėjimo valdymas** — RBAC, MFA, slaptažodžių politika, rate
  limiting, SSO, break-glass paskyros
- **Kriptografija** — TLS, AES, GPG, raktų rotacija, algoritmų
  inventorius
- **Auditas ir stebėsena** — WORM, SIEM forwarding, retention,
  chain-of-custody
- **MDM specifika** — kiosk, remote wipe, lost mode, compliance
  rules, enrollment
- **Asmens duomenys** — minimalizavimas, subjekto teisės,
  pseudonimizacija

### 2.2 Sritys, kurioms reikia LKT konfigūracijos (REQUIRES_CONFIG)

- **Atsarginės kopijos** — GPG raktų generavimas, off-site
  destinacijos parinkimas
- **Tinklas** — UFW / FortiGate firewall taisyklės, NTP konfigūracija
- **Pažeidžiamumų valdymas** — Trivy CI, Semgrep SAST, Gitleaks
  secrets skenavimo aktyvavimas LKT CI infrastruktūroje
- **Disko šifravimas** — LUKS įjungimas production server'yje

### 2.3 Sritys, dengiamos LKT TIS organizaciniais dokumentais (OUT_OF_SCOPE)

- **Valdymo ir politikos** — `reference/01.TIS_kibernetinio_saugumo_politika.docx`
- **Rizikų valdymas** — `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx`
- **Incidentų komunikacija** — `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx`
- **Žurnalų peržiūra (operacinis)** — `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`
- **BCP** — `reference/05.Veiklos_testinumo_valdymo_tvarka.docx`
- **Backup politika** — `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`
- **Tiekimo grandinė** — `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx`
- **Stebėsenos KPI** — `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`
- **Personalo higiena** — `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx`
- **Kriptografijos politika** — `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`
- **Fizinis saugumas** — `reference/12.Fizines_apsaugos_tvarka.docx`
- **Turto valdymas (politika)** — `reference/13.Turto_valdymo_tvarka.docx`
- **Prieigų valdymas (operacinis)** — `reference/14.Prieigu_valdymo_tvarka.docx`

---

## 3. LKT veiksmai prieš production diegimą (top 10 checklist'as)

Šie veiksmai **turi būti atlikti LKT prieš MDM sprendimo paleidimą
production'e**. Detalė — [saugumas-nksc-deployment-checklist.md](./saugumas-nksc-deployment-checklist.md).

| # | Veiksmas | Atsakingas | Terminas | Prioritetas |
|---|----------|------------|----------|-------------|
| 1 | TLS sertifikatas (Let's Encrypt arba LKT vidaus CA) parengtas; DNS A įrašai `mdm.lkt.lt` rodo į production serverio IP | LKT IT vadovas | 1 sav. prieš | P0 |
| 2 | Production serverio disko šifravimas (LUKS) įjungtas | LKT IT vadovas | 1 sav. prieš | P0 |
| 3 | GPG raktų pora backup'ams sugeneruota; privatus raktas saugomas LKT seife | LKT IT vadovas, LKT CISO | 1 sav. prieš | P0 |
| 4 | NKSC kontaktinis asmuo identifikuotas (24/7 telefonas, el. paštas); įtrauktas į `docs/incidentu-procedura.md` | LKT CISO | 1 sav. prieš | P0 |
| 5 | Microsoft Sentinel DCR sukurta; Service Principal su `Monitoring Metrics Publisher` role'e | LKT IT, LKT SOC | 1 sav. prieš | P0 |
| 6 | Entra ID Service Principal MDM SSO sukurtas; redirect URI sukonfigūruotas | LKT IT | 1 sav. prieš | P1 |
| 7 | LKT firewall (FortiGate ar pan.) outbound whitelist: `googleapis.com:443`, ACME, NTP, Sentinel ingest endpoint | LKT tinklo administratorius | 1 sav. prieš | P0 |
| 8 | LKT NAS arba off-site backup destinacija parengta; SSH key access nustatytas | LKT IT vadovas | 1 sav. prieš | P1 |
| 9 | Pirmas SUPER_ADMIN slaptažodis pakeistas po pirmo prisijungimo; MFA įjungta; recovery kodai saugomi seife | LKT CISO | Diegimo dieną | P0 |
| 10 | LKT vartotojų sąrašas su rolėmis (TENANT_ADMIN, TENANT_OPERATOR, TENANT_VIEWER) suformuluotas; el. pašto adresai patvirtinti | LKT IT vadovas | Diegimo dieną | P1 |

---

## 4. Rizikų santrauka po IMPLEMENTED įgyvendinimo

Net pilnai įgyvendinus visus IMPLEMENTED kontrolinius taškus, lieka
šios **likučio rizikos** (residual risks), kurioms LKT turi pasiruošti:

### 4.1 R-RES-001: AMAPI tiekėjo (Google LLC) nepasiekiamumas

- **Aprašymas:** Google AMAPI nutraukimas arba ilgalaikis sutrikimas
- **Tikimybė:** Maža (Google strateginis Android Enterprise produktas)
- **Poveikis:** Aukštas (negalima keisti politikų, įrenginiai veikia
  paskutinės žinomos politikos režime, bet enrollment'as sutrikęs)
- **Kompensacinis kontrolinis taškas:** Degraded mode dokumentuotas
  `docs/dr-planas.md`; alternatyvos Headwind MDM analizė
  `DECISIONS.md` ADR-002; LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx`
- **LKT veiksmai:** Vidinis SLA su Google (jei įmanoma); periodinis
  alternatyvų vertinimas (kasmet)

### 4.2 R-RES-002: Žmogiškas faktorius (LKT vartotojo klaida)

- **Aprašymas:** TENANT_ADMIN atsitiktinai pažeidžia daugybę įrenginių
  (pvz., wipe komandos klaidingam segmentui)
- **Tikimybė:** Vidutinė
- **Poveikis:** Aukštas (operatyvinis sutrikimas LKT)
- **Kompensacinis kontrolinis taškas:** Double-confirm UI destructive
  actions; audit įrašai; Sentinel alert; UI bulk operacijų ribojimas
- **LKT veiksmai:** Personalo apmokymas pagal LKT TIS
  `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx`;
  prieigų peržiūra

### 4.3 R-RES-003: Insider threat (LKT vidinis kenkėjas)

- **Aprašymas:** LKT darbuotojas su TENANT_ADMIN privilegijomis
  piktnaudžiauja prieiga (pvz., exfiltrate įrenginių sąrašą)
- **Tikimybė:** Maža
- **Poveikis:** Aukštas
- **Kompensacinis kontrolinis taškas:** Audit log WORM; Sentinel
  detection rules anomalijoms; least privilege RBAC; sesijos timeout
- **LKT veiksmai:** Periodinė prieigų peržiūra (kas 6 mėn.); LKT TIS
  `reference/14.Prieigu_valdymo_tvarka.docx`; background check'ai
  privilegijuotiems vartotojams

### 4.4 R-RES-004: SSO IdP (Entra ID) sutrikimas

- **Aprašymas:** Microsoft Entra ID globalus sutrikimas neleidžia
  LKT vartotojams prisijungti per SSO
- **Tikimybė:** Maža (Microsoft 99,9% SLA)
- **Poveikis:** Vidutinis
- **Kompensacinis kontrolinis taškas:** SUPER_ADMIN visada lokalus
  (break-glass); galima sukurti lokalų TENANT_ADMIN avariniam
  scenarijui
- **LKT veiksmai:** LKT CISO turi turėti break-glass slaptažodį
  seife; periodinis BCP testavimas

### 4.5 R-RES-005: Pažeidžiamumas trečiosios šalies bibliotekoje

- **Aprašymas:** Zero-day pažeidžiamumas npm pakete (pvz., Express,
  TypeORM)
- **Tikimybė:** Vidutinė (pasaulinis kontekstas — kasmet keletas
  reikšmingų atvejų)
- **Poveikis:** Vidutinis–aukštas
- **Kompensacinis kontrolinis taškas:** Renovate auto-PR; OSV-Scanner;
  Trivy CI; saugumo atnaujinimų politika (7 d. kritinėms)
- **LKT veiksmai:** LKT CISO pasitvirtinimas atnaujinimo procedūrai;
  emergency patching SLA

### 4.6 R-RES-006: Sertifikato sutrikimas (Caddy ACME)

- **Aprašymas:** Let's Encrypt rate limit'as arba ACME endpoint
  sutrikimas neleidžia auto-renewal
- **Tikimybė:** Maža
- **Poveikis:** Vidutinis (TLS sertifikatas baigia galioti, sistema
  tampa nepasiekiama)
- **Kompensacinis kontrolinis taškas:** Caddy renewal 30 d. prieš
  expiration; alert el. paštu per `ACME_EMAIL`
- **LKT veiksmai:** Backup'inis CA arba LKT vidaus CA sertifikatas
  paruoštas

### 4.7 R-RES-007: Backup'o atstatymo nepavykimas

- **Aprašymas:** GPG raktas pamestas; backup failas pažeistas
- **Tikimybė:** Maža (jei laikomasi procedūros)
- **Poveikis:** Kritinis (duomenų prarandi)
- **Kompensacinis kontrolinis taškas:** Mėnesinis dry-run restore;
  SHA-256 integrity verifikacija; GPG raktų backup'ai keliuose
  lokacijose
- **LKT veiksmai:** LKT TIS `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`
  procedūros laikymasis; mėnesiniai testai

---

## 5. KSRA punktų placeholder'ių sąrašas

Pilnoje matricoje (`saugumas-nksc.md`) yra **maždaug 75 placeholder'iai**
formato `[KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716]`.
Šie placeholder'iai turi būti pakeisti į konkrečius KSRA punktus
**po to**, kai LKT CISO pateiks aktualią KSRA redakciją (pvz., LRV
nutarimas Nr. 716 ar jo pakeitimai).

Be to, matricoje yra **maždaug 13 placeholder'ių** formato
`[Išvestinis iš NIS2 Art. X / ISO 27002 §Y.Z]` — šie nurodo
reikalavimus, kurie kyla iš NIS2 direktyvos arba ISO 27002 standarto,
bet KSRA gali jų neapibrėžti tiesiogiai. Jie pasiliks po tikslinimo.

**Veiksmas:** LKT CISO suderins su MASTERNODE atitikties auditoriumi
prieš production diegimą; rezultatas — matricos 2.1.0 versija.

---

## 6. KSRA atitikties peržiūros ciklas

Pagal LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx`
ir LKT TIS `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`:

| Periodiškumas | Veiksmas | Atsakingas |
|---------------|----------|------------|
| Kas mėnesį | SIEM forwarding statistikos peržiūra; backup dry-run restore | LKT SOC, LKT IT |
| Kas 3 mėn. | Priklausomybių atnaujinimo peržiūra; Renovate ataskaita; SBOM atnaujinimas | MASTERNODE |
| Kas 6 mėn. | Vartotojų prieigų peržiūra; rolių aktualumo patikrinimas | LKT IT vadovas |
| Kasmet | Pen-test (trečios šalies); KSRA atitikties audit'as; saugumo politikos peržiūra | LKT CISO + trečioji šalis |
| Esant pakeitimui KSRA | Matricos peržiūra ir atnaujinimas | LKT CISO + MASTERNODE |

---

## 7. Rekomendacijos LKT vadovybei

### 7.1 Trumpalaikės (iki diegimo)

1. **Patvirtinti LKT CISO atsakomybę už KSRA atitikties palaikymą**
   — vidinis įsakymas; CISO turi turėti tiesioginį priėjimą prie
   MDM administracinės sąsajos.
2. **Patvirtinti NKSC kontaktinį asmenį incidentams** — 24/7
   pasiekiamas telefonas, dublikatas (backup contact); įtraukti į
   `docs/incidentu-procedura.md`.
3. **Patvirtinti backup off-site destinaciją** — LKT NAS arba šifruotas
   S3-compatible storage Lietuvos jurisdikcijoje.
4. **Suderinti KSRA punktų numerius su MASTERNODE auditoriumi** —
   po aktualios KSRA redakcijos analizės.

### 7.2 Vidutinio termino (po diegimo, per pirmus 3 mėn.)

1. **Personalo apmokymai pagal LKT TIS Kibernetinės higienos tvarką**
   — visi LKT vartotojai, kurie naudosis MDM administraciniame lygyje.
2. **Pirmas pen-test'as** — po stabilizacijos (apie 3 mėn.); rezultatai
   įtraukiami į rizikų registrą.
3. **Sentinel analytics rules tobulinimas** — LKT SOC pridės LKT-specifinių
   detekcijos taisyklių.

### 7.3 Ilgalaikės (kasmet)

1. **KSRA atitikties auditas** (trečioji šalis arba NKSC) — kasmet.
2. **Saugumo politikos peržiūra** — pagal LKT TIS.
3. **Tiekėjų (Google, Microsoft, MASTERNODE) saugumo vertinimas** —
   pagal LKT TIS Tiekimo grandinės tvarką.

---

## 8. Išvada

MDM sprendimas pasiekia **76,1% bendros techninės atitikties** KSRA
reikalavimams iškart po diegimo, ir **86,3% atitikties** po LKT
diegimo metu atliekamų konfigūracinių veiksmų. Likę **13,7%** dengiami
LKT TIS organizaciniais dokumentais (`OUT_OF_SCOPE`) ir LKT vadovybės
sprendimais (`LKT_PROVIDED`).

Sprendimas **yra parengtas production diegimui** sąlyga, kad LKT
įvykdo 10 punktų checklist'ą (žr. 3 skyrių) ir patvirtina KSRA punktų
numerių tikslinimą.

**Pagrindiniai rizikų taškai** — žmogiškas faktorius, tiekėjų
priklausomybė, ir periodiniai organizaciniai procesai. Kompensaciniai
kontroliniai taškai dokumentuoti `saugumas-nksc-gap-analize.md` faile.

---

**Pasirašymai (prieš diegimą):**

| Vaidmuo | Vardas, pavardė | Parašas | Data |
|---------|------------------|---------|------|
| LKT CISO | _____________ | _____________ | _____________ |
| LKT IT vadovas | _____________ | _____________ | _____________ |
| LKT DPO | _____________ | _____________ | _____________ |
| MASTERNODE projekto vadovas | _____________ | _____________ | _____________ |
