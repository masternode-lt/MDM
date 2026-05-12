# Architektūros dokumentas

**Tikslinė auditorija:** architektas, NKSC auditorius, naujas MASTERNODE
inžinierius susipažinimui

**Sprendimo versija:** 1.0.0
**Data:** 2026-05-11

Šis dokumentas pateikia MDM sprendimo techninę architektūrą: komponentus,
duomenų modelį, sekos diagramas ir tarpkomponentinę sąveiką. Visi
architektūriniai sprendimai pagrįsti `DECISIONS.md` faile (ADR-001 iki
ADR-021).

---

## 1. Komponentų diagrama

```mermaid
flowchart TB
  subgraph "Klientai"
    Admin[Web naršyklė<br/>administrator/operator]
    Device[Android įrenginys<br/>su Android Device Policy]
  end

  subgraph "Caddy reverse proxy"
    Caddy[Caddy 2<br/>TLS, HSTS, CSP, rate-limit]
  end

  subgraph "Aplikacija (Docker bridge: backend-net)"
    FE[Frontend SPA<br/>React 18 + Vite<br/>nginx :80]
    BE[Backend API<br/>NestJS Node 20<br/>:3000]
    subgraph "Vidiniai servisai"
      PG[(PostgreSQL 16<br/>schema-per-tenant)]
      RD[(Redis 7<br/>cache + BullMQ)]
      BK[Backup cron<br/>pg_dump + GPG]
    end
  end

  subgraph "Išorinės sistemos"
    AMAPI[Google Android<br/>Management API]
    Play[Managed Google Play]
    SMTP[SMTP relay]
    SIEM[SIEM<br/>Microsoft Sentinel]
    NAS[Off-site NAS<br/>backup'ams]
  end

  Admin -->|HTTPS 443| Caddy
  Caddy -->|HTTP vidinis| FE
  Caddy -->|HTTP /api| BE
  FE -.->|REST + WebSocket| BE
  BE --> PG
  BE --> RD
  BE -->|HTTPS outbound| AMAPI
  BE -.->|JSON stdout| SIEM
  BE -->|SMTP TLS| SMTP
  AMAPI --> Device
  Device -.->|policy sync| AMAPI
  Play -.->|app catalog| AMAPI
  BK --> PG
  BK -->|rsync SSH| NAS
```

### 1.1 Komponentų atsakomybės

| Komponentas | Atsakomybė                                                        |
|-------------|--------------------------------------------------------------------|
| Caddy 2     | TLS terminacija, saugumo antraštės, reverse proxy, ACME automatas |
| Frontend    | SPA UI, i18n (LT/EN), MFA flow, formų validacija (react-hook-form + zod) |
| Backend     | REST API, autentifikacija, RBAC, AMAPI integracija, audit, encryption |
| PostgreSQL  | Tenant duomenys (schema-per-tenant), audit log (WORM), platform meta |
| Redis       | Sesijos cache, BullMQ eilė, rate-limit counters                    |
| Backup cron | Kasdien pg_dump, GPG šifravimas, retencija, sha256 manifest        |

---

## 2. Duomenų modelis (ER)

