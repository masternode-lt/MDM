# Rizikų registro šablonas

**Tikslinė auditorija:** LKT CISO, LKT rizikų valdytojas, MASTERNODE
saugumo inžinierius

**Susijęs LKT TIS dokumentas:** `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx`

Šis šablonas — techninių MDM sprendimo rizikų sąrašas. Rekomenduojama
naudoti kartu su LKT viduje vykdomo rizikų vertinimo procesu (organizacinis
sluoksnis). Pilnas LKT rizikų registras (apimantis fizinę saugą, personalo
riziką, teisinę, finansinę ir kt.) yra atskiras dokumentas.

---

## 1. Vertinimo metodika

### 1.1 Tikimybė (1-5)

| Vert. | Aprašymas       | Tikimybės dažnumas              |
|-------|------------------|---------------------------------|
| 1     | Labai mažai tikėtina | Rečiau nei kartą per 5 metus|
| 2     | Mažai tikėtina  | Kartą per 2-5 metus             |
| 3     | Vidutinė        | Kartą per metus                 |
| 4     | Tikėtina         | Keliskart per metus             |
| 5     | Labai tikėtina  | Kas mėnesį arba dažniau         |

### 1.2 Poveikis (1-5)

| Vert. | Aprašymas       | Žalos pavyzdys                  |
|-------|------------------|---------------------------------|
| 1     | Nereikšmingas    | < 100 EUR žala, < 1 val. outage |
| 2     | Mažas            | < 5 000 EUR žala, < 8 val. outage |
| 3     | Vidutinis        | 5 000 – 50 000 EUR, 1 dieną outage|
| 4     | Didelis          | 50 000 – 500 000 EUR, > 1 d. outage, NKSC pranešimas |
| 5     | Katastrofiškas   | > 500 000 EUR, masinis duomenų pažeidimas, viešas skandalas |

### 1.3 Bendras balas (score)

```
Score = Tikimybė × Poveikis
```

- 1-4: Žemas (priimama, stebima)
- 5-9: Vidutinis (reikalingos kontrolės, periodinė peržiūra)
- 10-19: Aukštas (privalomos kontrolės, vadovybės dėmesys)
- 20-25: Kritinis (nedelsiant veikti)

### 1.4 Residual (likutinė) rizika

Po kontrolinių taškų taikymo — perskaičiuojama tikimybė ir poveikis;
balas turi būti **žemiau** acceptable threshold'o (LKT politika nustato,
default — ≤ 9).

---

## 2. Prefilled rizikų sąrašas

Lentelėje pateikta 10 tipinių MDM sprendimo rizikų. Šis sąrašas
**privaloma peržiūrėti ir papildyti** LKT konteksto specifika diegimo
metu.

