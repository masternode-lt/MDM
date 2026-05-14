# MDM diegimo dienos saugumo checklist

**Atestacijos numeris:** MDM-SEC-ATT-2026-001
**Dokumentas:** Production diegimo saugumo checklist
**Data:** 2026-05-13
**Tikslinė auditorija:** LKT IT inžinieriai, MASTERNODE service delivery

---

## Apie šį dokumentą

Šis checklist'as turi būti **visiškai įvykdytas** prieš pirmąjį
MDM sprendimo paleidimą Lietuvos kalėjimų tarnybos production
aplinkoje. Kiekvienas punktas yra arba **PRIVALOMAS** (KSRA atitikčiai)
arba **REKOMENDUOJAMAS** (best practice).

**Atsakomybės pasiskirstymas:**

- **LKT IT inžinierius** — fizinė infrastruktūra, OS, tinklas
- **MASTERNODE service delivery** — aplikacijos diegimas, secrets
  rotation, pirmas paleidimas
- **LKT CISO** — galutinis priėmimas po visų punktų patikrinimo

---

## 1. Hardware ir OS lygmuo

### 1.1 Privalomi punktai

- [ ] **PRIVALOMA:** **Disko šifravimas (LUKS) įjungtas**
  ```bash
  cryptsetup luksFormat /dev/<disk>
  cryptsetup luksOpen /dev/<disk> mdm-crypt
  mkfs.ext4 /dev/mapper/mdm-crypt
  ```
- [ ] **PRIVALOMA:** **OS pilnai atnaujinta**
  ```bash
  apt update && apt full-upgrade -y
  uname -r  # patikrinti, kad branduolio versija atitinka security
            # advisory rekomendacijas
  ```
- [ ] **PRIVALOMA:** **Firewall (UFW arba iptables) sukonfigūruotas**
  ```bash
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow 22/tcp comment 'SSH (restrict to LKT VPN range)'
  ufw allow 80/tcp comment 'HTTP (redirect to HTTPS)'
  ufw allow 443/tcp comment 'HTTPS'
  ufw enable
  ```
- [ ] **PRIVALOMA:** **SSH key-based auth, root login disabled**
  ```bash
  # /etc/ssh/sshd_config:
  PermitRootLogin no
  PasswordAuthentication no
  PubkeyAuthentication yes
  ```
- [ ] **PRIVALOMA:** **fail2ban veikia**
  ```bash
  systemctl enable --now fail2ban
  fail2ban-client status sshd
  ```
- [ ] **PRIVALOMA:** **NTP sinchronizacija** (audit log timestamp'ai)
  ```bash
  timedatectl set-ntp true
  ```

### 1.2 Rekomenduojami punktai

- [ ] **REKOMENDUOJAMA:** AppArmor / SELinux mandatory access control
- [ ] **REKOMENDUOJAMA:** auditd sistemos lygmens auditavimui
- [ ] **REKOMENDUOJAMA:** unattended-upgrades automatiniam saugumo
      patch'inimui

---

## 2. Docker / Container lygmuo

- [ ] **PRIVALOMA:** Docker Engine ≥ 24 įdiegtas, daemon paleistas
- [ ] **PRIVALOMA:** Docker Compose ≥ 2.20 prieinamas
- [ ] **PRIVALOMA:** `docker info` rodo `Cgroup Version: 2` (rootless
      ar bent dedicated docker group)
- [ ] **REKOMENDUOJAMA:** Docker daemon su `userns-remap`
      konfigūruotas (UID/GID mapping iš konteinerio)
- [ ] **REKOMENDUOJAMA:** containerd image content trust (Notary v2)
      arba periodinis Trivy scan'as

---

## 3. Tinklo segmentavimas

- [ ] **PRIVALOMA:** **MDM serveris DMZ segmente** (ne LKT vidiniame
      VLAN'e)
- [ ] **PRIVALOMA:** **Outbound HTTPS** į šiuos hostus leidžiamas:
  - `*.googleapis.com` (AMAPI production režime)
  - `*.ingest.monitor.azure.com` (Sentinel forwarding)
  - `login.microsoftonline.com` (Entra ID SSO)
  - `*.dist.cloud.microsoft` (Entra ID JWKS)
- [ ] **PRIVALOMA:** **Inbound** tik portuose 80 (HTTP→HTTPS redirect) ir
      443 (HTTPS)
- [ ] **REKOMENDUOJAMA:** WAF (Web Application Firewall) priekyje —
      jei LKT turi FortiGate / pan.
- [ ] **REKOMENDUOJAMA:** IDS/IPS (Suricata / Snort) sniffing'as DMZ
      segmente
- [ ] **PRIVALOMA:** **Backup target — atskira mašina / NAS**, ne tas
      pats fizinis serveris

---

## 4. TLS sertifikatai

- [ ] **PRIVALOMA:** Domain'as su DNS A įrašu nustatytas (`mdm.lkt.lt`
      ar kitas pasirinktas)
- [ ] **PRIVALOMA:** TLS sertifikatas validus:
  - **Pasirinkimas A:** Let's Encrypt (Caddy automatika su
    `CADDY_PROFILE=production`)
  - **Pasirinkimas B:** LKT vidinė CA (jei egzistuoja) — privačiai
    pasirašytas
  - **NEGALIMA:** self-signed cert production'e
