# Trikčių šalinimo vadovas

**Tikslinė auditorija:** L1/L2 palaikymas, diegimo inžinierius, LKT IT
budėtojas

Šiame dokumente surinktos dažniausios problemos ir jų sprendimai.
Detalesnės procedūros — `RUNBOOK.md` ir kituose `docs/` failuose.

## Bendrosios diagnostikos komandos

```bash
make ps                       # visų servisų būsena
make logs                     # visi logai (sekti)
docker compose logs <service> # konkretaus serviso logai
docker compose exec backend sh -c "node --version && env | grep -v SECRET"
docker compose exec postgres pg_isready
docker compose exec redis redis-cli ping
curl -k https://localhost/healthz
curl -k https://localhost/readyz
```

---

## 1. "Servisas nestartuoja" — postgres, redis, backend ar frontend `unhealthy` arba `exited`

**Diagnostika:**

```bash
make ps
docker compose logs postgres --tail=200
docker compose logs backend --tail=200
```

**Tikrinama:**

1. `.env` failas egzistuoja ir kintamieji užpildyti (ypač `POSTGRES_PASSWORD`,
   `JWT_*_SECRET`, `ENCRYPTION_KEY`).
2. Volume'ai nepažeisti: `docker volume ls | grep mdm`.
3. Sisteminiai resursai: `df -h` (vietos diske), `free -h` (RAM).
4. Port konfliktai: `ss -tlnp | grep -E '80|443'` — kad nieks kitas
   nesinaudoja 80/443.

**Sprendimas:**

```bash
make down
make up
# Jei vis tiek neveikia
docker compose logs <problematinis-service>
# Tinkamiausias sprendimas pagal logą; pvz., "password authentication failed"
# → patikrinti POSTGRES_PASSWORD .env ir DATABASE_URL atitiktį.
```

---

## 2. "DB connection refused" — backend negali prisijungti prie Postgres

**Klaidos pavyzdys logoje:**

```
[ERROR] TypeOrmModuleError: ECONNREFUSED postgres:5432
```

**Tikrinama:**

- `DATABASE_URL` `.env` faile naudoja hostname `postgres` (ne `localhost`),
  nes backend container'is prisijungia per Docker bridge tinklą.
- Postgres healthcheck praeina: `docker compose exec postgres pg_isready`.
- `POSTGRES_PASSWORD` `.env` atitinka tą, kuris naudojamas `DATABASE_URL`.

**Sprendimas:**

```bash
# Jei DATABASE_URL netinka — perrašyti ir restart'inti backend:
nano .env
docker compose restart backend
```

Jei pirmas paleidimas po `make init`, ir Postgres vis dar inicializuoja
duomenų bazę — luktelėkite 30 sek. ir `make restart`.

---

## 3. "JWT invalid" / staiga visi vartotojai iškrinta po pakeitimo

**Priežastys:**

- `JWT_ACCESS_SECRET` arba `JWT_REFRESH_SECRET` buvo pakeistas (rotacija)
- Backend perkrautas, bet senesnis access token vis dar siunčiamas

**Sprendimas:**

- Po JWT rotacijos visi access tokens iškart negalioja (tikslas — KSRA
  reikalavimas). Vartotojai turi iš naujo prisijungti.
- Refresh tokens irgi revoke'inami DB lygyje — jokios sesijos neišlieka.

Detalė — [raktu-rotacija.md](./raktu-rotacija.md) JWT rotacijos skiltis.

Jei JWT secret **nebuvo** keistas, bet tokens neveikia:

- Patikrinti backend container'io laiką: `docker compose exec backend date`
- Jei skiriasi nuo realaus laiko > 1 min. — NTP problema, žr. 12 skyrių

---

## 4. "AMAPI 403 — permission denied"

**Klaidos pavyzdys:**

```
GoogleApiError: Request had insufficient authentication scopes.
Status: 403, error: PERMISSION_DENIED
```

**Tikrinama:**

1. `AMAPI_MODE=production` ir `AMAPI_SERVICE_ACCOUNT_JSON_PATH` failas
   egzistuoja: `docker compose exec backend ls -la /run/secrets/amapi-sa.json`
2. Service account turi `roles/androidmanagement.user`:
   ```bash
   gcloud projects get-iam-policy lkt-mdm-prod \
     --flatten="bindings[].members" \
     --filter="bindings.members:mdm-amapi@*"
   ```
3. `AMAPI_ENTERPRISE_NAME` formatas: `enterprises/LCxxxxxxxxxx`
4. Android Management API įjungta projekte:
   `gcloud services list --enabled | grep android`

**Sprendimas:**

- Pridėti trūkstamą rolę:
  ```bash
  gcloud projects add-iam-policy-binding lkt-mdm-prod \
    --member="serviceAccount:mdm-amapi@..." \
    --role="roles/androidmanagement.user"
  ```
- Patikrinti, kad `enterprises.create` buvo įvykdytas (žr.
  [diegimas.md](./diegimas.md) 7.4 skiltis)

---

## 5. "Politika neapsiplinasi į įrenginį" — AMAPI policy sync delay

