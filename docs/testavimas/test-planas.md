# Fazės 4 testavimo planas

**Sprendimas:** MDM (Mobile Device Management) Lietuvos kalėjimų tarnybai
**Versija:** 0.2.0 (po Fazės 3)
**Testavimo data:** 2026-05-14
**Atlikėjas:** UAB MASTERNODE QA (autonominė sesija)

## Apimties pareiškimas

133 test cases iš TESTING.md, suskirstyti į 13 kategorijų. Pirminis lūkestis — atskleisti 10–30 defektų pirmosios kruopščios funkcinės peržiūros metu.

## Vykdymo strategija

| Sluoksnis | Įrankis | Pastaba |
|---|---|---|
| API kontrak'tai | `curl` + Bash (`smoke-test.sh`) | Pagrindinė sluoksnis šioje sesijoje — greičiausias bug discovery'is |
| Backend integraciniai | Jest e2e | Yra 32+ saugumo testai iš Fazės 3 |
| UI Playwright | **ATIDETA** — environment apribojimai | Pažymėtų TC tinkamumas patikrintas per API; pilnas Playwright run'as — sekanti sesija |
| Performance k6 | **ATIDETA** | Postgres/Redis portai neeksponuoti host'ui; Docker network setup'as netelpa į time-box |

## Test cases (133 vnt.) — pradinis statusas

Visi NOT_STARTED kol nepradėta. Atnaujinama vykdymo metu.

### 2.1 Onboarding flow (TC-001 → TC-008)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-001 | `make init` pirmas paleidimas | PASS (Fazė 1) | — |
| TC-002 | SUPER_ADMIN login → MFA setup | NOT_STARTED | — |
| TC-003 | MFA setup TOTP QR | NOT_STARTED | — |
| TC-004 | Login neteisingu slaptažodžiu | NOT_STARTED | — |
| TC-005 | 5 nesėkmingi → lockout | NOT_STARTED | — |
| TC-006 | Sesijos timeout 15 min idle | NOT_STARTED | — |
| TC-007 | Logout sesija revoke'inta | NOT_STARTED | — |
| TC-008 | Password reset email | NOT_STARTED | — |

### 2.2 Multi-tenant izoliacija (TC-010 → TC-019)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-010 | Sukurti tenant LKT-test-A | NOT_STARTED | — |
| TC-011 | Sukurti dublikatą — reject | NOT_STARTED | — |
| TC-012 | Sukurti TENANT_ADMIN A | NOT_STARTED | — |
| TC-013 | Sukurti tenant B + admin | NOT_STARTED | — |
| TC-014 | Cross-tenant URL — 403 | NOT_STARTED | — |
| TC-015 | JWT tenant_id tampering — 403 | NOT_STARTED | — |
| TC-016 | SUPER_ADMIN → tenant devices — 403 | NOT_STARTED | — |
| TC-017 | SUPER_ADMIN → metadata — 200 | NOT_STARTED | — |
| TC-018 | Tenant delete → schema drop | NOT_STARTED | — |
| TC-019 | Audit log atskirtas | NOT_STARTED | — |

### 2.3 Politikos (TC-020 → TC-029)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-020 | Sukurti kiosk politiką | NOT_STARTED | — |
| TC-021 | Politika su blogu JSON — error | NOT_STARTED | — |
| TC-022 | Politika versionavimas | NOT_STARTED | — |
| TC-023 | Export JSON | NOT_STARTED | — |
| TC-024 | Import JSON | NOT_STARTED | — |
| TC-025 | App katalogo pridėjimas | NOT_STARTED | — |
| TC-026 | Politika → įrenginių grupei | NOT_STARTED | — |
| TC-027 | Network policy Wi-Fi | NOT_STARTED | — |
| TC-028 | OS update WINDOWED | NOT_STARTED | — |
| TC-029 | Politikos delete → default | NOT_STARTED | — |

### 2.4 Įrenginiai (TC-030 → TC-039)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-030 | QR enrollment token | NOT_STARTED | — |
| TC-031 | Token TTL expires | NOT_STARTED | — |
| TC-032 | One-time vs multi-use | NOT_STARTED | — |
| TC-033 | Bulk enrollment 10 | NOT_STARTED | — |
| TC-034 | Bulk enrollment 100 | NOT_STARTED | — |
| TC-035 | Bulk CSV su klaidomis | NOT_STARTED | — |
| TC-036 | Mock device registration | NOT_STARTED | — |
| TC-037 | LOCK komanda — audit | NOT_STARTED | — |
| TC-038 | WIPE komanda — patvirtinimas | NOT_STARTED | — |
| TC-039 | Įrenginio statusas UI | NOT_STARTED | — |

### 2.5 Vartotojai ir teisės (TC-040 → TC-049)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-040 | VIEWER → POST — 403 | NOT_STARTED | — |
| TC-041 | OPERATOR → policy edit | NOT_STARTED | — |
| TC-042 | ADMIN → sukurti vartotoją | NOT_STARTED | — |
| TC-043 | Password <14 simbolių — reject | NOT_STARTED | — |
| TC-044 | Password be didžiosios — reject | NOT_STARTED | — |
| TC-045 | Password history paskutiniai 5 | NOT_STARTED | — |
| TC-046 | Vartotojo deaktyvavimas | NOT_STARTED | — |
| TC-047 | Rolės pakeitimas → audit | NOT_STARTED | — |
| TC-048 | Vartotojo trinimas | NOT_STARTED | — |
| TC-049 | TOTP MFA reset | NOT_STARTED | — |

