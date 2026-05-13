# LKT Microsoft licencijų kontekstas ir MDM sprendimo pridėtinė vertė

**Tikslinė auditorija:** LKT IT komanda, NKSC auditorius, MASTERNODE
sprendimų architektas

**Sprendimo versija:** 1.0.0
**Dokumento data:** 2026-05-12

Šis dokumentas paaiškina, kaip MDM sprendimas integruojasi į esamą Lietuvos
kalėjimų tarnybos (LKT) Microsoft licencijų ekosistemą: kuriuos KSRA
reikalavimus jau dengia esamos Microsoft 365 / Azure licencijos, kurių
licencijos NEDENGIA, ir kodėl atskira MDM platforma yra reikalinga vietoje
„iš dėžės" Microsoft Intune varianto.

---

## 1. LKT esamos Microsoft licencijos

LKT, kaip NIS2 esminis subjektas (kalėjimų administracijos sektorius),
naudoja platų Microsoft licencijų portfelį. Žemiau išvardytos žinomos
licencijos pagal MASTERNODE turimus ankstesnių projektų duomenis. Tikslus
licencijų skaičius ir vidiniai SKU pavadinimai gali skirtis — LKT vidinė
licencijų inventorizacija pateikiama atskirai.

### 1.1 Office 365 E1 / E3

**Paskirtis:** pagrindinis personalo darbo kompiuterių (Windows 10/11)
produktyvumo paketas.

| Komponentas                       | Aprašymas                                                  |
|-----------------------------------|------------------------------------------------------------|
| Exchange Online                   | El. pašto serveris debesyje                                |
| OneDrive for Business             | Asmeninių darbo failų saugykla, šifruota                   |
| SharePoint Online                 | Padalinių dokumentų darbo erdvė                            |
| Teams (basic)                     | Vidiniai pokalbiai, susitikimai                            |
| Defender for Office 365 Plan 1    | El. pašto antifišingas, saugaus prisegtuko skenavimas      |
| Office Web Apps                   | Word / Excel / PowerPoint naršyklėje (E1)                  |
| Office desktop                    | Pilna desktop versija (tik E3)                             |

E3 papildomai apima:

- **Azure Information Protection Plan 1** — failų klasifikavimas ir
  šifravimas (sensitivity labels);
- **Data Loss Prevention (DLP)** politikas Exchange Online ir SharePoint
  Online lygyje.

### 1.2 Microsoft 365 Business Standard / Premium

**Paskirtis:** vadovaujančio personalo darbo vietos su išplėstine
endpoint apsauga.

| Komponentas                       | Aprašymas                                                  |
|-----------------------------------|------------------------------------------------------------|
| Visi O365 E3 komponentai          | Žr. aukščiau                                               |
| Defender for Endpoint Plan 1      | EDR Windows 10/11 darbo vietoms (vidutinis lygis)          |
| Defender for Business             | Antivirusas + endpoint detection                           |
| Entra ID P1                       | Conditional Access, MFA, group-based licensing             |
| Intune (MAM, riboto MDM)          | Mobiliųjų aplikacijų valdymas (corporate-data containment) |
| Azure Information Protection P1   | Sensitivity labels                                         |
| Windows 10/11 Business            | OS licencija (tik Business Premium)                        |

### 1.3 Microsoft Teams Essentials (EEA)

**Paskirtis:** tarpžinybinis bendravimas, susitikimai su kitomis
institucijomis (NKSC, ministerijos, prokuratūra).

EEA (Europos ekonominė erdvė) variantas užtikrina, kad duomenys saugomi
ES regiono duomenų centruose — atitinka KSRA reikalavimus dėl jautrių
duomenų talpinimo (KSRA reikalavimai 7 ir 8 priedų kontekste).

### 1.4 Microsoft Sentinel

**Paskirtis:** centralizuotas SIEM / SOAR sprendimas saugumo įvykių
agregavimui, koreliacijai, atsaku.

