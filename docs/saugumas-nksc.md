# Saugumas ir KSRA / NIS2 atitiktis

**Tikslinė auditorija:** NKSC (Nacionalinis kibernetinio saugumo centras)
auditorius, LKT CISO, MASTERNODE saugumo inžinierius

**Susijusios LKT TIS politikos:** `reference/01.TIS_kibernetinio_saugumo_politika.docx` ir kitos (cituojama matricoje).

**Versija:** 1.0.0
**Data:** 2026-05-11

---

## 1. Įvadas

### 1.1 LKT statusas pagal NIS2

Lietuvos kalėjimų tarnyba (LKT) yra **NIS2 esminis subjektas** (essential
entity) pagal Europos Parlamento ir Tarybos Direktyvą (ES) 2022/2555
(NIS2), perkelta į Lietuvos teisę per **LR kibernetinio saugumo įstatymą**
ir poįstatyminius aktus, įskaitant **LRV nutarimą Nr. 716** "Dėl
Kibernetinio saugumo reikalavimų aprašo (KSRA) patvirtinimo".

LKT priskirtinas viešojo sektoriaus / valstybės administravimo
subjektams, kuriems taikoma esminio subjekto kategorija.

**LKT NĖRA** ypatingos svarbos informacinės infrastruktūros (YSI)
subjektas — todėl YSI lygio papildomi reikalavimai (pvz., dviejų asmenų
fizinio kontrolės principas, vidinė sertifikuota CA) **nėra privalomi**.

### 1.2 Šio dokumento paskirtis

Dokumentas pateikia **KSRA atitikties matricą** šiam MDM techniniam
sprendimui. Matrica:

- Identifikuoja konkrečius KSRA reikalavimus pagal sritis
- Susieja juos su techniniais sprendimo elementais
- Nurodo įrodymo artefaktus (audit logai, konfigūracijos failai,
  procedūros)
- Pažymi statusą: `IMPLEMENTED` / `REQUIRES_CONFIG` / `OUT_OF_SCOPE`

**Pastaba dėl KSRA punktų numerių.** Konkretūs KSRA punktų numeriai
pažymėti placeholder formatu `[KSRA p. X.X.X — tikslinti pagal galiojančią
redakciją]`. Tikslus tekstas bus suderintas su LKT CISO ir MASTERNODE
atitikties auditoriumi FOLLOWUP fazėje, pagal aktualią LRV nutarimo
redakciją diegimo metu (ADR-011).

### 1.3 OUT_OF_SCOPE definicija

`OUT_OF_SCOPE` reiškia: reikalavimą **negali** įgyvendinti **techninis
sprendimas vienas** — reikalingas **organizacinis** kontrolinis taškas
LKT viduje (fizinė apsauga, personalo apmokymas, rizikų vertinimo
procesai). Visi tokie reikalavimai turi **kompensacinį kontrolinį
tašką** LKT TIS dokumentuose (žr. 4 skyrių).

### 1.4 Atitikties statuso definicija

- **IMPLEMENTED** — Reikalavimas pilnai įgyvendintas šiame sprendime.
  Veikia automatiškai po standartinio diegimo. Įrodymo artefaktas
  egzistuoja.