| Rizikos ID | Aprašymas | Tik. | Pov. | Inherent | Kontroliai | Residual | Atsakingas | Peržiūros data | Statusas |
|------------|-----------|------|------|----------|------------|----------|------------|-----------------|----------|
| RISK-001 | Administratoriaus slaptažodžio compromise (phishing, brute force, leak) | 3 | 5 | **15** | MFA privaloma admin rolėms (TOTP); slaptažodžių politika 14+ simb.; account lockout 5 bandymai → 15 min; LKT kibernetinės higienos apmokymas | 2×4 = **8** | LKT CISO | 2026-11-11 | Mitigated |
| RISK-002 | Google AMAPI outage (ilgesnis nei 4 val.) | 2 | 4 | **8** | BullMQ retry su DLQ; politikos cache'inamos lokaliai; ne-kritinės komandos atidedamos; SLA peržiūra su Google | 2×3 = **6** | MASTERNODE L3 | 2026-08-11 | Mitigated |
| RISK-003 | PostgreSQL korupcija / DB praradimas | 2 | 5 | **10** | Kasdieniai pg_dump backup'ai; GPG šifravimas; off-site rsync į LKT NAS; mėnesinis restore dry-run; LUKS disko šifravimas | 1×4 = **4** | LKT IT vadovas | 2026-08-11 | Mitigated |
| RISK-004 | Neautorizuotas admin (insider threat) — adminas pažeidžia rolių ribas | 2 | 5 | **10** | RBAC su 4 rolėmis; SUPER_ADMIN izoliuotas nuo tenant turinio (ADR-012); audit log WORM principu; periodinė prieigų peržiūra (LKT TIS); MFA admin rolėms | 1×4 = **4** | LKT CISO | 2026-11-11 | Mitigated |
| RISK-005 | USB stick'as su eksportuotu audit logu paliekamas nesaugioje vietoje | 3 | 4 | **12** | Audit eksportas tik per UI su SHA-256 manifest (tracking); LKT TIS turto valdymo tvarka (`reference/13`); fizinė LKT patalpų apsauga (`reference/12`); USB šifravimas LKT politikoje | 1×3 = **3** | LKT IT vadovas | 2026-08-11 | Mitigated |
| RISK-006 | Ransomware ataka prieš MDM serverį | 2 | 5 | **10** | LUKS šifravimas; off-site immutable backup'ai (LKT NAS su versionavimu); firewall (default deny); LKT IDS/IPS; LKT kibernetinės higienos apmokymas; segmentavimas DMZ vs LAN | 1×4 = **4** | LKT CISO + MASTERNODE | 2026-08-11 | Mitigated |
| RISK-007 | Zero-day pažeidžiamybė npm priklausomybėje | 4 | 4 | **16** | Renovate kassavaitinis sken.; npm audit CI; Trivy container scan; saugumo patch SLA (7 d. kritinėms); SBOM (CycloneDX) | 2×3 = **6** | MASTERNODE saugumo inžinierius | 2026-08-11 | Mitigated |
| RISK-008 | Supply chain — npm package'as su backdoor'u (typosquatting, account compromise) | 3 | 5 | **15** | SBOM su licencijų peržiūra; `npm audit signatures` validacija; lock file commitinamas; Renovate non-major auto-merge tik su review; production builds iš Docker base images su Verified Publisher | 2×4 = **8** | MASTERNODE saugumo inžinierius | 2026-08-11 | Mitigated |
| RISK-009 | DDoS prieš `/api/auth/login` arba TLS handshake | 3 | 3 | **9** | Caddy rate-limit; `@nestjs/throttler` 5/min login per IP; LKT perimeter network protection (firewall, anti-DDoS jei yra); fail2ban jei reikia | 2×2 = **4** | MASTERNODE L3 | 2026-08-11 | Mitigated |
| RISK-010 | Force-stop AMAPI policy command netaikoma laiku (politikos compliance) | 3 | 3 | **9** | BullMQ retry su exponential backoff; non-compliance actions (BLOCK po 7d., WIPE po 30 d.); UI rodo paskutinį sync time; SUPER_ADMIN dashboard rodo įrenginių su sync delay | 2×2 = **4** | LKT IT vadovas | 2026-08-11 | Mitigated |

---

## 3. Naudojimo instrukcija

### 3.1 Periodinė peržiūra

LKT TIS rizikų valdymo tvarka nustato periodiškumą — rekomenduojama
**kas 6 mėn.** (rizikoms su Score ≥ 10) arba **kasmet** (kitoms).

Peržiūros metu:

1. Patikrinti, ar rizika vis dar aktuali (gal kontekstas pasikeitė)
2. Atnaujinti Tikimybės ir Poveikio vertinimą
3. Patikrinti, ar kontroliai veikia (auditu, testais)
4. Apskaičiuoti naują Residual score
5. Atnaujinti `Peržiūros data` (kita peržiūra)
6. Pakeisti Statusą jei reikia (žr. 3.4)

### 3.2 Naujos rizikos pridėjimas

Pridėdami naują riziką:

1. Suteikite unikalų ID (`RISK-011`, `RISK-012`, ...)
2. Aprašykite riziką kuo konkretesniai (kas, kada, kaip gali įvykti)
3. Įvertinkite Tikimybę ir Poveikį pagal metodiką (1.1-1.2)
4. Pridėkite egzistuojančius arba planuojamus kontrolinius taškus
5. Apskaičiuokite Residual score
6. Paskirstykite atsakingąjį (pavieniai asmenys, ne komandos)
7. Nustatykite Peržiūros datą

