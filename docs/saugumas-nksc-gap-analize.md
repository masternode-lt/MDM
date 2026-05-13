# KSRA atitikties gap analizė

**Skirta:** LKT CISO, LKT IT vadovui, MASTERNODE projekto vadovui,
MASTERNODE saugumo inžinieriui

**Susiję dokumentai:**
- [saugumas-nksc.md](./saugumas-nksc.md) — pilna atitikties matrica
- [saugumas-nksc-santrauka.md](./saugumas-nksc-santrauka.md) — vykdomoji santrauka
- [saugumas-nksc-deployment-checklist.md](./saugumas-nksc-deployment-checklist.md) — diegimo checklist'as

**Versija:** 2.0.0
**Data:** 2026-05-12

---

## 1. Įvadas

Šis dokumentas identifikuoja **gap'us** (trūkumus) MDM sprendime ir
LKT TIS ekosistemoje, kurie neleidžia pasiekti **pilnos KSRA
atitikties**. Kiekvienam gap'ui pateikiamas:

- **Aprašymas** — kas trūksta arba dalinai įgyvendinta
- **KSRA punktas** (placeholder iki KSRA teksto pateikimo)
- **Pasiūlytas kompensacinis kontrolinis taškas** — techninis arba
  organizacinis
- **Prioritetas** — P0 (kritinis, blokuoja production), P1 (svarbus,
  per 3 mėn.), P2 (vidutinis, per 6 mėn.), P3 (žemas, per metus)
- **Terminas** — apytikslis įgyvendinimo laikas
- **Atsakingas** — MDM dev team (MASTERNODE), LKT IT, LKT CISO arba
  LKT vadovybė
- **Išlaidos** — apytikslis dydis (maža / vidutinė / didelė)

Gap'ai išskirstyti pagal **prioritetus** ir **sritis**.

---

## 2. Identifikuoti gap'ai

### 2.1 GAP-001: Trivy konteinerio image skanavimas neaktyvus CI pipeline'e

- **Aprašymas:** Trivy skenavimas dokumentuotas (`docs/security-scan-report.md`),
  bet automatinis CI step'as turi būti aktyvuotas LKT GitLab / GitHub
  instancijoje. Šiuo metu skenavimas paleidžiamas tik manualiai
  developerio mašinoje.
- **KSRA punktas:** [KSRA p. X.X.X — pažeidžiamumų valdymas, konteinerizuotos aplinkos]
- **Kompensacinis kontrolinis taškas:** Pridėti `.gitlab-ci.yml` arba
  `.github/workflows/trivy.yml` su daily cron'u; rezultatas saugomas
  kaip CI artifact, peržiūrimas LKT CISO; HIGH/CRITICAL findings
  blokuoja merge į main.
- **Prioritetas:** P1
- **Terminas:** 2 savaitės
- **Atsakingas:** MASTERNODE dev team + LKT IT
- **Išlaidos:** Maža (esamos CI infrastruktūros išplėtimas)
- **Susiję LKT TIS:** `reference/08.Tinklu_ir_IS_isigijimo.docx` (priėmimo testavimas)

### 2.2 GAP-002: Semgrep SAST neaktyvus CI pipeline'e

- **Aprašymas:** Statinė kodų analizė (Semgrep, ESLint security
  plugins) tik dokumentacijoje, ne automatizuotame CI flow'e.
- **KSRA punktas:** [KSRA p. X.X.X — pažeidžiamumų valdymas, statinė analizė]
- **Kompensacinis kontrolinis taškas:** Pridėti Semgrep CI job'ą su
  `--config=p/owasp-top-ten --config=p/typescript --config=p/secrets`;
  baseline pirmam vykdymui, sequenciniai turi neviršyti.
- **Prioritetas:** P2
- **Terminas:** 1 mėnuo
- **Atsakingas:** MASTERNODE dev team
- **Išlaidos:** Maža (Semgrep nemokamas iki tam tikros ribos)
- **Susiję LKT TIS:** `reference/08.Tinklu_ir_IS_isigijimo.docx`

### 2.3 GAP-003: Penetration testing dar neatliktas (pre-production)

- **Aprašymas:** Trečios šalies pen-test'as KSRA reikalauja kasmet
  esminiams subjektams. Pirmas pen-test'as turi būti atliktas
  **prieš production diegimą** arba pirmus 30 d. po jo.
