# REST API apžvalga

**Tikslinė auditorija:** integracijos kūrėjas, automatizacijos
inžinierius, L3 palaikymas

**Bazinis URL:** `https://<DOMAIN>/api`
**Swagger / OpenAPI:** `https://<DOMAIN>/api/docs` (visa schema, interaktyvi)
**Versijavimas:** URL path versionavimas (`/api/v1/...`, dabartinė `v1`)

---

## 1. Autentifikacija

API naudoja **JWT Bearer token** schemą (žr. ADR-005):

- **Access token** — 15 min., naudojamas kiekvienam request'ui
- **Refresh token** — 7 dienos, naudojamas access token atnaujinimui

### 1.1 Prisijungimas

`POST /api/v1/auth/login`

```bash
curl -X POST https://mdm.kaldep.lt/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@kaldep.lt",
    "password": "P@ssw0rd_14_chars!"
  }'
```

Atsakymas (be MFA):

```json
{
  "accessToken": "eyJhbGc...",
  "refreshToken": "rt_8f3e9a...",
  "expiresIn": 900,
  "user": {
    "id": "uuid",
    "email": "admin@kaldep.lt",
    "role": "TENANT_ADMIN",
    "tenantSlug": "lkt-pravieniskiu",
    "mfaEnabled": true
  }
}
```

Jei MFA įjungta — pirma atsakys `mfaRequired: true` su `mfaSessionToken`,
po to:

`POST /api/v1/auth/mfa/verify`

```bash
curl -X POST https://mdm.kaldep.lt/api/v1/auth/mfa/verify \
  -H "Content-Type: application/json" \
  -d '{
    "mfaSessionToken": "mfa_xyz...",
    "otp": "123456"
  }'
```

### 1.2 Refresh

`POST /api/v1/auth/refresh`

```bash
curl -X POST https://mdm.kaldep.lt/api/v1/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{ "refreshToken": "rt_8f3e9a..." }'
```

Refresh rotation — gausite **naują** refresh token; senas iškart
revoke'inamas.

### 1.3 Logout

`POST /api/v1/auth/logout` — revoke refresh token + visi access tokens.

### 1.4 Authorization header

Visi kiti endpoint'ai reikalauja:

```
Authorization: Bearer <accessToken>
X-CSRF-Token: <csrf-token>   # tik POST/PUT/DELETE/PATCH
```

CSRF token gaunamas iš `csrf-token` cookie po login.

---

## 2. Endpoint'ų kategorijos

Šis sąrašas — apžvalginis. Pilna OpenAPI schema su DTO laukais ir
validacijos taisyklėmis: `https://<DOMAIN>/api/docs`.

### 2.1 Auth (`/api/v1/auth/*`)

| Metodas | Path                    | Rolė                | Aprašymas                          |
|---------|-------------------------|---------------------|------------------------------------|
| POST    | `/auth/login`           | Public              | El. paštas + slaptažodis           |
| POST    | `/auth/mfa/verify`      | Public (mfa session)| TOTP OTP patvirtinimas             |
| POST    | `/auth/refresh`         | Public              | Refresh token rotation             |
| POST    | `/auth/logout`          | Authed              | Revoke tokens                      |
| POST    | `/auth/forgot-password` | Public              | Slaptažodžio reset el. laiškas     |
| POST    | `/auth/reset-password`  | Public (token)      | Naujo slaptažodžio nustatymas      |
| GET     | `/auth/me`              | Authed              | Vartotojo profilis                 |
| POST    | `/auth/mfa/setup`       | Authed              | QR kodo + secret generavimas       |
| POST    | `/auth/mfa/confirm`     | Authed              | Pirminis MFA aktyvavimas           |
| POST    | `/auth/mfa/disable`     | Authed (ne admin)   | MFA išjungimas (ne-admin rolėms)   |
| GET     | `/auth/sessions`        | Authed              | Aktyvių sesijų sąrašas             |
| DELETE  | `/auth/sessions/:id`    | Authed              | Sesijos nutraukimas                |

### 2.2 Platforma / SUPER_ADMIN (`/api/v1/platform/*`)