- **REQUIRES_CONFIG** — Reikalavimas dengiamas, bet sąlyginis nuo
  kliento konfigūracijos (pvz., LUKS šifravimo įjungimas, GPG rakto
  konfigūravimas, SIEM forwarding'as). Diegimo metu privalo būti
  patikrintas.
- **OUT_OF_SCOPE** — Reikalavimas dengiamas LKT organizaciniame
  sluoksnyje (TIS dokumentai). Šis MDM sprendimas atitinka tik
  techninę pusę.

---

## 2. KSRA atitikties matrica

### 2.1 Valdymas ir politika

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Saugumo politikos dokumentavimas | Pilna `docs/` dokumentacija lietuvių kalba, suderinta su KSRA struktūra | `docs/saugumas-nksc.md`, `docs/architektura.md`, `docs/diegimas.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Atsakomybių paskirstymas (RACI) | RBAC su 4 rolėmis (SUPER_ADMIN, TENANT_ADMIN, TENANT_OPERATOR, TENANT_VIEWER) | `docs/irodymai/rbac-matrix.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Rizikų valdymo procesas | Rizikų registro šablonas su 10 prefilled rizikų | `docs/rizikos-registras-sablonas.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Architektūrinių sprendimų dokumentavimas | ADR formatas, 21 sprendimas | `DECISIONS.md` (ADR-001 iki ADR-021) | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Saugumo politikos peržiūra ne rečiau kaip kasmet | LKT TIS Kibernetinio saugumo politikos peržiūros tvarka | LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` | OUT_OF_SCOPE (organizacinis) |

### 2.2 Priėjimo valdymas

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Unikalūs vartotojo identifikatoriai | `users` lentelė su unique email + UUID; jokių grupių paskyrų | DB schema; integration testas | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Stiprus daugiaveiksnis autentifikavimas (MFA) administratoriams | TOTP (RFC 6238) privaloma `SUPER_ADMIN` ir `TENANT_ADMIN` rolėms | `auth.service.ts`; UI MFA setup ekranas; audit `MFA_ENABLED` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Slaptažodžių politika (min 14 simb., kompleksiškumas, history, rotacija 90 d.) | `class-validator` su custom regex; bcrypt cost 12; history 5; rotation enforced | `password.policy.ts`; e2e testas | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Brute-force apsauga | Account lockout: 5 nesėkmingi bandymai → 15 min užrakinimas | `auth.service.ts`; audit `ACCOUNT_LOCKED` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Sesijos valdymas (idle timeout, secure cookies) | 15 min idle; `httpOnly`, `secure`, `sameSite=strict`; refresh token revoke endpoint | `jwt.strategy.ts`; cookie nustatymai | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Privilegijuotų paskyrų atskyrimas | SUPER_ADMIN izoliuotas nuo tenant turinio (ADR-012); negali matyti įrenginių, politikų ar audit duomenų konkretaus tenant'o lygyje | `tenant.guard.ts`; e2e `tenant-isolation.e2e-spec.ts` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Privilege escalation auditas | Rolės pakeitimas → `SECURITY_EVENT` audit įrašas su `before_json` / `after_json` | `users.service.ts`; audit pavyzdys | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Rate limiting login ir API endpoint'ams | `@nestjs/throttler` 5/min login, 100/min API | `app.module.ts` throttler config | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Slaptažodžių istorijos saugojimas | Paskutinių 5 slaptažodžių hash'ai šifruojami AES-256-GCM | `password.policy.ts` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Periodinė vartotojų teisių peržiūra (kas 6 mėn.) | UI vartotojų sąrašas su filtrais; eksportas auditui; **procesinis** vykdymas LKT TIS | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` | REQUIRES_CONFIG (techn. + organizacinis) |
| [KSRA p. X.X.X — tikslinti] | Vartotojo paskyros deaktyvavimas išėjus iš tarnybos | UI "Išjungti" su iškarttinė refresh tokens revoke | `users.service.ts`; audit `USER_DISABLED` | IMPLEMENTED |

### 2.3 Kriptografija

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Duomenų perdavimo šifravimas (TLS 1.2+) | Caddy 2 su TLS 1.2 ir 1.3, strong ciphers tik (AES-GCM, ChaCha20-Poly1305) | `caddy/Caddyfile`; `testssl.sh` ataskaita | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | HSTS, CSP, X-Frame-Options ir kt. saugumo antraštės | Pilnas saugumo antraščių rinkinys per Caddy | `caddy/Caddyfile` `(common_headers)` snippet | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Duomenų šifravimas ramybės būsenoje (jautrūs laukai) | AES-256-GCM `users.totp_secret`, `amapi_service_accounts.service_account_json`, `refresh_tokens.token_hash`, `smtp_credentials.password` (ADR-003) | `encryption.service.ts`; unit testai | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Pilnas disko šifravimas (LUKS) | Diegimo dokumentacijoje LUKS žingsniai (privaloma) | `docs/diegimas.md` 2.2 skiltis | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Raktų valdymas ir rotacijos procedūra | `ENCRYPTION_KEY`, JWT secrets, GPG backup raktas — rotacijos procedūra | `docs/raktu-rotacija.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Sertifikatų valdymas (auto-renewal, monitoring) | Caddy ACME auto-renewal (60 d. iš 90 d.); sertifikato expiration warning ACME_EMAIL'u | `caddy/Caddyfile` production profilis | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Kriptografinių algoritmų stiprumo atitiktis LKT politikai | AES-256-GCM, SHA-256, ECDHE-RSA-AES256, TLS_AES_256_GCM_SHA384 — visi atitinka NIST SP 800-57 ir LKT TIS Kriptografijos tvarką | LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Atsarginių kopijų šifravimas | GPG asimetrinis šifravimas (RSA 4096) backup'ams | `scripts/backup.sh`; `docs/diegimas.md` 6 skiltis | REQUIRES_CONFIG |

### 2.4 Tinklo saugumas

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Tinklo segmentavimas (DMZ vs LAN) | Docker bridge tinklas `backend-net`; tik Caddy expose'inamas; PostgreSQL / Redis pasiekiami tik viduje | `docker-compose.yml`; `docs/diegimas.md` 9 skiltis | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Firewall konfigūracija (default deny) | UFW konfigūracija dokumentacijoje (allow 80, 443; SSH tik iš admin LAN) | `docs/diegimas.md` 2.3 skiltis | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Outbound traffic filtravimas | Tik leidžiamos outbound destinacijos (googleapis.com, ACME, SMTP, NTP) | `docs/diegimas.md` 9.2 skiltis | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Rate limiting tinkle | Caddy default + backend `@nestjs/throttler` | `caddy/Caddyfile`; `app.module.ts` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | CSRF apsauga | Double-submit cookie pattern POST/PUT/DELETE endpoint'ams (ADR-019) | `csrf.guard.ts` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Tinklo IDS / IPS | LKT korporatyvinis IDS (Microsoft Sentinel, Suricata ar pan.) | LKT TIS Stebėsenos tvarka `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` | OUT_OF_SCOPE (organizacinis) |

### 2.5 Auditas ir stebėsena

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Saugumo įvykių registravimas | `audit_log` lentelė kiekvienoje tenant schemoje; struktūrizuoti JSON į stdout | DB schema; `audit.service.ts`; `docs/irodymai/audit-log-sample.json` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | WORM principas (audit įrašai nemodifikuojami) | PostgreSQL `REVOKE UPDATE, DELETE ON audit_log FROM app_user` + aplikacijos sluoksnio guard'as (ADR-010) | `0002-audit-log-worm.ts` migracija | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Audit retention ≥ 18 mėn. | `AUDIT_RETENTION_DAYS=550` default | `.env.example`; `audit-cleanup.cron.ts` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Integracija su SIEM (Sentinel, SecureVisio, Graylog) | Struktūrizuoti pino JSON logai į stdout; `fluent-bit` arba `vector` agent'ams | `docs/diegimas.md` 10.2 skiltis | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Saugumo įvykių kategorija (failed login, MFA disable, role change) | `SECURITY_EVENT` kategorija; atskira filtravimo galimybė UI | `audit.service.ts`; UI filtras | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Eksportas su chain-of-custody | CSV/JSON eksportas su SHA-256 manifest | `audit-export.service.ts`; `docs/irodymai/audit-log-sample.json` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Patikimas laiko šaltinis | NTP/Chrony sinchronizacija su LKT NTP serveriu; UTC laiko žymos audit įrašuose | `docs/diegimas.md` 9.3 skiltis | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Žurnalų peržiūros tvarka (kas dieną / savaitę) | LKT TIS Žurnalinių įrašų valdymo tvarka | LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` | OUT_OF_SCOPE (organizacinis) |

### 2.6 Pažeidžiamumų valdymas

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Saugumo atnaujinimų politika (7 d. kritinėms) | Atnaujinimo procedūra dokumentuota; Renovate konfigūracija | `docs/atnaujinimu-procedura.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Priklausomybių saugumo skanavimas | `npm audit` CI step (no HIGH/CRITICAL) + Renovate weekly | `package.json`; `renovate.json` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Konteinerio image skanavimas | Trivy CI step ant `mdm-backend:latest` ir `mdm-frontend:latest` | `docs/security-scan-report.md` | REQUIRES_CONFIG (CI pipeline) |
| [KSRA p. X.X.X — tikslinti] | Statinė kodų analizė (SAST) | Semgrep / ESLint security plugins | `docs/security-scan-report.md` | REQUIRES_CONFIG (CI pipeline) |
| [KSRA p. X.X.X — tikslinti] | Secrets skanavimas | Gitleaks pre-commit ir CI | `docs/security-scan-report.md` | REQUIRES_CONFIG (CI pipeline) |
| [KSRA p. X.X.X — tikslinti] | Penetration testing (kasmet) | Trečiosios šalies pen-test (CREST / OSCP sertifikuoti specialistai) | LKT viešųjų pirkimų sutartis | OUT_OF_SCOPE (organizacinis) |

### 2.7 Veiklos tęstinumas (BCP / DR)

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Atsarginių kopijų darymas (kasdien) | `pg_dump` cron container'yje kasdien 02:00 | `scripts/backup.sh`; `docker-compose.yml` backup serv. | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Atsarginių kopijų šifravimas (GPG) | Asimetrinis GPG su RSA 4096 raktu | `scripts/backup.sh`; `docs/diegimas.md` 6 skiltis | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Atsarginių kopijų retencija ≥ 30 d. | `BACKUP_RETENTION_DAYS=30` default | `.env.example` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Off-site atsarginė kopija | Rsync į LKT NAS arba šifruotas S3-compatible storage; rekomenduojama dokumentacijoje | `docs/dr-planas.md` | REQUIRES_CONFIG |
| [KSRA p. X.X.X — tikslinti] | Atstatymo procedūra (RTO ≤ 4 val., RPO ≤ 24 val.) | `scripts/restore.sh` + DR planas | `docs/dr-planas.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Atsarginių kopijų testavimas (kas mėnesį) | Procedūra dokumentuota; rezultatas saugomas | `docs/dr-planas.md` 4 skiltis | REQUIRES_CONFIG (mėn. periodiniai) |
| [KSRA p. X.X.X — tikslinti] | Veiklos tęstinumo planas (BCP) | LKT TIS Veiklos tęstinumo valdymo tvarka | LKT TIS `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` | OUT_OF_SCOPE (organizacinis) |

### 2.8 Incidentų valdymas

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Incidentų klasifikavimas ir registravimas | Procedūra su P1-P5 klasifikacija | `docs/incidentu-procedura.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | NKSC pranešimas: 24 val. early warning, 72 val. notification, 1 mėn. galutinis | Procedūra su konkrečiais žingsniais ir kontaktais | `docs/incidentu-procedura.md` 4 skiltis | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Forensinė informacija | Audit eksportas su SHA-256 manifest; container logs; system logs | `docs/incidentu-procedura.md` 5 skiltis | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Vidinė komunikacija incidento metu | LKT TIS Incidentų valdymo planas | LKT TIS `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` | OUT_OF_SCOPE (organizacinis) |
| [KSRA p. X.X.X — tikslinti] | Lessons learned po-incidento | Procedūra dokumentuota | `docs/incidentu-procedura.md` 7 skiltis | IMPLEMENTED |

### 2.9 MDM specifika (galinių taškų apsauga)

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Mobiliųjų įrenginių valdymas (MDM) | Pati šio sprendimo paskirtis — pilnas Android Fully Managed Device per AMAPI | Funkcionalumas | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Įrenginio konfigūracijos lygmuo (kiosk, app whitelist) | AMAPI Policy su `kioskMode`, `applications.installType=FORCE_INSTALLED` | `docs/irodymai/policy-sample-kiosk.json` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | OS atnaujinimų politika | `systemUpdate` `AUTOMATIC`/`WINDOWED`/`POSTPONE` | Policy builder UI | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Security patch level monitoring | Įrenginio detalė rodo `securityPatchLevel`; compliance taisyklė pažeidžia ≥ 90 d. senesnis | UI; AMAPI device state | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Remote wipe galimybė | `DEVICE_COMMAND_WIPE` su double-confirm UI | `device.service.ts`; UI | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Lost mode | `START_LOST_MODE` / `STOP_LOST_MODE` AMAPI komandos | UI veiksmai | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Programų whitelist tik iš managed Play | Tenant'o programų katalogas iš managed Google Play; AVAILABLE/FORCE_INSTALLED/BLOCKED | UI programų katalogas | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Non-compliant įrenginių detekcija ir veiksmai | AMAPI `nonComplianceActions` (BLOCK po 7 d., WIPE po 30 d.) | Policy builder | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Kompromituoti įrenginiai (root, jailbreak) detekcija | AMAPI `deviceState.commonCriteriaModeInfo` + integrity checks | UI compliance reasons | IMPLEMENTED |

### 2.10 Tiekimo grandinė

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | SBOM (Software Bill of Materials) | CycloneDX 1.5 generavimas per `make sbom` | `docs/sbom.json` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Trečiųjų šalių rizikų vertinimas | Google AMAPI vendor risk; alternatyva Headwind MDM dokumentuota | `DECISIONS.md` ADR-002; `docs/rizikos-registras-sablonas.md` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Tiekėjų valdymo politika | LKT TIS Tiekimo grandinės tvarka | LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` | OUT_OF_SCOPE (organizacinis) |
| [KSRA p. X.X.X — tikslinti] | Atviro kodo komponentų licencijų valdymas | SBOM apima licencijų informaciją | `docs/sbom.json` | IMPLEMENTED |

### 2.11 Asmens duomenys (GDPR / ADTAĮ)

| KSRA sritis | Reikalavimo esmė | Sprendimo elementas | Įrodymas / artefaktas | Statusas |
|-------------|------------------|----------------------|------------------------|----------|
| [KSRA p. X.X.X — tikslinti] | Duomenų minimalizavimas | Įrenginio duomenys: tik OS, model, IMEI/serial, compliance; ne galutinio vartotojo asmeniniai duomenys | `docs/architektura.md` duomenų modelis | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Subjekto teisės (GDPR Art. 15-22) | Vartotojo duomenų eksportas (Art. 20) ir trinimo (Art. 17) endpoint | `users.controller.ts`; `/me/export`, `/me/delete` | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Saugojimo terminai | Audit 18 mėn.; vartotojo duomenys kol aktyvūs + 12 mėn. po deaktyvavimo, vėliau anonimizacija | `users.service.ts` `disable` flow | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | Asmens duomenų pažeidimo pranešimas ADTAĮ (72 val.) | Procedūra dokumentuota incidentų procedūroje | `docs/incidentu-procedura.md` 6 skiltis | IMPLEMENTED |
| [KSRA p. X.X.X — tikslinti] | DPIA (Duomenų apsaugos poveikio vertinimas) | LKT vidinis procesas (ne MDM sprendimo) | LKT DPO procedūra | OUT_OF_SCOPE (organizacinis) |

---

## 3. Statusų suvestinė

| Statusas         | Eilučių sk. | Procentas |
|------------------|-------------|-----------|
| IMPLEMENTED      | ~45         | ~70%      |
| REQUIRES_CONFIG  | ~10         | ~16%      |
| OUT_OF_SCOPE     | ~9          | ~14%      |

`REQUIRES_CONFIG` reikalauja kliento diegimo metu sukonfigūruoti
konkretų elementą (LUKS, GPG, SIEM, off-site backup, CI pipeline'us).

`OUT_OF_SCOPE` dengiamas LKT TIS dokumentais (žr. 4 skyrių).

---

## 4. Out-of-scope ir kompensaciniai kontroliai

Šios sritys negali būti pilnai padengtos techniniu MDM sprendimu —
LKT yra atsakinga už organizacinį sluoksnį per savo TIS politikos
dokumentus.

| Sritis | LKT TIS dokumentas | Kontrolės pobūdis |
|--------|--------------------|-------------------|
| Fizinė LKT serverio apsauga (patalpos, prieiga, kamerų stebėjimas) | `reference/12.Fizines_apsaugos_tvarka.docx` + `reference/12.1-4_priedai.xlsx` | Fizinė patalpa serveriui pasiekiama tik įgaliotam personalui; vaizdo stebėjimas; access log |
| Kibernetinio saugumo politika | `reference/01.TIS_kibernetinio_saugumo_politika.docx` | Aukšto lygmens politika, atsakomybės, tikslai |
| Rizikų valdymas | `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx` | Rizikų vertinimo metodika, periodinis vertinimas |
| Incidentų valdymo planas (organizacinis) | `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` + `reference/03.3_priedas.docx` | Vidinė komunikacija, role'ai, eskalavimo grandinė |
| Žurnalinių įrašų valdymas | `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` + `reference/04.2_priedas.xlsx` | Periodinė žurnalų peržiūra, eksportas, archyvavimas |
| Veiklos tęstinumo valdymas | `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` | BCP, krizių komunikacija, alternatyvinės darbo vietos |
| Atsarginių kopijų valdymas | `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` + `reference/06.1-3_priedai.xlsx` | Backup'ų strategija (organizacinis); techninis MDM dengia tik DB backup |
| Tiekimo grandinės saugumas | `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` + `reference/07.1-2_priedai.xlsx` | Tiekėjų vertinimas, sutarčių saugumo reikalavimai |
| Tinklų ir IS įsigijimo tvarka | `reference/08.Tinklu_ir_IS_isigijimo.docx` | Naujų sistemų priėmimas, saugumo testavimas prieš production |
| Kibernetinio saugumo valdymo stebėsena | `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` + `reference/09.1_priedas.xlsx` | KPI, valdymo ataskaitos |
| Kibernetinė higiena (personalo apmokymas) | `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx` | Periodinis apmokymas, phishing testai |
| Kriptografijos naudojimo tvarka | `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` + `reference/11.1-3_priedai.xlsx` | Algoritmų pasirinkimas, raktų gyvavimo ciklas (organizacinis) |
| Turto valdymas | `reference/13.Turto_valdymo_tvarka.docx` + `reference/13.4-8_priedai.xlsx` | Įrenginių inventoriaus tvarka (LKT mato MDM kaip techninį įgyvendinimą) |
| Prieigų valdymas | `reference/14.Prieigu_valdymo_tvarka.docx` | Onboarding/offboarding, periodinė peržiūra, dviejų asmenų kontrolinis taškas |

---

## 5. DR ir backup procedūros (santrauka)

Pilnas DR planas — [dr-planas.md](./dr-planas.md).

**RTO:** ≤ 4 valandos
**RPO:** ≤ 24 valandos

**Backup ciklas:**

- Kasdien 02:00 Europe/Vilnius — `pg_dump` su GPG šifravimu
- Saugomas `/backups` volume'e (LUKS šifruotame diske)
- Off-site rsync į LKT NAS (sąranka per diegimą)
- Retencija: 30 d. lokaliai, ilgesnis offsite saugojimas pagal LKT TIS
- Testavimas: kas mėnesį dry-run restore į staging stendą

**Restore žingsniai:**

```bash
make restore F=backup-20260511-020000.sql.gpg
```

Detalė — [dr-planas.md](./dr-planas.md) 3 skiltis.

---

## 6. Incident response žingsniai (santrauka)

Pilnas planas — [incidentu-procedura.md](./incidentu-procedura.md).

**NKSC pranešimo terminai (NIS2 art. 23 perkėlimas):**

| Terminas    | Pranešimo tipas          | Turinys                                            |
|-------------|---------------------------|----------------------------------------------------|
| 24 valandos | Early warning             | Trumpas faktas + ar piktybiškas + tarpvalstybinis  |
| 72 valandos | Incident notification     | Detali analizė, paveikti sistemos, žalos vertinimas|
| 1 mėnuo     | Final report              | Pilna analizė, priežastys, sprendimai, lessons     |

Pranešimo kanalas: https://www.nksc.lt (incidentų forma).

Forensinis paketas — žr. [incidentu-procedura.md](./incidentu-procedura.md) 5 skiltis.

---

## 7. Atitikties testavimas

### 7.1 Automatizuoti testai

- `tenant-isolation.e2e-spec.ts` — tenant izoliacijos integration testas
- `auth-mfa.e2e-spec.ts` — MFA flow
- `audit-worm.e2e-spec.ts` — UPDATE/DELETE atmetimo testas ant `audit_log`
- `password-policy.e2e-spec.ts` — slaptažodžio politikos testas
- `rate-limit.e2e-spec.ts` — throttler testas

### 7.2 Rankinis patikrinimas (po-diegimo checklist)

- [ ] `testssl.sh` TLS skenavimas — A+ ar A pažymys
- [ ] `nmap` portų skenavimas — atviri tik 80, 443
- [ ] Naršyklės developer tools — Headers su HSTS, CSP
- [ ] `make backup && make restore` su test DB — sėkmingas
- [ ] Audit eksportas + SHA-256 verifikacija
- [ ] Pirmas SUPER_ADMIN MFA suaktyvinta

### 7.3 Periodiniai (LKT atsakomybė)

- Kas mėnesį: backup restore dry-run
- Kas 3 mėn.: priklausomybių atnaujinimo peržiūra
- Kas 6 mėn.: vartotojų prieigų peržiūra
- Kasmet: penetration test (trečios šalies)
- Kasmet: KSRA atitikties auditas (NKSC arba sertifikuotas auditorius)

---

## 8. Atsakomybės

| Vaidmuo                  | Atsakomybė                                              |
|--------------------------|----------------------------------------------------------|
| LKT CISO                 | KSRA atitikties politika, audito koordinavimas          |
| LKT IT vadovas           | Operacinis sprendimo savininkas, REQUIRES_CONFIG vykdymas|
| LKT DPO                  | GDPR / ADTAĮ atitiktis, DPIA                            |
| MASTERNODE diegimo lyderis | Techninis diegimas, IMPLEMENTED kontrolinių taškų garantija |
| MASTERNODE saugumo inžinierius | Saugumo skenavimas, incident response palaikymas L3  |
| NKSC                     | Incidentų priežiūra, pranešimų priėmimas                |

---

## 9. Versijos ir peržiūros

| Versija | Data       | Autorius    | Pakeitimai                          |
|---------|------------|-------------|-------------------------------------|
| 1.0.0   | 2026-05-11 | MASTERNODE  | Pradinė versija prieš production    |
| _planuojama_ | po diegimo | LKT CISO    | KSRA punktų numerių patikslinimas   |
| _planuojama_ | kasmet     | LKT CISO    | Periodinė atitikties peržiūra       |

Sekantis peržiūros terminas: **2027-05-11** (kasmetinis ciklas) arba
**ankščiau** jei keičiasi KSRA, sprendimo architektūra arba įvyksta
saugumo incidentas su lessons learned.