```mermaid
erDiagram
  PLATFORM_TENANT ||--o{ PLATFORM_USER : "owns SUPER_ADMIN view"
  PLATFORM_TENANT ||--|| TENANT_SCHEMA : "1:1 PostgreSQL schema"

  TENANT_SCHEMA ||--o{ USER : "tenant lygmens"
  USER ||--o{ REFRESH_TOKEN : "active sessions"
  USER ||--o{ PASSWORD_HISTORY : "last 5"
  USER ||--o{ AUDIT_LOG : "actor"

  TENANT_SCHEMA ||--o{ DEVICE : "managed"
  DEVICE }o--|| POLICY : "applied"
  DEVICE ||--o{ DEVICE_COMMAND : "history"
  DEVICE ||--o{ DEVICE_APP_INSTALLATION : "installed"

  TENANT_SCHEMA ||--o{ POLICY : "definitions"
  POLICY ||--o{ POLICY_VERSION : "versions"

  TENANT_SCHEMA ||--o{ APP_CATALOG_ENTRY : "managed Play"

  TENANT_SCHEMA ||--o{ ENROLLMENT_TOKEN : "active"
  ENROLLMENT_TOKEN }o--|| POLICY : "default policy"

  TENANT_SCHEMA ||--o{ AUDIT_LOG : "all events"

  PLATFORM_TENANT {
    uuid id PK
    string slug "unique a-z0-9-"
    string name
    string description
    timestamp created_at
    string status "active|suspended|archived"
    int schema_version
  }

  USER {
    uuid id PK
    string email "unique per tenant"
    string password_hash "bcrypt cost 12"
    string totp_secret "AES-256-GCM encrypted"
    string role "TENANT_ADMIN|OPERATOR|VIEWER"
    bool mfa_enabled
    int failed_login_count
    timestamp locked_until
    timestamp last_login_at
    bool disabled
    timestamp created_at
  }

  REFRESH_TOKEN {
    uuid id PK
    uuid user_id FK
    string token_hash "AES-256-GCM encrypted"
    string ip
    string user_agent
    timestamp created_at
    timestamp revoked_at
    uuid replaced_by
  }

  DEVICE {
    uuid id PK
    string amapi_name "enterprises/X/devices/Y"
    string asset_tag
    string imei
    string serial
    string model
    string os_version
    string security_patch_level
    int battery_pct
    timestamp last_sync_at
    string state "active|provisioning|non_compliant|lost|wiped"
    uuid policy_id FK
    jsonb device_state
  }

  POLICY {
    uuid id PK
    string name
    string slug
    int version
    jsonb amapi_policy_json "validated AJV"
    timestamp created_at
    uuid created_by FK
  }

  POLICY_VERSION {
    uuid id PK
    uuid policy_id FK
    int version
    jsonb amapi_policy_json
    string change_summary
    timestamp created_at
  }

  APP_CATALOG_ENTRY {
    uuid id PK
    string package_name "com.android.chrome"
    string install_type "AVAILABLE|FORCE_INSTALLED|BLOCKED"
    int version_code
    timestamp approved_at
  }

  ENROLLMENT_TOKEN {
    uuid id PK
    string amapi_token_name
    string token_value "AES-256-GCM encrypted"
    timestamp expires_at
    bool one_time
    int max_uses
    int used_count
    uuid default_policy_id FK
  }

  DEVICE_COMMAND {
    uuid id PK
    uuid device_id FK
    string type "LOCK|REBOOT|WIPE|..."
    jsonb args
    string status "pending|sent|ack|success|failed"
    string failure_reason
    timestamp issued_at
    uuid issued_by FK
  }

  AUDIT_LOG {
    uuid id PK
    timestamp ts
    uuid actor_user_id FK
    string actor_email
    string action "LOGIN_SUCCESS|POLICY_CREATED|..."
    string category "AUTH|TENANT|USER|POLICY|DEVICE|SECURITY_EVENT"
    string resource_type
    string resource_id
    jsonb before_json
    jsonb after_json
    string ip
    string user_agent
    bool success
    string error_message
  }
```

### 2.1 Pagrindiniai entitetai (sąrašas)

| Lentelė                | Schema       | Aprašymas                                |
|------------------------|--------------|------------------------------------------|
| `platform_tenants`     | `public`     | Tenant metaduomenys                       |
| `platform_users`       | `public`     | SUPER_ADMIN paskyros                      |
| `users`                | per-tenant   | Tenant vartotojai                         |
| `refresh_tokens`       | per-tenant   | Aktyvūs refresh tokens su rotation       |
| `password_history`     | per-tenant   | Paskutiniai 5 slaptažodžių hash'ai       |
| `devices`              | per-tenant   | Įrenginių inventorius                     |
| `policies`             | per-tenant   | AMAPI Policy JSON                         |
| `policy_versions`      | per-tenant   | Politikos versijų istorija                |
| `app_catalog_entries`  | per-tenant   | Managed Play programų katalogas           |
| `enrollment_tokens`    | per-tenant   | QR / multi-use enrollment tokens          |
| `device_commands`      | per-tenant   | LOCK / WIPE / ... komandų istorija        |
| `device_app_installations` | per-tenant | Įrenginių programų sąrašas              |
| `audit_log`            | per-tenant + public | WORM audit įrašai                |

---

## 3. Sekos diagrama — login + MFA