| Metodas | Path                       | Rolė        | Aprašymas                  |
|---------|----------------------------|-------------|----------------------------|
| GET     | `/platform/tenants`        | SUPER_ADMIN | Tenantų sąrašas            |
| POST    | `/platform/tenants`        | SUPER_ADMIN | Naujo tenant'o sukūrimas   |
| GET     | `/platform/tenants/:slug`  | SUPER_ADMIN | Tenant metaduomenys (be turinio) |
| PATCH   | `/platform/tenants/:slug`  | SUPER_ADMIN | Pervadinti / aprašymas     |
| POST    | `/platform/tenants/:slug/suspend`  | SUPER_ADMIN | Suspendavimas |
| POST    | `/platform/tenants/:slug/archive`  | SUPER_ADMIN | Archyvavimas (po 30 d. suspensijos) |
| GET     | `/platform/tenants/:slug/stats`    | SUPER_ADMIN | Statistika (agreguota) |
| GET     | `/platform/users`          | SUPER_ADMIN | Platform vartotojai        |
| GET     | `/platform/audit`          | SUPER_ADMIN | Platform audit log         |
| GET     | `/platform/health`         | SUPER_ADMIN | Sisteminis health          |

### 2.3 Tenant resursai (`/api/v1/tenants/:slug/*`)

#### 2.3.1 Vartotojai

| Metodas | Path                              | Rolė                       | Aprašymas                |
|---------|-----------------------------------|----------------------------|--------------------------|
| GET     | `/tenants/:slug/users`            | TENANT_ADMIN / OPERATOR / VIEWER | Sąrašas         |
| POST    | `/tenants/:slug/users`            | TENANT_ADMIN               | Naujas vartotojas        |
| GET     | `/tenants/:slug/users/:id`        | TENANT_ADMIN / OPERATOR / VIEWER | Detalė           |
| PATCH   | `/tenants/:slug/users/:id`        | TENANT_ADMIN               | Redagavimas              |
| POST    | `/tenants/:slug/users/:id/disable`| TENANT_ADMIN               | Išjungimas               |
| POST    | `/tenants/:slug/users/:id/enable` | TENANT_ADMIN               | Įjungimas                |
| POST    | `/tenants/:slug/users/:id/mfa-reset`     | TENANT_ADMIN        | MFA reset                |
| POST    | `/tenants/:slug/users/:id/password-reset`| TENANT_ADMIN        | Slaptažodžio reset       |
| GET     | `/tenants/:slug/users/:id/sessions`      | TENANT_ADMIN        | Sesijos                  |

#### 2.3.2 Įrenginiai

| Metodas | Path                                            | Rolė                | Aprašymas                |
|---------|-------------------------------------------------|---------------------|--------------------------|
| GET     | `/tenants/:slug/devices`                        | bet kuri tenant rolė| Sąrašas su filtrais      |
| GET     | `/tenants/:slug/devices/:id`                    | bet kuri tenant rolė| Detalė                   |
| PATCH   | `/tenants/:slug/devices/:id`                    | TENANT_ADMIN/OPERATOR| Asset tag, pastabos     |
| POST    | `/tenants/:slug/devices/:id/commands`           | TENANT_ADMIN/OPERATOR| Komanda (žr. žemiau)    |
| GET     | `/tenants/:slug/devices/:id/commands`           | bet kuri tenant rolė| Komandų istorija         |
| POST    | `/tenants/:slug/devices/:id/policy`             | TENANT_ADMIN/OPERATOR| Politikos priskyrimas   |
| GET     | `/tenants/:slug/devices/:id/installed-apps`     | bet kuri tenant rolė| Programų sąrašas         |

Komandos tipai: `LOCK`, `REBOOT`, `RESET_PASSWORD`, `WIPE`,
`START_LOST_MODE`, `STOP_LOST_MODE`, `CLEAR_APP_DATA`,
`RELINQUISH_OWNERSHIP`.

#### 2.3.3 Politikos