### 3.3 Kontrolinių taškų klasifikacija

Kontroliai gali būti:

- **Preventyvūs** (Preventive) — užkertantys kelią rizikai (pvz., MFA,
  rate limit, šifravimas)
- **Detektyviniai** (Detective) — aptinkantys įvykius (audit log,
  monitoring, IDS)
- **Korekciniai** (Corrective) — atstatantys po įvykio (backup,
  rollback, incident response)
- **Kompensaciniai** (Compensating) — alternatyva, kai pirminio kontrolio
  nėra (pvz., padidintas monitoring vietoje rate limit'o jei jis
  netinka)

### 3.4 Statusai

- **Open** — rizika identifikuota, kontroliai dar neįgyvendinti
- **Mitigating** — kontroliai įgyvendinami
- **Mitigated** — kontroliai įgyvendinti, residual rizika priimtina
- **Accepted** — rizika sąmoningai priimta (žemas score arba kontrolių
  sąnaudos viršija žalą)
- **Transferred** — rizika perduota trečiajai šaliai (draudimas,
  outsourcing)
- **Closed** — rizika nebeaktuali (pvz., komponentas pašalintas iš
  sprendimo)

### 3.5 Eskalacija

Jei rizikos Score:

- ≥ 20 (kritinis) — eskaluojama LKT direktoriui per 24 val.
- 10-19 (aukštas) — informuojamas LKT IT vadovas; mitigation planas per
  30 d.
- 5-9 (vidutinis) — įtraukiama į mėnesinę CISO ataskaitą
- 1-4 (žemas) — stebima, peržiūrima kasmetinio audito metu

---

## 4. Sąsaja su KSRA

Rizikų valdymas yra **KSRA reikalavimas**. Žr. atitikties matricos 2.1
skiltį [saugumas-nksc.md](./saugumas-nksc.md):

> [KSRA p. X.X.X] Rizikų valdymo procesas → Rizikų registro šablonas →
> `docs/rizikos-registras-sablonas.md`

NKSC auditas tikrins:

- Ar rizikų registras egzistuoja
- Ar reguliariai peržiūrimas (data stulpelyje)
- Ar atitinka LKT TIS metodologiją
- Ar kontroliai realiai įgyvendinti (cross-check'inama su audit logo
  duomenimis ir konfigūracijos failais)

---

## 5. Sąsaja su LKT TIS

| LKT TIS dokumentas | Susijusios rizikos |
|---------------------|---------------------|
| `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx` | Bendra rizikų valdymo metodika; šis registras yra papildomas techninis sluoksnis |
| `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` | RISK-001, RISK-006 — pavyzdiniai incidentų scenarijai |
| `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` | RISK-002, RISK-003 — BCP/DR |
| `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` | RISK-008 — supply chain |
| `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx` | RISK-001, RISK-005, RISK-006 — žmonių faktorius |
| `reference/13.Turto_valdymo_tvarka.docx` | RISK-005 — turto valdymas (USB) |
| `reference/14.Prieigu_valdymo_tvarka.docx` | RISK-001, RISK-004 — prieigų valdymas |

---

## 6. Šablono failas (CSV / Excel eksportui)

Lentelės struktūra eksportui į LKT TIS Excel formatą:

```csv
risk_id,description,probability,impact,inherent_score,controls,residual_score,owner,review_date,status
RISK-001,"Administratoriaus slaptažodžio compromise",3,5,15,"MFA + lockout + password policy",8,LKT CISO,2026-11-11,Mitigated
RISK-002,"Google AMAPI outage > 4val.",2,4,8,"Retry + DLQ + cache",6,MASTERNODE L3,2026-08-11,Mitigated
...
```

LKT TIS sistemoje (jei naudojamas atskiras GRC įrankis, pvz., LogicGate,
Eramba) importuojama per CSV.

---

## 7. Versijos

| Versija | Data       | Pakeitimai                        |
|---------|------------|-----------------------------------|
| 1.0.0   | 2026-05-11 | Pradinis šablonas su 10 rizikų    |

Peržiūros terminas: kas 6 mėn. arba po didelio incidento.