- Azure Log Analytics workspace pagrindas;
- KQL (Kusto Query Language) užklausos;
- Built-in analytics rules (NIST, MITRE ATT&CK pagrindu);
- Playbooks (Logic Apps) automatizuotam reagavimui.

LKT Sentinel naudojamas Windows serverių, Defender for Endpoint, Entra ID
sign-in logų agregavimui. MDM sprendimas papildomai forward'ina Android
įrenginių audit įvykius į tą patį Sentinel workspace (žr.
[`sentinel-setup.md`](./sentinel-setup.md)).

---

## 2. LKT licencijų dengimas pagal KSRA kontrolės sritis

Lentelė parodo, kurie KSRA reikalavimų grupės jau dengiami LKT esamų
Microsoft licencijų, ir kur lieka spragų, kurias adresuoja MDM sprendimas.

| KSRA kontrolės sritis              | Dengia esama LKT licencija                                          | Statusas         | MDM sprendimo įnašas                                         |
|------------------------------------|---------------------------------------------------------------------|------------------|--------------------------------------------------------------|
| Endpoint security (workstations)   | Defender for Endpoint P1 (per M365 Business Premium)                | DENGTA           | -- (MDM tik Android skirtas)                                 |
| Endpoint security (mobile devices) | Intune (riboto pajėgumo Android Enterprise)                         | DALINAI DENGTA   | Pilnas Android Enterprise kiosk valdymas (žr. 4 skyr.)       |
| Identity & access management       | Entra ID P1, MFA, Conditional Access                                | DENGTA           | Integracija per OIDC SSO (`SSO_MODE=enabled`)                |
| Privileged access management       | Entra ID P1 (PIM tik su P2 — LKT P2 NETURI)                         | DALINAI DENGTA   | RBAC + lokalus SUPER_ADMIN break-glass                       |
| Email security                     | Defender for Office 365 Plan 1                                      | DENGTA           | --                                                            |
| Data Loss Prevention (DLP)         | M365 DLP politikos (Exchange, SharePoint, Teams)                    | DENGTA           | -- (MDM lygmuo neturi DLP duomenų prieigos)                 |
| Sensitivity labeling               | Azure Information Protection P1                                     | DENGTA           | --                                                            |
| SIEM / log agregavimas             | Microsoft Sentinel                                                  | DENGTA           | MDM audit log forwarding į Sentinel                          |
| Mobile device management (Android) | Intune (Android Enterprise BYOD / fully managed bendrai)            | DALINAI DENGTA   | Pilnas kiosk mode kalėjimų aplinkai (žr. 3 skyr.)            |
| Audit log retencija 18+ mėn.       | Microsoft Purview Audit (Standard 90d / Premium 1 m.)               | NEDENGTA         | On-prem WORM audit log su retencija 18+ mėn.                 |
| Multi-tenant izoliacija            | Microsoft tenant lygmuo (vienas Entra ID tenant LKT)                | NEDENGTA         | Schema-per-tenant PostgreSQL izoliacija                      |
| Sovereign hosting (LKT serveriuose)| Microsoft cloud (West Europe / North Europe)                        | DENGTA SU IŠLYGA | On-prem variantas LKT duomenų centre                         |
| Kioskas — vienos programos režimas | Intune Managed Home Screen (riboto pajėgumo)                        | DALINAI DENGTA   | Pilnas single-app kioskas su force-update, no status bar     |

---

## 3. Ką MDM sprendimas dengia, ko LKT licencijos NEDENGIA

Nors LKT turi platų Microsoft licencijų portfelį, **kalėjimų aplinkos
specifika** sukuria reikalavimus, kurių Intune ir kitos Microsoft
priemonės pilnai neapima. Šios spragos yra pagrindinis MDM sprendimo
egzistavimo pagrindas.

### 3.1 Android device kiosk mode kalėjimų aplinkai

**Spraga:** Intune Android Enterprise teikia Managed Home Screen (MHS) ir
Multi-app / Single-app kiosk modes, tačiau kalėjimų scenarijams reikia:

- **Pilnai užrakintas single-app kiosk** be galimybės iškviesti status
  bar, notifikacijų skydelį ar quick settings;