- [ ] **PRIVALOMA:** TLS 1.2 ir 1.3 only, TLS 1.0/1.1/SSL3 disabled
      (Caddy default veikia)
- [ ] **PRIVALOMA:** Strong ciphers tik (AES-GCM, ChaCha20-Poly1305) —
      Caddy default
- [ ] **REKOMENDUOJAMA:** **HSTS preload submission** jei `mdm.lkt.lt`
      bus public — https://hstspreload.org/
- [ ] **REKOMENDUOJAMA:** Sertifikato expiration alerting per
      `/healthz` ir Sentinel

---

## 5. Aplikacijos secrets

- [ ] **PRIVALOMA:** **Visi secrets sugeneruoti iš naujo** (ne default'ai
      iš `.env.example`):
  ```bash
  openssl rand -base64 32  # JWT_ACCESS_SECRET
  openssl rand -base64 32  # JWT_REFRESH_SECRET
  openssl rand -base64 32  # ENCRYPTION_KEY
  openssl rand -base64 24 | tr -d '=+/'  # POSTGRES_PASSWORD
  ```
- [ ] **PRIVALOMA:** **`.env` failo permisijos 600, owner root**
  ```bash
  chown root:root /opt/mdm/.env
  chmod 600 /opt/mdm/.env
  ```
- [ ] **PRIVALOMA:** **SMTP credentials** sukonfigūruoti (jei naudojamas
      email notifikacijoms — slaptažodžių keitimo flow, alerts)
- [ ] **REKOMENDUOJAMA:** Secrets saugomi atskirame secrets manager'yje
      (HashiCorp Vault, Bitwarden, KeePass) **be** plaintext .env

---

## 6. Database

- [ ] **PRIVALOMA:** **Aplikacija paleidžiama kaip ne-SUPERUSER role'as**
      (WORM apsaugai aktyvi):
  ```sql
  CREATE ROLE mdm_app WITH LOGIN PASSWORD '<from secret>';
  GRANT CONNECT ON DATABASE mdm TO mdm_app;
  GRANT USAGE ON SCHEMA public TO mdm_app;
  GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO mdm_app;
  GRANT UPDATE, DELETE ON public.platform_tenants, public.platform_users TO mdm_app;
  -- audit_log lentelėms — TIK SELECT, INSERT (jokio UPDATE/DELETE)
  ```
- [ ] **PRIVALOMA:** **`DATABASE_SSL=true`** jei DB ne tame pačiame host'e
- [ ] **PRIVALOMA:** **`DATABASE_CA_CERT_PATH`** nustatytas, jei
      `DATABASE_SSL=true` (FINDING-001)
- [ ] **REKOMENDUOJAMA:** PostgreSQL `pg_hba.conf` su `hostssl ... cert`
      jei naudojama klientų sertifikatų autentifikacija

---

## 7. Backup

- [ ] **PRIVALOMA:** **GPG asimetrinis raktas sugeneruotas** (RSA 4096):
  ```bash
  gpg --full-generate-key  # RSA 4096
  gpg --export <key-id> > /opt/mdm/secrets/backup-public.gpg
  gpg --export-secret-keys <key-id> > /opt/mdm/secrets/backup-private.gpg
  ```
- [ ] **PRIVALOMA:** **`BACKUP_GPG_RECIPIENT`** nustatytas `.env`'e
- [ ] **PRIVALOMA:** **Privatus raktas saugomas atskirai nuo backup'o**
      (offline seif'as, HW token YubiKey/Nitrokey, ar LKT key escrow)
- [ ] **PRIVALOMA:** **Pirmas backup atliktas ir validuotas**:
  ```bash
  make backup
  make restore F=backup-<timestamp>.sql.gpg  # į dev/staging
  ```
- [ ] **REKOMENDUOJAMA:** Backup retention testuotas — `BACKUP_RETENTION_DAYS=30` default'as veikia

---

## 8. SIEM (Microsoft Sentinel)

- [ ] **PRIVALOMA:** **Sentinel DCR (Data Collection Rule) sukurta**
      Azure portale su `MDM_AuditLog_CL` custom log table
- [ ] **PRIVALOMA:** **Service Principal turi tik `Monitoring Metrics
      Publisher` role** ant DCR'o (ne global'us)
- [ ] **PRIVALOMA:** **DCR Immutable ID, DCE endpoint** sukonfigūruoti
      per UI: `PUT /api/tenants/<slug>/siem/configs/sentinel`
- [ ] **PRIVALOMA:** **Test connection sėkmingas**:
  ```bash
  POST /api/tenants/<slug>/siem/test-connection { "adapterName": "sentinel" }
  ```
- [ ] **PRIVALOMA:** **12 analytics rules importuotos** iš
      `docs/sentinel-analytics-rules.yaml` į Sentinel Content Hub