### 2.6 Audit log (TC-050 → TC-059)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-050 | Visi veiksmai fiksuojami | NOT_STARTED | — |
| TC-051 | WORM UPDATE/DELETE blocked | NOT_STARTED | — |
| TC-052 | Filtras data | NOT_STARTED | — |
| TC-053 | Filtras actor | NOT_STARTED | — |
| TC-054 | Filtras action type | NOT_STARTED | — |
| TC-055 | CSV eksportas | NOT_STARTED | — |
| TC-056 | JSON eksportas | NOT_STARTED | — |
| TC-057 | Pagination | NOT_STARTED | — |
| TC-058 | Search resource ID | NOT_STARTED | — |
| TC-059 | SECURITY_EVENT atskyrimas | NOT_STARTED | — |

### 2.7 SIEM (TC-060 → TC-069)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-060 | Sentinel config UI | NOT_STARTED | — |
| TC-061 | Test connection | NOT_STARTED | — |
| TC-062 | Audit → Sentinel payload | NOT_STARTED | — |
| TC-063 | FortiSIEM config | NOT_STARTED | — |
| TC-064 | Syslog RFC 5424 | NOT_STARTED | — |
| TC-065 | Dual forwarding | NOT_STARTED | — |
| TC-066 | Adapter failure → DLQ | NOT_STARTED | — |
| TC-067 | DLQ UI | NOT_STARTED | — |
| TC-068 | Batch size 100 | NOT_STARTED | — |
| TC-069 | Flush interval 30s | NOT_STARTED | — |

### 2.8 SSO (TC-070 → TC-079)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-070 | SSO enabled → login button | NOT_STARTED | — |
| TC-071 | OIDC mock flow | NOT_STARTED | — |
| TC-072 | Callback success | NOT_STARTED | — |
| TC-073 | JIT provisioning | NOT_STARTED | — |
| TC-074 | Group mapping | NOT_STARTED | — |
| TC-075 | amr=mfa skip | NOT_STARTED | — |
| TC-076 | Disallowed group | NOT_STARTED | — |
| TC-077 | Break-glass local | NOT_STARTED | — |
| TC-078 | SSO disabled — local only | NOT_STARTED | — |
| TC-079 | Token refresh | NOT_STARTED | — |

### 2.9 Lokalizacija (TC-080 → TC-085)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-080 | LT default | NOT_STARTED | — |
| TC-081 | EN perjungimas | NOT_STARTED | — |
| TC-082 | LT diakritiniai | NOT_STARTED | — |
| TC-083 | Datų formatas LT | NOT_STARTED | — |
| TC-084 | Skaičių formatas LT | NOT_STARTED | — |
| TC-085 | Klaidos LT | NOT_STARTED | — |

### 2.10 UI/UX (TC-090 → TC-099)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-090 | Desktop 1920x1080 | NOT_STARTED | — |
| TC-091 | Laptop 1366x768 | NOT_STARTED | — |
| TC-092 | Tablet 1024x768 | NOT_STARTED | — |
| TC-093 | Tab navigation | NOT_STARTED | — |
| TC-094 | Loading states | NOT_STARTED | — |
| TC-095 | Error messages LT | NOT_STARTED | — |
| TC-096 | Toast notifications | NOT_STARTED | — |
| TC-097 | Browser back button | NOT_STARTED | — |
| TC-098 | Refresh mid-task | NOT_STARTED | — |
| TC-099 | Chrome+FF+Edge | NOT_STARTED | — |

### 2.11 Backup/Restore (TC-100 → TC-104)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-100 | `make backup` | NOT_STARTED | — |
| TC-101 | GPG šifravimas | NOT_STARTED | — |
| TC-102 | `make restore` | NOT_STARTED | — |
| TC-103 | Restore validacija | NOT_STARTED | — |
| TC-104 | Backup retention | NOT_STARTED | — |

### 2.12 Performance (TC-110 → TC-114)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-110 | 100 įrenginių UI <2s | NOT_STARTED | — |
| TC-111 | 10k audit filter <2s | NOT_STARTED | — |
| TC-112 | 50 concurrent k6 | NOT_STARTED | — |
| TC-113 | Rate limit 429 | NOT_STARTED | — |
| TC-114 | Memory baseline | NOT_STARTED | — |

### 2.13 Negative (TC-120 → TC-129)

| TC | Aprašymas | Statusas | BUG |
|---|---|---|---|
| TC-120 | SQL injection | NOT_STARTED | — |
| TC-121 | XSS user name | NOT_STARTED | — |
| TC-122 | CSRF be tokeno | NOT_STARTED | — |
| TC-123 | Large payload 100MB | NOT_STARTED | — |
| TC-124 | Deep JSON | NOT_STARTED | — |
| TC-125 | Invalid JWT signature | NOT_STARTED | — |
| TC-126 | Expired JWT | NOT_STARTED | — |
| TC-127 | Invalid URL 404 | NOT_STARTED | — |
| TC-128 | Concurrent edit | NOT_STARTED | — |
| TC-129 | Network drop | NOT_STARTED | — |

## Iš viso: 133 test cases
