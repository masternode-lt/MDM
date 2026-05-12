# Kriptografinių raktų rotacijos procedūra

**Tikslinė auditorija:** LKT saugumo administratorius, MASTERNODE saugumo
inžinierius, CISO

**Susijęs LKT TIS dokumentas:** `reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`

Šis dokumentas — techninė procedūra raktams, kurie naudojami MDM
sprendime. Organizacinė raktų gyvavimo ciklo tvarka (kas, kada, kaip
patvirtina) yra pirminis LKT dokumentas.

---

## 1. Raktų sąrašas

| Raktas                | Tikslas                              | Saugykla              | Default rotacijos dažnumas |
|------------------------|--------------------------------------|-----------------------|----------------------------|
| `ENCRYPTION_KEY`      | AES-256-GCM jautrių DB laukų šifravimui (ADR-003) | `.env`, Docker secret | 2 metai arba po incidento |
| `JWT_ACCESS_SECRET`   | Access JWT HMAC parašui              | `.env`                | 1 metai arba po incidento  |
| `JWT_REFRESH_SECRET`  | Refresh token HMAC parašui           | `.env`                | 1 metai arba po incidento  |
| PostgreSQL slaptažodis| DB autentifikacija                   | `.env`, Docker secret | 90 dienų                   |
| GPG backup raktas     | Atsarginių kopijų šifravimui         | GPG keyring + offline | 3 metai                    |
| TLS sertifikatas      | HTTPS                                | Caddy ACME            | 60 dienų (auto, Let's Encrypt) |
| AMAPI service account JSON | Google API autentifikacija     | `secrets/`, Docker    | 1 metai arba pagal GCP policy |
| Vartotojų slaptažodžiai| Naudotojo autentifikacija          | DB (bcrypt hash)      | 90 dienų (priverstinai)    |

---

## 2. `ENCRYPTION_KEY` rotacija

Tai **labiausiai kompleksinė** rotacija, nes raktas šifruoja egzistuojančius
DB laukus. Klaidingas vykdymas → duomenų praradimas.

### 2.1 Šifruoti laukai (žr. ADR-003)

- `users.totp_secret`
- `users.password_history` (slaptažodžių hash'ai)
- `amapi_service_accounts.service_account_json`
- `refresh_tokens.token_hash`
- `smtp_credentials.password`
- `siem_configs.client_secret` (FOLLOWUP)
- `sso_configs.client_secret` (FOLLOWUP)

### 2.2 Procedūra

**Paruošimas:**

```bash
# 1. Sukurti pilną backup'ą PRIEŠ rotaciją
make backup
# Patikrinti, kad sukurta
ls -la /var/lib/docker/volumes/mdm_backup-data/_data/ | tail -1

# 2. Sugeneruoti naują raktą
NEW_KEY=$(openssl rand -base64 32)
echo "NEW ENCRYPTION_KEY (saugokite slaptažodžių saugykloje): $NEW_KEY"

# 3. Maintenance mode (jei portalas su prisijungusiais vartotojais)
# Per UI: "Settings → Maintenance Mode → Enable"
# arba per CLI
docker compose exec backend node dist/scripts/maintenance-mode.js --enable
```

**Rotacijos vykdymas:**

```bash
# 4. Paleisti rotation skriptą
docker compose exec backend node dist/scripts/rotate-encryption-key.js \
  --old-key="$ENCRYPTION_KEY_CURRENT" \
  --new-key="$NEW_KEY"
```

Skriptas atlieka:

1. Validuoja, kad senas raktas iš tikrųjų atrakina visus laukus
2. Pereina per kiekvieną šifruotą lauką
3. Decrypts su senu raktu
4. Encrypts su nauju raktu
5. Atnaujina DB irachą
6. Transactional — jei nepavyko vienam laukui, viskas rollback'inama
7. Galiausiai sukuria `SECURITY_EVENT` audit įrašą `ENCRYPTION_KEY_ROTATED`

**Po rotacijos:**

```bash
# 5. Atnaujinti .env su nauju raktu
nano .env
# Pakeisti ENCRYPTION_KEY= eilutę

# 6. Restart backend (atskirai, ne visi)
docker compose restart backend
sleep 30
docker compose logs backend --tail=50

# 7. Validacija
curl -k https://localhost/readyz
# Test login (prisijungti SUPER_ADMIN) — jei MFA TOTP veikia,
# tai reiškia, kad totp_secret atrakintas nauju raktu

# 8. Maintenance mode off
docker compose exec backend node dist/scripts/maintenance-mode.js --disable
```

### 2.3 Audit įrašas (automatinis)

```json
{
  "ts": "2026-05-11T10:15:32Z",
  "action": "ENCRYPTION_KEY_ROTATED",
  "category": "SECURITY_EVENT",
  "actor_user_id": "uuid-super-admin",
  "actor_email": "ciso@kaldep.lt",
  "meta": {
    "rows_re_encrypted": 1247,
    "duration_seconds": 84,
    "old_key_fingerprint": "sha256:abc12...",
    "new_key_fingerprint": "sha256:def34..."
  }
}
```

### 2.4 Saugiklis: senas raktas

Senas raktas privalo būti saugomas **dar 1 mėnesį** LKT slaptažodžių
saugykloje — tam atvejui, jei rotacija buvo dalinai sėkminga ir reikia
atstatyti seną būklę iš backup'o (kuris šifruotas senu raktu).

Po 1 mėnesio sėkmingo veikimo — senas raktas naikinamas (LKT
kriptografijos politika).

---

## 3. JWT secrets rotacija

JWT rotacija **paprastesnė** nei ENCRYPTION_KEY, nes nereikalauja
DB re-encryption. Bet visos sesijos po rotacijos invalidate'inamos.

### 3.1 Procedūra

```bash
# 1. Sugeneruoti naujus secrets
NEW_ACCESS=$(openssl rand -base64 32)
NEW_REFRESH=$(openssl rand -base64 32)
echo "NEW_ACCESS: $NEW_ACCESS"
echo "NEW_REFRESH: $NEW_REFRESH"

# 2. Atnaujinti .env
nano .env
# Pakeisti JWT_ACCESS_SECRET= ir JWT_REFRESH_SECRET=

# 3. (Opcionalu) Revoke all refresh tokens DB lygyje
docker compose exec backend node dist/scripts/revoke-all-sessions.js \
  --reason "JWT rotation"

# 4. Restart backend
docker compose restart backend
sleep 30

# 5. Validacija
curl -k https://localhost/readyz
```

### 3.2 Vartotojų poveikis

Visi vartotojai bus iš naujo paprašyti prisijungti (current access tokens
nebegalioja). Komunikacijos pranešimas el. paštu prieš rotaciją (jei
planuota maintenance window'e) yra rekomenduojamas.

### 3.3 Po-incidento rotacija (out-of-band)

Po įtarimo, kad JWT secret atskleistas:

- Skubi rotacija (per ≤ 1 val.)
- Visi vartotojai iškart "iškrenta"
- Komunikacija — el. laiškas / SMS visiems administratoriams su instrukcija
  iš naujo prisijungti

Audit: `SECURITY_EVENT`, action `JWT_SECRETS_ROTATED`.

---

## 4. GPG backup rakto rotacija

Periodiškumas: kas 3 metai arba po įtarimo, kad senas privatus raktas
prarado konfidencialumą.

### 4.1 Procedūra

**Naujas keypair:**

```bash
# 1. Sugeneruoti naują keypair (offline mašinoje, ne production serveryje)
gpg --batch --quick-generate-key "mdm-backup-2029@kaldep.lt" rsa4096 encrypt 0

# 2. Eksportuoti VIEŠĄ raktą
gpg --export --armor mdm-backup-2029@kaldep.lt > mdm-backup-2029-public.asc

# 3. Eksportuoti PRIVATŲ raktą (saugiai, LKT slaptažodžių saugyklai)
gpg --export-secret-keys --armor mdm-backup-2029@kaldep.lt > mdm-backup-2029-private.asc
# Įdėti į offline saugyklą (USB šifruotas, fizinis seifas, ar HashiCorp Vault)
```

**Re-encryption esamų backup'ų:**

```bash
# 4. Mount'inti backup volume host'e
sudo mkdir -p /mnt/backups-reencrypt
sudo cp -r /var/lib/docker/volumes/mdm_backup-data/_data/* /mnt/backups-reencrypt/

# 5. Re-encrypt kiekvieną backup'ą
cd /mnt/backups-reencrypt
for f in backup-*.sql.gpg; do
  echo "Re-encrypting $f"
  # Decrypt su senu raktu
  gpg --decrypt "$f" > "${f%.gpg}"
  # Encrypt su nauju raktu
  gpg --batch --yes --trust-model always --encrypt \
    --recipient mdm-backup-2029@kaldep.lt \
    --output "$f.new" "${f%.gpg}"
  # Atstatyti
  mv "$f.new" "$f"
  # Atnaujinti sha256
  sha256sum "$f" > "$f.sha256"
  # Ištrinti plain text
  rm "${f%.gpg}"
done

# 6. Patikrinti
gpg --decrypt backup-20260510-020001.sql.gpg | head -5
```

**Atnaujinti .env:**

```bash
# 7. Pakeisti BACKUP_GPG_RECIPIENT
nano .env
# BACKUP_GPG_RECIPIENT=mdm-backup-2029@kaldep.lt
docker compose restart backup

# 8. Test backup
docker compose exec backup /usr/local/bin/backup.sh
```

**Off-site backup'ų atnaujinimas:**

```bash
# 9. Sync re-encrypted backup'us į LKT NAS
rsync -avz /mnt/backups-reencrypt/ mdm-backup@lkt-nas:/srv/backups/mdm/
```

### 4.2 Senas raktas

Po sėkmingos rotacijos:

- Senas privatus raktas saugomas **dar 6 mėn.** (atstatymui iš senų backup'ų,
  jei jie kažkur paskutiniame momentinis paliekamoji)
- Po 6 mėn. — destroy procedūra: senas privatus raktas naikinamas
  (`gpg --delete-secret-keys`)

Audit: `SECURITY_EVENT`, action `GPG_BACKUP_KEY_ROTATED`.

---

## 5. PostgreSQL slaptažodžio rotacija

Periodiškumas: 90 d.

### 5.1 Procedūra

```bash
# 1. Sugeneruoti naują slaptažodį
NEW_PG=$(openssl rand -base64 24 | tr -d '=+/' | cut -c1-24)
echo "NEW_PG: $NEW_PG"

# 2. Atnaujinti DB
docker compose exec postgres psql -U postgres -c "ALTER USER mdm WITH PASSWORD '$NEW_PG';"

# 3. Atnaujinti .env (POSTGRES_PASSWORD ir DATABASE_URL)
nano .env

# 4. Restart backend ir backup
docker compose restart backend backup
sleep 10

# 5. Validacija
make ps
curl -k https://localhost/readyz
```

Audit: `SECURITY_EVENT`, action `DB_PASSWORD_ROTATED`.

---

## 6. AMAPI service account JSON rotacija

Periodiškumas: 1 metai (Google rekomenduoja kas 90 d., bet praktikoje
metinė rotacija balansuoja saugumą ir operacinį overhead'ą).

### 6.1 Procedūra

```bash
# 1. Sukurti naują raktą GCP
gcloud iam service-accounts keys create amapi-sa-2027.json \
  --iam-account=mdm-amapi@lkt-mdm-prod.iam.gserviceaccount.com

# 2. Atnaujinti failą
mv amapi-sa-2027.json secrets/amapi-sa.json
chmod 600 secrets/amapi-sa.json

# 3. Restart backend
docker compose restart backend
sleep 30
docker compose logs backend --tail=50 | grep AMAPI

# 4. Test AMAPI iškvietos (UI: peržiūrėti įrenginių sąrašą)

# 5. Pašalinti senąjį raktą GCP'e (po 24 val. validacijos)
gcloud iam service-accounts keys delete <OLD_KEY_ID> \
  --iam-account=mdm-amapi@lkt-mdm-prod.iam.gserviceaccount.com
```

Audit: `SECURITY_EVENT`, action `AMAPI_KEY_ROTATED`.

---

## 7. Vartotojų slaptažodžių rotacija

**Automatizuota** — sprendimas priverstinai prašo pakeisti slaptažodį
po 90 d. (`PASSWORD_MAX_AGE_DAYS`, default 90).

- Po 80 d. — UI rodo įspėjimą "Slaptažodis greitai baigs galioti"
- Po 90 d. — login flow priverstinai veda į slaptažodžio keitimo ekraną

Saugiklis: slaptažodžio istorija (paskutiniai 5) — naujas turi būti
unikalus. Bcrypt cost 12.

---

## 8. TLS sertifikatas

**Automatinis** — Caddy ACME atnaujina sertifikatą 30 d. prieš expiration
(60 d. iš 90 d. Let's Encrypt galiojimo).

Monitoring (ACME_EMAIL gauna warning'us, jei renewal failas):

- 30 d. iki — info
- 14 d. iki — warning
- 7 d. iki — critical

Jei naudojama LKT vidinė CA (ne ACME), sertifikato atnaujinimas yra
**rankinis** procesas pagal LKT TIS Kriptografijos tvarką
(`reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`).

---

## 9. Rotacijos grafikas (apžvalga)

| Raktas                | Default dažnumas         | Out-of-band trigger'iai                    |
|------------------------|--------------------------|--------------------------------------------|
| `ENCRYPTION_KEY`      | 2 m.                     | Įtarimas dėl `.env` atskleidimo            |
| JWT secrets           | 1 m.                     | Bet kuris session compromise               |
| GPG backup raktas     | 3 m.                     | Privataus rakto atskleidimas / asmens išėjimas iš LKT |
| PostgreSQL slaptažodis| 90 d.                    | DB lygmens compromise                      |
| AMAPI service account | 1 m.                     | GCP compromise alert                       |
| Vartotojų slaptažodžiai| 90 d. (auto)            | Po incidento — visiems                     |
| TLS sertifikatas      | 60 d. (auto ACME)        | -                                          |

---

## 10. Atsakomybės

| Vaidmuo                 | Atsakomybė                                              |
|-------------------------|----------------------------------------------------------|
| LKT CISO                | Patvirtina rotacijos politiką, peržiūri schedule         |
| LKT saugumo administratorius | Vykdo rotaciją, atnaujina .env, restart'ina servisus |
| MASTERNODE L3           | Pagalba kompleksinėms rotacijoms (ENCRYPTION_KEY)        |
| LKT TIS slaptažodžių saugykla | Saugomas senas + naujas raktas (per peržiūros periodą) |

---

## 11. Audit ir auditorius

Visi rotacijos veiksmai automatiškai audit'inami kaip `SECURITY_EVENT`.
Auditui pateikiama:

- Rotacijos data, laikas, vykdytojas
- Audit įrašas su `meta` lauku (kiekio matas, trukmė, sėkmė)
- Senas + naujas key fingerprint (SHA-256, ne pats raktas)

LKT TIS auditorius gali užklausti rotacijos žurnalą per audit eksportą
(filtro veiksmas: `category=SECURITY_EVENT`,
`action LIKE '%_ROTATED'`).

---

## 12. Versijos

| Versija | Data       | Pakeitimai                       |
|---------|------------|-----------------------------------|
| 1.0.0   | 2026-05-11 | Pradinė rotacijos procedūros versija |
