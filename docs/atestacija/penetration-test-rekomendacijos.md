# Penetration testo rekomendacijos LKT

**Atestacijos numeris:** MDM-SEC-ATT-2026-001
**Dokumentas:** Pen-test scoping rekomendacijos
**Data:** 2026-05-13
**Užsakovas:** Lietuvos kalėjimų tarnyba

---

## 1. Konteksto pareiškimas

Pirmojoje atestacijos sesijoje atlikta **automatizuota saugumo
peržiūra** (SAST, SCA, container scanning, secrets scanning, manual
code review). Ši peržiūra **NĖRA** ekvivalentinė pilnam penetration
testui.

**Penetration testas** (manualus, su realiu testuotojo įsitraukimu)
yra rekomenduojamas kaip **privaloma sąlyga** prieš MDM sprendimo
diegimą Lietuvos kalėjimų tarnybos production aplinkoje.

KSRA / LRV nutarimo Nr. 716 atitiktis NIS2 esminiams subjektams
reikalauja pasitelkti nepriklausomus saugumo ekspertus didelės rizikos
sprendimams. MDM sprendimas, valdantis šimtus mobiliųjų įrenginių
laisvės atėmimo vietose, patenka į šią kategoriją.

---

## 2. Rekomenduojama pen-test apimtis (scope)

### 2.1 In-scope sistemos

- **Web aplikacijos:** Frontend (`https://mdm.lkt.lt`), API
  (`https://mdm.lkt.lt/api/*`)
- **Autentifikacijos mechanizmai:** lokalus login + MFA, Entra ID SSO
  OIDC flow, refresh token rotation, session management
- **Autorizacijos modelis:** RBAC su 4 rolėmis, multi-tenant izoliacija,
  SUPER_ADMIN izoliacija
- **API saugumas:** REST endpoint'ai, JWT tokens, rate limiting
- **Database security:** PostgreSQL prieigos kontrolė, WORM mechanizmas,
  šifravimas at-rest
- **Container security:** Docker image'ai, base image vulnerabilities
- **Tinklo saugumas:** Caddy reverse proxy, TLS konfigūracija, security
  headers
- **SIEM integracijos:** Microsoft Sentinel, FortiSIEM forwarding
  integralumas (be confidential payload exposure)

### 2.2 Out-of-scope (testavimo metu neliečiama)

- **DDoS atakos:** infrastruktūros DoS testavimas — atskira veikla su
  LKT IT koordinavimu
- **Social engineering:** personalo apgaule pagrįsti scenarijai (atskira
  rekomendacija — security awareness mokymai)
- **Fizinė saugumas:** serverių patalpos, įrenginių vagystės — LKT
  fizinio saugumo tvarkos sritis
- **LKT vidiniai tinklo segmentai:** be LKT IT vadovybės leidimo
- **Realios LKT klientų ar darbuotojų paskyros** — testavimui naudojami
  tik dedicated test paskyros

### 2.3 Testavimo metodikos

Rekomenduojama derinti šias technikas:

1. **Black-box testavimas:** testuotojai be jokio source code prieigos,
   tik su pen-test'o URL'u
2. **Gray-box testavimas:** testuotojai turi:
   - Standartinio vartotojo paskyrą (TENANT_VIEWER role'ė)
   - Tenant admin'o paskyrą (TENANT_ADMIN role'ė)
   - Source code'o read-only prieigą (siaurai apibrėžtai)
3. **Architecture review:** dokumentų peržiūra (`DECISIONS.md`,
   `docs/architektura.md`, `docs/saugumas-nksc.md`)

### 2.4 Rizikų scenarijai (testuotojui pasiūlymai)

- **Multi-tenant escape:** ar TENANT_ADMIN gali pasiekti kito tenant
  duomenis per URL/body parameter manipulation?
- **Privilege escalation:** ar TENANT_VIEWER gali pasiekti TENANT_ADMIN
  endpoint'us per HTTP method manipulation, race condition, ar audit
  spaudimą?
- **JWT manipulation:** signature stripping (alg=none), key confusion
  (RS256 → HS256 su public key), claim tampering
- **SSO flow takeover:** OIDC state/PKCE bypass, ID token replay,
  group claim spoofing
- **AMAPI proxy abuse:** SSRF per Google AMAPI endpoint
- **Audit log poisoning:** ar atakuotojas gali įmesti į audit log
  klaidingą įrašą ar nutraukti audit chain?
- **SIEM injection:** ar payload'as forward'inamas į Sentinel/FortiSIEM
  gali turėti injection į log queries (KQL injection)?
- **Backup recovery:** ar GPG raktas yra atskiroje vietoje nuo backup'o
  (offline)? Ar dingęs raktas reiškia visų backup'ų praradimą?

---

## 3. Tiekėjo pasirinkimo kriterijai

LKT pirkimo skelbime rekomenduojama įtraukti šiuos privalomus
reikalavimus tiekėjui:

1. **Sertifikuoti testuotojai:** bent vienas iš komandos turi turėti
   bent vieną iš šių sertifikatų:
   - **CREST CRT** (Certified Registered Tester)
   - **OSCP** (Offensive Security Certified Professional)
   - **CEH** (Certified Ethical Hacker) — accepted, bet ne savaime
     pakanka
   - **GPEN** (GIAC Penetration Tester)
   - **Lietuvos NKSC sertifikuoti specialistai**
