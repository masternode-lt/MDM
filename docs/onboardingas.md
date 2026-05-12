# Įrenginių onboardingo vadovas

**Tikslinė auditorija:** LKT diegimo inžinierius, programos diegėjas
priimamuosiuose pataisos įstaigose, galutinis įrenginio konfigūratorius

Šiame vadove aprašyti **keturi onboardingo scenarijai**: QR kodas,
Zero-touch, masinis CSV ir rankinis `afw#setup`. Pasirinkimas
priklauso nuo įrenginio kiekio, įrenginių tiekėjo ir Zero-touch
licencijos.

| Scenarijus       | Tinka kai...                                            | Kiekis        |
|------------------|---------------------------------------------------------|---------------|
| QR kodas         | Yra naujas/factory-reset įrenginys, fizinis priėjimas   | 1-50          |
| Zero-touch       | Įrenginiai pirkti per Google Zero-touch resellerį       | 50+           |
| Masinis CSV      | Daug įrenginių, paruošiama batch token'ų (QR popieriumi)| 20-500        |
| `afw#setup`      | Jeigu QR neveikia (sena Android versija), rankiniam     | 1-10          |

---

## 1. Bendrieji reikalavimai

### 1.1 Įrenginio reikalavimai

- Android 9.0 (API 28) arba naujesnė (rekomenduojama 11+ / API 30+)
- **Factory state** arba **factory reset** atliktas
- Aktyvus interneto ryšys (Wi-Fi arba mobiliais duomenimis)
- NFC opcionalu (`Tap & Go` provisioning, retai naudojamas)
- Originalus Google Play Services (ne LineageOS / AOSP custom)

### 1.2 Administratoriaus pasiruošimas

- Tenant'as sukurtas portale
- Politika sukurta (žr. [administravimo-vadovas.md](./administravimo-vadovas.md) 5 skyrių)
- TENANT_ADMIN arba TENANT_OPERATOR teisės

---

## 2. QR kodo scenarijus

### 2.1 Administratoriaus žingsniai (portale)

1. Prisijungti prie portalo
2. Pereiti į **Tenant → Onboardingas → Naujas QR**
3. Pasirinkti politiką (pvz., `kiosk-chrome`)
4. Galiojimo terminas: 1 val. (default; tinka tuoj pat skenuojant)
5. One-time / multi-use: **one-time** (rekomenduojama)
6. Spausti **Generuoti**
7. Atsisiųsti **PDF** (A4) arba **PNG**
8. Atspausdinti arba parodyti antrame ekrane

### 2.2 Įrenginio pusės žingsniai

Žingsniai galutiniam vartotojui (atspausdinkite kartu su QR):

**1 — Factory reset (jei įrenginys nebuvo iškart iš dėžės)**

```
Settings → System → Reset options → Erase all data (factory reset)
```

Įrenginys perkrauna ir paleidžia setup wizard'ą iš naujo.

**2 — Paleisti setup wizard'ą**

```
Welcome screen → "Get started"
```

**3 — Pasiekti QR skenavimo režimą**

Welcome screen'e (kur prašoma pasirinkti kalbą) **palieskite ekraną
6 (šešis) kartus toje pačioje vietoje**.

Pasirodys QR scanner.

**Jei 6 kartų palietimas neveikia (kai kuriuose Samsung modeliuose):**
- Welcome screen'e pasirinkite kalbą
- Vėliau, kuomet pasirodys "Connect to Wi-Fi" ekranas, palieskite "Don't connect now"
- Setup wizard'as kreipsis "Verify your account" — toje vietoje
  palieskite logotipą 6 kartus

**4 — Prijungti tinklą**

Jeigu QR scanner reikalauja Wi-Fi pirma — prisijunkite prie LKT Wi-Fi
tinklo arba mobiliais duomenimis.

**5 — Nuskenuoti QR**

Nukreipkite kamerą į atspausdintą QR. Įrenginys automatiškai:

- Atsisiunčia Android Device Policy (DPC) iš Google Play
- Įrašo įrenginį kaip Device Owner
- Susieja su LKT MDM enterprise per AMAPI

**6 — Laukti**

Provisioning'as trunka 3-10 min. priklausomai nuo interneto greičio
ir politikos sudėtingumo. Įrenginys gali kelis kartus perkrauti.

**7 — Patvirtinti**

Kai pasirodo politikos pritaikytas ekranas (kiosk režime — Chrome,
fully-managed — modifikuotas launcher) — provisioning'as sėkmingas.

Portale įrenginys atsiras `Tenant → Įrenginiai` sąraše su statusu
`active` arba `provisioning` (iki visiško sync'o).

### 2.3 PDF instrukcijos pavyzdys

Atspausdinto PDF struktūra (auto-generuojama):

```
+----------------------------------------------------+
|  LKT MDM įrenginio konfigūracija                   |
|  Asset tag: LKT-TAB-2026-001                       |
|  Politika: kiosk-chrome                            |
|  QR galioja iki: 2026-05-11 14:32 UTC              |
|                                                    |
|  Žingsniai:                                        |
|  1. Factory reset įrenginį                         |
|  2. Welcome ekrane palieskite 6 kartus             |
|  3. Prijunkite Wi-Fi                                |
|  4. Nuskenuokite QR žemiau                         |
|  5. Laukite 5-10 min., kol baigsis                 |
|                                                    |
|         [QR KODAS, 8×8 cm]                         |
|                                                    |
|  Klausimai: mdm-help@kaldep.lt                     |
+----------------------------------------------------+
```

---

## 3. Zero-touch scenarijus

Naudojama, kai įrenginiai pirkti per Google Zero-touch oficialius
resellerius (Samsung B2B, Lenovo, ir t.t.).

### 3.1 Prerequisites

- LKT registruota Google Zero-touch konsolėje
  (https://partner.android.com/zerotouch)
- Reseller perdavė įrenginių IMEI sąrašą Google'ui
- LKT GCP service account turi `roles/androidmanagement.user`

### 3.2 Konfigūracijos sukūrimas

**Vienkartinis žingsnis Zero-touch konsolėje:**

1. Eikite į https://partner.android.com/zerotouch
2. Sukurkite naują konfigūraciją: `LKT-MDM-Kiosk-Config`
3. DPC: `Android Device Policy`
4. DPC extras (JSON):

```json
{
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    "com.google.android.apps.work.clouddpc.EXTRA_ENROLLMENT_TOKEN": "<TOKEN_PLACEHOLDER>"
  }
}
```

5. **DĖMESIO:** `<TOKEN_PLACEHOLDER>` reikia keisti, kadangi Zero-touch
   reikalauja **multi-use enrollment token** (vienas token visiems
   įrenginiams batch'e).

### 3.3 Multi-use token generavimas

Portale:

1. **Tenant → Onboardingas → Naujas QR**
2. Politika: `kiosk-chrome`
3. Galiojimas: **30 d.** (Zero-touch use case'ui ilgesnis)
4. Tipas: **Multi-use** (max kiekis pagal įrenginių batch'ą, pvz., 100)
5. Generuoti — gauti `enrollmentToken` reikšmę

### 3.4 IMEI priskyrimas konfigūracijai

Zero-touch konsolėje:

1. Pereiti į **Devices** skiltį
2. Pasirinkti įrenginių IMEI (importas iš CSV)
3. Priskirti konfigūraciją `LKT-MDM-Kiosk-Config`

### 3.5 Įrenginio pusės žingsniai

Galutiniam vartotojui — **nieko nedaryti**. Įrenginys factory state'e
įjungtas su interneto ryšiu (Wi-Fi nustatomas welcome ekrane):

1. Įjungti įrenginį
2. Pasirinkti kalbą
3. Prijungti Wi-Fi
4. **Zero-touch auto-enrollment** prasideda automatiškai
5. Provisioning'as 5-15 min.
6. Politikos pritaikytas ekranas

Portale įrenginys atsiranda `Tenant → Įrenginiai` sąraše.

### 3.6 Trūkumai ir saugikliai

- Multi-use token saugumas — jei token nuteka, bet kas, turintis IMEI'jus
  iš Zero-touch konsolės, gali enrollinti pseudo įrenginį. Saugiklis:
  trumpas TTL (max 30 d.) ir reguliari rotacija.
- Reseller priklausomybė — jei Samsung B2B portalas neprieinamas,
  Zero-touch onboarding'as sustabdytas. Rekomenduojama atsarginė
  procedūra per QR.

---

## 4. Masinis CSV scenarijus

Naudojama, kai įrenginiai NE Zero-touch, bet jų daug (20-500), o factory
reset ir QR skenavimas atliekamas vienoje vietoje (pvz., MASTERNODE
sandėlys arba LKT IT departamentas).

### 4.1 Administratoriaus žingsniai

1. Paruošti CSV su IMEI / serial / asset_tag (žr.
   [administravimo-vadovas.md](./administravimo-vadovas.md) 8 skyrių)
2. Pereiti į **Tenant → Onboardingas → Masinis CSV**
3. Upload CSV
4. Validacija — sistema patikrina dublikatus, IMEI checksum
5. Patvirtinti — sistema sukuria tokens (one-time per kiekvieną
   įrenginį)
6. Atsisiųsti ZIP su:
   - `qr-codes/<asset_tag>.pdf` (vienas PDF kiekvienam įrenginiui)
   - `tokens.csv` (asset_tag → token mapping'as)

### 4.2 Diegėjo (sandėlyje) žingsniai

Procesas vienam įrenginiui:

1. Paimti įrenginį iš dėžės
2. Pridėti asset_tag lipduką (jei dar nėra)
3. Įjungti, factory reset (jei pirkta atidaryta dėžė)
4. Suskenuoti atitinkamą QR PDF
5. Laukti provisioning'o pabaigos (5-10 min.)
6. Patvirtinti, kad portale įrenginys atsirado statusu `active`
7. Įdėti į išsiuntimo dėžę kartu su atspausdinta etikete

Rekomenduojama dirbti **batch'ais po 10-20** vienu metu (paraleliai
provisioning'as), kad būtų išnaudotas tinklo bandwidth.

### 4.3 Audit trail

Visi enrollment'ai automatiškai audit'inami:

- `BULK_ENROLLMENT_INITIATED` su CSV SHA-256
- `ENROLLMENT_TOKEN_CREATED` kiekvienam token'ui
- `DEVICE_ENROLLED` kiekvienam sėkmingam enrollment'ui

---

## 5. Rankinis `afw#setup` scenarijus

Naudojama, kai:

- QR scanner neveikia (sena Android versija arba kamera sugadinta)
- Įrenginys jau iš dalies sukonfigūruotas, bet reikia perdaryti į MDM

### 5.1 Administratoriaus žingsniai

1. Sugeneruoti vienkartinį enrollment token (kaip QR scenarijuje)
2. Nukopijuoti token reikšmę į clipboard arba užrašyti popieriuje

### 5.2 Įrenginio pusės žingsniai

1. Factory reset įrenginį
2. Welcome ekrane pereiti iki "Add account" lauko
3. Įvesti **`afw#setup`** kaip vartotojo el. paštą
4. Spausti **Next**
5. Įrenginys atsisiunčia Android Device Policy iš Google Play
6. Pasirodo enrollment token įvedimo laukas
7. Įvesti gautą token reikšmę
8. Patvirtinti — provisioning'as prasideda

### 5.3 Pastabos

- `afw#setup` lėtesnis nei QR (~10-15 min.)
- Reikia rankinio token įvedimo — galimos klaidos, naudokite QR jei
  įmanoma
- Token galiojimas iki 24 val. (per šį laiką reikia užbaigti)

---

## 6. Trikčių šalinimas onboardingo metu

### 6.1 "Šis QR kodas negaliojantis" / "Invalid token"

**Priežastys:**

- Token TTL pasibaigė
- Token jau panaudotas (one-time)
- Multi-use token max kiekis pasiektas

**Sprendimas:** generuokite naują token portale ir naują QR.

### 6.2 "Network error" provisioning'o metu

**Priežastys:**

- Wi-Fi nepasiekia googleapis.com / play.google.com
- LKT firewall blokuoja outbound HTTPS

**Sprendimas:**

- Patikrinkite, ar Wi-Fi turi interneto prieigą (paspauskite Wi-Fi įjungimo
  metu — galite atidaryti naršyklę "Sign in to network" puslapyje)
- LKT firewall'e leiskite:
  - `*.googleapis.com:443`
  - `*.google.com:443`
  - `play.google.com:443`
  - `clients3.google.com:443`

### 6.3 Įrenginys "stuck" "Setting up device" ekrane

**Priežastys:**

- Politika netinkama (pvz., reikalauja programos, kurios nėra
  managed Play kataloge)
- Įrenginys senesnis nei API 28

**Sprendimas:**

- Atidarykite portale įrenginio detalę → "Provisioning log" (auto-pull
  iš AMAPI)
- Patikrinkite klaidą; pvz., "App not available in managed Play":
  reikia approve programą per managed Play katalogą
- Factory reset įrenginį ir paleisti iš naujo su pataisyta politika

### 6.4 Įrenginys atsirado portale, bet statusas `non-compliant`

**Priežastys:**

- Vartotojas neaktyvavo PIN po enrollmento
- Saugumo patch level senesnis nei reikalavimas
- Įrenginys root'intas

**Sprendimas:**

- Portale įrenginio detalė → "Compliance reasons" parodys konkrečią
  problemą
- Veiksmas pagal politikos `nonComplianceActions` nustatymą:
  - `BLOCK` po 7 d.
  - `WIPE` po 30 d.

### 6.5 QR scanner neatsidaro po 6 palietimų

**Priežastys:**

- Senas welcome wizard (Android 9-10)
- Custom OEM launcher (kai kurie Huawei, Xiaomi modeliai)

**Sprendimas:**

- Naudokite `afw#setup` scenarijų (5 skyrius)
- Arba pereikite į **Settings → Apps → Show system apps → Setup
  Wizard → Storage → Clear data** ir paleiskite iš naujo

---

## 7. Po-onboardingo patikrinimas

Po kiekvieno onboarding'o (rekomenduojama checklist):

- [ ] Įrenginys atsirado portale `Tenant → Įrenginiai`
- [ ] Statusas `active`, ne `provisioning`
- [ ] Compliance ✓
- [ ] Politika `appliedPolicyVersion` atitinka tenant'o aktualią
- [ ] Įrenginio detalė rodo OS versiją, security patch, baterija
- [ ] Asset tag matomas
- [ ] Audit įraše yra `DEVICE_ENROLLED`
- [ ] Testas: išsiųsti **LOCK** komandą, įrenginys užsirakino per 30 s.
- [ ] LKT inventoriaus sistemoje (jei egzistuoja) įrenginys atnaujintas

---

## 8. Decommissioning (atjungimas)

Kai įrenginys decomissionuojamas (parduodamas, perduodamas):

1. Portale: **Tenant → Įrenginiai → <įrenginys> → WIPE**
2. Patvirtinti double-confirm dialogą
3. Laukti, kol įrenginys ack'ina komandą (~5 min.)
4. Įrenginys atstato factory settings
5. Portale įrenginys pažymimas `wiped`, vėliau `deactivated`
6. Asset tag lipdukas pašalinamas fiziškai
7. LKT inventoriaus sistemoje pažymėti kaip "decomissioned"

Audit: `DEVICE_COMMAND_WIPE` + `DEVICE_DEACTIVATED`.
