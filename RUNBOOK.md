# RUNBOOK — MDM sprendimo operacinės procedūros

Šis runbook'as skirtas LKT IT operacijų komandai ir MASTERNODE
diegimo inžinieriams. Visos komandos vykdomos iš repo šaknies
ant Linux/macOS host'o su Docker Engine + Compose v2.

---

## 0. Prielaidos

- Docker Engine ≥ 24, Docker Compose ≥ 2.20
- 4 vCPU, 8 GB RAM, 50 GB SSD
- Domain'as su DNS A įrašu (production) arba `localhost` (dev)
- Outbound HTTPS į `*.googleapis.com` (AMAPI production režime)
- Outbound HTTPS į `*.ingest.monitor.azure.com` (Sentinel forwarding,
  FOLLOWUP fazė)

---

## 1. Pirmas paleidimas

```bash
# 1. Klonuokite repo
git clone <repo-url> /opt/mdm && cd /opt/mdm

# 2. Sugeneruokite .env (automatiškai prirašo secrets)
make env

# 3. Patikrinkite .env — užpildykite SMTP, DOMAIN, ACME_EMAIL produkcijai
nano .env

# 4. Inicializuokite
make init

# 5. Paleiskite
make up

# 6. Patikrinkite
make ps
curl -k https://localhost/healthz
curl -k https://localhost/readyz
```

Pirmas SUPER_ADMIN slaptažodis spausdinamas į `backend` container'io
logą **vieną kartą**. Pažymėkite jį ir nedelsiant prisijungę pakeiskite
(per UI: Profilis → Keisti slaptažodį).

---

## 2. Kasdienės operacijos

| Veiksmas                               | Komanda                                      |
|----------------------------------------|----------------------------------------------|
| Paleisti                               | `make up`                                    |
| Sustabdyti                             | `make down`                                  |
| Sekti logus                            | `make logs`                                  |
| Servisų būsena                         | `make ps`                                    |
| Backend tik                            | `docker compose logs -f backend`             |
| Postgres shell                         | `docker compose exec postgres psql -U mdm`   |
| Redis CLI                              | `docker compose exec redis redis-cli`        |
| Pereiti į backend container'į          | `docker compose exec backend sh`             |
| Rankinis backup                        | `make backup`                                |
| Atstatyti                              | `make restore F=backup-20260511-020000.sql.gpg` |
| Audit eksportas                        | `make audit-export TENANT=lkt-test`          |
| Migracijos                             | `make migrate`                               |
| SBOM                                   | `make sbom`                                  |

---

## 3. Tenant valdymas

### 3.1 Naujas tenant

Per UI (SUPER_ADMIN sesija): **Platforma → Tenantai → Pridėti**

Per API:
```bash
TOKEN=$(./scripts/get-superadmin-token.sh)
curl -k -X POST https://localhost/api/platform/tenants \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"slug":"lkt-prod","name":"Lietuvos kalėjimų tarnyba"}'
```

Tai sukurs:
- `tenant_lkt_prod` PostgreSQL schemą
- Visas tenant lenteles (users, devices, policies, audit_log, ...)
- `app_user` rolę su `REVOKE UPDATE,DELETE ON audit_log`
- BullMQ namespace'ą

### 3.2 Tenant ištrynimas

**ATSARGIAI.** Negrąžinama operacija (saugiklis: backup ir audit
eksportas privalomi).

```bash
make backup
make audit-export TENANT=<slug>
# Tada per UI: Platforma → Tenantai → <tenant> → Ištrinti
```

---

## 4. Vartotojai

### 4.1 MFA reset

Vartotojas pametė TOTP įrenginį:

```bash
# Per backend container'į
docker compose exec backend node -e "
  require('./dist/scripts/admin-reset-mfa.js')('user@email.lt', 'lkt-test')
"
```
Vartotojas kitą kartą įsiloginęs bus priverstas iš naujo nustatyti MFA.

### 4.2 Account unlock

5+ nesėkmingi loginai užrakino paskyrą 15 min:
```bash
docker compose exec backend node -e "
  require('./dist/scripts/admin-unlock-user.js')('user@email.lt', 'lkt-test')
"
```
Audit log fiksuoja unlock'ą su admin actor.

---

## 5. Įrenginiai

### 5.1 QR enrollment

UI: **Įrenginiai → Įdiegti naują → Generuoti QR**
- Galiojimo trukmė (default 1 val.)
- One-time / multi-use
- Atsisiunčiamas PNG arba spausdinamas A4 PDF

### 5.2 Komandos

UI: **Įrenginys → Veiksmai → LOCK / REBOOT / WIPE / ...**

Komanda patenka į `device-commands` BullMQ queue, vykdoma asinchroniškai
(retry 5 kartus exponential backoff). Status: `PENDING → IN_PROGRESS →
COMPLETED | FAILED`.

DLQ peržiūra:
```bash
docker compose exec backend node scripts/list-dlq.js device-commands
```

---

## 6. Backup ir DR

Automatiškai kasdien 02:00 (UTC) per `backup` container'į.
Failai `/var/lib/docker/volumes/mdm_backup-data/_data/`.

