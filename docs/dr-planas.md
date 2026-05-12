# Disaster Recovery (DR) planas

**Tikslinė auditorija:** LKT BCP/DR koordinatorius, MASTERNODE
operacinė komanda, LKT IT vadovas

**Susijęs LKT TIS dokumentas:** `reference/05.Veiklos_testinumo_valdymo_tvarka.docx`
ir `reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`

---

## 1. Tikslai

| Parametras                  | Reikšmė (default)                          |
|------------------------------|---------------------------------------------|
| **RTO** (Recovery Time)     | ≤ 4 valandos                                |
| **RPO** (Recovery Point)    | ≤ 24 valandos                               |
| Backup periodiškumas        | Kasdien 02:00 Europe/Vilnius                |
| Retencija lokaliai          | 30 d. (`BACKUP_RETENTION_DAYS`)             |
| Retencija off-site (LKT NAS)| 12 mėn. (LKT TIS atsarginių kopijų tvarka)  |
| Testavimas                  | Mėnesinis dry-run restore į staging         |
| Šifravimas                  | GPG asimetrinis (RSA 4096), AES-256 simetrinis sesijai |

RTO/RPO parametrai konfigūruojami pagal LKT poreikius diegimo metu.

---

## 2. Backup'o procesas

### 2.1 Automatinis ciklas

`backup` Docker container'is paleidžia cron job 02:00 kasdien:

```
0 2 * * * /usr/local/bin/backup.sh
```

`scripts/backup.sh` atlieka:

1. `pg_dump` (plain SQL, `--clean --if-exists --no-owner`)
2. Patikrina dydį (≥ 1 KB; jei mažesnis — KLAIDA)
3. Šifruoja GPG su `BACKUP_GPG_RECIPIENT` viešu raktu
4. Sukuria SHA-256 hash failą (`.sha256`)
5. Pašalina senesnes nei `BACKUP_RETENTION_DAYS` kopijas

Backup'o failo pavadinimo formatas:

```
/backups/backup-YYYYmmdd-HHMMSS.sql.gpg
/backups/backup-YYYYmmdd-HHMMSS.sql.gpg.sha256
```

### 2.2 Off-site kopijavimas

Rekomenduojama papildoma `rsync` sinchronizacija į LKT NAS:

```bash
# /etc/cron.d/mdm-offsite (host'e, ne container'yje)
30 2 * * * mdm rsync -avz --remove-source-files=false \
  /var/lib/docker/volumes/mdm_backup-data/_data/ \
  mdm-backup@lkt-nas.kaldep.lt:/srv/backups/mdm/
```

SSH key autentifikacija:

```bash
sudo -u mdm ssh-keygen -t ed25519 -f /home/mdm/.ssh/id_ed25519 -N ""
# Pridėti viešą raktą į NAS authorized_keys
sudo -u mdm ssh-copy-id mdm-backup@lkt-nas.kaldep.lt
```

LKT NAS pusėje:

- Atskira paskyra `mdm-backup` su read-write tik į `/srv/backups/mdm`
- NAS volume šifruojamas LUKS arba native (Synology BTRFS encryption)
- NAS pati turi savo backup ciklą (žr. LKT TIS)

### 2.3 Backup verifikacija

Po kiekvieno backup'o (`backup.sh` ankstesnis žingsnis automatinis):

- SHA-256 hash apskaičiavimas
- Hash saugomas šalia šifruoto failo
- Audit įrašas `BACKUP_CREATED` su filename, dydžiu, hash'u

Mėnesinis ručkinis patikrinimas (DR koordinatoriaus pareiga):

```bash
# Iš lokalaus backup volume
make backup-list
# Tikrinama:
# - data egzistuoja (paskutinis < 24 val.)
# - dydis ≈ ankstesnių (panašus dydis = sėkmingas dump)
# - sha256 sutampa
sha256sum -c /var/lib/docker/volumes/mdm_backup-data/_data/backup-20260510-020001.sql.gpg.sha256
```

---

## 3. Atstatymo scenarijai

### 3.1 Scenarijus A — visiškas disko gedimas

**Aplinkybės:** serverio diskas mirė fiziškai; OS neatkuriama; reikia
naujo serverio.

**Žingsniai:**

1. **Eskalavimas** (15 min)
   - DR koordinatorius gauna alert'ą iš monitoring'o
   - Iškviečiama MASTERNODE L3 ir LKT IT vadovas
   - Skelbiamas P1 incidentas

2. **Naujo serverio paruošimas** (60 min)
   - Provizionuojamas naujas serveris (LKT virtualizacijos
     platformoje arba dedikuotas)
   - Įdiegiama Ubuntu 24.04 LTS su LUKS šifravimu
   - LUKS passphrase iš LKT slaptažodžių saugyklos
   - Įdiegiamas Docker, GPG, make ([diegimas.md](./diegimas.md) 2 skiltis)