2. **Patirtis NIS2 / KSRA:** bent 2 panašaus mastelio projektai per
   pastaruosius 3 metus, kuriuose testuoti NIS2 esminiai subjektai
3. **Atskaitos formatas:** struktūruota ataskaita su CVSS 3.1 įvertimu,
   reproducibility steps, remediation rekomendacijomis ir executive
   summary lietuvių kalba
4. **Confidentiality agreement (NDA):** privaloma prieš pradedant darbą
5. **Insurance:** profesinė atsakomybės draudimas ne mažesnis kaip
   100 000 EUR / pretenzijai

---

## 4. Trukmės ir periodiškumo rekomendacijos

| Veikla | Trukmė | Periodiškumas |
|---|---|---|
| Pirmasis penetration testas (baseline) | 5–10 darbo dienų | Prieš pirmą production paleidimą |
| Pakartojamoji peržiūra po findings fix'ų (re-test) | 2–3 darbo dienos | Po pirmojo pen-test'o, kai fix'ai įgyvendinti |
| Periodinis penetration testas | 5–7 darbo dienos | Ne rečiau kaip 1x per 2 metus |
| Inkrementinis testas po major release | 2–4 darbo dienos | Po kiekvieno major release'o (jei keičiamas auth, crypto, RBAC) |
| Red team simulation (advanced) | 10–15 darbo dienų | Pasirinktinai, 1x per 3 metus |

---

## 5. Lietuvos rinkos tiekėjų kategorijos

Lietuvoje yra keletas akredituotų penetration testing paslaugų tiekėjų
kategorijų:

1. **Specializuotos cybersecurity įmonės** — fokusuojasi tik į saugumą,
   turi NKSC akreditaciją
2. **Sisteminių integratorių cybersec padaliniai** — didžiosios IT
   įmonės su saugumo komandomis
3. **Auditorių IT saugumo padaliniai** — tarpaut. firmos siūlančios
   pen-test kaip dalį audito
4. **Akademinė bendruomenė** — universitetų cybersec centrai
   (galimas bendradarbiavimas R&D scenarijuose)

LKT pirkimo proceso metu rekomenduojama gauti pasiūlymus iš ne mažiau
kaip **3 tiekėjų** iš skirtingų kategorijų ir įvertinti pagal
techninius kriterijus (60 %) ir kainą (40 %).

LKT NKSC kontaktai gali padėti identifikuoti tinkamiausius tiekėjus.

---

## 6. Pen-test atskaitos integracija į MDM atestaciją

Po pen-test'o atlikimo:

1. Pen-test atskaitos santrauka (be sensitive details) pridedama prie
   `docs/atestacija/` kaip `pen-test-X-santrauka.md`
2. Visi `HIGH` ir `CRITICAL` findings tampa MDM `security-review/
   findings.md` įrašais su statusais
3. Atestacijos akto 3 skiltis (Rastų pažeidžiamumų suvestinė) atnaujinama
4. LKT IT vadovas pasirašo papildomą **atestacijos pratesimo aktą** po
   findings remediation
5. Pilna pen-test ataskaita saugoma LKT vidiniame seif'e (fizinis arba
   logikinis), prieiga tik CISO, IT vadovui ir MDM tiekėjui

---

## 7. Biudžeto orientavimasis

Indikatoriniai diapazonai LKT biudžeto planavimui (be PVM):

| Paslauga | Indikatorinė kaina |
|---|---|
| Vienkartinis penetration testas (5–7 d.) | 8 000 – 18 000 EUR |
| Re-test (2–3 d.) | 3 000 – 6 000 EUR |
| Metinė pen-test programa (2x peržiūros) | 16 000 – 30 000 EUR / metus |
| Red team simulation | 25 000 – 50 000 EUR |

Šios kainos yra **indikatorinės** ir gali svyruoti pagal apimtį,
tiekėją bei rinkos sąlygas. Tikslūs pasiūlymai gaunami per LKT viešojo
pirkimo procedūrą.

---

## 8. Sutarties pavyzdys (rekomendacijos)

Pen-test sutartis su tiekėju turėtų aiškiai numatyti:

- **Authorized scope** (URL'ai, IP'ai, paskyros) — be šio dokumento
  testuotojo veiksmai gali būti laikomi neteisėta veikla pagal LR
  Baudžiamąjį kodeksą
- **Communication protocol** — kas pranešama kam, jei rastas CRITICAL
  finding'as (immediate notification within 4 hours)
- **Data handling** — ar testuotojas saugo screenshots / data dumps, kur,
  kiek laiko
- **Stop conditions** — kada testavimas sustabdomas (DDoS rizika, prod
  duomenų sugadinimo rizika)
- **Reporting deadline** — galutinė ataskaita per 10 darbo dienų po
  testavimo pabaigos

---

**Pastaba:** Šis dokumentas yra **MASTERNODE rekomendacija**, ne
kontraktinis dokumentas. LKT savarankiškai apsisprendžia dėl pen-test
tiekėjo, scope'o ir biudžeto pagal vidinę pirkimo tvarką.

Kilus klausimams dėl scope'o ar tiekėjo pasirinkimo —
kontaktinis asmuo MASTERNODE pusėje: nurodomas sutartyje.
