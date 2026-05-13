# Entra ID SSO (OIDC) konfigūracija MDM sprendimui

Ši instrukcija aprašo, kaip aktyvuoti vienkartinio prisijungimo (Single Sign-On)
integraciją su Microsoft Entra ID (buvęs Azure AD) Lietuvos kalėjimų tarnybos
(LKT) M365 tenant'e. Po sėkmingo aktyvavimo MDM administratoriai galės jungtis
naudodami savo LKT korporacines paskyras be papildomo TOTP žingsnio
(MFA gaunamas iš Entra ID Conditional Access).

> **Svarbu:** `SUPER_ADMIN` paskyra **niekada** nejungiama per SSO — tai
> sąmoningas saugumo apribojimas (break-glass paskyra). Žiūrėkite skiltį
> "Saugumo svarba" žemiau.

---

## 1. Architektūros apžvalga

```
[Vartotojas]  ─►  MDM /api/auth/oidc/start  ─►  login.microsoftonline.com
                                                         │
                                                         ▼
                                          (vartotojas prisijungia +
                                           Conditional Access MFA)
                                                         │
                                                         ▼
[Vartotojas]  ◄─  /api/auth/oidc/callback?code=...  ◄────┘
       │
       ▼
   (MDM verifikuoja ID token, JIT provisioning, issue MDM JWT)
```

Naudojama:

- **OAuth 2.0 Authorization Code Flow + PKCE** (RFC 7636) — saugiausias
  variantas. PKCE apsaugo nuo authorization code interception.
- **OpenID Connect** ID token su RS256 parašu (JWKS verifikacija).
- **state** parametras — CSRF apsauga, 5 min TTL.
- **nonce** parametras — replay attack apsauga.

---

## 2. Azure portal — App registracija

### 2.1 Sukurkite naują registraciją

