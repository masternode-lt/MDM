# Saugumas ir KSRA / NIS2 atitiktis

**Tikslinė auditorija:** NKSC (Nacionalinis kibernetinio saugumo centras)
auditorius, LKT CISO, MASTERNODE saugumo inžinierius, MDM sprendimo
diegimo komanda

**Susijusios LKT TIS politikos:** visi 14 numeruotų LKT TIS dokumentų
kataloge `reference/` (citatos kiekvienoje matricos eilutėje).

**Versija:** 2.0.0
**Data:** 2026-05-12

---

## 1. Įvadas

### 1.1 LKT statusas pagal NIS2

Lietuvos kalėjimų tarnyba (toliau — LKT) yra **NIS2 esminis subjektas**
(essential entity) pagal Europos Parlamento ir Tarybos Direktyvą
(ES) 2022/2555 (NIS2), perkelta į Lietuvos teisę per **LR kibernetinio
saugumo įstatymą** ir poįstatyminius aktus, įskaitant **LRV nutarimą
Nr. 716** "Dėl Kibernetinio saugumo reikalavimų aprašo (KSRA)
patvirtinimo".

LKT priskirtinas viešojo sektoriaus / valstybės administravimo
subjektams, kuriems taikoma esminio subjekto kategorija.

**LKT NĖRA** ypatingos svarbos informacinės infrastruktūros (YSI)
subjektas — todėl YSI lygio papildomi reikalavimai (pvz., dviejų asmenų
fizinio kontrolinė matavimo principas, vidinė sertifikuota CA) **nėra
privalomi**, tačiau dalis jų savanoriškai įgyvendinta dėl LKT veiklos
ypatumų (laisvės atėmimo vietos — padidinta jautrumas mobiliųjų
įrenginių valdymui).

### 1.2 Šio dokumento paskirtis

Dokumentas pateikia **KSRA atitikties matricą** šiam MDM techniniam
sprendimui. Matrica:

- Identifikuoja konkrečius KSRA reikalavimus pagal sritis
- Susieja juos su techniniais sprendimo elementais
- Nurodo įrodymo artefaktus (audit logai, konfigūracijos failai,
  procedūros, automatizuoti testai)
- Pateikia testavimo metodą kiekvienam reikalavimui (e2e testas,
  audit įrašas, konfigūracijos peržiūra, manualinis veiksmas)
- Pažymi statusą: `IMPLEMENTED` / `IMPLEMENTED_PARTIAL` /
  `OUT_OF_SCOPE` / `REQUIRES_CONFIG` / `LKT_PROVIDED`
- Pastabose susieja su konkrečiu LKT TIS organizaciniu dokumentu

**Pastaba dėl KSRA punktų numerių.** Konkretūs KSRA punktų numeriai
pažymėti placeholder formatu `[KSRA p. X.X.X — tikslinti pagal LRV
nutarimą Nr. 716]`. Šios sesijos metu KSRA dokumento aktuali redakcija
ne pateikta, todėl tikslūs numeriai bus suderinti su LKT CISO ir
MASTERNODE atitikties auditoriumi prieš production diegimą (ADR-011,
ADR-022). Reikalavimai, kuriuos KSRA neapibrėžia tiesiogiai, bet
išvedami iš NIS2 direktyvos arba ISO 27002 standarto, pažymėti
`[Išvestinis iš NIS2 Art. X / ISO 27002 §Y.Z]`.

### 1.3 Statusų reikšmių apibrėžimai

| Statusas              | Reikšmė                                                                                                  |
|-----------------------|----------------------------------------------------------------------------------------------------------|
| `IMPLEMENTED`         | Reikalavimas pilnai įgyvendintas šiame MDM sprendime. Veikia automatiškai po standartinio diegimo.       |
| `IMPLEMENTED_PARTIAL` | Reikalavimas įgyvendintas dalinai — techninis sluoksnis padengtas, bet reikalingas organizacinis priedas. |
| `REQUIRES_CONFIG`     | Reikalavimas dengiamas, bet sąlyginis nuo kliento konfigūracijos diegimo metu (TLS sertifikatas, LUKS, GPG raktas, SIEM credentials). |
| `OUT_OF_SCOPE`        | Reikalavimą įgyvendina LKT organizaciniame sluoksnyje (TIS dokumentai). MDM sprendimas šios srities nedengia techniškai. |
| `LKT_PROVIDED`        | Reikalavimas reikalauja LKT papildomo įvedimo (NKSC kontaktinis asmuo, fizinė serverio vieta, organizacinė atsakomybė). |

### 1.4 OUT_OF_SCOPE detalė

`OUT_OF_SCOPE` reiškia: reikalavimą **negali** įgyvendinti **techninis
sprendimas vienas** — reikalingas **organizacinis** kontrolinis taškas
LKT viduje (fizinė apsauga, personalo apmokymas, rizikų vertinimo
procesai). Visi tokie reikalavimai turi **kompensacinį kontrolinį
tašką** LKT TIS dokumentuose (žr. 4 skyrių).

### 1.5 Testavimo metodų legenda

