# Diegimo vadovas

**Tikslinė auditorija:** MASTERNODE diegimo inžinierius, LKT IT komanda
**Trukmė:** ~ 4 val. (pirmas diegimas), ~ 30 min. (atstatymas iš backup'o)

---

## 1. Sisteminiai reikalavimai

### 1.1 Aparatinė įranga (minimalūs)

| Resursas    | Minimalus | Rekomenduojamas | Pastabos                                 |
|-------------|-----------|-----------------|------------------------------------------|
| CPU         | 4 vCPU    | 8 vCPU          | x86_64, AES-NI palaikymas privalomas     |
| RAM         | 8 GB      | 16 GB           | Postgres + Redis cache, Node procesai    |
| Disko vieta | 50 GB SSD | 200 GB NVMe SSD | DB + audit + backup'ai (30 d. retencija) |
| Tinklas     | 100 Mbps  | 1 Gbps          | Outbound HTTPS į googleapis.com          |

### 1.2 Programinė įranga

| Komponentas       | Versija (min.) | Patikrinimas                |
|-------------------|----------------|-----------------------------|
| Operacinė sistema | Ubuntu 22.04 LTS / 24.04 LTS | `lsb_release -a` |
| Docker Engine     | 24.0+          | `docker --version`          |
| Docker Compose    | 2.20+ (plugin) | `docker compose version`    |
| Git               | 2.34+          | `git --version`             |
| openssl           | 3.0+           | `openssl version`           |
| GPG               | 2.2+ (backup šifravimui) | `gpg --version`   |
| make              | 4.3+           | `make --version`            |

Rekomenduojama OS — **Ubuntu Server 24.04 LTS** (Noble Numbat), nes
turi ilgalaikę palaikymo garantiją iki 2029 m. ir validuotus saugumo
atnaujinimus.

---

## 2. Operacinės sistemos paruošimas

### 2.1 Bazinis paketų atnaujinimas

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git make openssl gnupg2 ufw fail2ban unattended-upgrades
sudo systemctl enable --now unattended-upgrades
```

### 2.2 LUKS disko šifravimas

Sprendimas šifruoja jautrius laukus aplikacijos lygmenyje (AES-256-GCM,
ADR-003), tačiau **viso disko šifravimas** taip pat privalomas pagal
KSRA kriptografijos reikalavimus ir LKT TIS dokumentą
`reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`.

Jei diegimas naujoje mašinoje:

1. Per Ubuntu Server diegimo vedlį pasirinkite **Custom storage layout**.
2. Pažymėkite **Encrypt the LVM group with LUKS**.
3. Įveskite stiprų passphrase (≥ 20 simbolių, atsitiktinis).
4. Passphrase saugomas LKT pasitikėtoje slaptažodžių saugykloje (pvz.,
   Bitwarden organizational vault arba HashiCorp Vault), ne lokaliai.

Jei diegimas jau veikiančioje mašinoje (post-install) — LUKS pridėjimas
neįmanomas be perpartitionavimo. Šiuo atveju:

- Pereikite į naują serverį su LUKS arba
- Migruokite duomenis į šifruotą skaidinį per `cryptsetup luksFormat`
  ir `rsync` (žr. Ubuntu oficialią dokumentaciją).

### 2.3 UFW firewall

Leidžiame **tik** būtinus portus:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing

# SSH — tik iš LKT admin tinklo segmento (placeholder CIDR)
sudo ufw allow from 10.0.0.0/24 to any port 22 proto tcp comment 'SSH iš LKT admin LAN'

# HTTPS — viešas
sudo ufw allow 443/tcp comment 'MDM portalas'

# HTTP — tik ACME challenge (production profilis); local profilyje irgi reikalingas redirect'ui
sudo ufw allow 80/tcp comment 'ACME HTTP-01 + HTTP→HTTPS redirect'

sudo ufw enable
sudo ufw status verbose
```

Pastaba: jei LKT vidinė politika reikalauja SSH per VPN ar bastion host,
22 portas gali būti uždarytas visiems IP — žr.
`reference/14.Prieigu_valdymo_tvarka.docx`.

### 2.4 Sisteminio vartotojo sukūrimas

```bash
sudo adduser --disabled-password --gecos "" mdm
sudo usermod -aG docker mdm
sudo su - mdm
```

Visi diegimo veiksmai vykdomi po `mdm` vartotoju, ne `root`.

---

## 3. Repozitorijaus klonavimas

```bash
cd /opt
sudo mkdir mdm && sudo chown mdm:mdm mdm
cd mdm
git clone https://<jūsų-repo-url>.git .
git checkout v1.0.0   # konkreti pažymėta versija, ne main
```

Patikrinkite, kad gauti svarbūs failai:

```bash
ls -la
# privalo būti: docker-compose.yml, Makefile, .env.example, caddy/, scripts/,
#                backend/, frontend/, docs/, DECISIONS.md, RUNBOOK.md
```

---

## 4. Aplinkos kintamųjų paruošimas

### 4.1 Automatinis secrets generavimas

```bash
make env
```

Komanda nukopijuoja `.env.example` į `.env` ir sugeneruoja atsitiktines
reikšmes:

- `JWT_ACCESS_SECRET` — 32 baitų base64
- `JWT_REFRESH_SECRET` — 32 baitų base64
- `ENCRYPTION_KEY` — 32 baitų base64 (AES-256-GCM raktas)
- `POSTGRES_PASSWORD` — 24 simbolių stiprus slaptažodis

### 4.2 Rankinis tikrinimas

Atidarykite `.env` ir patikrinkite:

```bash
nano .env
```

Privalomi pakeitimai prieš production:

- `DOMAIN=mdm.kaldep.lt` (tikras LKT domenas)
- `PUBLIC_URL=https://mdm.kaldep.lt`
- `CADDY_PROFILE=production`
- `ACME_EMAIL=tls-admin@kaldep.lt`
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (LKT pašto
  serverio rekvizitai, pvz., `smtp.kaldep.lt:587`)
- `BACKUP_GPG_RECIPIENT=<gpg key id>` (žr. 6 skiltį)
- `NODE_ENV=production`

### 4.3 Failo teisės

```bash
chmod 600 .env
ls -la .env   # -rw------- mdm mdm
```

---

## 5. TLS sertifikato konfigūracija

Sprendimas naudoja **Caddy 2** su dviem profiliais (ADR-006).

### 5.1 Local profilis (self-signed)

Naudojamas development ir staging aplinkose:

```env
CADDY_PROFILE=local
DOMAIN=localhost
```

Caddy automatiškai sugeneruoja vidinį CA ir sertifikatą. **Production
režimui netinka** — naršyklės rodys įspėjimą.

### 5.2 Production profilis — Let's Encrypt ACME

Sąlygos:

1. `DOMAIN` DNS A įrašas nurodo į LKT serverio viešą IP.
2. 80 ir 443 portai pasiekiami iš interneto (ACME HTTP-01 challenge).
3. `ACME_EMAIL` valdomas LKT (gauna sertifikato expiration warning'us).

Konfigūracija:

```env
CADDY_PROFILE=production
DOMAIN=mdm.kaldep.lt
ACME_EMAIL=tls-admin@kaldep.lt
```

Po `make up` Caddy automatiškai gauna sertifikatą per ACME ir
atnaujina jį prieš galiojimo pabaigą (60 d. iš 90 d. galiojimo).

### 5.3 LKT vidinė CA (jei taikoma)

Jei LKT naudoja vidinę PKI (pvz., Active Directory Certificate Services
arba sertifikuotos CA), galima vietoje ACME importuoti rankinį
sertifikatą:

1. Padėkite sertifikatą ir privatų raktą į `./caddy/certs/`:
   ```
   ./caddy/certs/mdm.kaldep.lt.crt
   ./caddy/certs/mdm.kaldep.lt.key
   ```

2. Sukurkite `./caddy/Caddyfile.lkt-ca`:
   ```
   mdm.kaldep.lt {
       import common_tls
       tls /etc/caddy/certs/mdm.kaldep.lt.crt /etc/caddy/certs/mdm.kaldep.lt.key
       import common_headers
       import common_routing
   }
   ```

3. `docker-compose.yml` Caddy serviso `volumes` skiltyje pridėkite:
   ```yaml
   - ./caddy/certs:/etc/caddy/certs:ro
   - ./caddy/Caddyfile.lkt-ca:/etc/caddy/Caddyfile.d/lkt.caddyfile:ro
   ```

4. Pridėkite LKT vidinę CA root grandinės bundle į sistemos trusted
   store, jei reikia OCSP stapling ar peer trust:
   ```bash
   sudo cp lkt-root-ca.crt /usr/local/share/ca-certificates/
   sudo update-ca-certificates
   ```

5. `make restart`.

---

## 6. Backup šifravimo GPG raktas

```bash
# Sugeneruoti naują keypair
gpg --batch --quick-generate-key "mdm-backup@kaldep.lt" rsa4096 encrypt 0

# Sužinoti recipient ID
gpg --list-keys mdm-backup@kaldep.lt
# pub   rsa4096 2026-05-11 [E]
#       <RECIPIENT_ID>
# uid           [ultimate] mdm-backup@kaldep.lt

# Eksportuoti privatų raktą saugiai (NESAUGOTI tame pačiame serveryje)
gpg --export-secret-keys --armor mdm-backup@kaldep.lt > mdm-backup-private.asc
# Įkelti į LKT vidinę slaptažodžių saugyklą; ištrinti iš serverio.
```

`.env`:

```env
BACKUP_GPG_RECIPIENT=mdm-backup@kaldep.lt
```

Backup container'is importuoja viešąjį raktą automatiškai paleidimo
metu. Privatų raktą reikės **tik atstatymui** (žr.
[dr-planas.md](./dr-planas.md)).

---

## 7. Google Cloud AMAPI paruošimas (production režimui)

Mock režimas (`AMAPI_MODE=mock`) — visiškai veikia be Google priklausomybės
ir tinka funkciniam testavimui. Production režimui būtina:

### 7.1 GCP projekto sukūrimas

1. Eiti į https://console.cloud.google.com
2. Sukurti naują projektą: `lkt-mdm-prod`
3. Patvirtinti billing account (LKT viešojo sektoriaus billing arba
   dedikuotas MASTERNODE billing account su perfakturavimu)

### 7.2 API įjungimas

```bash
gcloud config set project lkt-mdm-prod
gcloud services enable androidmanagement.googleapis.com
```

### 7.3 Service account sukūrimas

```bash
gcloud iam service-accounts create mdm-amapi \
  --display-name="MDM AMAPI integration"

gcloud projects add-iam-policy-binding lkt-mdm-prod \
  --member="serviceAccount:mdm-amapi@lkt-mdm-prod.iam.gserviceaccount.com" \
  --role="roles/androidmanagement.user"

gcloud iam service-accounts keys create amapi-sa.json \
  --iam-account=mdm-amapi@lkt-mdm-prod.iam.gserviceaccount.com
```

### 7.4 Managed Google Play account binding

Pirmas AMAPI iškvietimas — sukurti `enterprise`:

```bash
# Šis žingsnis atliekamas per web flow (signup URL grąžinamas iš API)
# Detalus žingsnis dokumentuotas Google: https://developers.google.com/android/management/sign-up-enterprise
```

Po enterprise sukūrimo gausite `enterpriseName` formatu
`enterprises/LC0XXXXXXXX`. Įrašykite į `.env`:

```env
AMAPI_MODE=production
AMAPI_PROJECT_ID=lkt-mdm-prod
AMAPI_ENTERPRISE_NAME=enterprises/LC0XXXXXXXX
```

### 7.5 Service account JSON saugojimas

```bash
mkdir -p ./secrets
mv amapi-sa.json ./secrets/amapi-sa.json
chmod 600 ./secrets/amapi-sa.json
```

`docker-compose.yml` mountina `./secrets/amapi-sa.json:/run/secrets/amapi-sa.json:ro`.

**Saugumas:** AMAPI service account JSON yra papildomai šifruojamas
aplikacijos lygmenyje (AES-256-GCM) prieš įrašant į DB
`amapi_service_accounts` lentelę (ADR-003).

### 7.6 Zero-touch (opcionalu)

Jei LKT pirko įrenginius per oficialius Google Zero-touch resellerius
(pvz., Samsung B2B):

1. Eiti į https://partner.android.com/zerotouch
2. Pridėti GCP service account kaip Zero-touch admin
3. Susieti įrenginių IMEI sąrašą su LKT konfigūracija (DPC: Android
   Device Policy, custom JSON su `enrollment_token` placeholder'iu)

Zero-touch detalės — [onboardingas.md](./onboardingas.md).

---

## 8. Pirmas paleidimas

### 8.1 Inicializacija

```bash
make init
```

Komanda atliks:

1. `make env` (jei `.env` dar neegzistuoja).
2. `make build` — pastato `mdm-backend` ir `mdm-frontend` Docker images.
3. Paleidžia `postgres` ir `redis` su healthcheck.
4. Paleidžia `backend` bootstrap skriptą:
   - Sukuria `public` schemą su `platform_tenants`, `platform_users`,
     `refresh_tokens` lentelėmis.
   - Įvykdo seed: pirmas `SUPER_ADMIN` su atsitiktiniu slaptažodžiu.
5. Atspausdina į stdout:
   ```
   ============================================================
   PIRMAS SUPER_ADMIN SUKURTAS
   El. paštas:    superadmin@<DOMAIN>
   Slaptažodis:   xY7$Ko9!QqRrTt2N
   SVARBU: šis slaptažodis rodomas vieną kartą. Išsaugokite!
   ============================================================
   ```

**Veiksmas:** iškart nukopijuokite slaptažodį į LKT slaptažodžių
saugyklą; po pirmo prisijungimo sistema priverstinai paprašys jį pakeisti
ir suaktyvinti MFA.

### 8.2 Visų servisų paleidimas

```bash
make up
make ps
```

Visi servisai turi būti `running` ir `(healthy)`:

```
NAME           STATUS                  PORTS
mdm-backend    Up 2 minutes (healthy)
mdm-caddy      Up 2 minutes (healthy)  0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp
mdm-frontend   Up 2 minutes (healthy)
mdm-postgres   Up 2 minutes (healthy)
mdm-redis      Up 2 minutes (healthy)
mdm-backup     Up 2 minutes
```

### 8.3 Healthcheck patikrinimas

```bash
curl -k https://localhost/healthz
# {"status":"ok"}

curl -k https://localhost/readyz
# {"status":"ok","db":"ok","redis":"ok"}
```

### 8.4 Pirmas prisijungimas

1. Naršyklė: `https://<DOMAIN>` arba `https://localhost`
2. Prisijungimas: `superadmin@<DOMAIN>` + atspausdintas slaptažodis
3. Sistema paprašys pakeisti slaptažodį (min. 14 simb., kompleksiškumas)
4. Sistema paprašys įjungti TOTP MFA (žr.
   [administravimo-vadovas.md](./administravimo-vadovas.md) MFA setup)

---

## 9. Tinklo konfigūracija

### 9.1 Segmentavimas (rekomenduojama)

```
┌─────────────────────────────────────────────────┐
│ Internet                                         │
└──────────────────┬──────────────────────────────┘
                   │ 443/tcp
┌──────────────────▼──────────────────────────────┐
│ DMZ                                              │
│   • Caddy 2 (eksponuotas tik 80, 443)            │
│   • Backend ir frontend konteineriai             │
│   • Outbound: googleapis.com:443 leistinas       │
└──────────────────┬──────────────────────────────┘
                   │ 5432, 6379 (vidinis Docker net)
┌──────────────────▼──────────────────────────────┐
│ LAN (vidinis segmentas, niekas iš išorės)        │
│   • PostgreSQL 16 (volume mount; ne expose'ina)  │
│   • Redis 7                                      │
│   • Backup volume (saugomas LUKS šifruotame      │
│     diske; offsite kopija į LKT NAS)             │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│ LKT admin LAN (10.0.0.0/24)                      │
│   • SSH 22/tcp leistinas tik iš čia              │
│   • Diegimo inžinierius prisijungia per VPN      │
└─────────────────────────────────────────────────┘
```

### 9.2 Outbound destinacijos

Iš MDM serverio leistinos **tik** šios outbound destinacijos:

| Destinacija                       | Portas | Tikslas                              |
|-----------------------------------|--------|--------------------------------------|
| `androidmanagement.googleapis.com`| 443    | AMAPI API                            |
| `oauth2.googleapis.com`           | 443    | Service account autentifikacija      |
| `play.google.com`                 | 443    | Managed Google Play katalogas        |
| `acme-v02.api.letsencrypt.org`    | 443    | ACME (jei production profilis)       |
| `<SMTP_HOST>`                     | 587    | Pranešimai (jei nustatyta)           |
| `<LKT_NAS>`                       | 22     | Off-site backup rsync (SSH)          |
| `<NTP_SERVER>`                    | 123/udp| Laiko sinchronizavimas (NTP/Chrony)  |

Kitos destinacijos turi būti **užblokuotos** LKT firewall'e.

### 9.3 NTP sinchronizacija

KSRA reikalauja patikimo laiko šaltinio audit įrašams. Naudojame Chrony:

```bash
sudo apt install -y chrony
sudo nano /etc/chrony/chrony.conf
# pridėti: pool ntp.kaldep.lt iburst maxsources 4
sudo systemctl restart chrony
chronyc tracking
```

---

## 10. Monitoring (rekomenduojama, opcionalu)

### 10.1 Prometheus + Grafana

Backend serviso struktūrizuoti pino JSON logai į stdout suderinami su
`Promtail → Loki → Grafana`. Sentinel integraciją žr.
[saugumas-nksc.md](./saugumas-nksc.md) "Stebėsenos integracija".

Trumpoji konfigūracija (atskirame docker-compose.monitoring.yml):

```yaml
services:
  prometheus:
    image: prom/prometheus:latest
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
    ports:
      - "127.0.0.1:9090:9090"

  grafana:
    image: grafana/grafana-oss:latest
    environment:
      GF_SECURITY_ADMIN_PASSWORD_FILE: /run/secrets/grafana-admin
    ports:
      - "127.0.0.1:3001:3000"
```

Grafana publikavimas — tik per `localhost` arba per VPN (NE per Caddy).

### 10.2 SIEM (Microsoft Sentinel)

LKT turi Microsoft 365 E5 licencijas su Sentinel. Konfigūracija:

1. Sentinel `Common Event Format (CEF)` arba `Syslog` data connector
2. MDM backend rinkti stdout per `fluent-bit` → Sentinel HTTP Data
   Collector API
3. Veiksmų pavyzdžiai: `LOGIN_FAILURE × 5 in 5min` → Sentinel analytic
   rule → automatinis incidentas

---

## 11. Trikčių šalinimo kryptys

Pirmas žingsnis bet kuriai problemai:

```bash
make ps
make logs
```

Detalūs scenarijai — [trikciu-salinimas.md](./trikciu-salinimas.md).

Dažniausios pradinės diegimo klaidos:

- **Caddy ACME failed:** patikrinti, kad 80 portas pasiekiamas iš
  interneto ir DNS A įrašas teisingas.
- **Postgres bootstrap failed:** patikrinti, kad `POSTGRES_PASSWORD`
  nustatytas ir `DATABASE_URL` jį atitinka.
- **JWT invalid (po env keitimo):** `make restart`, nes JWT secret
  keičiasi tik perkrovus backend procesą.
- **AMAPI 403:** patikrinti service account roles ir
  `AMAPI_ENTERPRISE_NAME` formatą.

---

## 12. Po-diegimo patikrinimas (checklist)

- [ ] `make ps` visi servisai `(healthy)`
- [ ] `curl -k https://<DOMAIN>/healthz` grąžina 200
- [ ] `curl -k https://<DOMAIN>/readyz` grąžina 200 su `db:ok, redis:ok`
- [ ] Naršyklė pasiekia portalą HTTPS, sertifikatas validus
- [ ] SUPER_ADMIN prisijungia, slaptažodis pakeistas, MFA suaktyvinta
- [ ] `testssl.sh https://<DOMAIN>` rodo TLS 1.2/1.3, jokių 1.0/1.1
- [ ] `make backup` sėkmingai sukuria pirmą backup'ą
- [ ] `make audit-export TENANT=<test>` veikia
- [ ] LKT IT komandai perduoti: passphrase'ai, GPG raktas, SUPER_ADMIN kredencialai
- [ ] DR planas peržiūrėtas su LKT BCP koordinatoriumi

Detalus security review — `SECURITY-REVIEW.md` faile (repo root).