- **Force-install ir force-update** be naudotojo sutikimo, su griežtu
  versijos „pinning";
- **Bluetooth, NFC, USB tethering, USB host režimo** disable lygmenyje,
  kurį Intune nepalaiko per UI (reikia custom OEMConfig per Knox / Zebra
  / pan.);
- **Lock-task mode** su `setLockTaskFeatures(0)` — nulinis lock-task
  features set'as, t.y. naudotojas negali matyti laiko, baterijos,
  signalo;
- **Application Pinning** be galimybės atjungti (Intune leidžia
  naudotojui atjungti pin'inimą su PIN'u, MDM neleidžia visai).

MDM sprendimas realizuoja šiuos kiosk parametrus per AMAPI policy laukus
ir custom `kiosk_customization` JSON sekciją (žr.
[architektūros dokumentą](./architektura.md), 3 skyrius).

### 3.2 Custom multi-tenant audit log su WORM

**Spraga:** Microsoft Purview Audit (anksčiau — Office 365 Unified Audit
Log) yra **tenant-wide**, t.y. apima visą LKT Entra ID tenantą.
MDM sprendime tas pats SaaS instaliavimas turi aptarnauti **kelis
nepriklausomus subtenantus** (LKT centras, atskiri kalėjimai kaip
atskiros įstaigos, partneriai), kurių audit log'ai turi būti
**izoliuoti** ir negali matyti vienas kito.

Microsoft Purview tokio multi-tenant modelio nepalaiko — vienas tenant
mato visą Purview Audit, jokio per-padalinio izoliavimo nėra (yra tik
RBAC, bet ne fizinė duomenų izoliacija).

MDM sprendimas naudoja **schema-per-tenant** PostgreSQL izoliaciją
(ADR-001) ir **append-only audit log su SHA-256 hash chain'u**
(ADR-010), kuris atitinka WORM (Write-Once-Read-Many) principą.

### 3.3 On-prem audit log retencija 18+ mėnesių

**Spraga:** Microsoft Purview Audit Standard saugo įrašus 90 dienų,
Premium — 1 metus. LKT KSRA reikalavimai (žr.
[`reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`](../reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx))
ir KSRA bendrieji reikalavimai dėl audit retencijos NIS2 esminiams
subjektams reikalauja **18+ mėnesių**.

MDM sprendimas saugo audit log lokaliai PostgreSQL bazėje, su:

- Kasdieniu `pg_dump` archyvavimu (žr. ADR-010);
- GPG šifruotomis atsarginėmis kopijomis off-site NAS'e;
- Per-tenant audit log eksportu (CSV/JSON) reguliariam archyvavimui į
  LKT NAS arba juostinę saugyklą.

### 3.4 Sovereign hosting LKT serveriuose

**Spraga:** Microsoft 365 ir Azure paslaugos talpinamos Microsoft duomenų
centruose ES regione (Amsterdamas, Dublinas), tačiau **fiziškai LKT
neturi** prieigos prie infrastruktūros. Tam tikrų ypatingai jautrių
duomenų (nuteistųjų asmens duomenys, įstaigos vidaus operacijų metrika)
talpinimas išorinėje saugykloje yra rizikingas net ir GDPR-suderintame
debesyje.

MDM sprendimas yra **self-hosted Docker Compose stack**, kuris veikia
LKT duomenų centre arba LKT serverių patalpoje (žr.
[`diegimas.md`](./diegimas.md)). Visi duomenys lieka LKT fizinėje
infrastruktūroje; outbound komunikacija — tik su Google AMAPI (Android
įrenginių valdymui) ir, pagal poreikį, Microsoft Sentinel (audit log
forwarding).

### 3.5 Specifiniai LKT kontingento ir personalo scenarijai

**Spraga:** kalėjimų aplinkoje reikalingi specifiniai scenarijai, kurių
Intune nepalaiko be reikšmingo custom development:

- **Asset tag mapping** — kiekvienas įrenginys susiejamas su LKT
  inventorizacijos numeriu, kuris matomas kioskos pradžios ekrane;