| Metodas                 | Reikšmė                                                                                   |
|-------------------------|-------------------------------------------------------------------------------------------|
| `e2e`                   | Automatinis end-to-end testas paleidžiamas `make test` arba CI pipeline'e                |
| `unit`                  | Unit testas (Jest)                                                                        |
| `audit`                 | Audit įrašas DB ir SIEM forwarding'as patvirtina veiksmą                                  |
| `config-review`         | Konfigūracijos failo peržiūra diegimo metu (`Caddyfile`, `docker-compose.yml`, `.env`)    |
| `manual`                | Manualinis veiksmas / patikrinimas (TLS skenavimas, `nmap`, screenshot)                   |
| `runbook`               | Vykdomas pagal `RUNBOOK.md` procedūrą                                                     |
| `external-audit`        | Trečios šalies auditorius (pen-test, KSRA atitikties audit'as)                            |
| `lkt-procedure`         | LKT TIS procedūra (organizacinis vykdymas, MDM nedengia)                                  |

---

## 2. KSRA atitikties matrica

### 2.1 Valdymas ir politika

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo politikos dokumentavimas (aukšto lygmens politika, peržiūros ciklai, atsakomybės) | Pilna `docs/` dokumentacija lietuvių kalba, suderinta su KSRA struktūra; 15 pagrindinių dokumentų | `docs/saugumas-nksc.md`, `docs/architektura.md`, `docs/diegimas.md`, `docs/incidentu-procedura.md` | `config-review` + `lkt-procedure` | IMPLEMENTED_PARTIAL | Techninis sluoksnis dengiamas šia dokumentacija; aukšto lygmens politika — LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsakomybių paskirstymas (RACI matrica) tarp valdymo, technikos ir auditorių | RBAC su 4 rolėmis: SUPER_ADMIN, TENANT_ADMIN, TENANT_OPERATOR, TENANT_VIEWER; atsakomybių lentelė | `docs/irodymai/rbac-matrix.md`; `users` lentelė; `tenant.guard.ts` | `e2e` + `config-review` | IMPLEMENTED | RACI sutampa su LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` 4 skyriumi |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Rizikų valdymo procesas (metodologija, periodinis vertinimas) | Rizikų registro šablonas su 10 prefilled rizikų; periodinis peržiūros ciklas | `docs/rizikos-registras-sablonas.md`; ADR-011 | `manual` + `lkt-procedure` | IMPLEMENTED_PARTIAL | Šablonas pateiktas; metodologija — LKT TIS `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx` |
| [Išvestinis iš NIS2 Art. 21 / ISO 27002 §5.1] | Architektūrinių sprendimų dokumentavimas (ADR formatas) | ADR formatas, 23 priimti sprendimai (1 fazė) + Fazės 2 sprendimai | `DECISIONS.md` (ADR-001 iki ADR-023, planuojami ADR-024–ADR-030) | `config-review` | IMPLEMENTED | ADR'ai apima architektūrinius pasirinkimus (AMAPI, multi-tenant, šifravimas); LKT TIS `reference/08.Tinklu_ir_IS_isigijimo.docx` apima sistemų priėmimo procesą |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo politikos peržiūra ne rečiau kaip kasmet | LKT TIS Kibernetinio saugumo politikos peržiūros tvarka; data prieinama dokumento metaduomenyse | LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė — kasmetinė peržiūra |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Valdymo komandos įsipareigojimas (top-down) | LKT generalinio direktoriaus įsakymas dėl saugumo politikos priėmimo | LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` įvadas | `lkt-procedure` | LKT_PROVIDED | LKT vadovybės dokumentas, MDM nedengia |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsakingo už kibernetinį saugumą asmens paskyrimas (CISO funkcija) | LKT CISO arba ekvivalentinė funkcija; kontaktinis duomenys NKSC pranešimui | `docs/incidentu-procedura.md` 4 skiltis (kontaktinis sąrašas); LKT vidinis įsakymas | `lkt-procedure` | LKT_PROVIDED | LKT atsakomybė — CISO paskyrimas |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo metrikai (KPI) ir periodinės ataskaitos vadovybei | LKT TIS Stebėsenos ir vertinimo tvarka — KPI sąrašas, ataskaitų periodiškumas | LKT TIS `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` + `reference/09.1_priedas.xlsx` | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė; MDM teikia techninius duomenis (audit eksportas, healthcheck'ai) ataskaitoms |

### 2.2 Priėjimo valdymas

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Unikalūs vartotojo identifikatoriai; jokių dalinamų paskyrų | `users` lentelė su unique email constraint + UUID PK; SUPER_ADMIN'ai turi atskirti identitetus | DB schema; `users.entity.ts`; `users-unique-email.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 3.1 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Stiprus daugiaveiksnis autentifikavimas (MFA) administratoriams | TOTP (RFC 6238) privaloma SUPER_ADMIN ir TENANT_ADMIN rolėms; QR setup ekranas; 8 recovery kodai | `auth.service.ts`; UI MFA setup; audit `MFA_ENABLED`; `auth-mfa.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 4 skiltis; SSO atveju MFA gali būti perduota Entra ID (`amr=mfa`) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Slaptažodžių politika (min 14 simb., kompleksiškumas, history 5, rotacija 90 d.) | `class-validator` su custom regex; bcrypt cost 12; history 5 (AES-GCM šifruota); rotation enforced | `password.policy.ts`; `password-policy.e2e-spec.ts` | `e2e` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 4.2 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Brute-force apsauga (account lockout) | 5 nesėkmingi bandymai → 15 min užrakinimas; CAPTCHA po 3 bandymų | `auth.service.ts`; audit `ACCOUNT_LOCKED`; `account-lockout.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 4.3 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Sesijos valdymas (idle timeout 15 min, secure cookies) | 15 min idle timeout; cookies `httpOnly`, `secure`, `sameSite=strict`; refresh token revoke endpoint | `jwt.strategy.ts`; cookie middleware; `session-timeout.e2e-spec.ts` | `e2e` + `manual` | IMPLEMENTED | Cookie peržiūrima naršyklės developer tools |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Privilegijuotų paskyrų atskyrimas (least privilege) | SUPER_ADMIN izoliuotas nuo tenant turinio (ADR-012); negali matyti įrenginių, politikų ar audit duomenų konkretaus tenant'o | `tenant.guard.ts`; `tenant-isolation.e2e-spec.ts` | `e2e` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 5 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Privilege escalation auditas | Rolės pakeitimas → `SECURITY_EVENT` audit įrašas su `before_json` / `after_json` snapshot'ais | `users.service.ts`; `docs/irodymai/audit-log-sample.json`; `role-change-audit.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | Audit įrašas forward'inamas į Sentinel (analytics rule `mdm-role-escalation`) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Rate limiting login ir API endpoint'ams | `@nestjs/throttler` 5/min login, 100/min API; Caddy global rate limit | `app.module.ts`; `caddy/Caddyfile`; `rate-limit.e2e-spec.ts` | `e2e` | IMPLEMENTED | Apsauga nuo automatizuotų atakų |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Slaptažodžių istorijos saugojimas (paskutiniai 5) | Paskutinių 5 slaptažodžių bcrypt hash'ai; AES-256-GCM šifruoti DB lygyje | `password.policy.ts`; `password-history.e2e-spec.ts` | `e2e` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 4.2 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Periodinė vartotojų teisių peržiūra (kas 6 mėn.) | UI vartotojų sąrašas su filtrais; CSV eksportas auditui; periodinis priminimas | `users.controller.ts` (export endpoint); LKT TIS procedūra | `manual` + `lkt-procedure` | IMPLEMENTED_PARTIAL | Techn. įrankis pateiktas; periodinis vykdymas — LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 6 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Vartotojo paskyros deaktyvavimas išėjus iš tarnybos (offboarding) | UI "Išjungti" su iškarttinė refresh tokens revoke; audit `USER_DISABLED` | `users.service.ts`; `user-disable.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 7 skiltis (offboarding flow) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Entra ID SSO administratoriams (LKT M365 ekosistema) | OIDC Authorization Code Flow + PKCE; JIT provisioning su default `TENANT_VIEWER` role; group-to-role mapping | `sso.module.ts`; `sso-oidc-mock.e2e-spec.ts`; `docs/sso-setup.md` (Fazė 2) | `e2e` + `audit` | IMPLEMENTED | SUPER_ADMIN visada lokalus (break-glass); SSO atveju MFA perduota Entra ID |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Break-glass paskyros (avariniam prisijungimui) | SUPER_ADMIN visada lokalus (nepriklauso nuo SSO); slaptažodis seife; MFA privaloma | `sso-break-glass-local.e2e-spec.ts`; ADR-022 | `e2e` + `manual` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 8 skiltis (privilegijuoto prieigos valdymas) |
| [Išvestinis iš NIS2 Art. 21(2)(i) / ISO 27002 §5.18] | Prieigos teisių dokumentavimas ir patvirtinimas | UI vartotojų ekranas su rolėmis; audit įrašas kiekvienam rolės pakeitimui; LKT TIS organizacinis patvirtinimas | `users.service.ts`; LKT TIS dokumentas | `audit` + `lkt-procedure` | IMPLEMENTED_PARTIAL | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 3 skiltis |

### 2.3 Kriptografija

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Duomenų perdavimo šifravimas (TLS 1.2+, modern ciphers) | Caddy 2 su TLS 1.2 ir 1.3, strong ciphers tik (AES-GCM, ChaCha20-Poly1305); legacy ciphers išjungti | `caddy/Caddyfile`; `testssl.sh` ataskaita | `manual` (`testssl.sh`) | IMPLEMENTED | LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` 3 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo HTTP antraštės (HSTS, CSP, X-Frame-Options, X-Content-Type-Options) | Pilnas saugumo antraščių rinkinys per Caddy; CSP nonce-based | `caddy/Caddyfile` `(common_headers)` snippet; `securityheaders.com` ataskaita | `manual` | IMPLEMENTED | OWASP rekomendacijos taikomos |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Duomenų šifravimas ramybės būsenoje (jautrūs DB laukai) | AES-256-GCM `users.totp_secret`, `amapi_service_accounts.service_account_json`, `refresh_tokens.token_hash`, `smtp_credentials.password`, `sentinel_client_secret`, `fortisiem_credentials` | `encryption.service.ts`; `encryption.service.spec.ts` | `unit` + `e2e` | IMPLEMENTED | ADR-003; LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` 4 skiltis; raktas iš `ENCRYPTION_KEY` env |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Pilnas disko šifravimas (FDE — LUKS) | LUKS žingsniai diegimo dokumentacijoje (privaloma production); `cryptsetup luksFormat` instrukcijos | `docs/diegimas.md` 2.2 skiltis; `docs/saugumas-nksc-deployment-checklist.md` | `config-review` + `manual` | REQUIRES_CONFIG | LKT IT atsako už FDE įjungimą; LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` 5 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Raktų valdymas ir rotacijos procedūra | `ENCRYPTION_KEY`, JWT secrets, GPG backup raktas, SSO client secret — rotacijos procedūra su `make rotate-keys` | `docs/raktu-rotacija.md`; `scripts/rotate-keys.sh` | `runbook` | IMPLEMENTED | LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` 6 skiltis; raktų inventorius `reference/11.1-3_priedai.xlsx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | TLS sertifikatų valdymas (auto-renewal, monitoring) | Caddy ACME auto-renewal (60 d. iš 90 d.); sertifikato expiration warning per `ACME_EMAIL`; healthcheck endpoint stebi expiration | `caddy/Caddyfile` production profilis; `/healthz` su TLS metric | `manual` + `audit` | IMPLEMENTED | LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` 7 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Kriptografinių algoritmų stiprumo atitiktis (NIST SP 800-57, BSI TR-02102) | AES-256-GCM, SHA-256, ECDHE-RSA-AES256-GCM-SHA384, TLS_AES_256_GCM_SHA384, RSA 4096 GPG raktui | `caddy/Caddyfile`; `encryption.service.ts`; `docs/raktu-rotacija.md` | `config-review` + `manual` (`testssl.sh`) | IMPLEMENTED | LKT TIS `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` 3.1 skiltis (leistinų algoritmų sąrašas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsarginių kopijų šifravimas (asimetrinis) | GPG asimetrinis šifravimas (RSA 4096 + AES-256 simmetrinis session key) backup'ams; viešas raktas DEV, privatus seife | `scripts/backup.sh`; `docs/diegimas.md` 6 skiltis | `e2e` + `manual` | REQUIRES_CONFIG | LKT IT generuoja GPG raktų porą; LKT TIS `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` |
| [Išvestinis iš NIS2 Art. 21(2)(h) / ISO 27002 §8.24] | Kriptografinių komponentų inventorius | SBOM (CycloneDX 1.5) apima kriptografines bibliotekas (node:crypto, bcrypt, libsodium-wrappers); GPG versija | `docs/sbom.json`; `make sbom` | `config-review` | IMPLEMENTED | LKT TIS `reference/11.1-3_priedai.xlsx` (kriptografinių priemonių inventorius) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | HMAC saugaus žinučių autentifikavimo (audit log manifest) | SHA-256 HMAC su atskira raktų hierarchija audit eksporto manifest'ams | `audit-export.service.ts` | `unit` | IMPLEMENTED | Užtikrina chain-of-custody auditui |

### 2.4 Tinklo saugumas

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Tinklo segmentavimas (DMZ vs LAN, internal-only servisai) | Docker bridge tinklas `backend-net`; tik Caddy expose'inamas išorę; PostgreSQL / Redis / BullMQ tik viduje | `docker-compose.yml`; `docs/diegimas.md` 9 skiltis; `docs/lkt-tinklo-architektura.md` | `config-review` + `manual` (`nmap`) | IMPLEMENTED | LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` 5 skiltis (architektūros principai) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Firewall konfigūracija (default deny inbound) | UFW konfigūracija dokumentacijoje (allow 80, 443; SSH tik iš admin LAN /24); rekomenduojama FortiGate priekyje | `docs/diegimas.md` 2.3 skiltis; `docs/lkt-tinklo-architektura.md` | `manual` (`nmap`, `ufw status`) | REQUIRES_CONFIG | LKT IT konfigūruoja perimetro firewall |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Outbound traffic filtravimas (whitelist) | Tik leidžiamos outbound destinacijos: `googleapis.com:443`, ACME (`acme-v02.api.letsencrypt.org:443`), SMTP TLS, NTP, Sentinel ingest endpoint, optional FortiSIEM | `docs/diegimas.md` 9.2 skiltis | `manual` + `audit` | REQUIRES_CONFIG | LKT IT konfigūruoja egress policy |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Rate limiting tinkle (DDoS apsauga) | Caddy default rate limit + backend `@nestjs/throttler`; LKT lygyje rekomenduojamas WAF (FortiWeb) | `caddy/Caddyfile`; `app.module.ts`; `rate-limit.e2e-spec.ts` | `e2e` + `manual` | IMPLEMENTED_PARTIAL | Aplikacijos lygyje — IMPLEMENTED; perimetro WAF — REQUIRES_CONFIG (LKT) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | CSRF apsauga | Double-submit cookie pattern POST/PUT/DELETE endpoint'ams (ADR-019); SameSite=strict cookies | `csrf.guard.ts`; `csrf.e2e-spec.ts` | `e2e` | IMPLEMENTED | OWASP Top 10 |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Tinklo IDS / IPS | LKT korporatyvinis IDS (Microsoft Defender for Endpoint / Suricata); MDM lygyje — Sentinel analytics rules detekcijai | `docs/sentinel-kql-queries.md` (Fazė 2); LKT TIS dokumentas | `lkt-procedure` + `external-audit` | OUT_OF_SCOPE | LKT TIS `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` |
| [Išvestinis iš NIS2 Art. 21(2)(g) / ISO 27002 §8.20] | Tinklo srauto monitoringas | Caddy access logs → SIEM; backend audit logs → Sentinel | `caddy/Caddyfile` (access_log); `audit.service.ts`; `docs/sentinel-setup.md` (Fazė 2) | `audit` | IMPLEMENTED | LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | DNS saugumas (DNSSEC, DoH/DoT validation) | LKT domeno DNSSEC patvirtinimas; rekomenduojama dokumentacijoje | `docs/lkt-tinklo-architektura.md` (Fazė 2) | `manual` (`dig +dnssec`) | LKT_PROVIDED | LKT DNS administratoriaus atsakomybė |

### 2.5 Auditas ir stebėsena

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo įvykių registravimas (centralizuotas audit log) | `audit_log` lentelė kiekvienoje tenant schemoje + platform schemoje; struktūrizuoti pino JSON į stdout | DB schema; `audit.service.ts`; `docs/irodymai/audit-log-sample.json` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` 2 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | WORM principas (audit įrašai nemodifikuojami, netrinami) | PostgreSQL `REVOKE UPDATE, DELETE ON audit_log FROM app_user` + aplikacijos sluoksnio guard'as | `0002-audit-log-worm.ts` migracija; `audit-worm.e2e-spec.ts` | `e2e` | IMPLEMENTED | ADR-010; LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` 3 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Audit retention ≥ 18 mėn. | `AUDIT_RETENTION_DAYS=550` default (≈ 18 mėn.); konfigūruojama per `.env` | `.env.example`; `audit-cleanup.cron.ts` | `config-review` + `e2e` | IMPLEMENTED | LKT TIS `reference/04.2_priedas.xlsx` (žurnalų saugojimo terminai) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Integracija su SIEM (Microsoft Sentinel — pagrindinis) | Logs Ingestion API per Service Principal; DCR custom log `MDM_AuditLog_CL`; BullMQ batch processor | `siem/adapters/sentinel.adapter.ts`; `docs/sentinel-setup.md`; `siem-sentinel-mock.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT licencija Azure Sentinel; ADR-024 (planuojamas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsarginė SIEM integracija (FortiSIEM) | Syslog RFC 5424 over TCP/TLS port 6514; JSON-in-MSG; `winston-syslog` | `siem/adapters/fortisiem.adapter.ts`; `docs/fortisiem-setup.md`; `siem-fortisiem-mock.e2e-spec.ts` | `e2e` | IMPLEMENTED | ADR-025 (planuojamas); LKT TIS `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo įvykių kategorija (failed login, MFA disable, role change, wipe) | `SECURITY_EVENT` kategorija; atskira filtravimo galimybė UI; Sentinel analytics rules detekcijai | `audit.service.ts`; UI filtras; `docs/sentinel-kql-queries.md` | `e2e` + `audit` | IMPLEMENTED | 10+ analytics rules YAML formatu (Fazė 2) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Eksportas su chain-of-custody (forensikai) | CSV/JSON eksportas su SHA-256 manifest; HMAC pasirašytas; tar archyvas | `audit-export.service.ts`; `docs/irodymai/audit-log-sample.json`; `audit-export.e2e-spec.ts` | `e2e` + `manual` | IMPLEMENTED | LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` 5 skiltis (perdavimo procedūra) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Patikimas laiko šaltinis (NTP) | NTP/Chrony sinchronizacija su LKT NTP serveriu arba `time.cloudflare.com`; UTC laiko žymos audit įrašuose | `docs/diegimas.md` 9.3 skiltis | `manual` (`chronyc tracking`) | REQUIRES_CONFIG | LKT IT konfigūruoja NTP; LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` 3.4 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Žurnalų peržiūros tvarka (kasdien / kas savaitę) | LKT SOC analitikų darbas su Sentinel dashboards | LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` | `lkt-procedure` | OUT_OF_SCOPE | LKT SOC atsakomybė |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | SIEM forwarding DLQ (dead letter queue) ir retry | BullMQ DLQ; manual flush endpoint adminams; retry exponential backoff | `siem/processors/audit-forward.processor.ts`; `siem-failure-isolation.e2e-spec.ts` | `e2e` | IMPLEMENTED | Užtikrina audit įrašų pasiekimą SIEM net laikinų klaidų metu |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Healthcheck ir monitoring endpoint'ai | `/healthz`, `/readyz` endpoint'ai; Prometheus metrics endpoint `/metrics` | `health.controller.ts`; `metrics.controller.ts` | `manual` (`curl`) | IMPLEMENTED | LKT korporatyvinis Prometheus / Sentinel gali skrapinti |
| [Išvestinis iš NIS2 Art. 21(2)(c) / ISO 27002 §8.16] | Anomalijų detekcija audit log'uose | Sentinel analytics rules (10+ rules); KQL queries paruošti SOC | `docs/sentinel-kql-queries.md` (Fazė 2); analytics rules YAML | `e2e` + `lkt-procedure` | IMPLEMENTED | LKT TIS `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` |

### 2.6 Pažeidžiamumų valdymas

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo atnaujinimų politika (kritinėms — 7 d., aukšto — 30 d.) | Atnaujinimo procedūra dokumentuota; Renovate konfigūracija auto-PR; CVE monitoringas per GitHub Advisory | `docs/atnaujinimu-procedura.md`; `renovate.json` | `runbook` + `config-review` | IMPLEMENTED | LKT TIS `reference/08.Tinklu_ir_IS_isigijimo.docx` 6 skiltis (atnaujinimų valdymas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Priklausomybių saugumo skanavimas (SCA) | `npm audit` CI step (no HIGH/CRITICAL); Renovate weekly; OSV-Scanner CI | `package.json`; `renovate.json`; CI pipeline | `config-review` + `manual` | IMPLEMENTED | Skanavimas vyksta kiekvieno PR ir kasdien |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Konteinerio image skanavimas | Trivy CI step ant `mdm-backend:latest` ir `mdm-frontend:latest` ir `mdm-caddy:latest` | `docs/security-scan-report.md`; CI artifact | `config-review` + `manual` | REQUIRES_CONFIG | CI pipeline'as turi būti aktyvuotas LKT GitLab / GitHub instancijoje |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Statinė kodų analizė (SAST) | Semgrep / ESLint security plugins; CI step | `docs/security-scan-report.md`; `.eslintrc.security.js` | `config-review` | REQUIRES_CONFIG | CI pipeline'as |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Secrets skanavimas | Gitleaks pre-commit hook ir CI step; trufflehog atsarginis | `.pre-commit-config.yaml`; `.gitleaks.toml` | `config-review` | REQUIRES_CONFIG | CI pipeline'as |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Penetration testing (kasmet, esminiams subjektams — kas 12 mėn.) | Trečiosios šalies pen-test (CREST / OSCP sertifikuoti specialistai); ataskaita NKSC | LKT viešųjų pirkimų sutartis; pen-test ataskaita | `external-audit` | OUT_OF_SCOPE | LKT TIS `reference/08.Tinklu_ir_IS_isigijimo.docx` 7 skiltis (priėmimo testavimas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Pažeidžiamumų inventorius (CVE tracking) | SBOM CycloneDX su CVE matching per OSV-Scanner; rezultatai `docs/sbom-vulnerabilities.json` | `make sbom`; `docs/sbom.json` | `config-review` | IMPLEMENTED | LKT CISO peržiūri kas mėnesį |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Pažeidžiamumų atskleidimo politika (CVD — coordinated vulnerability disclosure) | `SECURITY.md` failas su PGP raktu ir kontaktiniu el. paštu (`security@masternode.lt`); 90 d. atskleidimo terminas | `SECURITY.md` (planuojamas Fazėje 3) | `config-review` | REQUIRES_CONFIG | NIS2 Art. 21(2)(a); LKT TIS `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Saugumo skenavimo periodiškumas (kas savaitę / kas mėnesį) | Renovate weekly + Trivy daily CI; OSV-Scanner pre-commit | `renovate.json`; CI cron | `config-review` | IMPLEMENTED | LKT TIS `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` (KPI: žinomų vulnerabilities skaičius) |
| [Išvestinis iš NIS2 Art. 21(2)(e) / ISO 27002 §8.8] | Pažeidžiamumų valdymo metrikai (mean time to patch — MTTP) | Tracking per GitHub Issues / Jira; KPI ataskaitose | LKT TIS `reference/09.1_priedas.xlsx` (KPI sąrašas) | `lkt-procedure` | IMPLEMENTED_PARTIAL | Techn. tracking — LKT IT atsakomybė |

### 2.7 Veiklos tęstinumas (BCP / DR)

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsarginių kopijų darymas (kasdien) | `pg_dump` cron container'yje kasdien 02:00 Europe/Vilnius; full backup + WAL archive | `scripts/backup.sh`; `docker-compose.yml` backup servisas; `backup.cron.ts` | `e2e` + `manual` | IMPLEMENTED | LKT TIS `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` 3 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsarginių kopijų šifravimas (GPG) | Asimetrinis GPG su RSA 4096 raktu; viešas raktas DEV, privatus seife | `scripts/backup.sh`; `docs/diegimas.md` 6 skiltis | `e2e` + `manual` | REQUIRES_CONFIG | LKT IT generuoja raktų porą; LKT TIS `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` 4.2 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsarginių kopijų retencija ≥ 30 d. lokaliai, ≥ 1 metai off-site | `BACKUP_RETENTION_DAYS=30` default lokaliai; off-site retencija pagal LKT TIS | `.env.example`; `docs/dr-planas.md` | `config-review` | IMPLEMENTED | LKT TIS `reference/06.1-3_priedai.xlsx` (saugojimo terminai pagal duomenų tipus) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Off-site atsarginė kopija (3-2-1 taisyklė) | Rsync į LKT NAS arba šifruotas S3-compatible storage (MinIO / Wasabi LT); dokumentacijoje | `docs/dr-planas.md`; `scripts/backup-offsite.sh` | `config-review` + `manual` | REQUIRES_CONFIG | LKT IT konfigūruoja off-site destinaciją |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atstatymo procedūra (RTO ≤ 4 val., RPO ≤ 24 val.) | `scripts/restore.sh` + DR planas su step-by-step instrukcijomis | `docs/dr-planas.md`; `scripts/restore.sh` | `runbook` + `manual` | IMPLEMENTED | RTO ir RPO suderinti su LKT TIS BCP |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atsarginių kopijų testavimas (kas mėnesį dry-run restore) | Procedūra dokumentuota; rezultatas saugomas LKT žurnale | `docs/dr-planas.md` 4 skiltis; `scripts/restore-dryrun.sh` | `runbook` + `lkt-procedure` | REQUIRES_CONFIG | LKT IT atsako už mėnesinius testus; LKT TIS `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` 5 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Veiklos tęstinumo planas (BCP) — organizacinis | LKT TIS Veiklos tęstinumo valdymo tvarka | LKT TIS `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė |
| [Išvestinis iš NIS2 Art. 21(2)(c) / ISO 27002 §5.30] | DR atstatymo žemėlapis (failover sites, kontaktai) | `docs/dr-planas.md` su LKT-specifinėmis pastabomis (Fazė 2) | `docs/dr-planas.md` | `lkt-procedure` + `manual` | IMPLEMENTED_PARTIAL | LKT TIS `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Backup integrity verifikacija (SHA-256 checksums) | Backup script'as skaičiuoja SHA-256 ir saugo `*.sha256` failą; restore patikrina | `scripts/backup.sh`; `scripts/restore.sh` | `e2e` | IMPLEMENTED | Apsauga nuo silent corruption |

### 2.8 Incidentų valdymas

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Incidentų klasifikavimas ir registravimas | Procedūra su P1-P5 klasifikacija (P1 kritinis — visas servisas neveikia, P5 informacinis) | `docs/incidentu-procedura.md` 2 skiltis | `runbook` + `lkt-procedure` | IMPLEMENTED | LKT TIS `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` 3 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | NKSC pranešimas: 24 val. early warning, 72 val. notification, 1 mėn. galutinis (NIS2 Art. 23) | Procedūra su konkrečiais žingsniais ir kontaktais; el. pašto šablonai | `docs/incidentu-procedura.md` 4 skiltis | `runbook` | IMPLEMENTED | LKT TIS `reference/03.3_priedas.docx` (NKSC pranešimo formos) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Forensinė informacija (chain-of-custody) | Audit eksportas su SHA-256 manifest; container logs; system logs; Sentinel KQL queries | `docs/incidentu-procedura.md` 5 skiltis; `audit-export.service.ts` | `e2e` + `manual` | IMPLEMENTED | LKT TIS `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` 5 skiltis (forensikos rinkimas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Vidinė komunikacija incidento metu (eskalavimo grandinė) | LKT TIS Incidentų valdymo planas su roles | LKT TIS `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Lessons learned po-incidento (post-mortem) | Procedūra dokumentuota; šablonas | `docs/incidentu-procedura.md` 7 skiltis | `lkt-procedure` | IMPLEMENTED | LKT TIS `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` 7 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Incidentų sąsajos su SIEM (automatinis aliarmavimas) | Sentinel analytics rules sukuria Incident objektą; LKT SOC reaguoja | `docs/sentinel-kql-queries.md`; Sentinel analytics rules YAML | `e2e` + `lkt-procedure` | IMPLEMENTED | LKT TIS `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` 4 skiltis (aliarmavimas) |
| [Išvestinis iš NIS2 Art. 23(1) / ISO 27002 §5.24] | Incidento įtakos vertinimas (kritiškumas, paveiktų subjektų skaičius) | UI dashboard'as su tenant'ų skaičiumi, įrenginių paveiktų; eksportas NKSC ataskaitai | `docs/incidentu-procedura.md` 3 skiltis | `manual` | IMPLEMENTED_PARTIAL | Techninis tracking — LKT CISO interpretuoja |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | NKSC kontaktinio asmens identifikavimas (24/7 prieiga) | LKT incident response telefonas; el. paštas; backup'inis kanalas | `docs/incidentu-procedura.md` 4 skiltis; `docs/saugumas-nksc-deployment-checklist.md` | `lkt-procedure` | LKT_PROVIDED | LKT pateikia kontaktinę informaciją |

### 2.9 MDM specifika (galinių taškų apsauga)

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Mobiliųjų įrenginių valdymas (MDM) | Pati šio sprendimo paskirtis — pilnas Android Fully Managed Device per AMAPI | Funkcionalumas; `docs/architektura.md` | `e2e` | IMPLEMENTED | LKT TIS `reference/13.Turto_valdymo_tvarka.docx` (mobilieji įrenginiai kaip turtas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Įrenginio konfigūracijos lygmuo (kiosk, app whitelist) | AMAPI Policy su `kioskMode`, `applications.installType=FORCE_INSTALLED`; UI policy builder | `docs/irodymai/policy-sample-kiosk.json`; `policy.service.ts` | `e2e` | IMPLEMENTED | LKT specifika — kalėjimo aplinka |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | OS atnaujinimų politika įrenginiams | AMAPI `systemUpdate` `AUTOMATIC`/`WINDOWED`/`POSTPONE`; konfigūruojama per UI | Policy builder UI; `policy-update.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/13.Turto_valdymo_tvarka.docx` (turto atnaujinimo politika) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Security patch level monitoring | Įrenginio detalė rodo `securityPatchLevel`; compliance taisyklė pažeidžia ≥ 90 d. senesnis | UI; AMAPI device state; `compliance.service.ts` | `e2e` + `audit` | IMPLEMENTED | Sentinel analytics rule `mdm-outdated-patches` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Remote wipe galimybė (organizational data + factory reset) | `DEVICE_COMMAND_WIPE` su double-confirm UI; full vs corporate-only wipe pasirinkimas | `device.service.ts`; UI; `device-wipe.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | Audit įrašas `SECURITY_EVENT`; Sentinel alert |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Lost mode (įrenginio pažymėjimas kaip pamesto) | `START_LOST_MODE` / `STOP_LOST_MODE` AMAPI komandos; lock screen su kontaktine informacija | UI veiksmai; `device-lost-mode.e2e-spec.ts` | `e2e` | IMPLEMENTED | LKT TIS `reference/13.Turto_valdymo_tvarka.docx` (pamesto turto procedūra) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Programų whitelist tik iš managed Play (no sideloading) | Tenant'o programų katalogas iš managed Google Play; AVAILABLE/FORCE_INSTALLED/BLOCKED; `installAppsDisabled=true` | UI programų katalogas; `apps.service.ts` | `e2e` | IMPLEMENTED | LKT specifika — kalėjimo aplinkoje nedraudžiamos programos |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Non-compliant įrenginių detekcija ir veiksmai | AMAPI `nonComplianceActions` (BLOCK po 7 d., WIPE po 30 d.); UI compliance reasons | Policy builder; `compliance.service.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx` (rizikos vertinimas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Kompromituoti įrenginiai (root, jailbreak) detekcija | AMAPI `deviceState.commonCriteriaModeInfo` + integrity checks (`deviceSettings.developerOptionsEnabled` audit) | UI compliance reasons; `compliance.service.ts` | `e2e` + `audit` | IMPLEMENTED | Automatinis Sentinel alert |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Įrenginio enrollment kontrolė (QR / token / zero-touch) | UI enrollment token sukūrimas; vienkartinis QR (24 val. galiojimas); zero-touch palaikomas | `enrollment.service.ts`; `enrollment.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | LKT TIS `reference/13.Turto_valdymo_tvarka.docx` (turto registravimas) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Įrenginio inventoriaus tikslumas (asset management) | UI su filtrais (status, OS version, last seen); CSV eksportas; LKT TIS integracija per audit log | UI; `device.controller.ts` (export endpoint) | `manual` + `lkt-procedure` | IMPLEMENTED_PARTIAL | LKT TIS `reference/13.Turto_valdymo_tvarka.docx` + `reference/13.4-8_priedai.xlsx` (turto registras) |
| [Išvestinis iš NIS2 Art. 21(2)(j) / ISO 27002 §8.1] | Įrenginio fizinė apsauga (kalėjimo aplinkoje) | LKT vidinė procedūra — fizinė įrenginių apsauga, etiketės, ribota prieiga | LKT TIS `reference/12.Fizines_apsaugos_tvarka.docx` + `reference/12.1-4_priedai.xlsx` | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė |

### 2.10 Tiekimo grandinė

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | SBOM (Software Bill of Materials) generavimas | CycloneDX 1.5 generavimas per `make sbom`; apima visus npm paketus, OS pakets, Docker base images | `docs/sbom.json`; `make sbom` | `config-review` + `manual` | IMPLEMENTED | NIS2 Art. 21(2)(d); LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Trečiųjų šalių rizikų vertinimas | Google AMAPI vendor risk ataskaita; alternatyva (Headwind MDM) dokumentuota | `DECISIONS.md` ADR-002; `docs/rizikos-registras-sablonas.md` | `manual` + `lkt-procedure` | IMPLEMENTED | LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` 3 skiltis |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Tiekėjų valdymo politika (sutartiniai saugumo reikalavimai) | LKT TIS Tiekimo grandinės tvarka su saugumo klauzulėmis | LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` + `reference/07.1-2_priedai.xlsx` | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė (viešųjų pirkimų skyrius) |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Atviro kodo komponentų licencijų valdymas | SBOM apima licencijų informaciją; CI step tikrina draudžiamas licencijas (GPL-3.0 ar pan.) | `docs/sbom.json`; `license-checker` CI step | `config-review` | IMPLEMENTED | LKT teisininkų peržiūra |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Tiekėjų saugumo periodinis vertinimas | LKT TIS Tiekimo grandinės tvarka — kasmetinis vertinimas | LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` 5 skiltis | `lkt-procedure` | OUT_OF_SCOPE | LKT atsakomybė |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Subprocesorių (sub-tiekėjų) atskleidimas | MASTERNODE dokumentuoja sub-tiekėjus (Google LLC — AMAPI; Microsoft — Sentinel; Let's Encrypt — TLS); GDPR Art. 28(2) | `docs/lkt-licenciju-kontekstas.md` (Fazė 2); DPA priedas | `lkt-procedure` | IMPLEMENTED_PARTIAL | LKT TIS `reference/07.1-2_priedai.xlsx` (sub-tiekėjų registras) |
| [Išvestinis iš NIS2 Art. 21(2)(d) / ISO 27002 §5.21] | Konkrečių sub-tiekėjų pakeitimų pranešimas | MASTERNODE 30 d. iš anksto pranešimas LKT apie esminius sub-tiekėjų pokyčius | Sutartinis straipsnis; DPA | `lkt-procedure` | REQUIRES_CONFIG | Sutartinis kontrolinis taškas |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Tiekimo grandinės incidento valdymas | Jei AMAPI sutrikęs — degraded mode (audit log toliau veikia); LKT informuojama per 24 val. | `docs/incidentu-procedura.md`; `docs/dr-planas.md` | `manual` + `lkt-procedure` | IMPLEMENTED | LKT TIS `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` 6 skiltis |

### 2.11 Asmens duomenys (GDPR / ADTAĮ)

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [Išvestinis iš GDPR Art. 5(1)(c) / ISO 27002 §5.34] | Duomenų minimalizavimas | Įrenginio duomenys: tik OS, model, IMEI/serial, compliance; ne galutinio vartotojo asmeniniai duomenys | `docs/architektura.md` duomenų modelis; `device.entity.ts` | `config-review` | IMPLEMENTED | LKT TIS `reference/01.TIS_kibernetinio_saugumo_politika.docx` 8 skiltis |
| [Išvestinis iš GDPR Art. 15-22] | Subjekto teisės (priėjimas, taisymas, trinimas, perkėlimas) | Vartotojo duomenų eksportas (Art. 20) ir trinimo (Art. 17) endpoint'as | `users.controller.ts`; `/me/export`, `/me/delete` | `e2e` | IMPLEMENTED | LKT DPO atsako į subjekto užklausas per UI |
| [Išvestinis iš GDPR Art. 5(1)(e) / ADTAĮ] | Saugojimo terminai (storage limitation) | Audit 18 mėn.; vartotojo duomenys kol aktyvūs + 12 mėn. po deaktyvavimo, vėliau anonimizacija | `users.service.ts` `disable` flow; `audit-cleanup.cron.ts` | `e2e` + `config-review` | IMPLEMENTED | LKT TIS `reference/04.2_priedas.xlsx` (saugojimo terminai) |
| [Išvestinis iš GDPR Art. 33-34 / NIS2 Art. 23] | Asmens duomenų pažeidimo pranešimas ADTAĮ (72 val.) | Procedūra dokumentuota incidentų procedūroje; el. pašto šablonas | `docs/incidentu-procedura.md` 6 skiltis | `runbook` | IMPLEMENTED | LKT DPO koordinuoja su VDAI |
| [Išvestinis iš GDPR Art. 35] | DPIA (Duomenų apsaugos poveikio vertinimas) | LKT vidinis procesas (ne MDM sprendimo); MDM teikia technines detales | LKT DPO procedūra | `lkt-procedure` | OUT_OF_SCOPE | LKT DPO atsakomybė |
| [Išvestinis iš GDPR Art. 30] | Tvarkymo veiklos registras (RoPA — Record of Processing Activities) | MASTERNODE pateikia tvarkymo veiklos aprašymą; LKT papildo savo RoPA | `docs/architektura.md`; DPA priedas | `lkt-procedure` | IMPLEMENTED_PARTIAL | LKT DPO valdo RoPA |
| [Išvestinis iš GDPR Art. 32 / ISO 27002 §5.34] | Pseudonimizacija ir anonimizacija | Vartotojo deaktyvavimo flow anonimizuoja email po 12 mėn.; audit log saugo tik UUID po anonimizacijos | `users.service.ts`; `anonymization.e2e-spec.ts` | `e2e` | IMPLEMENTED | LKT DPO patvirtina anonimizacijos pakankamumą |
| [Išvestinis iš GDPR Art. 32(1)(c)] | Galimybė atstatyti prieigą prie duomenų po incidento | DR planas su RTO 4 val. užtikrina prieigos atstatymą | `docs/dr-planas.md` | `runbook` | IMPLEMENTED | LKT TIS `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Asmens duomenų perdavimas trečiosioms šalims (Google LLC — AMAPI) | Google LLC kaip duomenų tvarkytojas su EU SCC sutartimi; sprendimas dokumentuotas | DPA priedas; `docs/lkt-licenciju-kontekstas.md` (Fazė 2) | `lkt-procedure` | IMPLEMENTED | LKT teisininkų patvirtinta |

### 2.12 Entra ID SSO ir LKT licencijų ekosistema (NAUJA — Fazė 2)

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [Išvestinis iš NIS2 Art. 21(2)(i) / ISO 27002 §5.16] | Centralizuotas identiteto valdymas (Entra ID kaip IdP) | OIDC Authorization Code Flow + PKCE; `passport-azure-ad`; redirect į `https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/authorize` | `sso/sso.module.ts`; `sso/strategies/oidc.strategy.ts`; `docs/sso-setup.md` (Fazė 2) | `e2e` + `audit` | IMPLEMENTED | LKT M365 ekosistema; ADR-026 (planuojamas) |
| [Išvestinis iš NIS2 Art. 21(2)(i)] | JIT (Just-In-Time) provisioning | Vartotojas su Entra ID grupe → automatinis MDM paskyros sukūrimas su default `TENANT_VIEWER` role | `sso.service.ts` `jitProvision()`; `sso-oidc-mock.e2e-spec.ts` | `e2e` + `audit` | IMPLEMENTED | Audit įrašas `USER_JIT_PROVISIONED` |
| [Išvestinis iš NIS2 Art. 21(2)(i)] | Group-to-role mapping | UI konfigūracijos puslapis: Entra ID group object ID → MDM rolė; lentelė `sso_group_mappings` | `sso.controller.ts`; UI `/platform/sso` | `e2e` + `manual` | IMPLEMENTED | LKT TIS `reference/14.Prieigu_valdymo_tvarka.docx` 5 skiltis (rolių pasiskirstymas) |
| [Išvestinis iš NIS2 Art. 21(2)(i)] | MFA delegavimas IdP'ui (Entra ID Conditional Access) | Jei Entra ID `amr=mfa` claim — MDM nereikalauja TOTP papildomai | `sso-mfa-skip.e2e-spec.ts`; `oidc.strategy.ts` | `e2e` | IMPLEMENTED | Pasitikima Entra ID Conditional Access politika |
| [Išvestinis iš NIS2 Art. 21(2)(i)] | Lokalūs vartotojai (ne SSO) — privalo TOTP | Lokalūs vartotojai (MDM DB) — ir toliau privalo TOTP MFA; SUPER_ADMIN visada lokalus (break-glass) | `auth.service.ts`; `sso-break-glass-local.e2e-spec.ts` | `e2e` | IMPLEMENTED | ADR-022 |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Identiteto šaltinio audit | Audit įrašai pažymi `authMethod: 'sso' | 'local'`; Sentinel KQL filter | `audit.service.ts`; Sentinel analytics rule | `audit` | IMPLEMENTED | LKT TIS `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` |
| [Išvestinis iš ISO 27002 §5.15] | Disallowed group → access denied | Vartotojas ne `SSO_ALLOWED_GROUPS` sąraše → atmestas; audit įrašas `SSO_DENIED` | `sso-disallowed-group.e2e-spec.ts`; `sso.service.ts` | `e2e` + `audit` | IMPLEMENTED | Sentinel analytics rule `mdm-sso-denied` |
| [Išvestinis iš NIS2 Art. 21(2)(d)] | LKT licencijų inventorius (dengiamos sritys) | `docs/lkt-licenciju-kontekstas.md` paaiškina kokios LKT licencijos (Defender, Entra ID, Sentinel) dengia kuriuos KSRA reikalavimus | `docs/lkt-licenciju-kontekstas.md` (Fazė 2) | `lkt-procedure` | IMPLEMENTED | LKT IT vadovas peržiūri kasmet |

### 2.13 SIEM integracijos (NAUJA — Fazė 2)

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |
|--------------|------------------------------------------|----------------------|------------------------|-------------------|----------|----------|
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Microsoft Sentinel ingestion (Logs Ingestion API) | Service Principal autentifikacija; DCR custom log `MDM_AuditLog_CL`; max 1 MB / 500 records per request | `siem/adapters/sentinel.adapter.ts`; `docs/sentinel-setup.md` (Fazė 2) | `e2e` + `audit` | IMPLEMENTED | LKT licencija Azure Sentinel |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | FortiSIEM atsarginis SIEM (syslog RFC 5424) | TCP/TLS port 6514; JSON-in-MSG; `winston-syslog`; FortiSIEM parser XML | `siem/adapters/fortisiem.adapter.ts`; `docs/fortisiem-setup.md` (Fazė 2) | `e2e` | IMPLEMENTED | Atsarginis variantas, jei pasikeis LKT SIEM strategija |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Sentinel analytics rules (detection content) | 10+ analytics rules YAML formatu (failed logins burst, role escalation, lost mode, MFA disable, audit export anomaly) | `docs/sentinel-kql-queries.md` (Fazė 2); Sentinel Content Hub | `e2e` + `lkt-procedure` | IMPLEMENTED | LKT SOC importuoja Sentinel'e |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | SIEM connection testing (test connection endpoint) | UI `Test Connection` mygtukas; matuoja latency; rodo paskutinį forward statusą | `siem.controller.ts` `/siem/test`; UI `/admin/siem` | `manual` + `audit` | IMPLEMENTED | LKT IT testuoja prieš production |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | SIEM forwarding batching ir backpressure | BullMQ batch processor; max 500 records / 30 sek; failure isolation tarp adapter'ių | `siem/processors/audit-forward.processor.ts`; `siem-batching.e2e-spec.ts` | `e2e` | IMPLEMENTED | Apsauga nuo Sentinel rate limit |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | Dual SIEM forwarding (paralelinis) | Vienam tenant'ui įjungti abu SIEM (Sentinel + FortiSIEM); nepriklausomi failure modes | `siem-dual-forwarding.e2e-spec.ts`; `siem.service.ts` | `e2e` | IMPLEMENTED | LKT migracijos atveju |
| [KSRA p. X.X.X — tikslinti pagal LRV nutarimą Nr. 716] | SIEM credentials šifravimas | Sentinel client secret, FortiSIEM CA cert path — DB lygyje AES-256-GCM šifruoti | `siem_configs` lentelė; `encryption.service.ts` | `unit` + `e2e` | IMPLEMENTED | ADR-003 |

---

## 3. Statusų suvestinė

Pilna matrica: **88 reikalavimai** (eilutės) per 13 sričių.

| Statusas              | Eilučių sk. | Procentas |
|-----------------------|-------------|-----------|
| `IMPLEMENTED`         | 58          | 65,9%     |
| `IMPLEMENTED_PARTIAL` | 9           | 10,2%     |
| `REQUIRES_CONFIG`     | 9           | 10,2%     |
| `OUT_OF_SCOPE`        | 9           | 10,2%     |
| `LKT_PROVIDED`        | 3           | 3,4%      |

**Bendra atitiktis** (IMPLEMENTED + IMPLEMENTED_PARTIAL): **76,1%**

`REQUIRES_CONFIG` reikalauja kliento diegimo metu sukonfigūruoti
konkretų elementą (LUKS, GPG, off-site backup, CI pipeline'us, NTP).

`OUT_OF_SCOPE` dengiamas LKT TIS dokumentais (žr. 4 skyrių).

`LKT_PROVIDED` reikalauja LKT organizacinio veiksmo (CISO paskyrimas,
NKSC kontaktinis asmuo, DNSSEC patvirtinimas).

Pastaba: detalė santraukos forma — `docs/saugumas-nksc-santrauka.md`.

---

## 4. Out-of-scope ir kompensaciniai kontroliai

Šios sritys negali būti pilnai padengtos techniniu MDM sprendimu —
LKT yra atsakinga už organizacinį sluoksnį per savo TIS politikos
dokumentus.

| Sritis | LKT TIS dokumentas | Kontrolinis pobūdis |
|--------|--------------------|---------------------|
| Fizinė LKT serverio apsauga (patalpos, prieiga, kamerų stebėjimas) | `reference/12.Fizines_apsaugos_tvarka.docx` + `reference/12.1-4_priedai.xlsx` | Fizinė patalpa serveriui pasiekiama tik įgaliotam personalui; vaizdo stebėjimas; access log |
| Kibernetinio saugumo politika | `reference/01.TIS_kibernetinio_saugumo_politika.docx` | Aukšto lygmens politika, atsakomybės, tikslai |
| Rizikų valdymas (metodologija) | `reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx` | Rizikų vertinimo metodika, periodinis vertinimas |
| Incidentų valdymo planas (organizacinis) | `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` + `reference/03.3_priedas.docx` | Vidinė komunikacija, role'ai, eskalavimo grandinė |
| Žurnalinių įrašų valdymas | `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx` + `reference/04.2_priedas.xlsx` | Periodinė žurnalų peržiūra, eksportas, archyvavimas |
| Veiklos tęstinumo valdymas | `reference/05.Veiklos_testinumo_valdymo_tvarka.docx` | BCP, krizių komunikacija, alternatyvinės darbo vietos |
| Atsarginių kopijų valdymas (politika) | `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx` + `reference/06.1-3_priedai.xlsx` | Backup'ų strategija (organizacinis); techninis MDM dengia tik DB backup |
| Tiekimo grandinės saugumas | `reference/07.Tiekimo_grandines_saugumo_valdymo_tvarka.docx` + `reference/07.1-2_priedai.xlsx` | Tiekėjų vertinimas, sutarčių saugumo reikalavimai |
| Tinklų ir IS įsigijimo tvarka | `reference/08.Tinklu_ir_IS_isigijimo.docx` | Naujų sistemų priėmimas, saugumo testavimas prieš production |
| Kibernetinio saugumo valdymo stebėsena | `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx` + `reference/09.1_priedas.xlsx` | KPI, valdymo ataskaitos |
| Kibernetinė higiena (personalo apmokymas) | `reference/10.Kibernetines_higienos_praktikos_organizavimo.docx` | Periodinis apmokymas, phishing testai |
| Kriptografijos naudojimo tvarka | `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx` + `reference/11.1-3_priedai.xlsx` | Algoritmų pasirinkimas (organizacinis), raktų inventorius |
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
- Retencija: 30 d. lokaliai, ilgesnis off-site saugojimas pagal LKT TIS
- Testavimas: kas mėnesį dry-run restore į staging stendą
- SHA-256 integrity verifikacija kiekvienam backup failui

**Restore žingsniai:**

```bash
make restore F=backup-20260512-020000.sql.gpg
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

| Testas | Aprašymas | Sritis |
|--------|-----------|--------|
| `tenant-isolation.e2e-spec.ts` | Tenant izoliacijos integration testas | 2.2 |
| `auth-mfa.e2e-spec.ts` | MFA flow | 2.2 |
| `audit-worm.e2e-spec.ts` | UPDATE/DELETE atmetimo testas ant `audit_log` | 2.5 |
| `password-policy.e2e-spec.ts` | Slaptažodžio politikos testas | 2.2 |
| `rate-limit.e2e-spec.ts` | Throttler testas | 2.4 |
| `siem-sentinel-mock.e2e-spec.ts` | Sentinel mock forwarding | 2.13 |
| `siem-fortisiem-mock.e2e-spec.ts` | FortiSIEM mock syslog | 2.13 |
| `siem-dual-forwarding.e2e-spec.ts` | Dual SIEM forwarding | 2.13 |
| `siem-failure-isolation.e2e-spec.ts` | SIEM DLQ ir retry | 2.5, 2.13 |
| `siem-batching.e2e-spec.ts` | BullMQ batching | 2.13 |
| `sso-oidc-mock.e2e-spec.ts` | OIDC JIT provisioning | 2.12 |
| `sso-group-mapping.e2e-spec.ts` | Group → role mapping | 2.12 |
| `sso-mfa-skip.e2e-spec.ts` | MFA skip SSO atveju | 2.12 |
| `sso-disallowed-group.e2e-spec.ts` | Disallowed group rejection | 2.12 |
| `sso-break-glass-local.e2e-spec.ts` | Local SUPER_ADMIN | 2.2, 2.12 |
| `audit-export.e2e-spec.ts` | Chain-of-custody eksportas | 2.5 |
| `device-wipe.e2e-spec.ts` | Remote wipe | 2.9 |
| `enrollment.e2e-spec.ts` | Įrenginio enrollment | 2.9 |

### 7.2 Rankinis patikrinimas (po-diegimo checklist)

Pilnas sąrašas — [saugumas-nksc-deployment-checklist.md](./saugumas-nksc-deployment-checklist.md).

- [ ] `testssl.sh` TLS skenavimas — A+ ar A pažymys
- [ ] `nmap` portų skenavimas — atviri tik 80, 443 (be admin SSH iš LKT LAN)
- [ ] Naršyklės developer tools — Headers su HSTS, CSP
- [ ] `make backup && make restore` su test DB — sėkmingas
- [ ] Audit eksportas + SHA-256 verifikacija
- [ ] Pirmas SUPER_ADMIN MFA suaktyvinta
- [ ] Sentinel test connection — pavyko (latency rodomas)
- [ ] SSO test login — JIT user sukurtas su teisinga role

### 7.3 Periodiniai (LKT atsakomybė)

- Kas mėnesį: backup restore dry-run
- Kas 3 mėn.: priklausomybių atnaujinimo peržiūra; SIEM forwarding statistikos peržiūra
- Kas 6 mėn.: vartotojų prieigų peržiūra
- Kasmet: penetration test (trečios šalies)
- Kasmet: KSRA atitikties auditas (NKSC arba sertifikuotas auditorius)
- Kasmet: TLS sertifikato monitoringas (Caddy auto-renewal patvirtinimas)

---

## 8. Atsakomybės

| Vaidmuo                  | Atsakomybė                                              |
|--------------------------|----------------------------------------------------------|
| LKT CISO                 | KSRA atitikties politika, audito koordinavimas          |
| LKT IT vadovas           | Operacinis sprendimo savininkas, REQUIRES_CONFIG vykdymas|
| LKT DPO                  | GDPR / ADTAĮ atitiktis, DPIA                            |
| LKT SOC                  | Sentinel monitoring, žurnalų peržiūra, incident triage  |
| MASTERNODE diegimo lyderis | Techninis diegimas, IMPLEMENTED kontrolinių taškų garantija |
| MASTERNODE saugumo inžinierius | Saugumo skenavimas, incident response palaikymas L3  |
| NKSC                     | Incidentų priežiūra, pranešimų priėmimas                |

---

## 9. Susiję ADR'ai

Architektūriniai sprendimai, paveikiantys atitiktį:

- **ADR-001** — Multi-tenant izoliacija per PostgreSQL schemas
- **ADR-002** — AMAPI vs Headwind MDM pasirinkimas
- **ADR-003** — Šifravimas DB lygyje (AES-256-GCM)
- **ADR-010** — Audit log WORM principas
- **ADR-011** — KSRA atitikties matricos placeholder strategija
- **ADR-012** — SUPER_ADMIN tenant izoliacija
- **ADR-019** — CSRF apsauga (double-submit cookie)
- **ADR-022** — Break-glass paskyrų lokalizacija (Fazė 2)
- **ADR-024** — Microsoft Sentinel Logs Ingestion API (Fazė 2, planuojamas)
- **ADR-025** — FortiSIEM syslog RFC 5424 (Fazė 2, planuojamas)
- **ADR-026** — Entra ID SSO OIDC integracija (Fazė 2, planuojamas)

ADR'ų sąrašas atnaujinamas `DECISIONS.md` faile.

---

## 10. Versijos ir peržiūros

| Versija | Data       | Autorius    | Pakeitimai                          |
|---------|------------|-------------|-------------------------------------|
| 1.0.0   | 2026-05-11 | MASTERNODE  | Pradinė versija prieš production    |
| 2.0.0   | 2026-05-12 | MASTERNODE  | Fazė 2: papildoma SSO, SIEM, papildomos eilutės, naujas testavimo metodų stulpelis, naujas statusas `IMPLEMENTED_PARTIAL`, statusas `LKT_PROVIDED` |
| _planuojama_ | po KSRA teksto pateikimo | LKT CISO    | KSRA punktų numerių patikslinimas   |
| _planuojama_ | kasmet     | LKT CISO    | Periodinė atitikties peržiūra       |

Sekantis peržiūros terminas: **2027-05-12** (kasmetinis ciklas) arba
**ankščiau** jei keičiasi KSRA, sprendimo architektūra arba įvyksta
saugumo incidentas su lessons learned.
