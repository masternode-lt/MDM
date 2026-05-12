# RBAC matrica — pilna leidimų lentelė

**Tikslinė auditorija:** NKSC auditorius, LKT CISO, naujas administratorius

**Sprendimo rolės:** `SUPER_ADMIN`, `TENANT_ADMIN`, `TENANT_OPERATOR`,
`TENANT_VIEWER`

## Žymėjimai

- ✓ — leidžiama
- ✗ — neleidžiama (403 FORBIDDEN)
- ✓* — leidžiama su papildoma sąlyga (žr. išnašas)
- — — netaikoma (resursas neegzistuoja šios rolės kontekste)

## 1. Platformos lygmens resursai (`public.platform_*`)

| Resursas / Veiksmas               | SUPER_ADMIN | TENANT_ADMIN | TENANT_OPERATOR | TENANT_VIEWER |
|------------------------------------|-------------|--------------|-----------------|---------------|
| **Tenants**                        |             |              |                 |               |
| read (sąrašas, metaduomenys)      | ✓           | ✗            | ✗               | ✗             |
| create (naujas tenant)            | ✓           | ✗            | ✗               | ✗             |
| update (pervadinti, aprašymas)    | ✓           | ✗            | ✗               | ✗             |
| suspend                           | ✓           | ✗            | ✗               | ✗             |
| archive (delete)                  | ✓*1         | ✗            | ✗               | ✗             |
| read statistics (agreguota)       | ✓           | ✗            | ✗               | ✗             |
| read tenant content (devices, policies, users) | ✗*2 | — | — | — |
| **Platform users (SUPER_ADMIN paskyros)** |        |             |                 |               |
| read                              | ✓           | ✗            | ✗               | ✗             |
| create                            | ✓*3         | ✗            | ✗               | ✗             |
| update                            | ✓           | ✗            | ✗               | ✗             |
| disable                           | ✓           | ✗            | ✗               | ✗             |
| MFA reset                         | ✓           | ✗            | ✗               | ✗             |
| **Platform audit log**            |             |              |                 |               |
| read                              | ✓           | ✗            | ✗               | ✗             |
| export                            | ✓           | ✗            | ✗               | ✗             |
| **Platform settings**             |             |              |                 |               |
| read (SMTP, retention, AMAPI mode)| ✓           | ✗            | ✗               | ✗             |
| update                            | ✓           | ✗            | ✗               | ✗             |
| **System health**                 |             |              |                 |               |
| read (`/platform/health`)         | ✓           | ✗            | ✗               | ✗             |

Išnašos:
- *1: Archyvavimas reikalauja tenant'as buvo suspenduotas ≥ 30 d., MFA OTP patvirtinimo ir slug įvedimo ranka
- *2: SUPER_ADMIN izoliuotas nuo tenant turinio (ADR-012); jokiu endpoint'u nemato įrenginių, politikų, audit duomenų konkretaus tenant'o
- *3: SUPER_ADMIN rolės priskyrimas naujam vartotojui — TIK per CLI (`make grant-superadmin`), ne per UI

## 2. Tenant lygmens resursai (`tenant_<slug>.*`)