- [ ] **REKOMENDUOJAMA:** Sentinel Workbook'as su LKT specifika dashboard
- [ ] **REKOMENDUOJAMA:** SOC analitikų prieigos Sentinel'e nustatytos

---

## 9. Entra ID SSO

- [ ] **PRIVALOMA:** **Entra ID Application registered** (App
      Registration) su:
  - Redirect URI: `https://mdm.lkt.lt/api/auth/oidc/callback`
  - API permissions: `openid email profile` (delegated, **ne** application
    level)
  - Client secret sugeneruotas (saugomas DB šifruotai per
    `PATCH /api/auth/oidc/config`)
- [ ] **PRIVALOMA:** **Allowed groups sukonfigūruotos** — Entra ID
      security groups, kurios gali jungtis per SSO
- [ ] **PRIVALOMA:** **Group → role mappings sukurti** (TENANT_ADMIN,
      TENANT_OPERATOR, TENANT_VIEWER)
- [ ] **PRIVALOMA:** **`mode='enabled'`** SSO config'e
- [ ] **PRIVALOMA:** **Break-glass test'as atliktas**: SUPER_ADMIN
      lokalus login veikia net su SSO=enabled

---

## 10. Pirmasis paleidimas

- [ ] **PRIVALOMA:** **`make env`** — sugeneruoti `.env` su atsitiktiniais
      secrets
- [ ] **PRIVALOMA:** **`make init`** — DB migracijos + super-admin
      bootstrap
- [ ] **PRIVALOMA:** **`make up`** — visi konteineriai paleisti
- [ ] **PRIVALOMA:** **`make ps`** rodo visus servisus `(healthy)`
- [ ] **PRIVALOMA:** **`curl -k https://localhost/healthz`** grąžina 200
- [ ] **PRIVALOMA:** **Pirmas SUPER_ADMIN slaptažodis** spausdinamas
      backend logą — **pažymėti ir nedelsiant pakeisti** per UI
- [ ] **PRIVALOMA:** **MFA įjungta SUPER_ADMIN paskyrai** prieš pirmą
      log-out
- [ ] **PRIVALOMA:** **Pirmas tenant sukurtas** per UI:
      `POST /api/platform/tenants { "slug": "lkt-prod", ... }`

---

## 11. Stebėsena ir alerting

- [ ] **PRIVALOMA:** **Healthcheck'ai aktyvūs** ir stebimi:
  - `/healthz` (liveness — pati aplikacija paleista)
  - `/readyz` (readiness — DB + Redis pasiekiami)
- [ ] **PRIVALOMA:** **Sentinel analytics rules veikia** (12 vnt.):
  - mdm-failed-logins-burst
  - mdm-account-lockouts-spike
  - mdm-privilege-escalation
  - mdm-mfa-disabled
  - mdm-tenant-crud
  - mdm-audit-export
  - mdm-cross-tenant-attempt
  - mdm-worm-violation
  - mdm-sso-disallowed-group
  - mdm-device-wipe-bulk
  - mdm-policy-deleted
  - mdm-role-escalation
- [ ] **REKOMENDUOJAMA:** Prometheus + Grafana pridėtinė stebėsena
      (alternatyva Sentinel'ui smulkiems metrics)

---

## 12. Dokumentacijos perdavimas

- [ ] **PRIVALOMA:** **LKT IT komandai perduoti** šie dokumentai:
  - `RUNBOOK.md` — operacinės procedūros
  - `docs/saugumas-nksc.md` — KSRA atitikties matrica
  - `docs/incidentu-procedura.md` — incident handling
  - `docs/atestacija/*` — visi atestacijos dokumentai
  - `security-review/atestacija.pdf` — pasirašytas atestacijos aktas
- [ ] **PRIVALOMA:** **LKT IT komandos apmokymas** atliktas:
  - Pirma diena: architektūros apžvalga, deployment
  - Antra diena: operacijos (backup, restore, audit export)
  - Trečia diena: incident response simuliacija
- [ ] **REKOMENDUOJAMA:** **SLA / Support agreement** su MASTERNODE
      pasirašytas

---

## 13. Galutinis priėmimas

- [ ] **CISO patvirtinimas:** visi PRIVALOMA punktai įvykdyti
- [ ] **IT vadovas patvirtinimas:** dokumentacija perduota, komanda apmokyta
- [ ] **Pirmasis pen-test'as** užsakytas / atliktas (žr.
      `penetration-test-rekomendacijos.md`)
- [ ] **Production paleidimo aktas** pasirašytas

---

**Pasirašymas po pilno checklist'o įvykdymo:**

| Vaidmuo | Vardas, pavardė | Parašas | Data |
|---|---|---|---|
| LKT IT inžinierius | ________________ | ________________ | ________________ |
| MASTERNODE service delivery | ________________ | ________________ | ________________ |
| LKT IT vadovas | ________________ | ________________ | ________________ |
| LKT CISO | ________________ | ________________ | ________________ |

---

**Šio checklist'o vykdymas yra įrodymas, kad MDM sprendimas yra
parengtas saugiam paleidimui Lietuvos kalėjimų tarnybos production
aplinkoje.**