3. **Kodo ir konfigūracijos atstatymas** (30 min)
   ```bash
   cd /opt/mdm
   git clone <repo-url> .
   git checkout v1.0.0   # tas pats versija, kuri buvo
   # Atkurti .env (iš slaptažodžių saugyklos)
   nano .env
   chmod 600 .env
   ```

4. **GPG rakto importavimas** (15 min)
   ```bash
   # Importuoti privatų backup raktą iš slaptažodžių saugyklos
   gpg --import mdm-backup-private.asc
   gpg --list-secret-keys
   ```

5. **Backup'o atsisiuntimas iš off-site** (30 min, priklauso nuo dydžio)
   ```bash
   scp mdm-backup@lkt-nas.kaldep.lt:/srv/backups/mdm/backup-20260510-020001.sql.gpg ./
   scp mdm-backup@lkt-nas.kaldep.lt:/srv/backups/mdm/backup-20260510-020001.sql.gpg.sha256 ./
   sha256sum -c backup-20260510-020001.sql.gpg.sha256
   ```

6. **Restore vykdymas** (60 min)
   ```bash
   make init   # be seed'o; paleidžia postgres + redis
   # Patalpinti backup'ą į volume
   docker compose cp backup-20260510-020001.sql.gpg backup:/backups/
   make restore F=backup-20260510-020001.sql.gpg
   make up
   ```

7. **Validacija** (30 min)
   - `make ps` visi healthy
   - `curl -k https://localhost/readyz` 200
   - Prisijungimas su SUPER_ADMIN, peržiūrėti, kad tenant'ai matomi
   - Audit log paskutiniai įrašai prieš incident'ą matomi
   - **TLS sertifikatas:** ACME jei reikia, naujas serveris turės naują IP
     → DNS A įrašas turi būti pakeistas (LKT DNS administratorius)
   - Įrenginiai per AMAPI auto-sync'ins (per ~5 min.)

8. **Komunikacija** (po stabilios būsenos)
   - LKT vidinis pranešimas, kad sistema atkurta
   - NKSC final report jei buvo P1 incidentas (žr.
     [incidentu-procedura.md](./incidentu-procedura.md))