| Resursas / Veiksmas               | SUPER_ADMIN | TENANT_ADMIN | TENANT_OPERATOR | TENANT_VIEWER |
|------------------------------------|-------------|--------------|-----------------|---------------|
| **Users (tenant lygmens)**         |             |              |                 |               |
| read (sąrašas, detalė)            | ✗*2         | ✓            | ✓               | ✓             |
| create (naujas tenant vartotojas) | ✗*2         | ✓            | ✗               | ✗             |
| update (vardas, rolė, MFA flag)   | ✗*2         | ✓*4          | ✗               | ✗             |
| disable / enable                  | ✗*2         | ✓            | ✗               | ✗             |
| MFA reset                         | ✗*2         | ✓*5          | ✗               | ✗             |
| password reset (admin-initiated)  | ✗*2         | ✓            | ✗               | ✗             |
| read sessions                     | ✗*2         | ✓            | ✓               | ✓             |
| terminate session                 | ✗*2         | ✓            | ✗*6             | ✗             |
| **Devices**                       |             |              |                 |               |
| read (sąrašas, detalė)            | ✗*2         | ✓            | ✓               | ✓             |
| update (asset tag, pastabos)      | ✗*2         | ✓            | ✓               | ✗             |
| assign policy                     | ✗*2         | ✓            | ✓               | ✗             |
| command LOCK                      | ✗*2         | ✓            | ✓               | ✗             |
| command REBOOT                    | ✗*2         | ✓            | ✓               | ✗             |
| command RESET_PASSWORD            | ✗*2         | ✓            | ✓               | ✗             |
| command WIPE (factory reset)      | ✗*2         | ✓*7          | ✓*7             | ✗             |
| command START_LOST_MODE           | ✗*2         | ✓            | ✓               | ✗             |
| command STOP_LOST_MODE            | ✗*2         | ✓            | ✓               | ✗             |
| command CLEAR_APP_DATA            | ✗*2         | ✓            | ✓               | ✗             |
| command RELINQUISH_OWNERSHIP      | ✗*2         | ✓            | ✗               | ✗             |
| read commands history             | ✗*2         | ✓            | ✓               | ✓             |
| read installed apps               | ✗*2         | ✓            | ✓               | ✓             |
| **Policies**                      |             |              |                 |               |
| read (sąrašas, detalė)            | ✗*2         | ✓            | ✓               | ✓             |
| create                            | ✗*2         | ✓            | ✓               | ✗             |
| update                            | ✗*2         | ✓            | ✓               | ✗             |
| delete                            | ✗*2         | ✓*8          | ✗               | ✗             |
| validate (AMAPI schema)           | ✗*2         | ✓            | ✓               | ✓             |
| read versions history             | ✗*2         | ✓            | ✓               | ✓             |
| **Apps (managed Play katalogas)** |             |              |                 |               |
| read                              | ✗*2         | ✓            | ✓               | ✓             |
| add from managed Play             | ✗*2         | ✓            | ✓               | ✗             |
| update install_type / version     | ✗*2         | ✓            | ✓               | ✗             |
| remove                            | ✗*2         | ✓            | ✗               | ✗             |
| **Enrollment tokens / onboarding**|             |              |                 |               |
| read aktyvių tokens sąrašą        | ✗*2         | ✓            | ✓               | ✓             |
| create vieną                      | ✗*2         | ✓            | ✓               | ✗             |
| create bulk CSV                   | ✗*2         | ✓            | ✓               | ✗             |
| revoke (delete)                   | ✗*2         | ✓            | ✓               | ✗             |
| download QR (PNG/PDF)             | ✗*2         | ✓            | ✓               | ✓             |
| **Tenant audit log**              |             |              |                 |               |
| read (sąrašas su filtrais)        | ✗*2         | ✓            | ✓               | ✓             |
| read detalę                       | ✗*2         | ✓            | ✓               | ✓             |
| export                            | ✗*2         | ✓            | ✗*9             | ✗             |

Išnašos:
- *4: Rolės keitimas TENANT_ADMIN gali daryti, BET rolę į `SUPER_ADMIN` — tik per CLI (žr. *3)
- *5: MFA reset reikalauja TENANT_ADMIN MFA OTP patvirtinimo ir priežasties (≥ 20 simb.)
- *6: TENANT_OPERATOR gali nutraukti TIK savo sesijas, ne kitų vartotojų
- *7: WIPE reikalauja: asset_tag įvesti ranka + priežasties pasirinkimo + MFA OTP patvirtinimo (double-confirm)
- *8: Politiką galima delete TIK jei ne priskirta jokiam įrenginiui ar enrollment token'ui
- *9: Audit eksportas tik TENANT_ADMIN (ne OPERATOR), nes apima jautrių saugumo įvykių istoriją

## 3. Save-service (savo paskyros valdymas)

| Veiksmas | SUPER_ADMIN | TENANT_ADMIN | TENANT_OPERATOR | TENANT_VIEWER |
|----------|-------------|--------------|-----------------|---------------|
| read mano profilį (`GET /auth/me`) | ✓ | ✓ | ✓ | ✓ |
| keisti mano slaptažodį             | ✓ | ✓ | ✓ | ✓ |
| MFA setup (pirmas kartas)         | ✓ | ✓ | ✓ | ✓ |
| MFA disable                       | ✗*10 | ✗*10 | ✓ | ✓ |
| generuoti naujus recovery codes   | ✓ | ✓ | ✓ | ✓ |
| keisti UI kalbą                   | ✓ | ✓ | ✓ | ✓ |
| read mano sesijas                 | ✓ | ✓ | ✓ | ✓ |
| terminate mano sesiją             | ✓ | ✓ | ✓ | ✓ |
| GDPR — export mano duomenis       | ✓ | ✓ | ✓ | ✓ |
| GDPR — delete mano paskyrą        | ✓*11 | ✓*11 | ✓ | ✓ |