**Simptomas:** politika sukurta, priskirta įrenginiui, bet įrenginyje
nematomas pakeitimas.

**Priežastys:**

- AMAPI sync interval — default `policyEnforcementRules` pagal Google
  yra ~5 min., gali užtrukti iki 24 val. lėtesnio "policy poll" tipo
  įrenginių
- Įrenginys offline (nėra interneto ryšio)
- Politika neperdavė AJV validacijos — tikrinti `policy.validationErrors`
  lauką DB

**Sprendimas:**

1. Įrenginio detalė → "Force sync" mygtukas (siunčia `requestSync` per
   AMAPI)
2. Jei offline — laukti, kol grįš online
3. Tikrinti politikos JSON validacijos statusą:
   ```bash
   make backend-shell
   # node ir paleisti
   require('./dist/modules/policies').validate('<policy-id>')
   ```

---

## 6. "Backup failed" — pg_dump nepavyko arba GPG šifravimas

**Klaidos pavyzdys logoje:**

```
[backup] KLAIDA: backup'as per mažas (132 B). Galimas DB sutrikimas.
```

arba

```
gpg: <recipient>: skipped: No public key
```

**Tikrinama:**

- Vietos diske: `df -h /var/lib/docker/volumes/mdm_backup-data`
- GPG raktas importuotas backup container'yje:
  ```bash
  docker compose exec backup gpg --list-keys
  ```
- `BACKUP_GPG_RECIPIENT` `.env` atitinka importuoto rakto user ID
- Postgres pasiekiamas iš backup container'io:
  ```bash
  docker compose exec backup pg_isready -h postgres -U mdm
  ```

**Sprendimas:**

```bash
# Jei trūksta GPG rakto:
docker compose exec backup sh -c "echo '$GPG_PUBLIC_KEY' | gpg --import"
# Jei trūksta vietos — pakelti volume arba pakeisti retencijos terminą
# trumpiau (.env: BACKUP_RETENTION_DAYS=14)
```

Detalė — [dr-planas.md](./dr-planas.md).

---

## 7. "Caddy ACME failed" — Let's Encrypt sertifikatas negaunamas

**Klaidos pavyzdys logoje:**

```
{"level":"error","msg":"could not get certificate","domain":"mdm.kaldep.lt",
"error":"acme: ... HTTP-01 challenge failed: 404"}
```

**Tikrinama:**

1. DNS A įrašas `mdm.kaldep.lt → <serverio IP>`:
   ```bash
   dig +short mdm.kaldep.lt @8.8.8.8
   ```
2. 80 portas pasiekiamas iš interneto:
   ```bash
   # Iš išorinės mašinos
   curl -v http://mdm.kaldep.lt/.well-known/acme-challenge/test
   ```
3. UFW leidžia 80/tcp ingress
4. Nieks kitas neklauso 80 porto (`ss -tlnp | grep :80`)
5. ACME_EMAIL nustatytas

**Sprendimas:**

- Pataisyti DNS arba firewall
- `docker compose restart caddy`
- Stebėti `docker compose logs caddy -f`
- Jei domenas vis dar resolvina į senesnį IP — palaukti DNS TTL