```mermaid
sequenceDiagram
  participant U as Vartotojas (naršyklė)
  participant FE as Frontend SPA
  participant BE as Backend API
  participant DB as PostgreSQL
  participant AL as Audit Log

  U->>FE: Įvestas email + slaptažodis
  FE->>BE: POST /api/v1/auth/login
  BE->>DB: SELECT user WHERE email=...
  DB-->>BE: user (password_hash, totp_secret, mfa_enabled)
  BE->>BE: bcrypt.compare(password, hash)
  alt Slaptažodis netinka
    BE->>DB: UPDATE failed_login_count + 1
    BE->>AL: INSERT audit LOGIN_FAILURE
    BE-->>FE: 401 UNAUTHORIZED
    FE-->>U: Klaida
  else Slaptažodis OK ir MFA įjungta
    BE->>BE: Generuoti mfaSessionToken (5 min TTL)
    BE-->>FE: { mfaRequired: true, mfaSessionToken }
    FE-->>U: Prašyti OTP kodo
    U->>FE: Įvestas 6 skaitm. OTP
    FE->>BE: POST /auth/mfa/verify { mfaSessionToken, otp }
    BE->>BE: speakeasy.totp.verify(totp_secret, otp)
    alt OTP netinka
      BE->>AL: INSERT audit MFA_FAILURE
      BE-->>FE: 401
    else OTP OK
      BE->>BE: Generuoti accessToken (15min) + refreshToken (7d)
      BE->>DB: INSERT refresh_tokens
      BE->>AL: INSERT audit LOGIN_SUCCESS
      BE-->>FE: { accessToken, refreshToken, csrfToken }
      FE-->>U: Redirect į dashboard
    end
  else Slaptažodis OK be MFA
    BE->>BE: Generuoti tokens
    BE->>AL: INSERT audit LOGIN_SUCCESS
    BE-->>FE: { accessToken, refreshToken }
  end
```

---

## 4. Sekos diagrama — įrenginio enrollment per AMAPI

```mermaid
sequenceDiagram
  participant Op as Operator (web)
  participant BE as Backend API
  participant AM as Google AMAPI
  participant DV as Android įrenginys
  participant AL as Audit Log

  Op->>BE: POST /enrollment-tokens (policy, ttl=1h, one-time)
  BE->>AM: enterprises.enrollmentTokens.create
  AM-->>BE: { name, token, expirationTimestamp, qrCode }
  BE->>BE: AES-256-GCM encrypt token
  BE->>DB: INSERT enrollment_tokens
  BE->>AL: INSERT audit ENROLLMENT_TOKEN_CREATED
  BE-->>Op: PNG QR + PDF

  Op->>DV: Atspausdintas QR (popieriuje)
  Note over DV: Factory reset done
  DV->>DV: Setup wizard, 6× tap, QR scan
  DV->>AM: Provisioning bundle from QR
  AM->>DV: Send Android Device Policy DPC
  DV->>AM: Enroll with token
  AM->>AM: Sukurti enterprises/X/devices/Y
  AM-->>DV: enrollment complete, send policy

  AM->>BE: webhook (jei sukonfigūruotas) ARBA poll
  BE->>BE: sync device state
  BE->>DB: INSERT devices
  BE->>AL: INSERT audit DEVICE_ENROLLED
```

---

## 5. Sekos diagrama — LOCK komandos issuance

```mermaid
sequenceDiagram
  participant Op as Operator (web)
  participant BE as Backend
  participant Q as BullMQ (Redis)
  participant W as Worker
  participant AM as AMAPI
  participant DV as Įrenginys
  participant AL as Audit Log

  Op->>BE: POST /devices/:id/commands { type:LOCK, mfaOtp:... }
  BE->>BE: Verify MFA OTP
  BE->>DB: INSERT device_commands (status=pending)
  BE->>Q: enqueue 'device-command' job
  BE->>AL: INSERT audit DEVICE_COMMAND_LOCK
  BE-->>Op: 202 Accepted { commandId }

  Q->>W: dequeue job
  W->>AM: enterprises.devices.issueCommand (LOCK)
  AM-->>W: operation name
  W->>DB: UPDATE device_commands status=sent

  Note over AM,DV: AMAPI push to device
  AM->>DV: LOCK command (FCM push)
  DV-->>AM: ack
  AM-->>W: operation result (success)
  W->>DB: UPDATE device_commands status=success
  W->>AL: INSERT audit DEVICE_COMMAND_ACK

  alt AMAPI klaida arba timeout
    W->>W: retry with exponential backoff (5 attempts)
    W->>W: failure → DLQ
    W->>AL: INSERT audit DEVICE_COMMAND_FAILED
  end
```

