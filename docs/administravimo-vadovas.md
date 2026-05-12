# Administravimo vadovas

**Tikslinė auditorija:** LKT IT administratoriai (SUPER_ADMIN,
TENANT_ADMIN, TENANT_OPERATOR), MASTERNODE pirmojo lygio palaikymas

Šiame vadove aprašyti visi web portalo ekranai ir veiksmai. Screenshot'ų
vietos pažymėtos placeholder'iais `![PLACEHOLDER: aprašymas]` — jie bus
papildyti realiomis schemomis FOLLOWUP fazėje, kai bus paleistas
pirmasis staging stendas.

---

## 1. Prisijungimas ir MFA pirmas paleidimas

### 1.1 Prisijungimo ekranas

Adresas: `https://<DOMAIN>/login`

![PLACEHOLDER: prisijungimo forma — du laukai (el. paštas, slaptažodis), kalbos perjungimas LT/EN, mygtukas "Prisijungti"]

Sąsajos elementai:

- **El. paštas** — vartotojo paskyros adresas (case-insensitive)
- **Slaptažodis** — 14+ simbolių
- **Atsiminti mane** — neleidžiama administratorių rolėms (KSRA)
- **Pamiršau slaptažodį** — atsiunčia el. laišką su vienkartine nuoroda
  (galiojanti 60 min., one-time)

Po 5 nesėkmingų bandymų paskyra užrakinama 15 min.; atrakinti gali tik
TENANT_ADMIN (jei užrakinta tenant rolė) arba SUPER_ADMIN.

### 1.2 MFA pirmas konfigūravimas

Pirmas prisijungimas po paskyros sukūrimo priverstinai veda į MFA setup
ekraną (SUPER_ADMIN ir TENANT_ADMIN rolėms — privaloma, kitoms —
rekomenduojama).

![PLACEHOLDER: MFA setup ekranas — QR kodas, secret key fallback, OTP įvedimo laukas]

Žingsniai:

1. Atidarykite Google Authenticator (arba Authy, Microsoft Authenticator,
   1Password) telefone.
2. Pasirinkite "Add account" → "Scan QR code".
3. Nuskenuokite portalo rodomą QR kodą. Alternatyva — rankiniu būdu
   įvesti `secret key` (po QR kodu).
4. Authenticator pradės rodyti 6 skaitmenų kodą, kuris kinta kas 30 s.
5. Įveskite dabartinį kodą lauke "Patvirtinimo kodas".
6. Spauskite **Patvirtinti** — sistema parodys 10 vienkartinių
   atstatymo kodų (recovery codes).
7. Atsisiųskite arba atspausdinkite kodus ir saugokite ne portale (LKT
   slaptažodžių saugykloje arba seife).

Po MFA aktyvavimo kiekvienas prisijungimas reikalaus 6 skaitmenų kodo
po el. pašto + slaptažodžio.

### 1.3 MFA naudojimas

![PLACEHOLDER: MFA kodo įvedimo ekranas — vienas laukas 6 skaitmenims, "Patvirtinti" mygtukas]

---

## 2. Pagrindinis dashboard

Pagal vartotojo rolę dashboard skirtingas.

### 2.1 SUPER_ADMIN dashboard

![PLACEHOLDER: SUPER_ADMIN dashboard — tenantų skaičius, įrenginių skaičius platformoje, paskutinių 24 val. saugumo įvykiai, sisteminis health (DB, Redis, AMAPI)]

Rodikliai:

- **Tenantų skaičius** — visi sukurti tenantai (su statuso filtru)
- **Įrenginių skaičius** — suma visuose tenantuose (be turinio)
- **Saugumo įvykių 24 val.** — failed login, lockout, MFA disabled
- **Sisteminis health** — `db_ok`, `redis_ok`, `amapi_ok`, `backup_last`

### 2.2 TENANT_ADMIN / TENANT_OPERATOR dashboard

![PLACEHOLDER: tenant dashboard — įrenginių pasiskirstymas (compliant, non-compliant, offline), pridėjimų trendas, paskutinės komandos, paskutiniai audito įvykiai]

Widget'ai:

- Įrenginių būsenos diagramos pyragas (`compliant` / `non-compliant` /
  `offline` / `provisioning`)