| Metodas | Path                                   | Rolė                | Aprašymas                |
|---------|----------------------------------------|---------------------|--------------------------|
| GET     | `/tenants/:slug/policies`              | bet kuri tenant rolė| Sąrašas                  |
| POST    | `/tenants/:slug/policies`              | TENANT_ADMIN/OPERATOR| Sukūrimas (su validacija per AMAPI schema) |
| GET     | `/tenants/:slug/policies/:id`          | bet kuri tenant rolė| Detalė + JSON peržiūra   |
| PATCH   | `/tenants/:slug/policies/:id`          | TENANT_ADMIN/OPERATOR| Redagavimas              |
| DELETE  | `/tenants/:slug/policies/:id`          | TENANT_ADMIN        | Ištrynimas (jei nenaudojama)|
| POST    | `/tenants/:slug/policies/:id/validate` | bet kuri tenant rolė| AMAPI schema validacija  |

#### 2.3.4 Programų katalogas

| Metodas | Path                                  | Rolė                | Aprašymas               |
|---------|---------------------------------------|---------------------|-------------------------|
| GET     | `/tenants/:slug/apps`                 | bet kuri tenant rolė| Sąrašas                 |
| POST    | `/tenants/:slug/apps`                 | TENANT_ADMIN/OPERATOR| Pridėti iš managed Play |
| PATCH   | `/tenants/:slug/apps/:packageName`    | TENANT_ADMIN/OPERATOR| Install type, version   |
| DELETE  | `/tenants/:slug/apps/:packageName`    | TENANT_ADMIN        | Pašalinimas             |

#### 2.3.5 Onboardingas

| Metodas | Path                                                       | Rolė                | Aprašymas               |
|---------|------------------------------------------------------------|---------------------|-------------------------|
| POST    | `/tenants/:slug/enrollment-tokens`                         | TENANT_ADMIN/OPERATOR| Naujas token            |
| GET     | `/tenants/:slug/enrollment-tokens`                         | bet kuri tenant rolė| Aktyvūs tokens          |
| DELETE  | `/tenants/:slug/enrollment-tokens/:id`                     | TENANT_ADMIN/OPERATOR| Token revoke            |
| GET     | `/tenants/:slug/enrollment-tokens/:id/qr.png`              | bet kuri tenant rolė| PNG QR                  |
| GET     | `/tenants/:slug/enrollment-tokens/:id/qr.pdf`              | bet kuri tenant rolė| PDF su instrukcija      |
| POST    | `/tenants/:slug/enrollment-tokens/bulk`                    | TENANT_ADMIN/OPERATOR| Bulk CSV upload         |

#### 2.3.6 Auditas

| Metodas | Path                              | Rolė                | Aprašymas                  |
|---------|-----------------------------------|---------------------|----------------------------|
| GET     | `/tenants/:slug/audit`            | bet kuri tenant rolė| Sąrašas su filtrais        |
| GET     | `/tenants/:slug/audit/:id`        | bet kuri tenant rolė| Detalė                     |
| POST    | `/tenants/:slug/audit/export`     | TENANT_ADMIN        | Eksportas (CSV/JSON + manifest)|

### 2.4 Sisteminiai

| Metodas | Path        | Rolė   | Aprašymas                          |
|---------|-------------|--------|------------------------------------|
| GET     | `/healthz`  | Public | Liveness probe (200 jei procesas)  |
| GET     | `/readyz`   | Public | Readiness (200 jei DB + Redis ok)  |

---

## 3. Pavyzdiniai curl scenarijai

### 3.1 Login + create tenant + create device command

```bash
BASE=https://mdm.kaldep.lt

# 1. Login
LOGIN=$(curl -s -X POST $BASE/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@kaldep.lt","password":"S3cretP@ssw0rd!42"}')

ACCESS=$(echo $LOGIN | jq -r .accessToken)
MFA_SESSION=$(echo $LOGIN | jq -r .mfaSessionToken)

# 2. MFA verify
LOGIN2=$(curl -s -X POST $BASE/api/v1/auth/mfa/verify \
  -H "Content-Type: application/json" \
  -d "{\"mfaSessionToken\":\"$MFA_SESSION\",\"otp\":\"123456\"}")

ACCESS=$(echo $LOGIN2 | jq -r .accessToken)
CSRF=$(echo $LOGIN2 | jq -r .csrfToken)

# 3. Create tenant
curl -X POST $BASE/api/v1/platform/tenants \
  -H "Authorization: Bearer $ACCESS" \
  -H "X-CSRF-Token: $CSRF" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "LKT — Pravieniškių PI",
    "slug": "lkt-pravieniskiu",
    "description": "Pravieniškių pataisos namų MDM",
    "firstAdminEmail": "admin@pravieniskiu.lkt.lt"
  }'

# 4. Issue LOCK command (po to, kai įrenginys enroll'intas)
curl -X POST $BASE/api/v1/tenants/lkt-pravieniskiu/devices/dev-uuid/commands \
  -H "Authorization: Bearer $ACCESS" \
  -H "X-CSRF-Token: $CSRF" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "LOCK",
    "reason": "Įrenginio dingimas — prevencinė priemonė",
    "mfaOtp": "654321"
  }'
```

