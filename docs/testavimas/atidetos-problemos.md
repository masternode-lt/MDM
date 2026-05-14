# Fazė 4 — Atidėtos problemos

## TC-051: PostgreSQL WORM REVOKE'ai per SUPERUSER

**Severity:** MEDIUM | **Status:** DEFERRED — production-only

### Esmė

PostgreSQL `REVOKE UPDATE, DELETE ON tenant_<slug>.audit_log FROM PUBLIC` apeinama, kai aplikacija prisijungia kaip SUPERUSER role'ė. Docker dev'e default'inis user'is `mdm` yra SUPERUSER.

### Workaround production'ui

1. Sukurti `mdm_app` PostgreSQL role'ę (non-SUPERUSER, non-CREATEDB, non-CREATEROLE).
2. Suteikti minimum GRANT'ų: `SELECT` (visoms lentelėms), `INSERT` (audit_log + business lentelėms), `UPDATE/DELETE` (NE audit_log).
3. Pakeisti `.env` `DATABASE_URL` į `mdm_app` user'į.
4. Verifikuoti per: `SELECT has_table_privilege('mdm_app', 'tenant_xxx.audit_log', 'DELETE')` → `false`.

Pilna procedūra: `docs/atestacija/diegimo-saugumo-checklist.md` §6.

### Kodėl atidėta

Dev environment'as turi būti high-permission ant migracijų vykdymui (schemos kūrimas naujam tenant'ui). Production layer'as su atskira app role'e — tradicinis pattern'as, atidedama diegime.

---

## BUG-011: Policy form schema mismatch

**Severity:** HIGH | **Status:** DEFERRED — atskira sesija

### Esmė

Frontend `KioskPolicyBuilder.tsx` siunčia UI-friendly struktūrą `{type, kioskAppPackage, apps[], restrictions, security, network, updates}`. Backend `CreatePolicyDto` laukia AMAPI-aligned `{name, kioskMode, kioskApp, allowedApps, blockedFeatures, passwordPolicy, updatePolicy, networkPolicy}`.

ValidationPipe atmeta su `forbidNonWhitelisted: true` → 400 visiems policy create bandymams iš UI.

### Workaround testavimui

API test scripts naudoja backend DTO laukus tiesiogiai → TC-020/027/028 PASS. UI lygyje policy create funkcija dabar broken.

### Sprendimo planas (atidėtas)

1. Frontend `frontend/src/api/policies.ts::createPolicy()` pridėti mapping'ą iš UI form'os struktūros į backend DTO.
2. Iš UI: `restrictions.{camera,bluetooth,...}` → backend: `blockedFeatures: {disableCamera: true, ...}`.
3. UI: `apps[{packageName, installType}]` → backend: `allowedApps: [{packageName, installType}]` (formatas tas pats — tik laukai pasivadinti).
4. UI: `security.{minPinLength, passwordQuality}` → backend: `passwordPolicy: {...}`.
5. UI: `network.{allowedWifiSsids, vpnRequired}` → backend: `networkPolicy: {wifiSsidPolicy: {...}}`.
6. UI: `updates.{mode, windowStart, windowEnd}` → backend: `updatePolicy: {type: mode, ...}`.

Tikimasi: 2-3 val. sesija + 5-10 unit test'ų `policies.ts.test.ts`.

### Kodėl atidėta

Per Fazės 4 sesiją time-box'as orientuotas į maksimalų defektų skaičių. Policy form fix'as yra didelis refactoring'as, kuris reikalauja:
- frontend type'ų atnaujinimo (`CreatePolicyRequest`)
- mapping testų prirašymo
- UI render'inimo patikrinimo (Playwright UI)
- AMAPI policy validation backend'e

Tinka atskirai sesijai prieš pirmą real Android device test'avimą.

---

## TC-080..099: Lokalizacija + UI/UX + browser kompatibilumas

**Severity:** MEDIUM | **Status:** BLOCKED — Playwright reikalingas

### Esmė

16 test cases (TC-080..085 lokalizacija, TC-090..099 UI/UX) reikalauja real browser run'o:
- LT/EN perjungimas
- Diakritinių simbolių rendering
- Datų/skaičių formatavimas
- Responsive 1920x1080, 1366x768, 1024x768
- Tab navigation + ARIA
- Browser back button
- Chrome/Firefox/Edge kross-browser

### Setup'as Playwright sesijai

```bash
# Iš host'o
cd C:\Code\MDM
npm install -D @playwright/test
npx playwright install chromium firefox

# Test config'as
# tests/functional/playwright/playwright.config.ts
# - baseURL: https://localhost
# - ignoreHTTPSErrors: true
# - 3 projektai: chromium/firefox/webkit
```

Tikimasi: 2-3 val. setup'as + 4-6 val. test rašymas (20+ test'ų).

---

## TC-100..104: Backup/Restore pilnas cycle

**Severity:** MEDIUM | **Status:** PARTIAL — pg_dump + GPG patikrinta, restore atidėtas

### Esmė

TC-100 (`make backup`) ir TC-101 (GPG encryption tikrinimas) PASS — `pg_dump` veikia, `gpg` yra container'yje, retention 30d sukonfigūruota.

TC-102 (`make restore`) ir TC-103 (po-restore validation) atidėti, nes:
- Reikalauja gpg passphrase'o, kuris dev'e nelikęs (security)
- Reikalauja dry-run režimo arba atskiros DB

### Sprendimo planas

Per atskirą "DR drill" sesiją:
1. Sugeneruoti pilną backup'ą su default gpg key
2. Drop'inti `mdm` DB (test environment'e)
3. Run `make restore F=backup-XXX.sql.gpg`
4. Verify tenant'ai egzistuoja
5. Verify audit log'ai pilni (chain'as nelaužytas)

---

## Kiti BLOCKED testai

- **TC-022..026, TC-035, TC-038, TC-039:** UI testai
- **TC-031, TC-032, TC-037:** TTL/one-time/mock device — reikia time orchestration arba mock device endpoint'o
- **TC-063..067:** SIEM mock listener'iai (syslog TCP, Sentinel DCE mock)
- **TC-129:** Network drop UI test

Visi su konkrečia priežastimi `tests/functional/api/run-tests.sh` output'e.
