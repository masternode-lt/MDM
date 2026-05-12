# Saugumo skenavimo ataskaita

**Tikslinė auditorija:** LKT CISO, MASTERNODE saugumo inžinierius, NKSC
auditorius

**Susijęs ADR:** ADR-021 (DECISIONS.md) — Saugumo skenavimo įrankių
diegimas FOLLOWUP fazėje.

Šis failas — **placeholder'is** būsimoms saugumo skenavimo ataskaitoms.
Po pirmojo `SECURITY-REVIEW.md` fazės skenavimo (Trivy, Semgrep,
Gitleaks, npm audit, testssl.sh) rezultatai bus įdėti čia.

---

## 1. Skenavimo įrankių sąrašas ir paskirtis

| Įrankis     | Tikslas                                            | Periodiškumas      |
|-------------|----------------------------------------------------|---------------------|
| Trivy       | Docker images CVE skenavimas                       | Kiekvienam build'ui|
| Semgrep     | SAST (statinė kodų analizė) — saugumo defektai     | Kiekvienam PR      |
| Gitleaks    | Secrets aptikimas commit'uose                      | Pre-commit + CI    |
| `npm audit` | npm priklausomybių CVE skenavimas                  | Kiekvienam build'ui|
| `npm audit signatures` | Tampering aptikimas paketuose            | Kas savaitę        |
| testssl.sh  | TLS konfigūracijos validacija                       | Po kiekvieno atnaujinimo + kasmet |
| OWASP ZAP   | DAST (dinaminis testavimas) — runtime saugumas     | Kas ketvirtį        |

---

## 2. Skenavimų ataskaitų lentelė

| Scan tool  | Versija   | Data       | Findings (CRITICAL / HIGH / MED / LOW) | Statusas  | Pastabos / Veiksmai |
|------------|-----------|------------|-----------------------------------------|-----------|----------------------|
| Trivy      | _placeholder_ | YYYY-MM-DD | 0 / 0 / X / X | PENDING | Po pirmo `trivy image mdm-backend:latest` |
| Trivy      | _placeholder_ | YYYY-MM-DD | 0 / 0 / X / X | PENDING | Po pirmo `trivy image mdm-frontend:latest` |
| Semgrep    | _placeholder_ | YYYY-MM-DD | 0 / 0 / X / X | PENDING | `semgrep --config p/owasp-top-ten` |
| Gitleaks   | _placeholder_ | YYYY-MM-DD | 0 / 0 / 0 / 0 | PENDING | `gitleaks detect` (visa repo istorija) |
| npm audit  | _placeholder_ | YYYY-MM-DD | 0 / 0 / X / X | PENDING | Backend ir frontend atskirai |
| testssl.sh | v3.2      | _placeholder_ | OK / A+ pažymys | PENDING | Po production deploymento |
| OWASP ZAP  | _placeholder_ | YYYY-MM-DD | _placeholder_ | PENDING | Po staging deploymento |

`PENDING` reiškia "dar neatlikta po pirmo diegimo". Po diegimo statusą
atnaujinti į `PASS` (nei CRITICAL nei HIGH), `WARN` (yra MED/LOW be
mitigation'o) arba `FAIL` (yra CRITICAL/HIGH be mitigation'o).

---

## 3. Trivy ataskaitos šablonas (būsimam užpildymui)

```
$ trivy image mdm-backend:1.0.0 --severity CRITICAL,HIGH --format table

Report Summary

┌──────────────┬───────────────┬──────────┬───────┬─────────┬───────┐
│   Target     │     Type      │ Critical │ High  │ Medium  │ Low   │
├──────────────┼───────────────┼──────────┼───────┼─────────┼───────┤
│ mdm-backend  │ node-pkg      │    _     │   _   │    _    │   _   │
│ mdm-backend  │ os-pkgs       │    _     │   _   │    _    │   _   │
└──────────────┴───────────────┴──────────┴───────┴─────────┴───────┘

[veiksmai jei findings:]
- CRITICAL: blok'inti release'ą, atnaujinti priklausomybę per 7 d.
- HIGH: atnaujinti per 14 d., dokumentuoti mitigation'ą jei nepavyks
- MEDIUM: planinis next minor release
- LOW: stebėjimo sąraše, atnaujinti kai bus minor
```

Pilna ataskaita JSON formatu saugoma `docs/irodymai/trivy-YYYYmmdd.json`.

---

## 4. Semgrep ataskaitos šablonas