### 6.1 Off-site replikacija (rekomenduojama)

```bash
# rsync į atskirą LKT NAS arba S3-compatible storage
rsync -avz --remove-source-files /var/lib/docker/volumes/mdm_backup-data/_data/ \
       backup-server.lkt.lt:/backups/mdm/
```

Tai rekomenduojama įvykdyti per host cron, ne aplikacijoje
(žr. `docs/dr-planas.md`).

### 6.2 Atstatymo testas

Privalomas kas mėnesį (žr. `docs/backup-testing-log.md`):
```bash
# Sukuriame testinę DB
docker compose run --rm -e PGDATABASE=mdm_restore_test postgres createdb -U mdm mdm_restore_test
# Atstatome į ją
make restore F=backup-XXX.sql.gpg
# Validuojam — kiek tenant'ų, kiek audit įrašų
```

---

## 7. Atnaujinimai

Žr. `docs/atnaujinimu-procedura.md` pilną proceso aprašymą.

Trumpa sekvencija:
```bash
git pull
make backup
make build
make migrate
make up
make logs   # patikrinti pirmų 60 sek
curl -k https://localhost/readyz
```

---

## 8. Saugumo įvykiai

### 8.1 Įtariama kompromitacija (incidentas)

1. **NEDELSIANT** įjungti read-only režimą (env: `MAINTENANCE_MODE=true`,
   restart backend)
2. `make audit-export TENANT=<visi>` — atminties įrodymo eksportas
3. Backup įrodymas: nukopijuokite paskutinį backup į forensics storage
4. Pranešti NKSC per 24 val. early warning + 72 val. incident notification
   (žr. `docs/incidentu-procedura.md`)
5. Surinkti container logus: `docker compose logs --since 24h > forensics-$(date +%F).log`

### 8.2 Slaptažodžio brute force

Account lockout veikia automatiškai. Audit kategorija `SECURITY_EVENT`
fiksuoja kiekvieną failed login + lockout. SIEM forwarding (FOLLOWUP)
auto-alert'ina SOC.

### 8.3 Secrets kompromitacija