Alternatyva — naudoti Cloudflare DNS-01 challenge (reikia papildomo Caddy
plugin'o) arba LKT vidinę CA ([diegimas.md](./diegimas.md) 5.3).

---

## 8. "Slaptažodis netinka" arba "Account locked"

**Diagnostika:**

```bash
docker compose exec postgres psql -U mdm -d mdm \
  -c "SELECT email, failed_login_count, locked_until FROM public.platform_users WHERE email='admin@kaldep.lt';"
```

**Sprendimas:**

- Jei `locked_until` reikšmė ateityje — palaukti arba per kitą admin
  paskyrą UI atrakinti
- Jei pirmasis SUPER_ADMIN užrakintas ir nėra kito admin'o — atrakinti per CLI:
  ```bash
  docker compose exec backend node dist/scripts/unlock-user.js \
    --email superadmin@kaldep.lt
  ```
  Šis veiksmas auditinamas kaip `SECURITY_EVENT` (vykdytojas: `system-cli`).

---

## 9. "MFA kodas nepriimamas"

**Priežastys (dažniausios):**

1. **Laiko nesinchronizacija** — TOTP RFC 6238 reikalauja laiko skirtumo
   ±30 sek. tarp serverio ir authenticator. Jei skiriasi daugiau —
   kodai negalioja.
2. **Authenticator app pakeistas** — naujas QR nereiškia, kad senas
   secret veikia
3. **Vartotojas naudoja recovery code, ne TOTP** — atskiri laukai UI'e

**Sprendimas:**

```bash
# Tikrinti serverio laiką
docker compose exec backend date -u
date -u

# Jei skirtumas > 30 sek. — synchronizuoti NTP
sudo chronyc -a 'burst 4/4'
sudo chronyc -a makestep
```

Jei vartotojas tikrai praradęs authenticator'ą — TENANT_ADMIN gali
atlikti **MFA reset** per UI (žr.
[administravimo-vadovas.md](./administravimo-vadovas.md) 4.4 skiltis).

---

## 10. "Įrenginys atrodo offline visą laiką" — paskutinis sync > 1 val.

**Tikrinama:**

- Įrenginys turi interneto ryšį (Wi-Fi arba mobiliais duomenimis)
- LKT firewall leidžia outbound HTTPS į `*.googleapis.com`
- Politika ne `blockedNetworkTypes` per stipri (gali blokuoti
  mobiliuosius duomenis ir Wi-Fi su tam tikra SSID)

**Sprendimas:**

- Įrenginio detalė → "Force sync" arba "Request status"
- Jei nepavyksta — fiziškai paimti įrenginį, atjungti nuo Wi-Fi, prijungti
  prie testinio Wi-Fi su atviru interneto ryšiu, palaukti 5 min.
- Jei vis tiek neveikia — galima factory reset + iš naujo enroll'inti

---

## 11. "Frontend rodo blank ekraną" — JS klaida naršyklėje

**Diagnostika:**

- Naršyklės dev tools → Console klaidos
- Network tab — `/api/*` 401 ar 500?
- `docker compose logs frontend --tail=100`

**Sprendimas:**

- Jei `401 UNAUTHORIZED` visiems — patikrinti, kad backend pasiekiamas
  (`/api/healthz`)
- Jei JS bundle klaida (`ChunkLoadError`) — kešavimo problema, naršyklėje
  hard refresh (Ctrl+Shift+R)
- Jei CSP klaida — patikrinti `caddy/Caddyfile` `Content-Security-Policy`
  ir kad nieks neįvedė `<script>` inline; jei reikia, koreguoti CSP
  pagal naują kodą

---

## 12. "Audit įrašai atrodo iš ateities arba praeities" — NTP problema

**Diagnostika:**

```bash
chronyc tracking
chronyc sources
```

**Sprendimas:**

- Įsitikinti, kad chrony service aktyvus: `sudo systemctl status chrony`
- Sukonfigūruoti LKT NTP serverį `/etc/chrony/chrony.conf`:
  ```
  pool ntp.kaldep.lt iburst
  ```
- Restart: `sudo systemctl restart chrony`
- Force sync: `sudo chronyc -a makestep`

Host laikas automatiškai paveldimas containers'iuose (Docker default).

---

## 13. "Disko vieta baigiasi" — Postgres ar backup volume pilnas

**Diagnostika:**

```bash
df -h
docker system df
du -sh /var/lib/docker/volumes/mdm_*
```

**Sprendimas:**

1. **Audit retention** — sutrumpinti `AUDIT_RETENTION_DAYS` (jei galima)
2. **Backup retention** — sutrumpinti `BACKUP_RETENTION_DAYS`
3. **Senesnių backup'ų archyvavimas off-site**:
   ```bash
   rsync -avz /var/lib/docker/volumes/mdm_backup-data/_data/ \
     lkt-nas:/backups/mdm-archive/
   # Po patikrinimo galima ištrinti lokalius senus
   ```
4. **Image cleanup**:
   ```bash
   docker image prune -a -f
   docker builder prune -a -f
   ```
5. **Disko pakelimas** — virtual machine resize arba diskų pridėjimas
   LVM'e

---

## 14. "Tenant izoliacijos testas fail'ina"

Jei `npm run test:e2e` rodo `tenant-isolation.e2e-spec.ts` fail:

**Diagnostika:**

- Tikrinti, kad `CREATE SCHEMA` migracija atliekama kiekvienam naujam
  tenant'ui
- `tenant.guard.ts` — `req.tenantSlug` palyginimas su `req.user.tenantSlug`
- `TypeORM DataSource` `schema` parametras keičiamas per request scope

**Sprendimas:**

- Žr. `backend/src/common/guards/tenant.guard.ts` ir DECISIONS.md ADR-001
- Jei nustatyta saugumo skylė — STOP DEPLOYMENT, eskaluoti CISO

Tai **kritinis** failas; LKT tenant'ų izoliacija negali nepraeiti.

---

## 15. "Swagger /api/docs neveikia / 404"

**Priežastys:**

- Production NODE_ENV gali turėti Swagger išjungtą
- Vartotojas neprisijungęs

**Sprendimas:**

- Patikrinti `backend/src/main.ts` Swagger setup conditional
- Jei reikalingas viešas docs prieigos pakeitimas — patikrinkite, ar
  tai atitinka KSRA (rekomenduojama TIK authed)

---

## Kada eskaluoti

Eskaluokite į MASTERNODE L3 palaikymą, jei:

- Sprendimas neatkuriamas standartinėmis priemonėmis
- Įvyko saugumo incidentas (žr.
  [incidentu-procedura.md](./incidentu-procedura.md))
- Backup atstatymas nepavyko
- Įrodymai apie kompromitaciją (anomalūs audit įrašai, neidentifikuotos
  IP prisijungimai)

Kontaktas: `mdm@masternode.lt` arba LKT IT vadovo perduotas L3 telefonas.