```
$ semgrep --config p/owasp-top-ten --config p/javascript --config p/typescript \
          --error --metrics off --json --output semgrep-results.json \
          backend/ frontend/

Findings: _placeholder_

# Sample finding pavyzdys (būsimam užpildymui):
{
  "results": [
    {
      "check_id": "javascript.express.security.audit.express-cookie-session-no-secure",
      "path": "backend/src/main.ts",
      "start": { "line": 42 },
      "extra": {
        "severity": "WARNING",
        "message": "Cookie 'session' nenustatytas secure=true",
        "fix": "secure: true"
      }
    }
  ]
}
```

---

## 5. Gitleaks ataskaita

```
$ gitleaks detect --source . --report-format json --report-path gitleaks-report.json

# Tikslas: 0 findings (jokių hardcoded secrets, slaptažodžių, raktų).
# Sprendimo `.gitleaks.toml` su LKT specifika (kintamųjų formatu).
```

Per pirmą skenavimą tikrinama visa Git istorija, ne tik HEAD. Bet kokie
istoriniai secret'ai turi būti rotuoti ir reposukreuojami (`git filter-repo`).

---

## 6. `npm audit` ataskaita

```
$ cd backend && npm audit --audit-level=high
$ cd frontend && npm audit --audit-level=high

# Tikslas: 0 HIGH/CRITICAL findings.
# Jei yra — ADR DECISIONS.md atnaujinamas su justification arba override
# (pvz., transitive priklausomybė be patch'o; mitigation: WAF / input val.).
```

---

## 7. testssl.sh ataskaita

Žr. [irodymai/tls-config-test.txt](./irodymai/tls-config-test.txt) —
pavyzdinė ataskaita. Realios production sistemos rezultatai pridedami čia
po pirmo deploymento.

---

## 8. Korekcinių veiksmų sekimas

Kiekvienam findings'ui sukuriamas issue:

| Issue ID | Tool | Severity | Aprašymas | Atsakingas | Terminas | Statusas |
|----------|------|----------|-----------|------------|----------|----------|
| _placeholder_ | _placeholder_ | _placeholder_ | _placeholder_ | _placeholder_ | YYYY-MM-DD | PENDING |

Statusai:
- `PENDING` — atrastas, dar nepradėtas
- `IN_PROGRESS` — patch'as kuriamas
- `FIXED` — patch'as įdiegtas, test'ai praeina
- `MITIGATED` — kompensacinis kontrolinis taškas (be tiesioginio patch'o)
- `ACCEPTED` — rizika sąmoningai priimta (LKT CISO patvirtinimas)
- `FALSE_POSITIVE` — įrankio klaida (dokumentuota suppression'e)

---

## 9. CI/CD integracija

Galutinis tikslas (FOLLOWUP):

```yaml
# .github/workflows/security.yml (placeholder)
name: Security Scan
on:
  push:
    branches: [main]
  pull_request:
  schedule:
    - cron: '0 6 * * 1'  # Pirmadieniais 06:00 UTC

jobs:
  trivy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: docker build -t mdm-backend:scan ./backend
      - uses: aquasecurity/trivy-action@master
        with:
          image-ref: mdm-backend:scan
          severity: CRITICAL,HIGH
          exit-code: 1
  semgrep:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: returntocorp/semgrep-action@v1
        with:
          config: p/owasp-top-ten p/javascript p/typescript
  gitleaks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: gitleaks/gitleaks-action@v2
  npm-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: cd backend && npm ci && npm audit --audit-level=high
      - run: cd frontend && npm ci && npm audit --audit-level=high
```

PR fail'as → blokuojamas merge'as, kol pataisoma.

---

## 10. Atskaitomybė NKSC

NKSC auditui pateikiama:

- Šio failo galiojanti versija (paskutinė skenavimų lentelė)
- Pilnos JSON ataskaitos `docs/irodymai/` kataloge
- Korekcinių veiksmų sekimas (8 skiltis)
- Bet kokios išimtys su CISO patvirtinimu

LKT TIS Pažeidžiamumų ir tinklų valdymo tvarka
(`reference/08.Tinklu_ir_IS_isigijimo.docx`) nustato organizacinę pusę
(kas patvirtina exception'us, kas eskaluoja).

---

## 11. Versijos

| Versija | Data       | Pakeitimai                       |
|---------|------------|-----------------------------------|
| 0.1.0   | 2026-05-11 | Pradinis placeholder, struktūra paruošta |
| _planuojama_ | po pirmo skenavimo | Realių rezultatų užpildymas |