- Naujų įrenginių per pastarąsias 7 d. trendas
- 10 paskutinių komandų lentelė
- 10 paskutinių audit įvykių lentelė

### 2.3 TENANT_VIEWER dashboard

Tas pats, kaip TENANT_OPERATOR, bet **be** veiksmų mygtukų (Lock, Wipe).

---

## 3. Tenantų valdymas (tik SUPER_ADMIN)

### 3.1 Tenantų sąrašas

Meniu: **Platforma → Tenantai**

![PLACEHOLDER: tenantų lentelė — pavadinimas, slug, sukūrimo data, įrenginių skaičius, statusas, veiksmai]

Stulpeliai:

- **Pavadinimas** — pilnas pavadinimas (pvz., "LKT — Pravieniškių PI")
- **Slug** — URL-friendly identifikatorius (pvz., `lkt-pravieniskiu`)
- **Sukurta** — YYYY-MM-DD HH:MM
- **Įrenginių** — kiekis (be turinio, tik agreguotas)
- **Statusas** — `aktyvus` / `suspenduotas` / `archyvuotas`
- **Veiksmai** — "Pervadinti", "Suspenduoti", "Archyvuoti"

### 3.2 Naujo tenant'o sukūrimas

Mygtukas **+ Naujas tenantas**

![PLACEHOLDER: naujo tenant'o forma — pavadinimas, slug (auto-generuojamas), aprašymas, pirmo TENANT_ADMIN el. paštas]

Forma:

1. **Pavadinimas** — privalomas, 3-100 simbolių
2. **Slug** — auto-generuojamas iš pavadinimo (lower-case, brūkšneliai);
   redaguojamas; turi būti unikalus; tik `[a-z0-9-]`
3. **Aprašymas** — opcionalus, iki 500 simbolių
4. **Pirmo TENANT_ADMIN el. paštas** — privalomas; sistema automatiškai
   sukurs šią paskyrą ir išsiųs el. laišką su vienkartine nuoroda
   slaptažodžiui nustatyti

Sukūrimas atlieka:

- `CREATE SCHEMA tenant_<slug>` PostgreSQL'e
- Tenant schemos migracijas (users, devices, policies, audit_log, ...)
- `REVOKE UPDATE, DELETE ON audit_log FROM app_user` (WORM, ADR-010)
- Audit įrašas: `TENANT_CREATED` SUPER_ADMIN platformos audit'e

### 3.3 Tenant'o pervadinimas

Tenant'o eilutės veiksmas → "Pervadinti".

Galima keisti **pavadinimą** ir **aprašymą**. **Slug** keisti **negalima**
(jis priklauso PostgreSQL schemos pavadinimui). Jei slug pakeitimas
reikalingas — reikia migracijos su `RENAME SCHEMA` (žr.
[atnaujinimu-procedura.md](./atnaujinimu-procedura.md)).

### 3.4 Statistika

Eilutės veiksmas → "Statistika".

![PLACEHOLDER: tenant statistika — vartotojų sk., įrenginių sk., politikų sk., audit įrašų sk. paskutinis 30 d., DB schemos dydis MB]

Rodikliai (agreguoti, be konkrečių duomenų):

- Vartotojų skaičius (suma + pagal rolę)
- Įrenginių skaičius (suma + pagal būseną)
- Politikų skaičius
- Audit įrašų skaičius paskutinis 30 d.
- DB schemos dydis (MB)
- Paskutinė aktyvumo data

### 3.5 Tenant'o suspendavimas

Eilutės veiksmas → "Suspenduoti".

![PLACEHOLDER: suspendavimo dialogas — priežasties laukas, "patvirtinu" checkbox, mygtukas "Suspenduoti"]

Suspendavimas:

- **Visi** tenant vartotojai negali prisijungti
- **Įrenginių** sinchronizavimas su AMAPI sustabdomas
- Tenant duomenys **NE** ištrinami
- Galima atstatyti į `aktyvus` per "Atnaujinti" veiksmą

Saugiklis: privaloma įvesti priežastį (≥ 20 simb.) ir patvirtinti
checkbox.

### 3.6 Tenant'o archyvavimas (ištrynimas)

Eilutės veiksmas → "Archyvuoti".

**ĮSPĖJIMAS:** šis veiksmas **galutinai pašalina** tenant schemą ir
visus jos duomenis. **Tik SUPER_ADMIN** gali tai atlikti.

Saugikliai:

1. Tenant'as turi būti `suspenduotas` mažiausiai 30 d.
2. Dialoge įvesti tenant slug ranka (kaip GitHub repo ištrynimas)
3. Įvesti MFA OTP kodą
4. Patvirtinti pridėtinę dialogą "Suprantu, kad duomenys bus ištrinti
   visam laikui"

Po patvirtinimo:

- `pg_dump` tenant schemos → archyvas `/backups/archived/<slug>-<ts>.sql.gpg`
- Archyvas saugomas 7 metus pagal LKT TIS turto valdymo tvarką
  (`reference/13.Turto_valdymo_tvarka.docx`)
- `DROP SCHEMA tenant_<slug> CASCADE`
- Audit įrašas: `TENANT_ARCHIVED` su pilna meta-informacija

---

## 4. Vartotojų valdymas

Meniu: **Tenant → Vartotojai** (TENANT_ADMIN) arba **Platforma →
Vartotojai** (SUPER_ADMIN platformos lygmens).

### 4.1 Vartotojų sąrašas

![PLACEHOLDER: vartotojų lentelė — el. paštas, vardas, rolė, MFA statusas, paskutinis prisijungimas, statusas, veiksmai]

Stulpeliai:

- El. paštas (unique key)
- Vardas, Pavardė
- Rolė: SUPER_ADMIN / TENANT_ADMIN / TENANT_OPERATOR / TENANT_VIEWER
- MFA: ✓ aktyvi / ✗ neaktyvi
- Paskutinis prisijungimas (YYYY-MM-DD HH:MM)
- Statusas: aktyvus / užrakintas / išjungtas
- Veiksmai: Redaguoti, MFA reset, Slaptažodžio reset, Užrakinti/Atrakinti, Išjungti

### 4.2 Naujo vartotojo pridėjimas

Mygtukas **+ Naujas vartotojas**

![PLACEHOLDER: naujo vartotojo forma — vardas, pavardė, el. paštas, rolė (dropdown), galiojimo data, MFA privaloma checkbox]

Forma:

1. **Vardas, Pavardė** — privaloma
2. **El. paštas** — unikalus tenant'e
3. **Rolė** — vienas iš:
   - `TENANT_ADMIN` — pilnas tenant valdymas, MFA privaloma
   - `TENANT_OPERATOR` — gali kurti politikas, vykdyti komandas
   - `TENANT_VIEWER` — tik skaityti
4. **Galiojimo data** — opcionalu (laikina paskyra rangovui)
5. **MFA privaloma** — auto-true ADMIN rolei; redaguojama kitoms

Po sukūrimo:

- Sistema sugeneruoja vienkartinį setup token (galiojantis 24 val.)
- Naujam vartotojui išsiunčiamas el. laiškas su pakvietimu
- Vartotojas spaudžia nuorodą, nustato slaptažodį, suaktyvina MFA

Audit: `USER_CREATED`.

### 4.3 Rolės priskyrimas / keitimas

Veiksmas "Redaguoti" → keisti rolę.

Saugiklis: rolė `SUPER_ADMIN` priskiriama **tik per CLI** (`make grant-superadmin EMAIL=`), ne per UI — saugumo kontrolinis taškas (ADR-012).

Pakeitimas iškart fiksuojamas kaip `SECURITY_EVENT` audit įraše su
`before_json` / `after_json`.

### 4.4 MFA reset

Veiksmas "MFA reset".

![PLACEHOLDER: MFA reset dialogas — įspėjimas, priežasties laukas, OTP patvirtinimas (vykdytojo)]

Naudojama, kai vartotojas prarado authenticator įrenginį. Po reset'o:

- Vartotojo `totp_secret` ištrinamas
- Pirmas prisijungimas priverstinai iš naujo veda į MFA setup ekraną
- Audit: `SECURITY_EVENT`, action `MFA_RESET`

Saugiklis: vykdytojo MFA OTP privalomas, priežasties laukas (≥ 20 simb.).

### 4.5 Slaptažodžio reset

Veiksmas "Slaptažodžio reset".

Sistema sugeneruoja vienkartinį reset token (60 min.) ir išsiunčia el.
laišką arba (jei SMTP nesukonfigūruotas) parodo nuorodą ekrane. Token
galiojimas tik vienkartinis.

Audit: `PASSWORD_RESET`.

### 4.6 Vartotojo išjungimas

Veiksmas "Išjungti".

- Vartotojas pažymimas `disabled=true`
- Visi aktyvūs refresh tokens revoke (užtrauktas vartotojas iškart
  "iškrenta" iš sesijų)
- Vartotojas saugomas 12 mėn. po deaktyvavimo (GDPR — saugojimo terminai),
  po to anonimizuojamas (`first_name=DELETED`, `last_name=DELETED`, audit
  ryšiai išlieka)
- Audit: `USER_DISABLED`

### 4.7 Aktyvių sesijų peržiūra ir nutraukimas

Vartotojo profilis → "Aktyvios sesijos".

![PLACEHOLDER: sesijų lentelė — sukūrimo data, IP, naršyklė (user-agent parsed), paskutinis aktyvumas, "Nutraukti" mygtukas]

Stulpeliai:

- Sukūrimo data
- IP adresas
- Naršyklė (parsed user-agent)
- OS
- Paskutinis aktyvumas
- Veiksmas: **Nutraukti**

Po "Nutraukti" — refresh token revoke; vartotojas iškart "iškrenta" tos
sesijos.

---

## 5. Politikų kūrimas — kiosk pavyzdys (12 žingsnių)

Politikos generuoja **validų AMAPI Policy JSON** pagal Google schema
(ADR-018). Sąrašas: **Tenant → Politikos**.

### 5.1 Politikų sąrašas

![PLACEHOLDER: politikų lentelė — pavadinimas, versija, taikymo įrenginiams sk., paskutinis pakeitimas, statusas]

### 5.2 Kiosk politikos kūrimas — pažingsninis pavyzdys

Mygtukas **+ Nauja politika** → vedlys per 12 žingsnių.

**Žingsnis 1 — Pavadinimas ir tipas**

![PLACEHOLDER: 1 žingsnis — pavadinimo įvedimas, tipo pasirinkimas (Kiosk / Fully Managed / COPE)]

- Pavadinimas: `Kiosk — Chrome (LKT priimamasis)`
- Tipas: **Kiosk** (vienintelė programa)

**Žingsnis 2 — Leidžiama programa**

![PLACEHOLDER: 2 žingsnis — programos pasirinkimas iš katalogo, paieška]

- Programos paieška: `Chrome`
- Pasirinkimas: `com.android.chrome` (Google Chrome)
- Versija: `stable` (rekomenduojama; arba konkretus versionCode)

**Žingsnis 3 — Apribojimai (draudžiamos funkcijos)**

![PLACEHOLDER: 3 žingsnis — apribojimų checkbox sąrašas]

Default'ai įjungti:

- ✓ USB debugging draudžiamas (`debuggingFeaturesAllowed: false`)
- ✓ Factory reset vartotojui draudžiamas (`factoryResetDisabled: true`)
- ✓ Kamera išjungta (`cameraDisabled: true`)
- ✓ Mikrofonas išjungtas (`unmuteMicrophoneDisabled: true`)
- ✓ Bluetooth išjungtas (`bluetoothDisabled: true`)
- ✓ Screen capture draudžiamas (`screenCaptureDisabled: true`)
- ✓ Install from unknown sources draudžiamas (`installUnknownSourcesAllowed: false`)
- ✓ Safe boot draudžiamas (`safeBootDisabled: true`)
- ✓ Vartotojo pridėjimas draudžiamas (`addUserDisabled: true`)

**Žingsnis 4 — Slaptažodžio politika**

![PLACEHOLDER: 4 žingsnis — PIN minimumas, biometrija, lockout timeout]

- PIN minimumas: 6 skaitmenų (rekomenduojama)
- PIN tipas: `numericComplex` (negali būti pakartojantis 123456)
- Biometrija (fingerprint, face) — leidžiama
- Lockout po nepavykusių bandymų: 10 → factory reset

**Žingsnis 5 — Tinklas (Wi-Fi, VPN)**

![PLACEHOLDER: 5 žingsnis — Wi-Fi SSID sąrašas, security tipas, slaptažodis arba 802.1X kredencialai]

- Leidžiamų Wi-Fi SSID sąrašas (whitelist): pvz., `LKT-Devices`
- Security: WPA2-Enterprise (802.1X), WPA3-Personal, ar kiti
- VPN profilio konfigūracija (opcionalu)

**Žingsnis 6 — OS atnaujinimų langas**

![PLACEHOLDER: 6 žingsnis — režimo pasirinkimas (AUTOMATIC / WINDOWED / POSTPONE), valandos]

- Režimas: `WINDOWED` (default)
- Langas: 02:00–05:00 (Europe/Vilnius laiko juosta)
- Postpone galimybė kritiniams atnaujinimams: `false`

**Žingsnis 7 — Programų katalogas**

![PLACEHOLDER: 7 žingsnis — papildomų force-install programų sąrašas]

Kiosk režime — paprastai tik viena programa. Jeigu reikalingos pagalbinės
(pvz., LKT autentifikatorius) — pridėkite čia su `installType: FORCE_INSTALLED`.

**Žingsnis 8 — Lock task režimas**

![PLACEHOLDER: 8 žingsnis — kiosk specifiniai parametrai]

- Status bar paslėpta: ✓
- Notifications: tik pranešimai iš leidžiamos programos
- Home button uždraustas: ✓
- Recent apps uždraustas: ✓
- Power button menu: ribotas

**Žingsnis 9 — Compliance taisyklės**

![PLACEHOLDER: 9 žingsnis — non-compliance veiksmas]

Jeigu įrenginys neatitinka politikos (pvz., root'intas):

- Veiksmas po `7` d.: `BLOCK` (užblokuoti per AMAPI)
- Veiksmas po `30` d.: `WIPE` (factory reset)

Pranešimas TENANT_ADMIN'ui per el. paštą ir audit įrašas iškart.

**Žingsnis 10 — Pavyzdinis JSON peržiūra**

![PLACEHOLDER: 10 žingsnis — sugeneruotas AMAPI Policy JSON, validacijos rezultatas]

Sistema parodo sugeneruotą JSON ir validacijos rezultatą per AJV
(`amapi-policy.schema.json`, ADR-018). Jeigu validacija nepraeina —
klaida raudonai, su konkrečiu lauku.

**Žingsnis 11 — Patvirtinimas**

![PLACEHOLDER: 11 žingsnis — santrauka, MFA OTP patvirtinimas]

Santrauka su visais nustatymais. Politikos kūrimas patvirtinamas vykdytojo
MFA OTP kodu.

**Žingsnis 12 — Priskyrimas įrenginiams**

![PLACEHOLDER: 12 žingsnis — įrenginių pasirinkimas / grupės]

Pasirinkite:

- Konkrečius įrenginius (multi-select)
- Įrenginių grupę (pvz., `priimamasis-tablets`)
- Visiems naujiems įrenginiams (default new-device policy)

Politika iškart push'inama per AMAPI; būsenos sinchronizavimas — kelios
minutės.

Audit: `POLICY_CREATED` + `POLICY_ASSIGNED` kiekvienam įrenginiui.

---

## 6. Programų katalogas

Meniu: **Tenant → Programos**

![PLACEHOLDER: programų katalogas — paieška iš managed Google Play, įdiegtų programų sąrašas, force-install vėliavos]

### 6.1 Programos pridėjimas iš managed Google Play

1. Mygtukas **+ Pridėti programą**
2. Atsidaro managed Google Play iframe (per AMAPI `webApps` endpoint)
3. Paieška: `Chrome` arba kitos programos pavadinimas
4. Pasirinkimas → **Approve**
5. Programa atsiranda tenant kataloge

### 6.2 Versijos pinning

Programos eilutė → **Versija** dropdown:

- `latest` — visada naujausia stabili
- `version:123456789` — konkretus versionCode (rekomenduojama production)
- `version:rollback` — grįžti į ankstesnę

### 6.3 Force install / force update

Programos eilutė → **Install type**:

- `AVAILABLE` — vartotojas gali pats įdiegti per Play (ne kiosk)
- `FORCE_INSTALLED` — auto-įdiegiama per AMAPI
- `BLOCKED` — neleidžiama
- `REQUIRED_FOR_SETUP` — turi būti įdiegta prieš onboardingo pabaigą

---

## 7. QR generavimas onboardingui — 6 žingsniai

Meniu: **Tenant → Onboardingas → Naujas QR**

![PLACEHOLDER: QR generavimo vedlys]

**Žingsnis 1 — Politikos pasirinkimas**

Dropdown'as su tenant politikomis. Pasirenkama politika, kuri bus
taikoma įrenginiui po enrollmento.

**Žingsnis 2 — Galiojimo terminas**

- TTL: 1 val. (default), 24 val., 7 d. (max)
- Galima nustatyti tikslią galiojimo datą-laiką

**Žingsnis 3 — One-time vs multi-use**

- **One-time** — vienas įrenginys naudoja vieną kartą (rekomenduojama
  saugumui)
- **Multi-use** — keli įrenginiai gali naudoti (max kiekis pasirenkamas;
  tinka masiniam onboarding'ui)

**Žingsnis 4 — Žymėjimas (asset tag)**

Opcionalus laukas, kuris bus priskiriamas įrenginiui automatiškai
(pvz., `LKT-TAB-2026-001`).

**Žingsnis 5 — Generuoti**

Spauskite **Generuoti**. Sistema kreipiasi į AMAPI
`enterprises.enrollmentTokens.create`, gauna token, generuoja QR.

**Žingsnis 6 — Atsisiųsti**

![PLACEHOLDER: QR kodo peržiūra, atsisiuntimo mygtukai]

Atsisiuntimo galimybės:

- **PNG** — vienas atvaizdas (skenavimui ekrane)
- **PDF A4** — su LKT logotipu, instrukcijomis lietuviškai, asset tag
- **Spausdinti** — tiesioginis spausdinimas iš naršyklės

Audit: `ENROLLMENT_TOKEN_CREATED`.

---

## 8. Masinis onboardingas (CSV)

Meniu: **Tenant → Onboardingas → Masinis CSV**

### 8.1 CSV šablonas

Atsisiųskite šabloną iš ekrano viršaus arba sukurkite rankiniu būdu:

```csv
imei,serial,asset_tag,policy_slug,notes
356938035643809,RZCT901XYZA,LKT-TAB-2026-001,kiosk-chrome,Pravieniskiu priimamasis
356938035643810,RZCT901XYZB,LKT-TAB-2026-002,kiosk-chrome,Vilniaus priimamasis
356938035643811,RZCT901XYZC,LKT-TAB-2026-003,kiosk-chrome,Kauno priimamasis
```

Stulpeliai:

- `imei` (privalomas, 15 skaitmenų)
- `serial` (privalomas)
- `asset_tag` (opcionalus, bet rekomenduojamas inventoriui)
- `policy_slug` (privalomas — tenant'e turi egzistuoti politika)
- `notes` (opcionalus)

### 8.2 Upload žingsniai

![PLACEHOLDER: masinio CSV upload ekranas — drag'n'drop, validacijos rezultatai, preview lentelė]

1. **Pasirinkti failą** — drag'n'drop arba "Browse"
2. **Validuoti** — sistema patikrina:
   - Stulpelių pavadinimus
   - IMEI Luhn checksum
   - Politikos egzistavimą
   - Dublikatus su jau įregistruotais įrenginiais
3. **Peržiūra** — lentelė su `ok` / `error` ženklais kiekvienai eilutei
4. **Generuoti tokens** — sistema sukuria enrollment token kiekvienai
   eilutei (multi-use=false, TTL pagal pasirinkimą)
5. **Atsisiųsti rezultatus** — ZIP su:
   - `tokens.csv` (token per kiekvieną įrenginį)
   - `qr-codes/<asset_tag>.png` (QR kodai)
   - `qr-codes/<asset_tag>.pdf` (spausdinami)

Audit: `BULK_ENROLLMENT_INITIATED` su CSV checksum (SHA-256).

---

## 9. Įrenginių valdymas

Meniu: **Tenant → Įrenginiai**

### 9.1 Įrenginių sąrašas

![PLACEHOLDER: įrenginių lentelė — asset_tag, model, OS versija, paskutinė sinchronizacija, baterija, compliance, statusas]

Stulpeliai:

- **Asset tag**
- **Model** (pvz., Samsung Galaxy Tab S9)
- **IMEI / Serial**
- **OS** (pvz., Android 14, security patch 2026-04-05)
- **Paskutinė sinchronizacija** (su AMAPI)
- **Baterija** %
- **Atmintis** (free / total GB)
- **Compliance** (✓ / ✗ + priežastis)
- **Statusas:** `provisioning`, `active`, `non-compliant`, `lost`,
  `wiped`, `deactivated`
- **Veiksmai**

### 9.2 Filtrai

![PLACEHOLDER: filtrų panelė]

- Statusas (dropdown)
- Politika (dropdown)
- Modelio paieška (text)
- OS versija (range)
- Compliance (✓ / ✗ / abu)
- Paskutinė sinchronizacija (data range)
- Asset tag paieška (text)

### 9.3 Įrenginio detalė

Eilutės paspaudimas atveria detalę.

![PLACEHOLDER: įrenginio detalė — bendra info, taikoma politika, įdiegtos programos, paskutinės komandos, audit įrašai, hardware info]

Skiltys:

- **Bendra informacija** (asset tag, IMEI, serial, model, MAC)
- **Statusas** (compliance, paskutinis sync, baterija, atmintis)
- **Politika** (kuri pritaikyta, kada paskutinį kartą sync'inta)
- **Įdiegtos programos** (pavadinimas, versija, šaltinis)
- **Komandos** (sąrašas su statusu: pending, ack, success, failed)
- **Audit** (10 paskutinių įvykių susijusių su įrenginiu)

### 9.4 Komandos

Įrenginio detalė → **Komandos** skiltyje yra mygtukai:

#### 9.4.1 LOCK

![PLACEHOLDER: LOCK dialogas — patvirtinimas]

Užrakina įrenginį (lock screen). Vartotojas turės įvesti PIN
atrakinimui. Komanda išsiunčiama per AMAPI `issueCommand`. Audit:
`DEVICE_COMMAND_LOCK`.

#### 9.4.2 REBOOT

Įrenginys perkraunamas. Audit: `DEVICE_COMMAND_REBOOT`.

#### 9.4.3 RESET_PASSWORD

Atstato įrenginio PIN į administratoriaus nustatytą laikiną reikšmę
(įvedama dialoge). Audit: `DEVICE_COMMAND_RESET_PASSWORD`.

#### 9.4.4 WIPE (factory reset)

![PLACEHOLDER: WIPE dialogas — DOUBLE CONFIRMATION]

**DESTRUKTYVUS VEIKSMAS** — atstato įrenginį į gamyklinius nustatymus,
ištrina visus duomenis ir korporatyvią konfigūraciją.

Saugikliai (double-confirm):

1. Dialoge įvesti asset tag ranka
2. Pasirinkti priežastį iš dropdown'o:
   - Įrenginys prarastas / pavogtas
   - Įrenginys decomissionuojamas
   - Compliance pažeidimas neištaisytas
   - Kita (su privalomu free text)
3. MFA OTP patvirtinimas
4. Spaudžiama "Patvirtinu — atlikti WIPE"

Audit: `DEVICE_COMMAND_WIPE` su pilna meta-informacija ir vykdytojo IP /
user-agent.

#### 9.4.5 START_LOST_MODE / STOP_LOST_MODE

Įjungia įrenginio "Lost mode": ekrane rodomas pranešimas (LKT
kontaktas), GPS lokacija periodiškai pranešama (jei leista politikoje),
SIM lock'as iškart. Audit: `DEVICE_LOST_MODE_STARTED`.

Sustabdymas — `STOP_LOST_MODE`. Audit: `DEVICE_LOST_MODE_STOPPED`.

#### 9.4.6 CLEAR_APP_DATA / RELINQUISH_OWNERSHIP

Veiksmai retesni. `CLEAR_APP_DATA` ištrina vienos programos duomenis.
`RELINQUISH_OWNERSHIP` atjungia įrenginį iš tenant valdymo (be wipe).

---

## 10. Audito peržiūra ir eksportas

Meniu: **Tenant → Auditas** (TENANT_ADMIN / TENANT_OPERATOR /
TENANT_VIEWER)
arba **Platforma → Auditas** (SUPER_ADMIN)

### 10.1 Audito sąrašas

![PLACEHOLDER: audito lentelė — timestamp, vartotojas, veiksmas, resursas, IP, statusas]

Stulpeliai:

- **Timestamp** (UTC, ISO 8601)
- **Vartotojas** (el. paštas, rolė)
- **Veiksmas** (`LOGIN_SUCCESS`, `POLICY_CREATED`, ...)
- **Resursas** (tipas + ID)
- **IP**
- **User-agent**
- **Statusas** (✓ / ✗)
- **Detalės** (expand'inama eilutė, parodo `before_json` / `after_json`)

### 10.2 Filtrai

- Data range (default 7 d.)
- Veiksmas (multi-select)
- Vartotojas (paieška)
- Resurso tipas
- Statusas (success / failure / abu)
- Tik `SECURITY_EVENT` (toggle)

### 10.3 Eksportas

Mygtukas **Eksportuoti**.

![PLACEHOLDER: eksporto dialogas — formato pasirinkimas, data range, manifest preview]

Žingsniai:

1. Pasirinkti formatą: `JSON` arba `CSV`
2. Pasirinkti data range (max 90 d. per kartą; ilgesni — keliom dalim)
3. Pasirinkti tik `SECURITY_EVENT` arba visi
4. Spausti **Generuoti**
5. Atsisiųsti archyvą ZIP:
   - `audit-export-YYYYmmdd-HHMMSS.json` (arba `.csv`)
   - `manifest.json` (SHA-256, vykdytojo info, request ID, eilučių sk.)

Manifest pavyzdys:

```json
{
  "exported_at": "2026-05-11T09:32:15Z",
  "exported_by": "admin@lkt.lt",
  "tenant_slug": "lkt-pravieniskiu",
  "date_range": { "from": "2026-04-11", "to": "2026-05-11" },
  "row_count": 4287,
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "filter": { "category": "SECURITY_EVENT" }
}
```

Manifest leidžia įrodyti chain-of-custody auditui. Audit: `AUDIT_EXPORTED`.

---

## 11. Vartotojo profilis

Meniu: viršutiniame dešiniajame kampe avatar → **Mano profilis**

![PLACEHOLDER: profilio ekranas — bendra info, slaptažodžio keitimas, MFA statusas, sesijos]

### 11.1 Slaptažodžio keitimas

1. Įvesti dabartinį slaptažodį
2. Įvesti naują (14+ simbolių, kompleksiškumas)
3. Pakartoti naują
4. **Patvirtinti**

Sistema patikrina paskutinius 5 slaptažodžius (history) — naujas turi
būti unikalus.

Po pakeitimo — visi kiti aktyvūs refresh tokens revoke (vartotojas
"iškrenta" iš kitų įrenginių). Audit: `PASSWORD_CHANGED`.

### 11.2 MFA peržiūra

- Statusas: aktyvi / neaktyvi
- Atstatymo kodų likę: X / 10
- **Sugeneruoti naujus atstatymo kodus** (senieji panaikinami)
- **Išjungti MFA** — leidžiama TIK ne-admin rolėms; admin rolėse mygtukas
  pilkas (gray-out) su žinutė "MFA admin rolėse privaloma"

### 11.3 Aktyvios sesijos

Žr. 4.7 skyrių aukščiau.

### 11.4 Kalbos perjungimas

Profilyje → "Sąsajos kalba": `Lietuvių` (default) / `English`.
Pakeitimas iškart galioja; nereikia perkrauti puslapio (i18next, ADR-008).

---

## 12. Privatūs nustatymai (SUPER_ADMIN)

Meniu: **Platforma → Nustatymai**

![PLACEHOLDER: globalūs platformos nustatymai]

Skiltys:

- **SMTP konfigūracija** (host, port, user, pass — pass šifruojamas DB)
- **Audit retencija** (default 550 d.)
- **Backup retencija** (default 30 d.)
- **AMAPI režimas** (mock / production) — tik view, keičiamas per `.env`
- **Sertifikato monitoring** — Caddy ACME statusas, paskutinis renewal
- **Audit log peržiūra dėl pačios platformos** (jokio tenant turinio)

Pakeitimai šifruojami AES-256-GCM (ADR-003) ir audit'inami.

---

## 13. Pagalbos resursai

Kiekviename ekrane viršuje dešinėje yra **Pagalba** ikona, vedanti į
kontekstuojamą šios dokumentacijos skyrių. Taip pat:

- [diegimas.md](./diegimas.md) — diegimas
- [trikciu-salinimas.md](./trikciu-salinimas.md) — dažnos problemos
- [api.md](./api.md) — REST API
- [saugumas-nksc.md](./saugumas-nksc.md) — KSRA atitikties matrica
