# Saugumo peržiūros įrodymų katalogas

**Atestacijos numeris:** MDM-SEC-ATT-2026-001
**Data:** 2026-05-13
**Sprendimo versija:** 0.2.0

Šis katalogas yra **įrodymų reestras**, patvirtinantis, kad atestacijos
metu buvo paleisti deklaruoti įrankiai ir gauti realūs rezultatai.
Kiekvienos ataskaitos SHA-256 hash leidžia auditoriui patikrinti, kad
turinys nepakeistas po atestacijos.

---

## 1. Saugumo įrankių ataskaitos

| # | Ataskaita | Įrankis | Failas | Dydis (B) | SHA-256 |
|---|---|---|---|---|---|
| 1 | npm audit (backend) | npm | `security-review/npm-audit-backend.json` | 28 648 | `1ab1b23b0ec21ff1441c6fd1f4fba01417bc184bc7879d90d9601787d9eea506` |
| 2 | npm audit (frontend) | npm | `security-review/npm-audit-frontend.json` | 2 144 | `0df5acddcd2011eef014b017dfeb6232e6f2799081e17afd1b39d6c1e6f07bc8` |
| 3 | Trivy backend image | Aquasec Trivy | `security-review/trivy-backend.json` | 550 759 | `9c5f23c7e3b2275acc0ccc07cdeab9ec071e070f273a8698109bd9f164be1dda` |
| 4 | Trivy frontend image | Aquasec Trivy | `security-review/trivy-frontend.json` | 317 081 | `f1847aa39d7467d67b773d5317697e71ee495dc461c9e9345eefc5c7af26f310` |
| 5 | Semgrep SAST | r2c Semgrep | `security-review/semgrep.json` | 14 849 | `27f19dc6540b75c412d1a50c78768336d8f6939c7209525b23490140fc083d35` |
| 6 | Gitleaks secrets | Zricethezav Gitleaks | `security-review/gitleaks.json` | 2 894 | `087f59fa8951c9cd555cc51090e5598859b536c1a1eea1764655040499dd69b7` |
| 7 | OpenSSL TLS handshake | OpenSSL 3.x | `security-review/openssl-tls-check.txt` | 587 | `4f3a38b3fd8e97a8f4a6b8b2c467e3edb95532413462f42dd544014485a4121e` |
| 8 | HTTP saugumo antraštės | curl | `security-review/http-security-headers.txt` | 775 | `0604675e463dc8b15935b9a63e850cd1978fbc1d04c534e4c2153b2feb5de3f7` |

Hash'ų reestras taip pat saugomas atskirai —
`security-review/evidence-hashes.txt`.

---

## 2. Atidėti įrankiai (deferred)

| Įrankis | Priežastis | Sprendimas | Failas |
|---|---|---|---|
| testssl.sh | Docker Desktop Windows host loopback nepasiekiamas iš konteinerio | Atlikta OpenSSL handshake (`openssl s_client`) — TLS 1.3 patvirtinta | `security-review/testssl-deferred.md` |
| OWASP ZAP baseline | Tas pats network apribojimas + ZAP'o init laikas | Manualinis HTTP headers patikrinimas; rekomenduojama LKT'ėje arba per pen-test | `security-review/dast-deferred.md` |
| Nuclei templates | Templates atsisiuntimas timeout'as | Rekomendacija LKT pen-test scope'e | `security-review/dast-deferred.md` |
| CycloneDX SBOM | npx cyclonedx-npm vykdymo trukmė 30+ min | Placeholder dokumentuotas; rankinis generavimas + cdxgen alternatyva (ADR-028) | `docs/sbom.json` |

---

## 3. KSRA validacijos lentelė

| Failas | Aprašymas | SHA-256 |
|---|---|---|
| `security-review/ksra-validation-results.md` | 23 KSRA kontrolių validacijos rezultatai | Generuojamas su `sha256sum` po atestacijos pabaigos |

---

## 4. Findings dokumentas

| Failas | Aprašymas |
|---|---|
| `security-review/findings.md` | 13 detaliai dokumentuotų FINDING įrašų su CWE, CVE, įrodymais, sprendimais, statusais |

Findings struktūra atitinka tarptautinę praktiką — kiekvienas finding'as
turi:

- **Severity:** CRITICAL / HIGH / MEDIUM / LOW / INFO
- **Category:** Authentication / Authorization / Cryptography / etc.
- **CWE numeris** (jei taikoma)
- **OWASP Top 10 kategorija** (jei taikoma)
- **Aprašymas, įrodymas, poveikis**
- **Sprendimas / mitigation**
- **Statusas:** FIXED / MITIGATED / ACCEPTED_RISK / DEFERRED

---

## 5. Saugumo regresijos testai (Jest E2E)

Šios automatizuotos suite'ės bus periodiškai paleidžiamos kiekviename
release'e:

| Failas | Testų sk. | Apimtis |
|---|---|---|
| `backend/test/security/security.auth.e2e-spec.ts` | 7 | Autentifikacija, JWT tampering, expired tokens, alg=none |
| `backend/test/security/security.tenant-isolation.e2e-spec.ts` | 4 | Tenant izoliacija, SQL injection per slug |
| `backend/test/security/security.input-validation.e2e-spec.ts` | 5 | XSS, path traversal, large payload, deep JSON |
| `backend/test/security/security.headers-cookies.e2e-spec.ts` | 5 | HSTS, CSP, frame-ancestors, info disclosure |
| `backend/test/security/security.rate-limit.e2e-spec.ts` | 2 | Login throttling, X-RateLimit antraštės |
| `backend/test/security/security.crypto.e2e-spec.ts` | 6 | AES-GCM round-trip, tampering, IV randomization |
| `backend/test/security/security.worm-audit.e2e-spec.ts` | 3 | Audit WORM, DB grants, lentelės schema |
| `backend/test/sso-*.e2e-spec.ts` | 4 | SSO OIDC, JIT, MFA skip, break-glass (Fazė 2) |
| `backend/test/tenant-isolation.e2e-spec.ts` | (Fazė 1) | Tenant izoliacija (baseline) |
| `backend/test/audit-worm.e2e-spec.ts` | (Fazė 1) | WORM baseline |
| **Iš viso saugumo regresijos** | **32+** | (be Fazė 1 baseline) |

---

## 6. Įrodymų ilgalaikis saugojimas

Visi `security-review/` katalogo failai privalo būti:

1. Įdėti į **šifruotą backup'ą** kartu su DB dump'u (žr.
   `scripts/backup.sh`)
2. Saugomi **5 metus** (NIS2 audit reikalavimas)
3. Pasiekiami **tik LKT IT vadovybei ir MASTERNODE projekto komandai**
4. Pridedami prie sekančių atestacijų kaip baseline palyginimui

Įrodymų `security-review/atestacija.pdf` versija pasirašoma elektroniniu
parašu (LKT eParakštis) ir pridedama prie LKT TIS dokumentacijos
oficialiajame archyve.