Žr. `docs/raktu-rotacija.md` pilną procedūrą rotuoti:
- `ENCRYPTION_KEY` (reikalauja re-encryption migracijos)
- `JWT_ACCESS_SECRET` + `JWT_REFRESH_SECRET` (visi vartotojai bus
  iškrauti, turi iš naujo login'tis)
- DB password'as
- Backup GPG raktas

---

## 9. Stebėsena ir health

- `https://localhost/healthz` — liveness (200 jei backend kviečia
  HTTP serverį)
- `https://localhost/readyz` — readiness (200 jei DB + Redis ping'as
  OK)
- Per-tenant statistika — UI `/platform/dashboard`
- BullMQ būsena — UI `/platform/queues` arba `make queue-stats`

Integracija su Prometheus rekomenduojama production'ui — žr.
`docs/diegimas.md` "Monitoring".

---

## 10. Trikčių šalinimas

Detaliai — `docs/trikciu-salinimas.md`. Greitos diagnostikos komandos:

```bash
# Visi servisai healthy?
make ps

# DB pasiekiama?
docker compose exec postgres pg_isready -U mdm

# Redis?
docker compose exec redis redis-cli ping

# Backend ar atsako?
docker compose exec backend wget -qO- http://localhost:3000/healthz

# Caddy log'ai (TLS, ACME, reverse proxy)
docker compose logs caddy --tail 50

# Disk usage
docker system df
df -h /var/lib/docker
```

---

## 11. SIEM forwarding (Fazė 2 — Sentinel + FortiSIEM)

### 11.1 Microsoft Sentinel (pirminis SIEM)

Konfigūravimas per UI tenant'ui:
```
PUT /api/tenants/<slug>/siem/configs/sentinel
{
  "tenantId":       "<entra-tenant-guid>",
  "clientId":       "<service-principal-guid>",
  "clientSecret":   "<sp-secret>",            # šifruojamas DB lygyje
  "dceEndpoint":    "https://<dce-name>.<region>.ingest.monitor.azure.com",
  "dcrImmutableId": "dcr-<32hex>",
  "streamName":     "Custom-MDM_AuditLog_CL", # default'as
  "isActive":       true
}
```

Test connection (po įrašymo):
```
POST /api/tenants/<slug>/siem/test-connection
{ "adapterName": "sentinel" }
```

Mock režimas (default development'e): `SENTINEL_MODE=mock` env'e — payload'as
logginamas konsolei vietoje siuntimo. Production'e: `SENTINEL_MODE=production`.

Visa Azure pusės setup'o instrukcija — `docs/sentinel-setup.md`. KQL queries
SOC analitikams — `docs/sentinel-kql-queries.md`. Analytics rules (12 vnt.)
— `docs/sentinel-analytics-rules.yaml`.

### 11.2 FortiSIEM (atsarginis SIEM)

ENV-based konfigūracija (per `.env`):
```
FORTISIEM_MODE=production            # mock | production | disabled
FORTISIEM_HOST=fortisiem.lkt.internal
FORTISIEM_PORT=6514
FORTISIEM_PROTOCOL=tcp-tls
FORTISIEM_CA_CERT_PATH=/run/secrets/fortisiem-ca.pem
FORTISIEM_FACILITY=local0
FORTISIEM_APP_NAME=mdm-backend
FORTISIEM_HOSTNAME=mdm.lkt.lt
```

Parser'is + correlation rules — `docs/fortisiem-setup.md` ir
`docs/fortisiem-correlation-rules.md`.

### 11.3 DLQ inspekcija

```bash
# Eilės būsena (waiting / delayed / failed / completed)
docker compose exec backend node -e "
  const{Queue}=require('bullmq');
  const q=new Queue('siem-forward-dlq',{connection:{host:'redis',port:6379}});
  q.getJobCounts('failed','completed','waiting').then(c=>{console.log(c);q.close()})
"

# DLQ job'ų peržiūra:
docker compose exec redis redis-cli LRANGE bull:siem-forward-dlq:failed 0 10
```

---

## 12. Entra ID SSO (Fazė 2)

### 12.1 Setup (SUPER_ADMIN per UI)

```
PATCH /api/auth/oidc/config
{
  "mode":              "enabled",
  "tenantId":          "<entra-directory-guid>",
  "clientId":          "<app-registration-client-id>",
  "clientSecret":      "<client-secret>",         # šifruojamas DB lygyje
  "redirectUri":       "https://mdm.lkt.lt/api/auth/oidc/callback",
  "allowedGroups":     ["<group-guid-1>","<group-guid-2>"],
  "jitProvisioning":   true,
  "defaultRole":       "TENANT_VIEWER",
  "defaultTenantSlug": "lkt-prod"
}
```

Group → role mapping:
```
POST /api/auth/oidc/group-mappings
{
  "entraGroupId": "<group-guid>",
  "tenantSlug":   "lkt-prod",
  "mdmRole":      "TENANT_ADMIN"
}
```

### 12.2 SSO login flow'as

Naudotojas → `GET /api/auth/oidc/start` → redirect į
`https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize?...` →
callback į `/api/auth/oidc/callback` → JIT user (jei naujas) → MDM JWT.

`amr=mfa` claim'e — TOTP MDM lygmenyje praleidžiamas (`mfaVerified=true`
access tokene). Lokalūs vartotojai (ne SSO) — privalo TOTP.

### 12.3 Break-glass SUPER_ADMIN

SUPER_ADMIN paskyra **niekada nejungiama per SSO** (saugumo sluoksnis
`OidcService.handleCallback`'e). Net kai `mode=enabled`, lokalus
`POST /api/auth/login` su SUPER_ADMIN slaptažodžiu veikia normaliai —
naudotinas kai Entra ID nepasiekiamas.

Pilna SSO instrukcija — `docs/sso-setup.md`.

---

## 13. Saugumo peržiūra ir atestacija (Fazė 3)

### 13.1 Pakartoti pilną saugumo peržiūrą

```bash
make security-review
```

Vykdo:
- `npm audit` backend + frontend → `security-review/npm-audit-*.json`
- Trivy container scan → `security-review/trivy-*.json`
- Semgrep SAST → `security-review/semgrep.json`
- Gitleaks secrets → `security-review/gitleaks.json`
- HTTP headers + TLS → `security-review/http-security-headers.txt`, `openssl-tls-check.txt`
- SHA-256 hashes → `security-review/evidence-hashes.txt`

DAST (ZAP, testssl.sh pilnas, Nuclei) — Docker Desktop Windows host
networking apribojimai; rekomenduojamas pen-test (žr.
`docs/atestacija/penetration-test-rekomendacijos.md`).

### 13.2 Paleisti security regression testus

```bash
make security-test
```

Paleidžia `backend/test/security/*` (32+ testai apie autentifikaciją,
tenant izoliaciją, input validaciją, šifravimą, rate limiting, WORM,
HTTP headers).

### 13.3 Sugeneruoti atestacijos PDF

```bash
make atestacija
```

Reikalauja `pandoc` + `texlive-xetex`. Sujungia `docs/atestacija/*.md`
į `security-review/atestacija.pdf`. Jei nepasiekiamas — atestacijos
turinys lieka Markdown formate (žr. ADR-029).

### 13.4 Findings peržiūra

```bash
less security-review/findings.md            # 13 detaliai dokumentuotų findings
less security-review/ksra-validation-results.md  # 23 KSRA kontrolių rezultatai
```

### 13.5 Atestacijos dokumentai

```
docs/atestacija/
  saugumo-atestacijos-aktas.md           # Oficialus atestacijos aktas (LT)
  test-irodymu-katalogas.md              # Įrodymų registras su SHA-256
  penetration-test-rekomendacijos.md     # Pen-test scoping LKT'i
  incident-readiness-cek.md              # Incident response checklist
  diegimo-saugumo-checklist.md           # Production diegimo dienos checklist
  atestacija.pdf                         # (placeholder — žr. ADR-029)
```