---

## 6. Komponentų tarpusavio sąveika

### 6.1 Tinklo sąsajos

| Iš             | Į              | Protokolas | Portas | Tikslas                          |
|----------------|----------------|------------|--------|----------------------------------|
| Caddy          | Frontend       | HTTP       | 80     | SPA statika                      |
| Caddy          | Backend        | HTTP       | 3000   | API, healthz, readyz             |
| Backend        | PostgreSQL     | TCP        | 5432   | DB ryšys                         |
| Backend        | Redis          | TCP        | 6379   | Cache + BullMQ                   |
| Backup cron    | PostgreSQL     | TCP        | 5432   | pg_dump                          |
| Backend        | googleapis.com | HTTPS      | 443    | AMAPI API                        |
| Backend        | SMTP relay     | SMTP/STARTTLS | 587  | Pranešimai                       |
| Backup cron    | LKT NAS        | SSH        | 22     | Off-site rsync                   |

### 6.2 Autentifikacijos srautai

| Srautas                  | Mechanizmas                                          |
|--------------------------|------------------------------------------------------|
| Web → Backend            | JWT Bearer + CSRF double-submit cookie               |
| Backend → AMAPI          | OAuth 2.0 service account JWT (`googleapis` SDK)     |
| Backend → SMTP           | Username + slaptažodis (AES-256-GCM šifruotas DB)    |
| Backup cron → NAS        | SSH key (ed25519, viešas raktas NAS authorized_keys) |
| Web → Backend (WS)       | JWT cookie + origin validation                       |

### 6.3 Eilės (BullMQ)

| Eilė pavadinimas       | Pavyzdys job                          | Retry policy           |
|------------------------|---------------------------------------|------------------------|
| `device-commands`      | LOCK, REBOOT, WIPE į AMAPI            | 5× exponential, DLQ    |
| `audit-forward`        | SIEM forwarding (FOLLOWUP)            | unlimited, max 24 val. |
| `notifications`        | SMTP siuntimas (lockout, password reset)| 3× linear, fail silent |
| `backups-cron`         | pg_dump (cron container, ne BullMQ)   | 1× per dieną           |

---

## 7. Schema-per-tenant aiškinimas

ADR-001 (DECISIONS.md) detaliai aprašo schema-per-tenant strategiją.
Trumpa apžvalga:

### 7.1 Schemos struktūra

```
PostgreSQL DB "mdm"
├── public/
│   ├── platform_tenants
│   ├── platform_users (SUPER_ADMIN)
│   ├── platform_audit_log
│   └── migrations_table
├── tenant_lkt_pravieniskiu/
│   ├── users
│   ├── refresh_tokens
│   ├── password_history
│   ├── devices
│   ├── policies
│   ├── policy_versions
│   ├── app_catalog_entries
│   ├── enrollment_tokens
│   ├── device_commands
│   ├── device_app_installations
│   └── audit_log
├── tenant_lkt_kybartu/
│   └── ... (ta pati struktūra)
└── tenant_lkt_vilniaus/
    └── ...
```

### 7.2 Connection routing

Backend turi du DataSource:

- **Platform** — `search_path=public`, prisijungia `SUPER_ADMIN` endpoint'uose
- **Tenant** — `search_path=tenant_<slug>`, prisijungia
  `@TenantSlug` decorator pažymėtuose endpoint'uose. Slug imamas iš
  JWT claim `tenantSlug` ir cross-checkinamas su URL path.

### 7.3 Migracijų strategija

ADR-009: TypeORM CLI migracijos veikia `public` schemai. Tenant schemos
migracijos vykdomos per `TenantSchemaService.applyMigrationsForTenant(slug)`
runtime metu — naujam tenant'ui sukuriama schema ir taikomos visos
neapdorotos migracijos.

---

## 8. Multi-tenant izoliacijos saugiklių sąrašas

Tai **kritinė** sprendimo savybė. Jokie tenant A duomenys negali pasiekti
tenant B vartotojo.