- **Lost device mode** su custom žinute lietuvių kalba, geolokacija
  (jei NAS prieinama) ir contact phone;
- **Per-įstaigos branding** (kiekvieno kalėjimo logo ir spalvos kiosko
  ekrane);
- **Wipe schedules** prieš įrenginio perdavimą kitam darbuotojui /
  korpusui — automatizuotas pilnas wipe + re-enrollment per QR kodą.

Šie scenarijai realizuoti MDM sprendimo `policies` ir `enrollments`
moduliuose.

---

## 4. Kodėl Microsoft Intune nepasirinkta

LKT M365 Business Premium licencijoje yra Intune. Logiška būtų klausti —
kodėl LKT diegia atskirą MDM sprendimą, vietoj kad naudotų jau apmokėtą
Intune. Žemiau apibendrintos priežastys.

### 4.1 Multi-tenant architektūra

Intune yra **single-tenant** Microsoft Entra ID kontekste. LKT vienas
Entra ID tenant aptarnauja visą organizaciją; nėra galimybės sukurti
**logiškai atskirus sub-tenantus** atskiriems kalėjimams ar partnerių
įstaigoms taip, kad jų administratoriai nematytų kitų subtenanto
duomenų.

MDM sprendimas naudoja **schema-per-tenant** modelį (ADR-001):

- Kiekvienas LKT padalinys / partneris turi atskirą PostgreSQL schema;
- Tenant administratoriai mato tik savo tenanto duomenis;
- SUPER_ADMIN rolė platformos lygyje gali peržiūrėti visus tenantus, bet
  ne jų turinį (ADR-012).

### 4.2 Kiosko lankstumas

Intune Android Enterprise kioskas yra ribotas — žr. 3.1 skyrių. Kalėjimų
aplinkai reikia daug detalesnių kiosko kontrolės parametrų, kurių UI
nepateikia ir kurie reikalauja OEMConfig per Knox / Zebra. MDM
sprendimas išnaudoja **pilnus AMAPI policy laukus**, įskaitant
`kioskCustomization`, `setupActions`, `playStoreMode=BLACKLIST`,
`statusBarDisabled=true`, ir kt.

### 4.3 On-prem audit log retencija

Intune ir Microsoft Purview audit log saugomi Microsoft cloud. KSRA
reikalavimas 18+ mėn. retencijos NIS2 esminiams subjektams reikalauja
arba Purview Premium upgrade (papildoma licencija LKT visiems
naudotojams — brangu), arba audit log eksporto į išorinę saugyklą.

MDM sprendimas — **on-prem audit log su 18+ mėn. retencija** įgyvendinta
PostgreSQL'e, be papildomų licencijos kaštų.

### 4.4 Sovereign hosting

Intune duomenys saugomi Microsoft cloud regione (ES — Amsterdamas /
Dublinas). LKT teisės aktų ir vidaus politikos kontekste (žr.
[`reference/01.TIS_kibernetinio_saugumo_politika.docx`](../reference/01.TIS_kibernetinio_saugumo_politika.docx)),
ypatingai jautri įstaigos vidaus informacija (kontingento įrenginių
inventorizacija, įstaigos personalo įrenginių sąrašai) turi būti
saugoma LKT fizinėje infrastruktūroje.

MDM sprendimas tai užtikrina — visa duomenų bazė, audit log, atsarginės
kopijos lieka LKT serverių patalpoje.

### 4.5 Integracija su LKT FortiSIEM (atsarginis SIEM)

LKT planuoja diegti FortiSIEM kaip antrinį / atsarginį SIEM šalia
Microsoft Sentinel. Intune neturi nepriklausomo syslog / RFC 5424
forward'inimo į trečių šalių SIEM (yra tik Microsoft Graph activity
log, kuris turi būti agregatorius rašytas atskirai).

MDM sprendimas turi **adapter pattern SIEM forwarding'ui** (žr.
[`sentinel-setup.md`](./sentinel-setup.md) ir
[`fortisiem-setup.md`](./fortisiem-setup.md)), su galimybe siųsti į abu
SIEM lygiagrečiai.