### 3.2 Audit eksportas

```bash
curl -X POST $BASE/api/v1/tenants/lkt-pravieniskiu/audit/export \
  -H "Authorization: Bearer $ACCESS" \
  -H "X-CSRF-Token: $CSRF" \
  -H "Content-Type: application/json" \
  -d '{
    "format": "json",
    "from": "2026-04-01",
    "to": "2026-05-01",
    "categoryFilter": "SECURITY_EVENT"
  }' \
  -o audit-export.zip
```

Atsakymas — ZIP archyvas su `audit-export-*.json` ir `manifest.json`.

---

## 4. Klaidų kodai

| HTTP statusas | Klaida                  | Reikšmė                                  |
|---------------|-------------------------|------------------------------------------|
| 400           | `VALIDATION_FAILED`     | DTO validacijos klaida                   |
| 401           | `UNAUTHORIZED`          | Trūksta arba negaliojantis token         |
| 401           | `MFA_REQUIRED`          | MFA OTP reikalingas (su mfaSessionToken) |
| 403           | `FORBIDDEN`             | Nepakanka rolės teisių                   |
| 403           | `TENANT_FORBIDDEN`      | Vartotojas neturi prieigos prie šio tenant'o |
| 403           | `CSRF_INVALID`          | CSRF token netinka                       |
| 404           | `NOT_FOUND`             | Resursas neegzistuoja                    |
| 409           | `CONFLICT`              | Pvz., el. paštas jau egzistuoja          |
| 423           | `ACCOUNT_LOCKED`        | Paskyra užrakinta po 5 nesėkmingų login  |
| 429           | `RATE_LIMITED`          | Per dažnai (žr. `Retry-After` header)    |
| 500           | `INTERNAL_ERROR`        | Vidinė klaida; žr. backend logs          |

Klaidos JSON struktūra:

```json
{
  "statusCode": 403,
  "error": "FORBIDDEN",
  "message": "Vartotojas neturi teisės kurti politikas",
  "timestamp": "2026-05-11T09:35:11.234Z",
  "path": "/api/v1/tenants/lkt-pravieniskiu/policies",
  "requestId": "req_8f9e2a..."
}
```

`requestId` cituojamas palaikymo užklausose.

---

## 5. Rate limiting

Default limits (konfigūruojami per `.env`):

| Endpoint kategorija         | Limit              |
|------------------------------|--------------------|
| `/auth/login`, `/auth/mfa/*` | 5 / min per IP     |
| `/auth/refresh`              | 30 / min per token |
| Visi kiti API                | 100 / min per IP   |

Pasiekus limit'ą — HTTP 429 su `Retry-After: <seconds>` header'iu.

---

## 6. Webhook'ai (FOLLOWUP)

Webhook'ai SIEM integracijai (Sentinel) planuojami FOLLOWUP fazėje.
Šiuo metu rekomenduojama tiesiogiai naudoti audit eksporto endpoint'ą
arba pino JSON logus iš stdout.

---

## 7. Swagger / OpenAPI

Pilna interaktyvi schema su visais DTO laukais ir pavyzdžiais:

**`https://<DOMAIN>/api/docs`**

Tik prisijungusiems vartotojams (per JWT). OpenAPI 3.0 spec eksportas:

```bash
curl -H "Authorization: Bearer $ACCESS" $BASE/api/docs-json > openapi.json
```

Schema gali būti naudojama klientų generavimui (pvz., per
`openapi-generator-cli`).
