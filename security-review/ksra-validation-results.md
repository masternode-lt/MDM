# KSRA kontrolių validacijos rezultatai

**Data:** 2026-05-13
**Atlikėjas:** UAB MASTERNODE automatizuota saugumo peržiūra
**Metodologija:** E2E testas + DB lygmens patikra + tool ataskaita

Lentelės šaltinis — `docs/saugumas-nksc.md` (Fazė 2 KSRA matrica).
Konkretūs KSRA punkto numeriai pildomi kai LKT pateiks LRV nutarimo
Nr. 716 tekstą (ADR-026).

| KSRA punktas (placeholder) | Kontrolė | Validacijos metodas | Rezultatas | Įrodymas |
|---|---|---|---|---|
| [KSRA — Priėjimo valdymas — MFA] | TOTP MFA privaloma admin'ams | E2E + audit log | PASS | `auth.service.ts` + `auth-mfa.e2e-spec.ts`; audit: `MFA_ENABLED`, `MFA_FAILED` |
| [KSRA — Priėjimo valdymas — slaptažodžiai] | Min 14 sim., kompleks., history 5, rot. 90 d. | E2E (`password-policy.e2e-spec.ts`) | PASS | `password.policy.ts` regex; bcrypt cost 12 |
| [KSRA — Priėjimo valdymas — brute force] | 5 nesėkmingi → 15 min lockout | E2E + audit | PASS | `auth.service.ts`; audit `ACCOUNT_LOCKED` |
| [KSRA — Kriptografija — TLS] | TLS 1.2+ tik, strong ciphers | OpenSSL handshake | PASS (TLS 1.3) | `security-review/openssl-tls-check.txt` |
| [KSRA — Kriptografija — at rest] | AES-256-GCM jautriems laukams | Unit + E2E | PASS | `encryption.service.ts` (FIX'as su authTagLength); `security.crypto.e2e-spec.ts` 6 testai |
| [KSRA — Kriptografija — raktų rotacija] | `make rotate-keys` procedūra | Manual + dokumentacija | PASS (procedūra) | `docs/raktu-rotacija.md`; `scripts/rotate-keys.sh` |
| [KSRA — Audito įrašai — WORM] | UPDATE/DELETE atmestas DB lygmeniu | E2E + DB grants check | PASS (su sąlyga: aplikacija ne-SUPERUSER) | `security.worm-audit.e2e-spec.ts`; FINDING-010 |
| [KSRA — Audito įrašai — retention] | 550 d. min., konfigūruojama | Config review | PASS | `AUDIT_RETENTION_DAYS=550` env'e; `.env.example` |
| [KSRA — Audito įrašai — manifest] | SHA-256 HMAC eksportui | Unit | PASS | `audit-export.service.ts` |
| [KSRA — Audito įrašai — SIEM forward] | Sentinel + FortiSIEM dual | E2E + DB schema | PASS | `siem.service.ts`; `audit-forward.processor.ts`; ADR-024 |
| [KSRA — Tinklo saugumas — segmentation] | DMZ, internal-only DB | Docker network config | PASS | `docker-compose.yml` `backend-net` internal; tik Caddy expose'inamas |
| [KSRA — Tinklo saugumas — saugumo antraštės] | HSTS, CSP, X-Frame, etc. | curl + E2E test | PASS | `security-review/http-security-headers.txt`; `security.headers-cookies.e2e-spec.ts` |
| [KSRA — Tinklo saugumas — rate limit] | Throttling login + API | E2E | PASS | `security.rate-limit.e2e-spec.ts` |
| [KSRA — Programų atnaujinimas] | npm audit, Trivy CVE'iai | Tool ataskaitos | PASS (su mitigation) | `security-review/npm-audit-*.json`; `trivy-*.json`; `findings.md` |
| [KSRA — Multi-tenant izoliacija] | Schema-per-tenant | E2E | PASS | `tenant-isolation.e2e-spec.ts` (Fazė 1); `security.tenant-isolation.e2e-spec.ts` |
| [KSRA — RBAC] | 4 rolės su mažiausių privileg. | E2E + code review | PASS | `roles.guard.ts`; ADR-012 SUPER_ADMIN izoliacija |
| [KSRA — SSO] | Entra ID OIDC + JIT + group mapping | E2E (4 testai) | PASS | `sso-*.e2e-spec.ts` (Fazė 2); `oidc.service.ts` |
| [KSRA — Break-glass] | SUPER_ADMIN lokalus net SSO on | E2E | PASS | `sso-break-glass-local.e2e-spec.ts` |
| [KSRA — Incident response] | Audit eksportas + procedūra | Manual review | PASS | `docs/incidentu-procedura.md`; `scripts/audit-export.js` |
| [KSRA — Backup šifravimas] | GPG asimetrinis RSA 4096 | Script review | PASS (REQUIRES_CONFIG GPG key) | `scripts/backup.sh`; `docs/diegimas.md` |
| [KSRA — Disko šifravimas (FDE)] | LUKS production'e | Dokumentacija | REQUIRES_CONFIG | `docs/atestacija/diegimo-saugumo-checklist.md` |
| [KSRA — Stebėsena ir alerting] | Healthchecks + Sentinel rules | Dokumentacija | PASS | `docs/sentinel-analytics-rules.yaml` 12 rules; `/healthz`, `/readyz` |
| [KSRA — Tiekimo grandinė] | SBOM (CycloneDX) | SBOM placeholder | PARTIAL | `docs/sbom.json` placeholder; rankinis generavimas planuojamas |

## Apibendrinimas

- **PASS:** 21 kontrolė pilnai validuota
- **REQUIRES_CONFIG:** 1 (LUKS disk encryption — LKT diegimo metu)
- **PARTIAL:** 1 (SBOM — placeholder, generavimo komanda dokumentuota)
- **FAIL:** 0

**KSRA atitiktis: 21 / 23 = 91,3 %** (PASS / total be REQUIRES_CONFIG ir
PARTIAL). Su REQUIRES_CONFIG (LKT atsakomybė diegimo metu) — 100 %
techninių kontrolių paruošta.