### 4.6 Kriptografijos politikos atitiktis

LKT kriptografijos tvarka (žr.
[`reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`](../reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx))
reikalauja, kad raktai būtų LKT kontroliuojami (LKT vidinė CA, hardware
security module galimybė). Intune naudoja Microsoft-managed raktus
(BYOK galimybė tik su Azure Key Vault, papildoma licencija).

MDM sprendime visi jautrūs laukai šifruojami AES-256-GCM su raktu iš
`MASTER_ENCRYPTION_KEY` env (ADR-003), kuris saugomas LKT vidinėje
slaptažodžių saugykloje, ne Microsoft cloud.

---

## 5. Rekomenduojamos planšečių / telefonų konfigūracijos

### 5.1 Įrenginių nuosavybės modelis

**Rekomendacija: corporate-owned (LKT turto) modelis.**

Visi MDM valdomi įrenginiai yra LKT turtas, įsigytas centralizuotai per
LKT viešųjų pirkimų procedūras. Įrenginiai turi LKT inventorizacijos
numerį, asset tag, ir yra priskirti konkrečiam korpusui / padaliniui.

**BYOD (Bring Your Own Device) NEREKOMENDUOJAMAS** dėl šių priežasčių:

- Kalėjimų personalas pagal vidaus tvarką **negali įnešti asmeninių
  įrenginių** į kalėjimo teritoriją;
- Nuteistųjų / sulaikytųjų asmeninių įrenginių valdymas neturi prasmės
  (jie neturi asmeninių mobiliųjų);
- Asmens duomenų apsaugos reikalavimai (GDPR + LKT vidaus tvarka)
  draudžia kontingento duomenų talpinimą asmeninėje įrangoje.

### 5.2 Įrenginio gyvavimo ciklas

```
[Įsigijimas] -> [Priskyrimas korpusui] -> [Enrollment per QR]
    -> [Kasdienis naudojimas su politikomis]
    -> [Periodiniai sveikatos patikrinimai]
    -> [Wipe prieš perdavimą] -> [Re-enrollment naujam naudotojui]
    -> [Wipe + retirement gyvavimo ciklo pabaigoje]
```

MDM sprendimas palaiko visus šio ciklo etapus per `enrollments`,
`devices`, `policies` ir `audit` modulius (žr.
[`administravimo-vadovas.md`](./administravimo-vadovas.md)).

### 5.3 Hardware rekomendacijos

| Kriterijus                    | Rekomendacija                                              |
|-------------------------------|------------------------------------------------------------|
| Android versija               | Android 11+ (Android 13/14 rekomenduojama)                 |
| Android Enterprise Recommended | TAIP — tik AER sertifikuoti modeliai                       |
| Šifravimas                    | File-Based Encryption (FBE) by default                     |
| Saugumo papildymas            | Samsung Knox arba Zebra (papildomas saugumo sluoksnis)     |
| Naudojimo režimas             | Fully Managed Device + Work Profile (Work-Managed)         |
| OEM unlock                    | Disable per AMAPI policy (`unmuteMicrophoneDisabled=true`) |
| Saugumas patch                | Apsaugoti tik įrenginiai, gaunantys reguliarius patch'us   |

**Rekomenduojami AER modeliai (informacinis sąrašas, ne įpareigojantis):**

- Samsung Galaxy Tab Active 4 Pro (rugged, IP68)
- Samsung Galaxy XCover 6 Pro (rugged telefonas)
- Honeywell ScanPal EDA52 (enterprise-grade)
- Zebra TC22 / TC27 (rugged scanner-phone hybrid)

Hardware pasirinkimas turi atitikti LKT viešųjų pirkimų reikalavimus ir
LKT IT komandos technologinę bazę.

### 5.4 Kioskos politika pagal naudojimo scenarijų

