# Sprendimo atnaujinimo procedūra

**Tikslinė auditorija:** LKT palaikymo komanda, MASTERNODE operacinė
komanda, security patch koordinatorius

---

## 1. Versijavimo schema

Sprendimas naudoja **Semantic Versioning (SemVer)**: `MAJOR.MINOR.PATCH`.

- **MAJOR** (pvz., 1.0.0 → 2.0.0): nesuderinami pakeitimai (DB schemos
  breaking, API breaking, didelės architektūros permaiņa). Atnaujinimas
  reikalauja staging testavimo ir LKT vadovybės pritarimo.
- **MINOR** (pvz., 1.0.0 → 1.1.0): nauja funkcija, suderinama atgaline
  kryptimi. Pavyzdys: nauja audit kategorija, naujas politikos laukas.
- **PATCH** (pvz., 1.0.0 → 1.0.1): bug fixes, saugumo patch'ai,
  priklausomybių atnaujinimai. Atnaujinimas gali būti atliekamas
  kasdien jei reikia.

Versijos žymimos Git tag'ais (`v1.0.0`, `v1.0.1`) ir Docker image
tag'uose (`mdm-backend:1.0.0`).

---

## 2. Atnaujinimo grafikas

| Atnaujinimo tipas       | Periodiškumas / SLA               |
|--------------------------|-----------------------------------|
| Saugumo patch (HIGH/CRITICAL CVE) | **Per 7 dienas** nuo CVE paskelbimo |
| Saugumo patch (MEDIUM)  | Per 30 dienų                       |
| MINOR atnaujinimas      | Kas mėnesį (3-as savaitės antradienis) |
| MAJOR atnaujinimas      | Kas ketvirtis (su staging testavimu) |
| Priklausomybių refresh  | Kas savaitę (Renovate automatas)   |
| OS kernel patch         | Pagal LKT politiką (per 30 d.)     |

Atnaujinimai planuojami **maintenance window** — sutartinis laikas,
kuomet sistema gali būti nepasiekiama:

- Default: pirmadienis 03:00-05:00 Europe/Vilnius
- Su LKT IT vadovo patvirtinimu konkretiems atnaujinimams

---

## 3. Atnaujinimo žingsniai

### 3.1 Pirminis pasiruošimas (1-2 dienos prieš)

1. **Peržiūrėti changelog** (`CHANGELOG.md`) — patikrinti breaking
   changes, naujus env kintamuosius, naujas migracijas
2. **Staging testavimas** — atnaujinti staging stendą; testuoti
   pagrindinius flow'us (login, MFA, tenant CRUD, policy create, device
   command, audit export)
3. **Backup verifikacija** — paskutinis backup'as sėkmingas; off-site
   kopija sinchronizuota
4. **Komunikacija** — pranešimas LKT vartotojams el. paštu/intraneto
   24 val. prieš maintenance window
5. **Rollback planas** — patikrinta, kad galima grįžti į ankstesnę
   versiją (rollback procedūra 4 skiltyje)

### 3.2 Atnaujinimo vykdymas (maintenance window metu)

```bash
# 1. Paskutinis backup'as PRIEŠ atnaujinimą
make backup
ls -la /var/lib/docker/volumes/mdm_backup-data/_data/ | tail -3
# Patikrinkite, kad paskutinis backup'as ką tik sukurtas

# 2. Pažymėti dabartinę versiją (rollback'ui)
docker tag mdm-backend:latest mdm-backend:prev-$(date +%Y%m%d)
docker tag mdm-frontend:latest mdm-frontend:prev-$(date +%Y%m%d)
git tag pre-upgrade-$(date +%Y%m%d) HEAD
git push --tags

# 3. Sustabdyti servisus
make down

# 4. Atnaujinti kodą iš repo
git fetch --all --tags
git checkout v1.1.0   # nauja versija

# 5. Patikrinti .env naujus kintamuosius
diff .env .env.example | grep -E '^[<>]'
# Jei reikia, pridėti naujus į .env

# 6. Build naujų image
make build

# 7. Migracijos
docker compose up -d postgres redis
sleep 5
docker compose run --rm backend npm run migration:run

# 8. Paleisti viską
make up

# 9. Patvirtinti
sleep 30
make ps
curl -k https://localhost/readyz

# 10. Smoke testai
# - SUPER_ADMIN prisijungia
# - Pasirinkti tenant'ą, peržiūrėti įrenginius
# - Sukurti test komandą (į testinį įrenginį)
# - Audit įrašai matomi
```