Išnašos:
- *10: MFA privaloma admin rolėms — savaiminis disable neleidžiamas; reikia, kad kitas TENANT_ADMIN/SUPER_ADMIN atliktų MFA reset
- *11: Savo paskyros trinimas neleistinas, jei esi vienintelis SUPER_ADMIN platformoje arba vienintelis TENANT_ADMIN tenant'e (saugiklis nuo lockout'o)

## 4. Authentication / public endpoint'ai

| Endpoint | SUPER_ADMIN | TENANT_ADMIN | TENANT_OPERATOR | TENANT_VIEWER | NEPRISIJUNGĘS |
|----------|-------------|--------------|-----------------|---------------|---------------|
| POST `/auth/login` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST `/auth/mfa/verify` | ✓ | ✓ | ✓ | ✓ | ✓ (su mfa session) |
| POST `/auth/refresh` | ✓ | ✓ | ✓ | ✓ | ✓ (su refresh) |
| POST `/auth/logout` | ✓ | ✓ | ✓ | ✓ | ✗ |
| POST `/auth/forgot-password` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST `/auth/reset-password` | ✓ | ✓ | ✓ | ✓ | ✓ (su token) |
| GET `/healthz` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET `/readyz` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET `/api/docs` (Swagger) | ✓ | ✓ | ✓ | ✓ | ✗ |

## 5. CLI / sisteminiai veiksmai (ne per UI)

| Veiksmas | SUPER_ADMIN | TENANT_ADMIN | LKT TIS personalas | MASTERNODE L3 |
|----------|-------------|--------------|---------------------|----------------|
| `make backup` / `make restore` | ✓ (per shell) | ✗ | ✓ | ✓ |
| `make grant-superadmin` | ✗*12 | ✗ | ✓*13 | ✓*13 |
| `make audit-export` | ✓ | ✗ | ✓ | ✓ |
| `make rotate-encryption-key` | ✓ (per shell + MFA) | ✗ | ✓ | ✓ |
| DB direct access (psql) | ✗*14 | ✗ | ✓*15 | ✓*15 |

Išnašos:
- *12: Net SUPER_ADMIN per UI negali sukurti naujo SUPER_ADMIN — tikslas riboti privilege escalation pat išviršyje
- *13: Reikalauja LKT IT vadovo patvirtinimo ir audit įrašo `SECURITY_EVENT`
- *14: Aplikacijos vartotojas `app_user` neturi tiesioginio psql access; net SUPER_ADMIN per UI eina per aplikaciją
- *15: DB administratorius (LKT DBA arba MASTERNODE) prisijungia per atskirą paskyrą (`mdm_dba`), kuri NE `app_user`

## 6. Audit'o aprėptis

Visi šio matricos veiksmai automatiškai audit'inami `audit_log` lentelėje
(tenant arba platform schema). Audit įrašai apima:

- `actor_user_id`, `actor_email` (kas)
- `action` (ką)
- `resource_type`, `resource_id` (kur)
- `before_json`, `after_json` (jei taikoma)
- `ip`, `user_agent`, `success`, `meta`

Saugumo įvykiai (rolės keitimas, MFA reset, WIPE komandos) papildomai
pažymimi `category=SECURITY_EVENT`.

## 7. Saugiklių grandinė

Kiekvieno request'o pipeline:

```
HTTP Request
  → JwtAuthGuard (decode JWT, set req.user)
  → RolesGuard (compare @Roles decorator with req.user.role)
  → TenantGuard (compare URL :slug with req.user.tenantSlug — jei taikoma)
  → CsrfGuard (POST/PUT/DELETE — double-submit cookie)
  → ValidationPipe (DTO validation per class-validator)
  → Controller method
    → Service method (business logic)
    → AuditInterceptor (after method — INSERT audit_log)
  → HttpResponse
```

Jei bet kuris guard atmeta — 403 `FORBIDDEN`; bandymas pats fiksuojamas
audit'e (success=false, action=`AUTHZ_DENIED`).

## 8. Periodinė peržiūra

LKT TIS prieigų valdymo tvarka (`reference/14.Prieigu_valdymo_tvarka.docx`)
nustato periodinę vartotojų teisių peržiūrą **kas 6 mėn.**:

1. UI vartotojų sąrašas — visi rolę, paskutinį login, statusą
2. CISO/IT vadovas peržiūri ir patvirtina arba atšaukia teises
3. Po peržiūros — eksportas CSV (auditui)
4. Bet kokie pakeitimai — audit log `USER_ROLE_CHANGED` arba
   `USER_DISABLED`

## 9. Versijos

| Versija | Data       | Pakeitimai                       |
|---------|------------|-----------------------------------|
| 1.0.0   | 2026-05-11 | Pradinė RBAC matricos versija    |