| Sluoksnis         | Saugiklis                                                              |
|-------------------|------------------------------------------------------------------------|
| 1. JWT            | `tenantSlug` claim įdedamas į token po login; nemodifikuojamas         |
| 2. URL guard      | `TenantGuard` palygina URL path `:slug` su JWT `tenantSlug`            |
| 3. SUPER_ADMIN guard | SUPER_ADMIN endpoint'uose `@AllowSuperAdminTenantAccess(false)` default'as |
| 4. DataSource     | Per-request scoped DataSource su `search_path=tenant_<slug>`           |
| 5. DB role        | Aplikacijos `app_user` neturi `CREATE SCHEMA`, `DROP SCHEMA` teisių    |
| 6. Audit         | Visi tenant resource access bandymai audit'inami su `actor.tenantSlug` |
| 7. Integration testas | `tenant-isolation.e2e-spec.ts` privalo praeiti prieš release      |
| 8. Penetration test | Trečiosios šalies kasmetinis testas atitinka KSRA reikalavimą       |

Detali tenant izoliacijos schema:

```mermaid
flowchart LR
  R[HTTP Request] --> JG[JwtGuard]
  JG -->|extract claim| TS[req.user.tenantSlug]
  R -->|URL path| TU[req.params.slug]
  TS --> TG[TenantGuard]
  TU --> TG
  TG -->|jei != → 403| F[Forbidden]
  TG -->|jei ==| DS[DataSource per-tenant scope]
  DS --> Q[TypeORM query]
  Q -->|search_path=tenant_X| PG[(PostgreSQL)]
```

---

## 9. WORM audit log realizacija

Audit log yra **nemodifikuojamas** trijuose sluoksniuose (ADR-010):

```mermaid
flowchart TB
  subgraph "1. DB lygis"
    DB[PostgreSQL: REVOKE UPDATE, DELETE ON audit_log FROM app_user]
  end
  subgraph "2. Aplikacijos lygis"
    AS[AuditService: jokio update/delete metodo]
    EN[Entity readonly semantika]
  end
  subgraph "3. Auditas pats"
    SE[Bandymas UPDATE/DELETE → SECURITY_EVENT audit įrašas]
  end

  DB --> AS
  AS --> SE
```

`SUPER_ADMIN` DB rolė (`mdm_superadmin`) gali atlikti `DELETE` retencijos
cleanup'e, BET aplikacija to nedaro — `audit-cleanup.cron.ts` skriptas
naudoja atskirą DB user'į (`mdm_audit_cleaner`) su tikslesnėmis
teisėmis.

---

## 10. Tinklo saugumo sluoksniai

```mermaid
flowchart TB
  Internet[Internet] --> UFW[UFW firewall<br/>tik 80, 443, 22 iš admin LAN]
  UFW --> Caddy[Caddy<br/>TLS 1.2+, HSTS, CSP, rate-limit]
  Caddy --> Backend[Backend<br/>throttler, CSRF, validation]
  Backend --> Guards[Guards stack:<br/>JWT → Role → Tenant → CSRF]
  Guards --> Services[Business services<br/>+ AuditInterceptor]
  Services --> DB[PostgreSQL<br/>app_user su minimaliom teisėm]
```

---

## 11. Talpos planavimas

Pradinis dydis tipiniam LKT diegimui (5 tenantai, 500 įrenginių):

| Resursas         | Pradinis | 1 m. po (auginus 100 įrenginių/mėn) |
|------------------|----------|--------------------------------------|
| Postgres data    | ~2 GB    | ~15 GB                               |
| Audit log        | ~500 MB  | ~10 GB                               |
| Redis            | ~256 MB  | ~256 MB (LRU)                        |
| Backup volume    | ~3 GB    | ~50 GB (30 d. retencija)             |
| Docker images    | ~2 GB    | ~5 GB (su senesnių versijų)          |
| Logs (host)      | ~5 GB    | ~50 GB                               |

Plėtros strategija — vertical scaling (CPU/RAM padidinimas) iki ~5000
įrenginių; po to galima:

- Postgres read replicas
- Audit log partitioning per mėnesį
- Atskirti backend ir worker procesai

---

## 12. Versija ir keitimai

| Versija | Data       | Pakeitimai                                |
|---------|------------|-------------------------------------------|
| 1.0.0   | 2026-05-11 | Pradinė architektūros versija             |