### 3.3 Po-atnaujinimo validacija

- [ ] `make ps` visi servisai `(healthy)`
- [ ] `curl -k https://<DOMAIN>/readyz` 200 su `db:ok, redis:ok`
- [ ] SUPER_ADMIN prisijungia su MFA
- [ ] TENANT_ADMIN prisijungia ir mato visus išteklius
- [ ] AMAPI sync'as veikia (jei production)
- [ ] Backup ciklas atnaujinamas (sekantis 02:00)
- [ ] Audit log fiksuoja `SYSTEM_UPGRADED` įrašą su versija
- [ ] `npm audit` švarus (jokių HIGH/CRITICAL)
- [ ] Trivy scan švarus (HIGH/CRITICAL) ant naujų images
- [ ] `docs/security-scan-report.md` atnaujintas

### 3.4 Komunikacija po sėkmingo atnaujinimo

- LKT vartotojams: el. laiškas / intranet pranešimas
- Naujausi changelog'o highlight'ai (kas pasikeitė, kas naujo)

---

## 4. Rollback procedūra

Jei po atnaujinimo aptiktas kritinis defektas (sistema nestartuoja,
duomenų praradimas, masinis funkcionalumo gedimas):

### 4.1 Sprendimo priėmimas

Rollback'as priimamas, kai:

- Defektas yra **kritinis** (negali būti workaround'as)
- Defektas paveiktų > 30% vartotojų
- Pataisymas užtruktų > 4 val. (RTO)

Sprendimą priima **LKT IT vadovas** kartu su MASTERNODE technikiniu
lyderiu.

### 4.2 Rollback žingsniai

```bash
# 1. Sustabdyti dabartinę versiją
make down

# 2. Grįžti į ankstesnį Git tag
git checkout pre-upgrade-20260511

# 3. Naudoti išsaugotus Docker images
docker tag mdm-backend:prev-20260511 mdm-backend:latest
docker tag mdm-frontend:prev-20260511 mdm-frontend:latest

# 4. JEI buvo DB migracija — rollback'inti
docker compose up -d postgres
sleep 5
docker compose run --rm backend npm run migration:revert
# (kartoti per kiekvieną migraciją, kuri buvo įvykdyta naujoje versijoje)

# 5. JEI migracija destruktyvi (DROP COLUMN, etc) — restore iš backup'o
make restore F=backup-PRE-UPGRADE-20260511.sql.gpg

# 6. Paleisti senąją versiją
make up

# 7. Validuoti
make ps
curl -k https://localhost/readyz
```

### 4.3 Po-rollback

- Užfiksuoti įvykį audit log + ticket sistema
- Atskirame staging stende pakartoti atnaujinimą, ištirti šaknų priežastį
- Pataisius — pakartoti atnaujinimą su LKT IT vadovo patvirtinimu

---

## 5. Priklausomybių atnaujinimai — Renovate

`renovate.json` (sukuriamas projekto root'e):

```json
{
  "$schema": "https://docs.renovatebot.com/renovate-schema.json",
  "extends": [
    "config:base",
    ":semanticCommits",
    ":dependencyDashboard",
    "group:allNonMajor"
  ],
  "timezone": "Europe/Vilnius",
  "schedule": ["after 22:00 on sunday"],
  "labels": ["dependencies"],
  "reviewers": ["@masternode/security-team"],
  "vulnerabilityAlerts": {
    "enabled": true,
    "labels": ["security", "high-priority"],
    "schedule": ["at any time"]
  },
  "packageRules": [
    {
      "matchUpdateTypes": ["major"],
      "labels": ["major-update"],
      "automerge": false
    },
    {
      "matchUpdateTypes": ["patch", "minor"],
      "matchPackagePatterns": ["^@nestjs/", "^typeorm", "^class-validator"],
      "automerge": false
    },
    {
      "matchDepTypes": ["devDependencies"],
      "matchUpdateTypes": ["patch", "minor"],
      "automerge": true,
      "automergeType": "branch"
    },
    {
      "matchPackageNames": ["node"],
      "enabled": false,
      "description": "Node LTS valdomas rankiniu būdu pagal LKT politiką"
    }
  ],
  "postUpdateOptions": ["npmDedupe"],
  "rangeStrategy": "bump",
  "lockFileMaintenance": {
    "enabled": true,
    "schedule": ["before 6am on monday"]
  }
}
```

**Veiksmų eiga:**

1. Renovate sukurs PR su atnaujinimu (kas savaitę sekmadienį)
2. CI paleidžia testus + npm audit + Trivy
3. MASTERNODE security komanda peržiūri
4. Po patvirtinimo — merge'inama; sekantis maintenance window'as
   įdiegia į production

---

## 6. Saugumo patch politika

### 6.1 CVE peržiūra

- **Šaltinis 1:** GitHub Security Advisories (auto-aliarmai)
- **Šaltinis 2:** `npm audit` CI pipeline (kas commit)
- **Šaltinis 3:** Trivy ataskaitos (kas container build)
- **Šaltinis 4:** NKSC saugumo biuleteniai
- **Šaltinis 5:** CISA Known Exploited Vulnerabilities katalogas

### 6.2 Patch SLA

| Severity (CVSS)         | SLA atnaujinimui                  |
|--------------------------|-----------------------------------|
| Critical (9.0-10.0)     | 7 dienos                          |
| High (7.0-8.9)          | 14 dienų                          |
| Medium (4.0-6.9)        | 30 dienų                          |
| Low (0.1-3.9)           | Sekantis routine atnaujinimas     |

Exception (LKT CISO patvirtinimu): jei patch'as kelia daugiau rizikos
nei pati pažeidžiamybė (pvz., naujos versijos breaking changes) —
dokumentuojama išimtis su mitigation planu.

### 6.3 Out-of-band emergency patch

Kritinio zero-day atveju:

1. NKSC pranešimas gali nurodyti patch SLA < 7 d.
2. LKT CISO patvirtina emergency change
3. Vykdoma per 24-48 val. (ne lauktas standartinis maintenance window'as)
4. Atskira komunikacija LKT vartotojams

---

## 7. Testavimas prieš production — staging environment

LKT rekomenduojama palaikyti **staging stendą**, identišką production'ui:

- Atskira VM ar dedikuotas serveris
- Atskiras DNS (`mdm-staging.kaldep.lt`)
- Atskiras GCP projektas su mock arba sandbox AMAPI
- Sinchronizuotas su production'o duomenimis kas savaitę (per backup
  restore + anonimizacija)

Workflow:

1. Naujo Git tag'o sukūrimas → CI pipeline build + push
2. Auto-deploy į staging
3. MASTERNODE QA atlieka smoke testus
4. LKT pasirinkti testuotojai patikrina ne kritinius pakeitimus
5. Po patvirtinimo — Git tag'as marked `release-candidate-ok`
6. Production atnaujinimas vyksta po patvirtinimo (per maintenance window'ą)

---

## 8. Audit įrašai atnaujinimo metu

Atnaujinimas pats yra audit'inamas. Automatiniai įrašai:

- `SYSTEM_UPGRADE_STARTED` — su `from_version`, `to_version`
- `MIGRATION_APPLIED` — kiekviena DB migracija
- `SYSTEM_UPGRADE_COMPLETED` — su trukme, statusu
- `SYSTEM_UPGRADE_FAILED` — su klaida

Šie įrašai matomi platformos audit log'e (SUPER_ADMIN matomi).

---

## 9. Versijos

| Versija | Data       | Pakeitimai                       |
|---------|------------|-----------------------------------|
| 1.0.0   | 2026-05-11 | Pradinė atnaujinimo procedūros versija |

Peržiūros terminas: kas 6 mėn. arba po didelio atnaujinimo nesėkmės.