| Scenarijus              | Kioskos tipas              | Politikos pavadinimas       |
|-------------------------|----------------------------|-----------------------------|
| Apsaugininkas patrulyje | Single-app (custom app)    | `policy_guard_kiosk`        |
| Vizitatoriaus registracija | Multi-app (3 leistinos)  | `policy_visitor_kiosk`      |
| Personalas biure        | Work-managed (semi-locked) | `policy_office_managed`     |
| Tech aptarnavimas       | Work-managed + extra apps  | `policy_tech_managed`       |

Konkrečios politikos JSON struktūros pateikiamos
[`administravimo-vadovas.md`](./administravimo-vadovas.md) 4 skyriuje.

---

## 6. Susiję LKT TIS dokumentai

Šis MDM sprendimas atitinka šių LKT vidinių dokumentų reikalavimus:

| TIS dokumentas                                                                  | Sritis                                |
|---------------------------------------------------------------------------------|----------------------------------------|
| [01.TIS_kibernetinio_saugumo_politika](../reference/01.TIS_kibernetinio_saugumo_politika.docx) | Bendroji kibernetinio saugumo politika |
| [02.Kibernetinio_saugumo_rizikos_valdymo_tvarka](../reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx) | Rizikos valdymas                        |
| [03.Kibernetiniu_incidentu_valdymo_planas](../reference/03.Kibernetiniu_incidentu_valdymo_planas.docx) | Incidentų valdymas                      |
| [04.Zurnaliniu_irasu_valdymo_tvarka](../reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx) | Audit log politika ir retencija         |
| [05.Veiklos_testinumo_valdymo_tvarka](../reference/05.Veiklos_testinumo_valdymo_tvarka.docx) | DR planas, BCP                          |
| [06.Atsarginiu_duomenu_kopiju_valdymo](../reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx) | Backup tvarka                           |
| [07.Tiekimo_grandines_saugumo_valdymo_tvarka](../reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx) | Tiekimo grandinės saugumas (SBOM, ADR-022) |
| [08.Tinklu_ir_IS_isigijimo](../reference/08.Tinklu_ir_IS_isigijimo.docx) | Tinklo architektūros reikalavimai (žr. [`lkt-tinklo-architektura.md`](./lkt-tinklo-architektura.md)) |
| [09.KSVV_stebesenos_ir_vertinimo_tvarka](../reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx) | Stebėsena, KPI                          |
| [10.Kibernetines_higienos_praktikos_organizavimo](../reference/10.Kibernetines_higienos_praktikos_organizavimo.docx) | Personalo higienos praktikos            |
| [11.Kriptografijos_ir_sifravimo_naudojimo_tvarka](../reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx) | TLS, raktai, šifravimo algoritmai (ADR-003) |
| [12.Fizines_apsaugos_tvarka](../reference/12.Fizines_apsaugos_tvarka.docx) | Fizinė serverio apsauga                 |
| [13.Turto_valdymo_tvarka](../reference/13.Turto_valdymo_tvarka.docx) | Įrenginių inventorizacija (asset tag)   |
| [14.Prieigu_valdymo_tvarka](../reference/14.Prieigu_valdymo_tvarka.docx) | RBAC, SUPER_ADMIN izoliavimas (ADR-012) |

---

## 7. Susiję projekto dokumentai

- [`architektura.md`](./architektura.md) — bendra MDM sprendimo
  architektūra;
- [`saugumas-nksc.md`](./saugumas-nksc.md) — KSRA atitikties matrica;
- [`lkt-tinklo-architektura.md`](./lkt-tinklo-architektura.md) — LKT
  deployment tinklo topologija;
- [`terminu-zodynas.md`](./terminu-zodynas.md) — LT-EN-RU terminų
  žodynas;
- [`diegimas.md`](./diegimas.md) — diegimo procedūros;
- [`onboardingas.md`](./onboardingas.md) — pirmojo tenanto sukūrimas.

---

**Dokumento istorija:**

| Versija | Data       | Autorius           | Pakeitimai         |
|---------|------------|--------------------|--------------------|
| 1.0     | 2026-05-12 | MASTERNODE / MDM komanda | Pirminis variantas |