- **KSRA punktas:** [KSRA p. X.X.X — pažeidžiamumų valdymas, periodinis testavimas]
- **Kompensacinis kontrolinis taškas:** LKT viešųjų pirkimų procedūra
  CREST / OSCP sertifikuotam pen-test'eriui (rekomenduojama Lietuvos
  jurisdikcijoje — NCSC akredituotas). Scope: web app, API, network,
  social engineering optional.
- **Prioritetas:** P1
- **Terminas:** 1–3 mėn. po diegimo
- **Atsakingas:** LKT viešųjų pirkimų skyrius + LKT CISO
- **Išlaidos:** Vidutinė–didelė (€8 000–€20 000 vienam pen-test ciklui)
- **Susiję LKT TIS:** `reference/08.Tinklu_ir_IS_isigijimo.docx` 7 skiltis

### 2.4 GAP-004: KSRA punktų numerių tikslinimas (placeholder'iai)

- **Aprašymas:** Matricoje yra ~75 placeholder'iai `[KSRA p. X.X.X
  — tikslinti pagal LRV nutarimą Nr. 716]`. Aktuali KSRA redakcija
  šios sesijos metu nepateikta.
- **KSRA punktas:** Visa matrica
- **Kompensacinis kontrolinis taškas:** LKT CISO pateikia KSRA PDF
  / nuorodą; MASTERNODE atitikties auditorius atlieka mapping'ą per
  1 darbo savaitę; rezultatas — matricos 2.1.0 versija.
- **Prioritetas:** P0
- **Terminas:** Prieš production diegimą (1 sav.)
- **Atsakingas:** LKT CISO + MASTERNODE atitikties auditorius
- **Išlaidos:** Maža (1–2 darbo dienos)
- **Susiję LKT TIS:** `reference/01.TIS_kibernetinio_saugumo_politika.docx`

### 2.5 GAP-005: SECURITY.md (CVD policy) failas

- **Aprašymas:** Atvirojo kodo projektams ir NIS2 esminiams subjektams
  reikalinga **coordinated vulnerability disclosure (CVD) politika** —
  kanalas, kaip trečiosios šalys gali pranešti apie pažeidžiamumus.
- **KSRA punktas:** [KSRA p. X.X.X — pažeidžiamumų valdymas, atskleidimo politika]
- **Kompensacinis kontrolinis taškas:** Sukurti `SECURITY.md` su:
  PGP raktas (`security@masternode.lt` arba LKT atitikmuo), 90 d.
  atskleidimo terminas, safe harbor klauzulė, hall of fame.
- **Prioritetas:** P2
- **Terminas:** 1 mėnuo po diegimo
- **Atsakingas:** MASTERNODE saugumo inžinierius
- **Išlaidos:** Maža (dokumento sukūrimas)
- **Susiję LKT TIS:** `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx`

### 2.6 GAP-006: Disko šifravimas (LUKS) production server'yje

- **Aprašymas:** LUKS dokumentuotas, bet LKT IT turi įjungti diegimo
  metu. Be LUKS'o sistema neatitinka KSRA reikalavimo dėl duomenų
  šifravimo ramybės būsenoje pilno disko lygyje.
- **KSRA punktas:** [KSRA p. X.X.X — kriptografija, pilnas disko šifravimas]
- **Kompensacinis kontrolinis taškas:** Diegimo checklist'as
  (`saugumas-nksc-deployment-checklist.md` 1 skiltis); LKT IT
  patvirtinimas dokumentu su screenshot'u `lsblk` ir `cryptsetup status`.
- **Prioritetas:** P0
- **Terminas:** Diegimo dieną
- **Atsakingas:** LKT IT vadovas
- **Išlaidos:** Maža (procedūrinė)
- **Susiję LKT TIS:** `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`

### 2.7 GAP-007: Off-site backup destinacija

- **Aprašymas:** Off-site backup'as rekomenduojamas, bet LKT turi
  parinkti destinaciją (NAS, S3-compatible, Wasabi LT, MinIO on-prem).
- **KSRA punktas:** [KSRA p. X.X.X — veiklos tęstinumas, 3-2-1 backup]
- **Kompensacinis kontrolinis taškas:** LKT IT parenka destinaciją;
  sukonfigūruoja SSH key access; pirmas rsync atliekamas diegimo
  dieną; patvirtinimas su `du -h` ir test restore.
- **Prioritetas:** P0
- **Terminas:** 1 sav. prieš diegimą
- **Atsakingas:** LKT IT vadovas
- **Išlaidos:** Maža–vidutinė (NAS storage)
- **Susiję LKT TIS:** `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`

### 2.8 GAP-008: Mėnesinis backup dry-run restore (procedūra)

- **Aprašymas:** Mėnesinis dry-run restore reikalauja LKT IT
  periodiško vykdymo. Be jo backup integrity nepatvirtinama.
- **KSRA punktas:** [KSRA p. X.X.X — veiklos tęstinumas, backup testavimas]
- **Kompensacinis kontrolinis taškas:** LKT IT operatyvinis kalendorius
  su mėnesiniais žymėjimais; `scripts/restore-dryrun.sh` paleidimas
  staging stende; rezultatai įrašomi į LKT TIS žurnalą.
- **Prioritetas:** P1
- **Terminas:** Nuo D+30
- **Atsakingas:** LKT IT vadovas
- **Išlaidos:** Maža (procedūrinė, periodinis vykdymas)
- **Susiję LKT TIS:** `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` 5 skiltis

### 2.9 GAP-009: NTP serverio konfigūracija

- **Aprašymas:** Patikimas laiko šaltinis reikalingas audit įrašų
  korektiškumui. LKT turi parinkti NTP serverį (LKT vidaus NTP arba
  `time.cloudflare.com`).
- **KSRA punktas:** [KSRA p. X.X.X — auditas, patikimas laiko šaltinis]
- **Kompensacinis kontrolinis taškas:** LKT tinklo administratorius
  konfigūruoja chrony/systemd-timesyncd; patvirtinimas su
  `chronyc tracking`; drift < 100 ms.
- **Prioritetas:** P1
- **Terminas:** Diegimo dieną
- **Atsakingas:** LKT tinklo administratorius
- **Išlaidos:** Maža
- **Susiję LKT TIS:** `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` 3.4 skiltis

### 2.10 GAP-010: NKSC kontaktinio asmens identifikavimas

- **Aprašymas:** Incidentų procedūra reikalauja konkretaus kontaktinio
  asmens NKSC, 24/7 pasiekiamo. LKT turi paskirti.
- **KSRA punktas:** [KSRA p. X.X.X — incidentų valdymas, NKSC pranešimas]
- **Kompensacinis kontrolinis taškas:** LKT vidinis įsakymas;
  kontaktinis sąrašas su pakaitiniais; įtrauktas į
  `docs/incidentu-procedura.md` 4 skiltis.
- **Prioritetas:** P0
- **Terminas:** 1 sav. prieš diegimą
- **Atsakingas:** LKT CISO
- **Išlaidos:** Maža (organizacinis sprendimas)
- **Susiję LKT TIS:** `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx`

### 2.11 GAP-011: LKT personalo apmokymai (kibernetinė higiena)

- **Aprašymas:** KSRA reikalauja periodinio personalo apmokymo
  (kasmet minimaliai). LKT vartotojai, kurie naudosis MDM administraciniame
  lygyje (TENANT_ADMIN, TENANT_OPERATOR), turi būti apmokyti.
- **KSRA punktas:** [KSRA p. X.X.X — kibernetinė higiena, personalo apmokymas]
- **Kompensacinis kontrolinis taškas:** LKT TIS Kibernetinės higienos
  tvarka; e-learning platforma (LKT vidaus arba KAM koordinuotas);
  phishing simuliacijos kasmet.
- **Prioritetas:** P2
- **Terminas:** Per 3 mėn. po diegimo
- **Atsakingas:** LKT CISO + LKT personalo skyrius
- **Išlaidos:** Vidutinė (€3 000–€10 000 / metai e-learning platformai)
- **Susiję LKT TIS:** `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx`

### 2.12 GAP-012: Periodinė vartotojų prieigų peržiūra (kas 6 mėn.)

- **Aprašymas:** Techninis įrankis (UI eksportas, filtras) pateiktas,
  bet periodinis vykdymas — LKT IT vadovo procedūrinis veiksmas.
- **KSRA punktas:** [KSRA p. X.X.X — prieigos valdymas, periodinė peržiūra]
- **Kompensacinis kontrolinis taškas:** LKT IT operatyvinis kalendorius;
  CSV eksportas peržiūrimas, neaktyvūs vartotojai deaktyvuojami;
  rezultatas saugomas LKT TIS žurnale.
- **Prioritetas:** P2
- **Terminas:** Nuo D+180
- **Atsakingas:** LKT IT vadovas + LKT CISO
- **Išlaidos:** Maža (procedūrinė)
- **Susiję LKT TIS:** `reference/14.Prieigu_valdymo_tvarka.docx` 6 skiltis

### 2.13 GAP-013: Privilegijuotų paskyrų papildoma kontrolė (PAM)

- **Aprašymas:** Esminiams subjektams KSRA gali rekomenduoti
  privileged access management (PAM) — session recording, just-in-time
  privileges. MDM aplikacijos sluoksnyje to nėra, bet OS lygyje
  galima įgyvendinti per LKT vidaus PAM (CyberArk, Teleport).
- **KSRA punktas:** [KSRA p. X.X.X — prieigos valdymas, privilegijuotos paskyros]
- **Kompensacinis kontrolinis taškas:** LKT vidaus PAM (jei egzistuoja)
  arba alternatyvai — break-glass paskyros + audit + 2FA (jau pateikta).
  Long-term: Teleport on-prem session recording'ui.
- **Prioritetas:** P3
- **Terminas:** Per metus
- **Atsakingas:** LKT IT vadovas + LKT CISO
- **Išlaidos:** Didelė (PAM platforma €30 000+ pradinė licencija)
- **Susiję LKT TIS:** `reference/14.Prieigu_valdymo_tvarka.docx` 8 skiltis

### 2.14 GAP-014: WAF (Web Application Firewall) priekyje

- **Aprašymas:** Aplikacijos lygyje rate limiting yra, bet perimetro
  WAF (FortiWeb, Cloudflare, ModSecurity) papildomai apsaugo nuo
  OWASP Top 10 atakų.
- **KSRA punktas:** [KSRA p. X.X.X — tinklo saugumas, taikomųjų programų apsauga]
- **Kompensacinis kontrolinis taškas:** LKT FortiGate / FortiWeb
  taisyklių rinkinys MDM endpoint'ams; OWASP CRS taisyklės.
- **Prioritetas:** P2
- **Terminas:** Per 3 mėn. po diegimo
- **Atsakingas:** LKT tinklo administratorius
- **Išlaidos:** Vidutinė (LKT esamos licencijos panaudojimas)
- **Susiję LKT TIS:** `reference/01.TIS_kibernetinio_saugumo_politika.docx` 5 skiltis

### 2.15 GAP-015: DR alternatyvinis serveris (warm standby)

- **Aprašymas:** RTO ≤ 4 val. pasiekiama backup atstatymu, bet
  esminiams subjektams gali būti reikalingas warm standby (DB
  replication į antrinį serverį, automatinis failover).
- **KSRA punktas:** [KSRA p. X.X.X — veiklos tęstinumas, alternatyvinė infrastruktūra]
- **Kompensacinis kontrolinis taškas:** PostgreSQL streaming
  replication į LKT antrinį serverį (kitoje LKT vietoje); manualinis
  failover procedūra (≤ 30 min vs 4 val. backup restore).
- **Prioritetas:** P3
- **Terminas:** Per 6–12 mėn. po diegimo
- **Atsakingas:** MASTERNODE + LKT IT
- **Išlaidos:** Vidutinė–didelė (antrinis serveris, replication setup)
- **Susiję LKT TIS:** `reference/05.Veiklos_testinumo_valdymo_tvarka.docx`

### 2.16 GAP-016: LKT vidaus CA TLS sertifikatui (alternatyva Let's Encrypt)

- **Aprašymas:** Let's Encrypt naudoja viešąjį CA, kas reikia
  outbound prieigos prie ACME endpoint. Jei LKT nori pilnai izoliuotos
  sistemos — LKT vidaus CA sertifikatas.
- **KSRA punktas:** [KSRA p. X.X.X — kriptografija, sertifikatų valdymas]
- **Kompensacinis kontrolinis taškas:** LKT vidaus CA sertifikato
  generavimas (5 metų galiojimas); Caddy konfigūracija su `tls /path/to/cert /path/to/key`;
  rotacijos procedūra.
- **Prioritetas:** P3
- **Terminas:** Per metus
- **Atsakingas:** LKT CISO + LKT IT
- **Išlaidos:** Maža (LKT esamos CA infrastruktūros panaudojimas)
- **Susiję LKT TIS:** `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`

### 2.17 GAP-017: SIEM analitikų apmokymas

- **Aprašymas:** Sentinel analytics rules paruoštos (10+), bet LKT
  SOC analitikai turi būti apmokyti naudoti, tunningti, ir reaguoti.
- **KSRA punktas:** [KSRA p. X.X.X — auditas, žurnalų peržiūros tvarka]
- **Kompensacinis kontrolinis taškas:** Microsoft Sentinel SC-200
  sertifikacija LKT SOC analitikams (bent 1 asmuo); MDM-specifinis
  workshop'as (MASTERNODE).
- **Prioritetas:** P2
- **Terminas:** Per 3 mėn. po diegimo
- **Atsakingas:** LKT SOC vadovas + MASTERNODE
- **Išlaidos:** Vidutinė (€2 000 sertifikacija, €5 000 workshop'as)
- **Susiję LKT TIS:** `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`

### 2.18 GAP-018: Tiekėjų periodinis vertinimas (kasmet)

- **Aprašymas:** Google (AMAPI), Microsoft (Sentinel), MASTERNODE
  (MDM aplikacija) turi būti vertinami pagal LKT TIS Tiekimo
  grandinės tvarką.
- **KSRA punktas:** [KSRA p. X.X.X — tiekimo grandinė, periodinis vertinimas]
- **Kompensacinis kontrolinis taškas:** LKT TIS procedūra; tiekėjų
  saugumo apklausa (vendor security questionnaire); SOC 2 ataskaitos
  iš Google, Microsoft.
- **Prioritetas:** P3
- **Terminas:** Pirmas vertinimas D+365
- **Atsakingas:** LKT viešųjų pirkimų skyrius + LKT CISO
- **Išlaidos:** Maža (procedūrinė)
- **Susiję LKT TIS:** `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx`

---

## 3. Top 5 P0/P1 gap'ai su detalia rekomendacija

### TOP 1: GAP-004 — KSRA punktų numerių tikslinimas (P0)

**Kodėl kritinis:** Be tikslių KSRA punktų numerių NKSC auditorius
negali patvirtinti formalią atitiktį. Matricoje šiuo metu 75
placeholder'iai.

**Rekomendacija:**

1. LKT CISO per 5 darbo dienas pateikia aktualią KSRA redakciją (LRV
   nutarimas Nr. 716 su visais pakeitimais, PDF formatu).
2. MASTERNODE atitikties auditorius (1 darbo savaitė) atlieka
   mapping'ą iš placeholder'ių į konkrečius KSRA punktus.
3. Rezultatas — matricos 2.1.0 versija, peržiūrima ir patvirtinama
   LKT CISO.
4. Pridėti į `DECISIONS.md` kaip ADR-027 "KSRA tikslinimo procedūra".

**Sėkmės kriterijai:** 0 placeholder'ių, 100% KSRA punktų numerių
patikslinta arba aiškiai pažymėta `[Išvestinis iš NIS2 / ISO 27002]`.

### TOP 2: GAP-006 — Disko šifravimas (LUKS) production server'yje (P0)

**Kodėl kritinis:** Pilnas disko šifravimas (FDE) yra KSRA techninis
reikalavimas duomenims ramybės būsenoje. DB lygmens AES-256-GCM
neapsaugo nuo fizinio disko nuėmimo.

**Rekomendacija:**

1. LKT IT, ruošiant production serverį, prieš diegiant OS:
   `cryptsetup luksFormat /dev/sda3` (root partition); `cryptsetup
   open /dev/sda3 cryptroot`.
2. Slaptažodis saugomas LKT seife; jei TPM yra — TPM-based unlock
   konfigūruojamas (be slaptažodžio boot'o metu).
3. Patvirtinimas: `cryptsetup status cryptroot` su screenshot'u į
   diegimo žurnalą.
4. Backup'inis slaptažodis — KeePass su offline backup'u.

**Sėkmės kriterijai:** `lsblk` rodo `crypt` mapping; `cryptsetup
status` rodo cipher `aes-xts-plain64`, key size 512 bit.

### TOP 3: GAP-007 — Off-site backup destinacija (P0)

**Kodėl kritinis:** Lokalus backup'as neapsaugo nuo fizinės nelaimės
(gaisras, vandens žala, ransomware ant production servisio).

**Rekomendacija:**

1. LKT IT vadovas parenka vieną iš:
   - LKT NAS kitoje pastatoje (idealu — kita LKT lokacija)
   - Šifruotas S3-compatible storage Lietuvos jurisdikcijoje (Wasabi
     LT, MinIO on-prem kita lokacija)
   - LKT Azure Blob Storage (vakarų EU region)
2. SSH key access (rsync) arba MinIO IAM user (S3 protocol).
3. Pirmas rsync atliekamas diegimo dieną; size patvirtinimas.
4. Mėnesinis dry-run restore iš off-site (vienas iš mėnesinių testų).
5. Retencija off-site: ≥ 1 metai (LKT TIS reikalavimas).

**Sėkmės kriterijai:** Pirmas off-site backup faila prieinamas;
SHA-256 verifikacija pavyko; dry-run restore staging stende sėkmingas.

### TOP 4: GAP-010 — NKSC kontaktinio asmens identifikavimas (P0)

**Kodėl kritinis:** Per 24 val. nuo incidento aptikimo LKT privalo
pateikti early warning NKSC. Be aiškaus kontaktinio asmens (24/7
pasiekiamo) tai neįmanoma.

**Rekomendacija:**

1. LKT generalinio direktoriaus įsakymas paskirti:
   - Pagrindinis NKSC kontaktas (LKT CISO arba IT vadovas) — 24/7
     telefonas, dublikatas el. paštas
   - Pakaitinis kontaktas (kitas paskirtas asmuo) — kai pagrindinis
     atostogose / serga
   - Vadovybės eskalavimo grandinė (jei P1 incidentas — LKT generalinis
     direktorius per 1 val.)
2. Įtraukti į `docs/incidentu-procedura.md` 4 skiltis (atnaujinti su
   LKT pateiktais kontaktais).
3. Periodinis testas (kas 6 mėn.) — bandymas susisiekti su NKSC
   kontaktais; aktualumo patikrinimas.

**Sėkmės kriterijai:** `docs/incidentu-procedura.md` 4 skiltyje
yra konkretūs vardai, telefonai, el. paštai (ne placeholder'iai).

### TOP 5: GAP-003 — Penetration testing (P1)

**Kodėl svarbus:** KSRA reikalauja kasmet esminiams subjektams.
Be pen-test'o žinomas tik teoriškas saugumas; reali atakos paviršiaus
analizė nepateikiama.

**Rekomendacija:**

1. LKT viešųjų pirkimų skyrius per 30 d. nuo production diegimo
   inicijuoja viešąjį pirkimą pen-test'eriui.
2. Reikalavimai pen-test'eriui:
   - CREST / OSCP / OSCE sertifikuoti specialistai
   - Lietuvos jurisdikcija (NCSC akredituoti)
   - SOC 2 Type II arba ISO 27001 atitiktis pačiam tiekėjui
3. Scope:
   - Web application (white-box) — 5 darbo dienos
   - API (authenticated) — 3 darbo dienos
   - Network (infrastructure) — 2 darbo dienos
   - Social engineering (optional) — 1 darbo diena
4. Ataskaita peržiūrima LKT CISO ir MASTERNODE; HIGH/CRITICAL
   findings — patch'inami per 7 d.; MEDIUM — per 30 d.
5. Ataskaita pateikiama NKSC pagal LKT TIS Stebėsenos tvarką.

**Sėkmės kriterijai:** Pen-test ataskaita gauta; visi HIGH/CRITICAL
findings patch'inti per 30 d.; followup re-test'as patvirtina
remediation.

---

## 4. Gap'ų suvestinė pagal prioritetus

| Prioritetas | Gap'ų sk. | Bendras terminas |
|-------------|-----------|------------------|
| P0 (kritinis) | 4 (GAP-004, 006, 007, 010) | Prieš production / diegimo dieną |
| P1 (svarbus) | 4 (GAP-001, 003, 008, 009) | 1 sav. – 3 mėn. |
| P2 (vidutinis) | 5 (GAP-002, 005, 011, 014, 017) | 1–6 mėn. |
| P3 (žemas) | 5 (GAP-013, 015, 016, 018) | 6–12 mėn. |
| **VISO** | **18** | — |

---

## 5. Gap'ų pasiskirstymas pagal atsakingąjį

| Atsakingas | Gap'ų sk. |
|------------|-----------|
| MASTERNODE dev team / saugumo inžinierius | 3 (GAP-001, 002, 005) |
| LKT IT vadovas | 5 (GAP-006, 007, 008, 009, 014) |
| LKT CISO | 4 (GAP-010, 011, 012, 018) |
| LKT viešųjų pirkimų skyrius | 1 (GAP-003) |
| LKT SOC | 1 (GAP-017) |
| LKT + MASTERNODE bendrai | 3 (GAP-004, 013, 015, 016) |

---

## 6. Išlaidų sąmata

| Išlaidų kategorija | Suma (apytikslė) | Gap'ai |
|---------------------|-------------------|--------|
| Maža (€0 – €1 000) | €0–€3 000 | GAP-001, 002, 004, 005, 006, 007, 008, 009, 010, 012, 016, 018 |
| Vidutinė (€3 000 – €15 000) | €15 000–€30 000 | GAP-011, 014, 017 |
| Vidutinė–didelė (€8 000 – €50 000) | €15 000–€80 000 | GAP-003, 015 |
| Didelė (€30 000+) | €30 000–€100 000 | GAP-013 (PAM platforma) |
| **VISO pirmais metais** | **~€60 000–€213 000** | (be GAP-013, jei atidedamas) |

Pastaba: dauguma išlaidų — LKT vidaus išteklių alokavimas (procedūrinis
darbas), ne tiesioginės licencijos.

---

## 7. Rekomendacinis veiksmų planas

### 7.1 Sprint 1 (prieš diegimą — 1 sav.)

- [ ] GAP-004: KSRA punktų patikslinimas
- [ ] GAP-006: LUKS įjungimas
- [ ] GAP-007: Off-site backup destinacija
- [ ] GAP-009: NTP konfigūracija
- [ ] GAP-010: NKSC kontaktinis asmuo

### 7.2 Sprint 2 (1 mėn. po diegimo)

- [ ] GAP-001: Trivy CI
- [ ] GAP-005: SECURITY.md
- [ ] GAP-008: Pirmas mėnesinis dry-run restore

### 7.3 Sprint 3 (3 mėn. po diegimo)

- [ ] GAP-002: Semgrep SAST
- [ ] GAP-003: Pen-test pirmas ciklas
- [ ] GAP-011: Personalo apmokymai
- [ ] GAP-014: WAF konfigūracija
- [ ] GAP-017: SIEM analitikų apmokymas

### 7.4 Sprint 4 (6 mėn. po diegimo)

- [ ] GAP-012: Pirmas vartotojų prieigų peržiūros ciklas

### 7.5 Long-term (12 mėn. po diegimo)

- [ ] GAP-013: PAM platforma (jei biudžetas)
- [ ] GAP-015: Warm standby DR
- [ ] GAP-016: LKT vidaus CA
- [ ] GAP-018: Tiekėjų vertinimas

---

## 8. Sekantis žingsnis

Šis gap analizės dokumentas patvirtinamas:

1. **LKT CISO** — patvirtina P0/P1 gap'ų terminus ir biudžetus.
2. **LKT IT vadovas** — patvirtina techninius P0 (LUKS, off-site,
   NTP).
3. **MASTERNODE projekto vadovas** — patvirtina MASTERNODE darbų scope.
4. Sekantis peržiūros terminas: **2026-08-12** (kas ketvirtį) arba
   anksčiau, jei keičiasi KSRA arba įvyksta incidentas.

---

**Pasirašymai:**

| Vaidmuo | Vardas, pavardė | Parašas | Data |
|---------|------------------|---------|------|
| LKT CISO | _____________ | _____________ | _____________ |
| LKT IT vadovas | _____________ | _____________ | _____________ |
| MASTERNODE projekto vadovas | _____________ | _____________ | _____________ |
