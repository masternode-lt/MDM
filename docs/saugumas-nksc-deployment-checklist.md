# MDM sprendimo diegimo saugumo checklist'as

**Skirta:** LKT IT vadovui, LKT CISO, MASTERNODE diegimo lyderiui

**Susiję dokumentai:**
- [saugumas-nksc.md](./saugumas-nksc.md) — pilna KSRA matrica
- [saugumas-nksc-santrauka.md](./saugumas-nksc-santrauka.md) — vykdomoji santrauka
- [saugumas-nksc-gap-analize.md](./saugumas-nksc-gap-analize.md) — gap analizė
- [diegimas.md](./diegimas.md) — techninė diegimo dokumentacija
- [dr-planas.md](./dr-planas.md) — DR planas
- [incidentu-procedura.md](./incidentu-procedura.md) — incidentų procedūra

**Versija:** 2.0.0
**Data:** 2026-05-12

---

## Įvadas

Šis checklist'as yra **LKT atsakingo asmens diegimo įrankis**. Kiekvienas
punktas turi:

- **[ ]** Checkbox'ą
- **Atsakingas:** Kas atlieka veiksmą
- **Tikrintojas:** Kas patvirtina atlikimą (skirtingo nuo atsakingo —
  4-akių principas)
- **Įrodymas:** Konkretus artefaktas, kuris patvirtina atlikimą
  (screenshot, audit įrašas, dokumentas)

**Pasirašymai būtini** kiekvienai sekcijai prieš pereinant į
sekančią fazę.

---

## A. Prieš diegiant (savaitę prieš)

### A.1 TLS sertifikatas ir DNS

- [ ] **A.1.1** Production domeno `mdm.lkt.lt` (arba LKT pasirinktas)
  DNS A įrašas rodo į production serverio IP
  - **Atsakingas:** LKT DNS administratorius
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** `dig mdm.lkt.lt +short` rezultatas su screenshot'u
- [ ] **A.1.2** Apsisprendžia dėl TLS sertifikato strategijos:
  Let's Encrypt (default, ACME) ARBA LKT vidaus CA sertifikatas
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Sprendimo dokumentas
- [ ] **A.1.3** Jei Let's Encrypt — egress firewall leidžia outbound
  `acme-v02.api.letsencrypt.org:443`
  - **Atsakingas:** LKT tinklo administratorius
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** `curl -v https://acme-v02.api.letsencrypt.org/directory`
    iš production serverio
- [ ] **A.1.4** Jei LKT vidaus CA — sertifikatas (5 metai galiojimas)
  parengtas; key ir cert failai saugomi `/etc/ssl/mdm/`
  - **Atsakingas:** LKT CA administratorius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `openssl x509 -in /etc/ssl/mdm/cert.pem -text -noout`
    rezultatas

### A.2 Disko šifravimas (LUKS)

- [ ] **A.2.1** Production serverio root partition (arba bent `/var/lib`
  ir `/backups` volumes) šifruojami LUKS'u (`aes-xts-plain64`,
  512-bit key)
  - **Atsakingas:** LKT sistemos administratorius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `cryptsetup status cryptroot` su screenshot'u