1. Eikite į [Azure portal](https://portal.azure.com) → **Entra ID** →
   **App registrations** → **New registration**.
2. **Name:** `MDM – LKT (production)` (arba `MDM – LKT (staging)`).
3. **Supported account types:** *Accounts in this organizational directory only*.
4. **Redirect URI** (Web platform): `https://mdm.lkt.lt/api/auth/oidc/callback`
   (pakeiskite domain'ą pagal jūsų diegimą).
5. Spauskite **Register**.

### 2.2 Užregistruokite papildomus redirect URI

Jei naudojate staging + production aplinkas — pridėkite abu:

- `https://mdm.lkt.lt/api/auth/oidc/callback`
- `https://mdm-staging.lkt.lt/api/auth/oidc/callback`

Eikite į **Authentication** → **Web** → **Add URI**.

### 2.3 Sukurkite Client Secret

1. Eikite į **Certificates & secrets** → **Client secrets** → **New client secret**.
2. **Description:** `MDM backend OIDC secret`.
3. **Expires:** **6 mėnesiai** (rekomendacija — KSRA reikalauja regulieriai rotuoti).
4. **Value** — **NUSIKOPIJUOKITE iškart** (Azure rodo tik vieną kartą!).
5. Įveskite į MDM admin UI: `/platform/sso` → "Client Secret" laukas.
   Secret'as bus AES-256-GCM šifruotas DB lygmenyje per `EncryptionService`.

> **Rotacija:** prieš secret'o pabaigos datą sukurkite naują, įveskite į MDM,
> tik tada ištrinkite seną Azure portale. Žiūrėkite `docs/raktu-rotacija.md`.

### 2.4 Konfigūruokite API permissions

1. **API permissions** → **Add a permission** → **Microsoft Graph**.
2. **Delegated permissions** — pridėkite:
   - `User.Read` — vartotojo profilio skaitymas
   - `GroupMember.Read.All` — security grupių sąrašo skaitymas (kad
     `groups` claim'as patektų į ID token'ą)
3. Spauskite **Grant admin consent for [LKT]** (reikalauja Global Admin).

### 2.5 Token konfigūracija — groups claim

1. **Token configuration** → **Add groups claim**.
2. Pasirinkite **Security groups** (LKT atveju to pakanka; jei norite
   M365 groups — pridėkite ir tas).
3. **ID Token** lauke pažymėkite **Group ID**.
4. Spauskite **Save**.

Po šio žingsnio ID token'as turės `groups` claim'ą su Entra ID group object ID'is.

### 2.6 Suraskite Application (client) ID ir Directory (tenant) ID

1. Eikite į **Overview** puslapį.
2. Nukopijuokite:
   - **Application (client) ID** — eis į MDM UI lauką "Client ID"
   - **Directory (tenant) ID** — eis į "Tenant ID"

---

## 3. Entra ID security grupių paruošimas

LKT IT komanda turi sukurti (arba panaudoti esamas) security grupes
vartotojų rolėms MDM sistemoje:

| Entra ID grupė (pvz.)         | MDM rolė            | Aprašymas                       |
|-------------------------------|---------------------|---------------------------------|
| `LKT-MDM-Administrators`      | `TENANT_ADMIN`      | Pilna prieiga tenant viduje    |
| `LKT-MDM-Operators`           | `TENANT_OPERATOR`   | Įrenginių valdymas, politikos  |
| `LKT-MDM-Auditors`            | `TENANT_VIEWER`     | Tik skaitymas + audito eksportas |

### 3.1 Suraskite grupės Object ID

1. Entra ID portale → **Groups** → spauskite ant grupės pavadinimo.
2. **Object ID** GUID lauke — nukopijuokite (pvz., `1a2b3c4d-...`).
3. Šitą GUID įvesite MDM admin UI `/platform/sso/group-mappings` puslapyje.

---

## 4. MDM UI konfigūravimas

Prisijunkite kaip **SUPER_ADMIN** (lokalus prisijungimas) ir eikite į
`/platform/sso`.

### 4.1 Pagrindiniai laukai

| Laukas                | Reikšmė                                                    |
|-----------------------|------------------------------------------------------------|
| **Mode**              | `enabled`                                                   |
| **Tenant ID**         | Directory ID iš Azure portal (žingsnis 2.6)                |
| **Client ID**         | Application ID iš Azure portal                              |
| **Client Secret**     | Iš žingsnio 2.3 (saugomas šifruotai)                        |
| **Redirect URI**      | `https://mdm.lkt.lt/api/auth/oidc/callback`                |
| **Allowed Groups**    | CSV su Entra ID group object ID'iais (filtras login'ui)    |
| **JIT Provisioning**  | `true` (rekomenduojama)                                     |
| **Default Role**      | `TENANT_VIEWER` (saugiausias defaultas)                    |
| **Default Tenant**    | Pagrindinis LKT tenant'as (pvz., `lkt-prod`)                |

Spauskite **Save**.

### 4.2 Group → Role mapping

`/platform/sso/group-mappings` puslapyje pridėkite kiekvienai grupei:

1. **Entra Group ID** — žingsnis 3.1
2. **MDM Tenant** — kuriame tenant'e taikoma rolė
3. **MDM Role** — `TENANT_ADMIN` / `TENANT_OPERATOR` / `TENANT_VIEWER`
4. **Description** — pvz. "LKT centro IT komanda"

> **Pastaba:** SUPER_ADMIN rolės per SSO **negalima** priskirti — DTO
> validacija tai blokuoja serverio lygmenyje.

### 4.3 Test connection

Po išsaugojimo paspauskite **Test SSO Configuration** (admin UI mygtukas).
Tai patikrins:
- Issuer discovery URL pasiekiamas
- JWKS atsisiunčiamas
- Client ID / Secret galioja (per token endpoint dummy request'ą)

---

## 5. Vartotojo prisijungimo patirtis

Po aktyvavimo prisijungimo puslapyje (`/login`) atsiranda mygtukas
**Prisijungti su LKT paskyra**. Spustelėjus:

1. Vartotojas nukreipiamas į `login.microsoftonline.com`
2. Suveda LKT email + slaptažodį
3. (Jei aktyvuotas Conditional Access) — atlieka MFA (SMS / Authenticator app)
4. Sutinka su consent'u (pirmą kartą — `User.Read`, `GroupMember.Read.All`)
5. Grąžinamas į MDM — automatiškai prisijungęs, MFA žingsnis nebūtinas

> Jei vartotojas dar neegzistuoja MDM DB, bet priklauso leistinai grupei —
> automatiškai sukuriama paskyra (**JIT provisioning**) su rolę pagal mapping.

---

## 6. Saugumo svarba

### 6.1 Kodėl SUPER_ADMIN visada lokalus

`SUPER_ADMIN` paskyra **negali** jungtis per SSO. Tai sąmoningas saugumo
sluoksnis:

1. **Break-glass:** jei Entra ID nepasiekiamas (Microsoft outage, Conditional
   Access klaida, sertifikato pasibaigimas) — SUPER_ADMIN ir toliau gali
   prisijungti lokaliai ir spręsti problemas.
2. **Compromise containment:** jei LKT Entra ID tenant'as kompromituotas
   (phishing, credential leak) — SUPER_ADMIN paskyra išlieka neprieinama
   atakuojantajam, kol slaptažodis + TOTP secret'as saugiai laikomi LKT IT
   saugumo komandos seif'e.
3. **NIS2 / KSRA reikalavimas:** kritinių sistemų administracinė prieiga
   turi turėti atsarginį prisijungimo metodą, nepriklausomą nuo trečios
   šalies (Microsoft).

### 6.2 Break-glass paskyros valdymas

LKT IT saugumo komanda turi:

1. **Saugoti SUPER_ADMIN credentials offline** — atspausdintas slaptažodis
   + TOTP backup kodai užklijuotame voke fiziniame seif'e.
2. **Audit log:** kiekvienas SUPER_ADMIN prisijungimas — automatinis
   incident report (Sentinel alerts'ai sukonfigūruoti per
   `docs/sentinel-kql-queries.md`).
3. **Slaptažodžio rotacija** — kas 90 dienų (KSRA reikalavimas).
4. **TOTP secret'o rotacija** — kas 12 mėnesių, arba po incident'o.
5. **Antrasis kontaktas** — antras SUPER_ADMIN paskyrą turintis asmuo
   (4-akių principas).

### 6.3 Client Secret saugumas

- Niekada necommit'inkite Client Secret į versijų kontrolę.
- DB šifruotas per `EncryptionService` (AES-256-GCM).
- `ENCRYPTION_KEY` rotuojamas pagal `docs/raktu-rotacija.md`.
- Azure portale rotuokite secret'ą **prieš pabaigos datą** (6 mėn. cikle).

### 6.4 MFA tikrinimas

MDM tikrina `amr` claim'ą iš ID token'o:

- `mfa`, `mfacert`, `otp`, `fido`, `wia`, `rsa` — laikoma kaip MFA įvykdyta
- `pwd` vienas — tik vienas faktorius, MDM mfaVerified=false (tačiau JWT
  vis tiek išduodamas — tenant gali sukonfigūruoti aplikacijos lygmens
  reikalavimus, kad mfaVerified=true reikalinga `/admin/*` route'ams)

**Rekomendacija LKT:** Conditional Access policy'je įjunkite **Require MFA**
visiems vartotojams, kurie jungiasi į `MDM – LKT` aplikaciją.

---

## 7. Trikčių šalinimas

### "Issuer discovery nepavyko"

- Patikrinkite, ar `Tenant ID` teisingas Azure portal'e
- Patikrinkite, ar MDM serveris turi outbound HTTPS prie
  `https://login.microsoftonline.com/`
- Patikrinkite firewall taisykles (DMZ → internet)

### "ID token aud negalioja"

- `Client ID` MDM konfigūracijoje neatitinka Azure App ID
- Patikrinkite `Application (client) ID` Azure portal'e

### "Vartotojas nepriklauso leistinoms grupėms"

- Vartotojas nėra jokioje `Allowed Groups` sąraše esančioje grupėje
- Patikrinkite Token configuration (žingsnis 2.5) — `groups` claim aktyvuotas
- Patikrinkite, ar admin consent atliktas API permissions skirtuke

### "Nepavyko nustatyti tenant'o"

- Nei group mapping'e nėra įrašo vartotojo grupei, nei `Default Tenant Slug`
  užpildytas
- Sprendimas: užpildykite `Default Tenant Slug` arba pridėkite group mapping'ą

### MFA skip neveikia

- Patikrinkite Entra ID Conditional Access policy — turi reikalauti MFA
- Patikrinkite ID token'e ar yra `amr` claim su `mfa` reikšme:
  `https://jwt.io` įdėkite token'ą, patikrinkite payload

---

## 8. Audit log'as

Visi SSO veiksmai logininami į `platform_audit_log`:

| Action                       | Kada                                    |
|------------------------------|-----------------------------------------|
| `LOGIN_SSO_SUCCESS`          | Sėkmingas SSO prisijungimas             |
| `LOGIN_SSO_FAILED`           | Bet kokia klaida flow'e                 |
| `SSO_JIT_USER_CREATED`       | Naujas JIT vartotojas sukurtas          |
| `SSO_USER_PROVISIONED`       | Egzistuojantis vartotojas atnaujintas   |
| `SSO_USER_ROLE_UPDATED`      | Rolė pakeista pagal group mapping       |
| `SSO_DISALLOWED_GROUP`       | Vartotojas ne leistinoje grupėje        |
| `SSO_CONFIG_UPDATED`         | SUPER_ADMIN pakeitė SSO config'ą        |
| `SSO_GROUP_MAPPING_CREATED`  | Pridėtas naujas mapping'as              |
| `SSO_GROUP_MAPPING_UPDATED`  | Mapping atnaujintas                     |
| `SSO_GROUP_MAPPING_DELETED`  | Mapping ištrintas                       |

Visi šie veiksmai forward'inami į Microsoft Sentinel ir FortiSIEM
(jei sukonfigūruota). KQL užklausos — `docs/sentinel-kql-queries.md`.