**Numatoma trukmė:** 3 valandos 30 min (be DNS propagation'o).

### 3.2 Scenarijus B — korumpuota DB

**Aplinkybės:** PostgreSQL volume corrupted (pvz., dėl staigaus
elektros išjungimo), bet OS ir kiti komponentai veikia.

**Žingsniai:**

1. **Stop services** (5 min)
   ```bash
   make down
   ```

2. **Backup volume rename (saugumo dėlei)** (5 min)
   ```bash
   docker volume create mdm_postgres-data-corrupted
   # Manually rename via docker (or just keep old volume offline)
   ```

3. **Recreate postgres volume**
   ```bash
   docker compose rm -f postgres
   docker volume rm mdm_postgres-data
   ```

4. **Run init + restore**
   ```bash
   make init   # sukuria švarią DB
   make restore F=backup-20260510-020001.sql.gpg
   make up
   ```

5. **Validacija** (kaip 3.1 7-as žingsnis)

**Numatoma trukmė:** 90 min.

### 3.3 Scenarijus C — duomenų centro outage

**Aplinkybės:** LKT pirminis DC neprieinamas (force majeure, ilgalaikis
elektros sutrikimas).

**Žingsniai (jei yra alternatyvinis DC):**

- LKT BCP planas (`reference/05.Veiklos_testinumo_valdymo_tvarka.docx`)
  numato alternatyvinę vietą
- Provizionuojama naujas instance alternatyviniame DC
- Kaip Scenarijus A, bet su skirtinga DNS aliase
- LKT komunikacijos planas informuoja vartotojus apie laikiną alternatyvią
  prieigą

**Numatoma trukmė:** ≤ 4 val. (RTO).

### 3.4 Scenarijus D — ransomware ataka

**Aplinkybės:** įsilaužėjai užšifravo failus, reikalauja išpirkos.

**Atsakas:**

1. **Iškart izoliuoti** (5 min)
   ```bash
   # Atjungti nuo interneto
   sudo ufw default deny outgoing
   sudo ufw deny out from any
   ```

2. **NETUNKINKITE backup'ų** — ransomware gali būti latent. Off-site
   backup'ai (LKT NAS, immutable) saugomi atskirai ir nepasiekiami iš
   pažeistos sistemos

3. **Forensika** (skiriama atskira procedūra)
   - Audit log eksportas (jei pasiekiamas)
   - Disko image (`dd` arba `dcfldd`) saugomas atskirame disk'e
   - LKT CSIRT ir NKSC notifikuojami iškart (žr.
     [incidentu-procedura.md](./incidentu-procedura.md))

4. **Atstatymas naujoje aplinkoje** — Scenarijus A su žinomu **švariu**
   backup'u (anksčiau nei suspect kompromitacijos data)

5. **Po-atstatymo papildomi žingsniai**:
   - Visi slaptažodžiai privalo būti pakeisti (LKT vartotojų)
   - Visi JWT secrets — rotuoti (žr. [raktu-rotacija.md](./raktu-rotacija.md))
   - `ENCRYPTION_KEY` — rotuoti
   - GPG backup raktas — rotuoti (naujas keypair, perkrypti egzistuojančius backup'us)

**Numatoma trukmė:** 1-3 dienos (priklauso nuo forensikos).

---

## 4. Testavimo grafikas

DR planas neturi vertės, jei netestuojamas. LKT atsakomybė:

| Periodiškumas | Testas                                                    | Atsakingas        |
|---------------|-----------------------------------------------------------|--------------------|
| Kas mėnesį    | Dry-run restore į atskirą staging stendą                  | MASTERNODE L2     |
| Kas mėnesį    | Backup verifikacija (sha256 + dydžio palyginimas)         | MASTERNODE L2     |
| Kas ketvirtį  | Pilnas DR scenarijus (Scenarijus A) į alternatyvinį stendą| LKT IT + MASTERNODE|
| Kasmet        | Tabletop exercise su LKT vadovybe                        | LKT BCP koordinatorius |
| Kasmet        | Cross-team DR drill (su NKSC dalyvavimu, jei galima)      | LKT CISO          |

### 4.1 Dry-run restore procedūra (mėnesinis)

```bash
# Atskira test stendas (staging serveris)
ssh staging.mdm.kaldep.lt

cd /opt/mdm-staging
# Pasiimti naujausią backup'ą
scp mdm-backup@lkt-nas:/srv/backups/mdm/backup-$(date +%Y%m%d)*-sql.gpg ./

make down
docker volume rm mdm_postgres-data || true
make init
make restore F=backup-...-.sql.gpg
make up

# Patikrinti
make ps
curl -k https://staging.mdm.kaldep.lt/readyz
# Manual login + tenant check
```

Rezultatas užfiksuojamas `docs/backup-testing-log.md` (FOLLOWUP fazės
artefaktas) su data, trukme, statusu, problemoms (jei buvo).

---

## 5. Atsakomybės (RACI)

| Vaidmuo                 | Iškvietimas | Vykdymas | Patvirtinimas | Informavimas |
|-------------------------|-------------|----------|---------------|--------------|
| LKT IT budėtojas        | R           | C        | I             | -            |
| MASTERNODE L3           | -           | R        | C             | I            |
| LKT IT vadovas          | C           | A        | A             | R            |
| LKT CISO                | C           | I        | C             | I            |
| LKT direktorius         | -           | -        | C (P1)        | R (P1)       |
| NKSC                    | -           | -        | -             | R (P1, P2)   |

**R** — atsakingas (Responsible)
**A** — atskaitingas (Accountable)
**C** — konsultuojamas (Consulted)
**I** — informuojamas (Informed)

---

## 6. Kontaktai (DR aktyvacijos metu)

| Vaidmuo                 | Pirminis kontaktas              | Atsarginis kontaktas        |
|-------------------------|----------------------------------|-----------------------------|
| MASTERNODE L3 (24/7)    | mdm-l3@masternode.lt + 24/7 tel.| dispatch@masternode.lt      |
| LKT IT budėtojas        | it-on-call@kaldep.lt            | it@kaldep.lt                |
| LKT IT vadovas          | it-vadovas@kaldep.lt            | -                           |
| LKT CISO                | ciso@kaldep.lt                  | -                           |
| Google Cloud Support    | per GCP konsolę (tikt jei production AMAPI) | -            |
| NKSC                    | https://www.nksc.lt + incident@nksc.lt | +370 5 X XXX XXXX |
| LKT NAS administratorius| nas-admin@kaldep.lt             | -                           |

Visi kontaktai turi būti **patikrinti kasmet** ir atnaujinti, ypač
budėjimo telefonai. Sąrašas saugomas LKT pasitikėtoje vietoje, ne tik
elektroniniame doc'e.

---

## 7. Po-atstatymo checklist

Po sėkmingo DR atstatymo (bet kuris scenarijus):

- [ ] `make ps` visi servisai `(healthy)`
- [ ] `curl -k https://<DOMAIN>/readyz` grąžina 200
- [ ] TLS sertifikatas validus (jei DNS pasikeitė — ACME pakartotas)
- [ ] SUPER_ADMIN prisijungia, mato visus tenant'us
- [ ] Audit log paskutiniai įrašai prieš incident'ą — yra
- [ ] Įrenginiai per AMAPI sync (po ~5 min. paskutinis sync atnaujintas)
- [ ] Test command (LOCK į testinį įrenginį) — sėkmingas
- [ ] Backup ciklas atnaujintas (next backup 02:00)
- [ ] LKT IT komandai pranešta apie sėkmingą atstatymą
- [ ] Incident report rašomas (P1 atveju 24 val. NKSC early warning)
- [ ] Lessons learned dokumentas atnaujintas

---

## 8. Versijos

| Versija | Data       | Pakeitimai                        |
|---------|------------|------------------------------------|
| 1.0.0   | 2026-05-11 | Pradinė DR plano versija          |

Sekantis peržiūros terminas: **2026-11-11** (kas 6 mėn. peržiūra arba
po didelio incidento).