- [ ] **A.2.2** LUKS slaptažodis saugomas LKT seife (KeePass su
  offline backup'u)
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT generalinis direktorius (sealed envelope)
  - **Įrodymas:** Seifo registracijos žurnalas
- [ ] **A.2.3** Jei TPM 2.0 yra — TPM-based unlock konfigūruojamas
  papildomai (be slaptažodžio boot'o metu); slaptažodis lieka
  backup'ui
  - **Atsakingas:** LKT sistemos administratorius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `systemd-cryptenroll --tpm2-device=auto` output'as
- **Susiję LKT TIS:** `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`

### A.3 GPG raktai backup'ams

- [ ] **A.3.1** RSA 4096 GPG raktų pora sugeneruota MDM backup'ams
  (`gpg --full-generate-key`, expires: 5 metai)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `gpg --list-keys` su key fingerprint'u
- [ ] **A.3.2** Viešas raktas eksportuotas ir įdėtas į production
  serverį (`/etc/mdm/gpg/backup-public.asc`)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** `gpg --import` rezultatas; fingerprint sutampa
- [ ] **A.3.3** Privatus raktas eksportuotas, šifruotas slaptažodžiu,
  saugomas LKT seife (du fiziniai backup'ai skirtingose lokacijose)
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT generalinis direktorius
  - **Įrodymas:** Seifo registracijos žurnalas; raktų inventoriaus
    įrašas
- **Susiję LKT TIS:** `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`,
  `reference/11.1-3_priedai.xlsx` (kriptografinių priemonių inventorius)

### A.4 Off-site backup destinacija

- [ ] **A.4.1** Off-site backup destinacija parinkta (LKT NAS kitoje
  lokacijoje ARBA šifruotas S3-compatible storage)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Sprendimo dokumentas; storage credentials saugomi
    LKT seife
- [ ] **A.4.2** SSH key access (rsync atveju) arba IAM credentials
  (S3 atveju) parengti
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** `ssh -i /etc/mdm/keys/backup.key user@nas.lkt.lt
    'echo OK'` arba `aws s3 ls s3://lkt-mdm-backups/`

### A.5 SIEM (Microsoft Sentinel) parengtis

- [ ] **A.5.1** Azure Sentinel licencija aktyvuota LKT tenant'e
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT SOC vadovas
  - **Įrodymas:** Azure portal screenshot
- [ ] **A.5.2** Log Analytics workspace sukurta (rekomenduojama:
  `lkt-mdm-logs-prod`)
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Workspace ID su screenshot'u
- [ ] **A.5.3** Data Collection Endpoint (DCE) sukurtas; regionas —
  West Europe (GDPR)
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** DCE endpoint URL
- [ ] **A.5.4** Custom log table `MDM_AuditLog_CL` sukurta su DCR;
  schema atitinka `docs/sentinel-setup.md` apibrėžtą
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** DCR YAML eksportas
- [ ] **A.5.5** Entra ID Service Principal sukurtas (`mdm-sentinel-ingestion`);
  client secret sugeneruotas; saugomas LKT seife
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Service Principal Object ID; secret saugojimo registras
- [ ] **A.5.6** Service Principal'ui priskirtas `Monitoring Metrics
  Publisher` role ant DCR
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT SOC
  - **Įrodymas:** Azure IAM screenshot
- **Susiję LKT TIS:** `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`,
  `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`

### A.6 Entra ID SSO parengtis

- [ ] **A.6.1** Apsisprendžia dėl SSO aktyvavimo (rekomenduojama
  LKT M365 ekosistemai)
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Sprendimo dokumentas
- [ ] **A.6.2** Entra ID App Registration sukurta (`mdm-sso`); redirect
  URI: `https://mdm.lkt.lt/auth/oidc/callback`
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** App ID su screenshot'u
- [ ] **A.6.3** Client secret sugeneruotas; saugomas LKT seife
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Secret saugojimo registras
- [ ] **A.6.4** Entra ID security groups paruoštos (`mdm-tenant-admins`,
  `mdm-tenant-operators`, `mdm-tenant-viewers`)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Group Object ID lentelė
- **Susiję LKT TIS:** `reference/14.Prieigu_valdymo_tvarka.docx`

### A.7 Tinklo konfigūracija

- [ ] **A.7.1** LKT firewall (FortiGate / pan.) outbound whitelist:
  `*.googleapis.com:443`, `acme-v02.api.letsencrypt.org:443`,
  `*.ingest.monitor.azure.com:443`, NTP serveris, SMTP TLS
  - **Atsakingas:** LKT tinklo administratorius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Firewall taisyklių dump'as
- [ ] **A.7.2** Inbound firewall taisyklės: 80, 443 iš interneto;
  SSH (22) tik iš admin LAN /24
  - **Atsakingas:** LKT tinklo administratorius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `nmap` skenavimas iš išorinio IP
- [ ] **A.7.3** NTP serveris parinktas (LKT vidaus NTP arba
  `pool.ntp.org`); chrony sukonfigūruotas; drift < 100 ms
  - **Atsakingas:** LKT sistemos administratorius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `chronyc tracking` output'as
- **Susiję LKT TIS:** `reference/01.TIS_kibernetinio_saugumo_politika.docx`

### A.8 NKSC kontaktinė informacija

- [ ] **A.8.1** Pagrindinis NKSC kontaktinis asmuo paskirtas (LKT
  CISO arba IT vadovas) su 24/7 telefonu
  - **Atsakingas:** LKT generalinis direktorius (įsakymas)
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** LKT vidinis įsakymas
- [ ] **A.8.2** Pakaitinis kontaktinis asmuo paskirtas
  - **Atsakingas:** LKT generalinis direktorius (įsakymas)
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** LKT vidinis įsakymas
- [ ] **A.8.3** `docs/incidentu-procedura.md` 4 skiltis atnaujinta
  su LKT pateiktais kontaktais (vardai, pavardės, telefonai, el. paštai)
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Updated dokumentas git commit'u
- **Susiję LKT TIS:** `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx`

### A.9 LKT vartotojų sąrašas

- [ ] **A.9.1** LKT IT vadovas suformuluoja pirmų vartotojų sąrašą:
  - SUPER_ADMIN: 1 asmuo (LKT CISO) + 1 backup (LKT IT vadovas)
  - TENANT_ADMIN per tenant: 1–2 asmenys
  - TENANT_OPERATOR per tenant: pagal poreikį
  - TENANT_VIEWER per tenant: pagal poreikį
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** CSV sąrašas su email, role, tenant
- **Susiję LKT TIS:** `reference/14.Prieigu_valdymo_tvarka.docx`

### A.10 Pasirašymas (A fazė)

| Asmuo | Vaidmuo | Parašas | Data |
|-------|---------|---------|------|
| _____________ | LKT IT vadovas | _____________ | _____________ |
| _____________ | LKT CISO | _____________ | _____________ |

---

## B. Diegimo dieną

### B.1 Secrets generavimas

- [ ] **B.1.1** `ENCRYPTION_KEY` sugeneruotas (`openssl rand -base64 32`);
  įrašytas į `.env`; raktas saugomas LKT seife
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `.env` failo SHA-256 hash'as
- [ ] **B.1.2** `JWT_SECRET` ir `REFRESH_TOKEN_SECRET` sugeneruoti
  (`openssl rand -base64 64`)
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `.env` failo SHA-256 hash'as
- [ ] **B.1.3** `DB_PASSWORD` ir `REDIS_PASSWORD` sugeneruoti
  (16+ simbolių, atsitiktinai)
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** `.env` failo SHA-256 hash'as
- [ ] **B.1.4** `.env` failas turi 0600 teisėmis; nuosavybė `mdm:mdm`
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** `ls -la .env` output'as

### B.2 Containers paleidimas

- [ ] **B.2.1** `make up` arba `docker compose up -d` paleidžia visus
  servisus (caddy, backend, frontend, postgres, redis, backup)
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** `docker compose ps` output'as su visais `healthy`
- [ ] **B.2.2** Healthcheck'ai žali:
  - `curl -k https://mdm.lkt.lt/healthz` → 200 OK
  - `curl -k https://mdm.lkt.lt/readyz` → 200 OK
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Curl output'as
- [ ] **B.2.3** TLS sertifikatas išduotas (Let's Encrypt ar LKT CA);
  HSTS, CSP, X-Frame-Options antraštės pateikiamos
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `curl -I https://mdm.lkt.lt` output'as; `testssl.sh
    mdm.lkt.lt` rezultatas (A ar A+ pažymys)

### B.3 Pirmas SUPER_ADMIN

- [ ] **B.3.1** Pirmas SUPER_ADMIN sukurtas per `make bootstrap` arba
  `npm run bootstrap` su email iš LKT IT vadovo
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Audit įrašas `USER_CREATED` su SUPER_ADMIN role
- [ ] **B.3.2** Pirmas slaptažodis pakeistas per UI pirmą prisijungimą
  (≥14 simbolių, atitinka politiką)
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Audit įrašas `PASSWORD_CHANGED`
- [ ] **B.3.3** MFA (TOTP) įjungta SUPER_ADMIN paskyrai; QR užfiksuotas
  authenticator app'e (rekomenduojama: Microsoft Authenticator,
  Google Authenticator); recovery kodai saugomi LKT seife
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Audit įrašas `MFA_ENABLED`; recovery kodų registracija
    seife
- **Susiję LKT TIS:** `reference/14.Prieigu_valdymo_tvarka.docx`

### B.4 SSO konfigūracija (jei aktyvuota)

- [ ] **B.4.1** SSO konfigūracija įrašyta UI (`/platform/sso`):
  TENANT_ID, CLIENT_ID, CLIENT_SECRET, REDIRECT_URI
  - **Atsakingas:** LKT CISO (kaip SUPER_ADMIN)
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Audit įrašas `SSO_CONFIGURED`
- [ ] **B.4.2** Group-to-role mapping įvestas (Entra ID Group Object ID
  → MDM rolė)
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** UI screenshot mapping lentelės
- [ ] **B.4.3** Test login per SSO atliktas; vartotojas su Entra ID
  grupe sukurtas (JIT) su teisinga role
  - **Atsakingas:** LKT IT vadovas (test paskyra)
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Audit įrašas `USER_JIT_PROVISIONED`

### B.5 SIEM konfigūracija

- [ ] **B.5.1** Sentinel konfigūracija įrašyta UI (`/admin/siem`):
  TENANT_ID, CLIENT_ID, CLIENT_SECRET, DCE_ENDPOINT, DCR_IMMUTABLE_ID,
  STREAM_NAME
  - **Atsakingas:** LKT SOC + LKT CISO
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** Audit įrašas `SIEM_CONFIGURED`
- [ ] **B.5.2** "Test Connection" mygtukas paspaustas; sėkmingas
  rezultatas (latency < 500 ms)
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** UI screenshot su success/latency
- [ ] **B.5.3** Pirmas test event forward'inamas į Sentinel; patvirtinta
  KQL query: `MDM_AuditLog_CL | take 10`
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Sentinel screenshot su query result
- **Susiję LKT TIS:** `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`,
  `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`

### B.6 Pirmas tenant'as

- [ ] **B.6.1** Pirmas tenant'as sukurtas (pvz., `lkt-vilnius`,
  `lkt-kaunas`)
  - **Atsakingas:** LKT CISO (kaip SUPER_ADMIN)
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Audit įrašas `TENANT_CREATED`
- [ ] **B.6.2** Pirmas TENANT_ADMIN sukurtas tenant'e; el. pašto
  invitation gauta; pirmas prisijungimas atliktas; MFA įjungta
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Audit įrašai `USER_CREATED`, `MFA_ENABLED`
- [ ] **B.6.3** AMAPI service account JSON įkeltas (LKT esamas Google
  Workspace su Android Management API arba naujas projektas)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** Audit įrašas `AMAPI_SA_UPLOADED`

### B.7 Pasirašymas (B fazė)

| Asmuo | Vaidmuo | Parašas | Data |
|-------|---------|---------|------|
| _____________ | MASTERNODE diegimo lyderis | _____________ | _____________ |
| _____________ | LKT CISO | _____________ | _____________ |
| _____________ | LKT IT vadovas | _____________ | _____________ |

---

## C. Po diegimo (D+1 iki D+7)

### C.1 Pirmas backup'as

- [ ] **C.1.1** Backup cron pirmą kartą paleistas (D+1, 02:00 Europe/Vilnius);
  failas sukurtas `/backups/backup-YYYYMMDD-020000.sql.gpg`
  - **Atsakingas:** LKT IT vadovas (stebėjimas)
  - **Tikrintojas:** MASTERNODE diegimo lyderis
  - **Įrodymas:** `ls -lh /backups/` output'as
- [ ] **C.1.2** SHA-256 hash failo egzistuoja; `sha256sum -c
  backup-*.sql.gpg.sha256` pavyko
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** SHA-256 verifikacijos output'as
- [ ] **C.1.3** Dry-run restore atliktas į staging stendą; visos
  lentelės atstatytos; sėkmingas
  - **Atsakingas:** MASTERNODE diegimo lyderis
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Restore log'as; `psql -c "\dt"` output'as
- [ ] **C.1.4** Off-site rsync pavyko; failas pasiekiamas off-site
  destinacijoje
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Off-site `ls -lh` output'as
- **Susiję LKT TIS:** `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`

### C.2 SIEM forwarding patvirtinimas

- [ ] **C.2.1** Per pirmas 24 val. Sentinel'e gauta ≥ 50 audit įrašų
  (login, MFA setup, tenant create, ir t.t.)
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Sentinel KQL: `MDM_AuditLog_CL | summarize count()
    by Action`
- [ ] **C.2.2** Analytics rules importuotos (10+ YAML failai); aktyvuotos
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Sentinel Analytics rules sąrašas (screenshot)
- [ ] **C.2.3** Test incident sugeneruotas (5 failed login bandymai);
  Sentinel Incident sukurtas; el. pašto alert gautas
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Sentinel Incident screenshot; alert email
- **Susiję LKT TIS:** `reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`

### C.3 Audit eksportas

- [ ] **C.3.1** Pirmas audit eksportas atliktas per UI; CSV + JSON +
  SHA-256 manifest failas sukurtas
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Eksporto failo dydis ir hash'as
- [ ] **C.3.2** Manifest SHA-256 verifikacija pavyko; chain-of-custody
  patvirtinta
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Verifikacijos output'as
- **Susiję LKT TIS:** `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`

### C.4 Monitoring dashboards

- [ ] **C.4.1** UI dashboard rodo pirmus įrenginius (jei enrollment
  pradėtas)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** UI screenshot
- [ ] **C.4.2** Prometheus metrics endpoint (`/metrics`) pasiekiamas
  iš LKT vidaus monitoringo (jei taikoma)
  - **Atsakingas:** LKT SOC / monitoringo komanda
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** `curl http://localhost:9090/metrics` output'as
- [ ] **C.4.3** Sentinel Workbook (`MDM Overview`) sukurta arba
  importuota; rodo key metrikus (logins/h, failed logins, devices online)
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Workbook screenshot

### C.5 Security skenavimas

- [ ] **C.5.1** `testssl.sh mdm.lkt.lt` paleistas; pažymys A ar A+
  - **Atsakingas:** MASTERNODE saugumo inžinierius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** testssl.sh HTML ataskaita
- [ ] **C.5.2** `nmap -sV -p- mdm.lkt.lt` paleistas iš išorinio IP;
  atviri tik 80, 443
  - **Atsakingas:** MASTERNODE saugumo inžinierius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** nmap output'as
- [ ] **C.5.3** OWASP ZAP baseline scan'as paleistas; rezultatai
  peržiūrėti
  - **Atsakingas:** MASTERNODE saugumo inžinierius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** ZAP HTML ataskaita
- **Susiję LKT TIS:** `reference/08.Tinklu_ir_IS_isigijimo.docx`

### C.6 Pasirašymas (C fazė)

| Asmuo | Vaidmuo | Parašas | Data |
|-------|---------|---------|------|
| _____________ | LKT IT vadovas | _____________ | _____________ |
| _____________ | LKT CISO | _____________ | _____________ |
| _____________ | LKT SOC vadovas | _____________ | _____________ |

---

## D. Mėnesio review (D+30)

### D.1 Backup testavimas

- [ ] **D.1.1** Pirmas mėnesinis dry-run restore atliktas; sėkmingas
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Restore log'as su timestamp'u
- [ ] **D.1.2** Off-site backup retencija peržiūrėta (≥ 30 d.
  lokaliai, off-site target'as auga)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** `du -sh /backups` ir off-site equivalent
- **Susiję LKT TIS:** `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`

### D.2 Licencijų patvirtinimai

- [ ] **D.2.1** Microsoft Sentinel licencijos naudojimas peržiūrėtas
  (GB/dieną); biudžetas patvirtintas
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Azure Cost Management screenshot
- [ ] **D.2.2** AMAPI quota naudojimas peržiūrėtas (jei pasiekia 80%
  — eskaluoti Google ar parinkti naują projektą)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** MASTERNODE
  - **Įrodymas:** GCP quota dashboard
- [ ] **D.2.3** Let's Encrypt sertifikato renewal patikrintas; Caddy
  log'ai patvirtina auto-renewal (≥ 30 d. iki expiration)
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** MASTERNODE
  - **Įrodymas:** Caddy log'as; `openssl x509 -noout -dates`

### D.3 Security skenavimas (kartotinis)

- [ ] **D.3.1** Trivy ant esamų containerių paleistas; rezultatai
  peržiūrėti
  - **Atsakingas:** MASTERNODE saugumo inžinierius
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Trivy JSON ataskaita
- [ ] **D.3.2** `npm audit` ant backend ir frontend; HIGH/CRITICAL
  findings — patch'inami
  - **Atsakingas:** MASTERNODE dev team
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** npm audit output'as
- [ ] **D.3.3** Renovate atsiliepia kasdien; D+30 PR'ai peržiūrėti,
  ne-blocking atnaujinimai merged
  - **Atsakingas:** MASTERNODE dev team
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Renovate dashboard screenshot
- **Susiję LKT TIS:** `reference/08.Tinklu_ir_IS_isigijimo.docx`

### D.4 Vartotojų aktyvumas

- [ ] **D.4.1** Vartotojų aktyvumas peržiūrėtas; neaktyvūs vartotojai
  (>30 d. be login) pažymėti deaktyvavimui
  - **Atsakingas:** LKT IT vadovas
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** UI vartotojų sąrašas + last_login_at
- [ ] **D.4.2** Audit eksportas mėnesinis; saugomas LKT TIS žurnale
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT IT vadovas
  - **Įrodymas:** Eksporto failo lokacija
- **Susiję LKT TIS:** `reference/14.Prieigu_valdymo_tvarka.docx`,
  `reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`

### D.5 SIEM patikra

- [ ] **D.5.1** Sentinel forwarding statistika: 99%+ įrašų sėkmingai
  forward'inta; DLQ tuščia arba peržiūrėta
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** MASTERNODE
  - **Įrodymas:** UI SIEM statistikos screenshot
- [ ] **D.5.2** Analytics rules false-positive rate peržiūrėtas;
  tuning atliktas (jei reikia)
  - **Atsakingas:** LKT SOC
  - **Tikrintojas:** LKT CISO
  - **Įrodymas:** Sentinel Incidents sąrašas (closed: true positive
    / false positive ratio)

### D.6 Incidentų peržiūra

- [ ] **D.6.1** Per pirmą mėnesį incidentų buvo: ___ (skaičius);
  klasifikacija peržiūrėta
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT generalinis direktorius
  - **Įrodymas:** Incidentų žurnalas
- [ ] **D.6.2** Lessons learned dokumentas atnaujintas; procedūros
  pakeitimai (jei reikia) padaryti
  - **Atsakingas:** LKT CISO
  - **Tikrintojas:** LKT generalinis direktorius
  - **Įrodymas:** Atnaujinto `docs/incidentu-procedura.md`
    versija
- **Susiję LKT TIS:** `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx`

### D.7 Pasirašymas (D fazė — mėnesinis review)

| Asmuo | Vaidmuo | Parašas | Data |
|-------|---------|---------|------|
| _____________ | LKT IT vadovas | _____________ | _____________ |
| _____________ | LKT CISO | _____________ | _____________ |
| _____________ | LKT SOC vadovas | _____________ | _____________ |
| _____________ | LKT generalinis direktorius | _____________ | _____________ |

---

## E. Kvartalinis review (D+90, D+180, D+270, D+365)

Pagal LKT TIS Stebėsenos ir vertinimo tvarką
(`reference/09.KSVV_stebesenos_ir_vertinimo_tvarka.docx`).

- [ ] **E.1** Visi mėnesiniai checklist'ai (D.1–D.6) sutaupyti
  trijuose praeitose ciklose
- [ ] **E.2** GAP analizė peržiūrėta (`saugumas-nksc-gap-analize.md`);
  uždarytų gap'ų pažymėjimas
- [ ] **E.3** Risk register peržiūrėtas (`docs/rizikos-registras-sablonas.md`);
  rizikos vertinimo atnaujinimas
- [ ] **E.4** Vartotojų prieigų peržiūra (kas 6 mėn. — D+180, D+365)
- [ ] **E.5** Pen-test ataskaita (D+90 arba D+180); remediation
  patvirtinta
- [ ] **E.6** KSRA atitikties auditas (kasmet — D+365); NKSC arba
  trečios šalies auditorius

---

## F. Avariniai veiksmai

Jeigu diegimo metu **kokia nors P0 punktas neįvykdomas** — diegimas
**stabdomas** iki problemos pašalinimo. Avariniai kontaktai:

- **LKT IT vadovas:** _____________ (telefonas)
- **LKT CISO:** _____________ (telefonas)
- **MASTERNODE 24/7 dispatcher:** _____________ (telefonas)
- **NKSC budėjimo tarnyba:** _____________ (telefonas) — pagal
  https://www.nksc.lt

---

## G. Pasirašymai (galutiniai — production paleidimas)

Po visų A, B, C fazių sėkmingo užbaigimo MDM sprendimas oficialiai
perduodamas LKT eksploatacijai.

| Vaidmuo | Vardas, pavardė | Parašas | Data |
|---------|------------------|---------|------|
| LKT generalinis direktorius | _____________ | _____________ | _____________ |
| LKT CISO | _____________ | _____________ | _____________ |
| LKT IT vadovas | _____________ | _____________ | _____________ |
| LKT DPO | _____________ | _____________ | _____________ |
| MASTERNODE projekto vadovas | _____________ | _____________ | _____________ |

**Production paleidimo data:** _____________

**Sekanti kvartalinė review data:** _____________ (D+90)

**Sekantis KSRA atitikties auditas:** _____________ (D+365)
