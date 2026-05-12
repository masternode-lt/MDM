# Incidentų valdymo procedūra

**Tikslinė auditorija:** LKT saugumo budėtojas (24/7), LKT CISO,
MASTERNODE saugumo inžinierius, NKSC kontaktinis asmuo

**Susiję LKT TIS dokumentai:** `reference/03.Kibernetiniu_incidentu_valdymo_planas.docx` ir `reference/03.3_priedas.docx`
**Susiję teisės aktai:** NIS2 direktyva (ES) 2022/2555, LR kibernetinio saugumo įstatymas, LRV nutarimas Nr. 716 (KSRA)

Šis dokumentas — techninis priedas LKT pagrindiniam Kibernetinių incidentų
valdymo planui. Detalūs organizaciniai žingsniai (vidinė komunikacijos
grandinė, krizių komiteto sušaukimas, viešųjų ryšių koordinavimas) —
pirminis LKT dokumentas.

---

## 1. Incidento klasifikacija

LKT MDM kontekste incidentai klasifikuojami penkiais sunkumo lygiais
(suderinta su LKT TIS klasifikatoriumi).

| Lygmuo | Apibūdinimas                                                          | RTO   | Eskalavimas         | NKSC pranešimas |
|--------|-------------------------------------------------------------------------|-------|---------------------|------------------|
| **P1** | Kritinis — sistema visiškai nepasiekiama, duomenų praradimas, kompromitacija | 4 val.| Iškart 24/7 grandinė| Privalomas       |
| **P2** | Aukštas — saugumo įvykis arba dalinis funkcionalumo praradimas | 8 val.| Per 30 min.         | Galimas (po įvertinimo) |
| **P3** | Vidutinis — vieno tenant'o problema, nebloko valdymo | 24 val.| Per 2 val.          | Ne, nebent peržengia threshold'ą |
| **P4** | Žemas — vieno vartotojo problema, work-around yra | 72 val.| Per 1 darbo dieną   | Ne               |
| **P5** | Informacinis — anomalija, reikalauja stebėsenos    | -     | Routing'as palaikymui| Ne              |

### 1.1 NIS2 reportable threshold'ai

Pagal NIS2 direktyvą, LKT kaip esminis subjektas turi pranešti NKSC
incidentus, kurie:

- Sukelia **didelį operacinį sutrikimą** (paveikia ≥ 100 įrenginių)
- Sukelia **finansinę žalą** > XX EUR (LKT politikos nustatomas
  threshold'as)
- Apima **asmens duomenų pažeidimą** (tuomet papildomai ADTAĮ pagal GDPR
  art. 33)
- Yra **piktybinė ataka** (ne klaida, ne natūralus sutrikimas)
- Sukelia **tarpvalstybinį poveikį** (LKT atveju mažai tikėtina, bet
  įmanoma per AMAPI / Google priklausomybę)

Konkretūs threshold'ai gali keistis pagal NKSC gaires. Diegimo metu LKT
CISO patikslina aktualius slenksčius.

### 1.2 Pavyzdiniai incidentai pagal kategoriją

**P1 — Kritinis:**
- Backend visi container'iai nestartuoja po atnaujinimo
- DB volume corrupted, restore nepavyko
- Ransomware ataka (failai užšifruoti)
- Vidinis aktorius (insider threat) eksportavo audit logus į išorę
- TLS privatus raktas atskleistas viešai

**P2 — Aukštas:**
- 50% įrenginių neatsako į komandas (galima AMAPI outage)
- Brute force ataka pavyko (account lockout neapsaugojo)
- DDoS prieš `/api/auth/login`
- AMAPI service account JWT secret atskleistas

**P3 — Vidutinis:**
- Vienas tenant'as negali prisijungti (DB schema lock)
- Backup'as nepavyko paeiliui 2 dienas
- Sertifikatas baigs galioti per < 7 d., ACME renewal failas

**P4 — Žemas:**
- Vienas vartotojas užrakintas po 5 nesėkmingų bandymų
- Įrenginys neatsako, bet sąraše tik vienas
- Pranešimas el. paštu neišsiųstas

**P5 — Informacinis:**
- Anomalus login pattern (vidurnaktis iš anksčiau nematyto IP)
- Padidėjęs failed_login_count vieno vartotojo
- Audit log eksportas užtruko ilgiau nei tikėtasi

---

## 2. Incidento aptikimas

### 2.1 Aptikimo šaltiniai

| Šaltinis                | Tipas              | Pavyzdys                                |
|--------------------------|--------------------|-----------------------------------------|
| Audit log               | Reactive          | `SECURITY_EVENT` kategorija (lockout, MFA disable, role change) |
| Monitoring (Sentinel)   | Reactive + Proactive | Failed login burst, sertifikato expiry |
| Healthcheck             | Reactive          | `/readyz` 500 ar timeout                |
| Vartotojo pranešimas    | Reactive          | "Negaliu prisijungti", "Politika neveikia" |
| Trečiosios šalies pranešimas | Reactive     | Google Cloud Trust & Safety, NKSC      |
| Periodinis auditas      | Proactive         | LKT TIS žurnalų peržiūros tvarka       |
| Penetration test        | Proactive         | Trečiosios šalies pen-test radiniai     |

### 2.2 Pirmas atsakas — saugumo budėtojas

Po aliarmų gavimo (Sentinel alert, monitoring page, telefonai), saugumo
budėtojas:

**Per 5 min.:**

1. Patvirtinti, kad alert'as tikras (ne false positive)
2. Patikrinti, kad sistema dar pasiekiama: `make ps`,
   `curl https://<DOMAIN>/readyz`
3. Sukurti incidento įrašą LKT ticket'ų sistemoje su unikaliu ID

**Per 15 min.:**

4. Preliminariai klasifikuoti (P1-P5)
5. Pradėti incident log su laiko žymomis ir veiksmais

**Per 30 min. (jei P1/P2):**

6. Iškviesti MASTERNODE L3 (24/7)
7. Iškviesti LKT IT vadovą
8. Pranešti LKT CISO

---

## 3. Pirminis atsakas (containment)

### 3.1 90 min. atsakas — saugumo įvykiui (P1/P2)

```
T+0     — Aptiktas alert'as
T+5     — Patvirtinta, kad incidentas tikras
T+15    — Klasifikacija (P1)
T+30    — MASTERNODE L3 ir LKT IT vadovas įsijungė į call'ą
T+45    — Containment'as: izoliacija (atjungti tinklą, blokuoti IP)
T+60    — Forensikos paruošimas: audit eksportas, container logs
T+75    — Vidinė komunikacija LKT vadovybei (jei P1)
T+90    — Pirmas atsakymas užfiksuotas; pereinama į recovery
```

### 3.2 Containment'o veiksmai

Pagal incidento tipą:

**Brute force / DDoS:**
```bash
# Pastatyti agresyvią rate-limit (laikinai)
# Atjungti pažeistus IP per UFW
sudo ufw deny from <ip>
# Caddy abuse_ip plugin (jei sukonfigūruotas)
```

**Kompromitacijos įtarimas (insider, password leak):**
```bash
# Užrakinti įtariamą vartotoją
make backend-shell
node dist/scripts/lock-user.js --email user@... --reason "incident-XXX"
# Revoke visų vartotojo refresh tokens
node dist/scripts/revoke-sessions.js --email user@...
```

**Ransomware įtarimas:**
```bash
# Atjungti nuo interneto
sudo ufw default deny outgoing
# NEPERKRAUTI sistemos — RAM forensika galima
# Image disko snapshot'ą per dd ar VM snapshot
```

**AMAPI compromise (service account leak):**
```bash
# GCP konsolėje: pakeisti service account raktus
gcloud iam service-accounts keys delete <KEY_ID> --iam-account=mdm-amapi@...
gcloud iam service-accounts keys create new-key.json --iam-account=mdm-amapi@...
# Atnaujinti `.env`, restart backend
make restart
```

---

## 4. NKSC pranešimas (NIS2 reikalavimai)

NIS2 art. 23 perkėlimas į LR teisę nustato tris terminus:

### 4.1 Early warning — 24 valandos

Per **24 valandas** nuo aptikimo (ne nuo incidento prasidžios), LKT
privalo pateikti NKSC pirminį pranešimą.

**Pranešimo turinys (minimumas):**

- Incidento tipas (kibernetinė ataka / klaida / kt.)
- Ar yra piktybinis (suspect malicious)
- Ar yra tarpvalstybinis poveikis
- Trumpas faktų aprašymas (2-3 sakiniai)
- LKT kontaktinis asmuo

**Pranešimo kanalas:** https://www.nksc.lt/pranesimas-apie-incidenta arba
oficialiu el. laišku `incident@nksc.lt` (patvirtinti tikslų adresą NKSC
sutartiniuose dokumentuose).

**Pavyzdys (P1 ransomware):**

```
Tema: NIS2 Early Warning — Lietuvos kalėjimų tarnyba — MDM sprendimas — IRO-2026-005

Aptikimo data/laikas: 2026-05-11 03:42 UTC
Incidento tipas: piktybinė ataka (ransomware įtarimas)
Tarpvalstybinis poveikis: nežinoma
Paveiktos sistemos: MDM (Android įrenginių valdymas)
Paveikti vartotojai: ~XX administratoriai, XXX įrenginiai
Trumpa faktinė aprašymas: 03:42 UTC pastebėta Postgres volume failų
šifravimo aktyvumas; sistema iškart izoliuota nuo tinklo.
Veiksmų statusas: containment'as atliktas, forensika prasideda.

Kontaktinis asmuo: <CISO vardas>, ciso@kaldep.lt, +370 5 XXX XXXX
```

### 4.2 Incident notification — 72 valandos

Per **72 valandas** — detali analizė.

**Pranešimo turinys:**

- Pilna faktinė aprašymas (kas, kada, kaip)
- Paveiktos sistemos ir vartotojai
- Žalos vertinimas (operacinė, finansinė, reputacija)
- Atlikti containment ir recovery veiksmai
- Status update (sistema atkurta / vis dar paveikta)
- IOC (Indicators of Compromise) — IP, hash, signature
- Komunikacija — kas ir kada informuotas

### 4.3 Galutinis pranešimas — 1 mėnuo

Per **1 mėnesį** nuo incidento — galutinė ataskaita.

**Pranešimo turinys:**

- Pilna chronologija
- Šaknų priežastys (root cause analysis)
- Lessons learned
- Įgyvendintos / planuojamos korekcinės priemonės
- Patikslinta žalos analizė
- KSRA atitikties įvertinimas po incidento

### 4.4 ADTAĮ inspekcija (jei asmens duomenys)

Jei incidentas apima **asmens duomenų pažeidimą** (GDPR art. 33):

- Atskiras pranešimas Valstybinės duomenų apsaugos inspekcijai (ADTAĮ /
  VDAI) per **72 valandas**
- Forma: https://vdai.lrv.lt
- Lygiagretus su NKSC pranešimu (ne vietoje)

LKT DPO koordinuoja.

---

## 5. Forensinė informacija

Pirminis forensinis paketas paruošiamas iškart po containment'o.

### 5.1 Audit log eksportas

```bash
# Eksportuoti VISĄ paskutinį mėnesį (apima incidento periodą)
make audit-export TENANT=<paveiktas-slug> \
  FROM=2026-04-11 TO=2026-05-11 \
  CATEGORY=ALL FORMAT=json
# Rezultatas: backups/audit-export-<ts>.zip su manifest.json (SHA-256)
```

### 5.2 Container logs

```bash
mkdir -p /tmp/incident-IRO-2026-005
cd /tmp/incident-IRO-2026-005
for svc in backend frontend caddy postgres redis backup; do
  docker compose logs --no-color --timestamps $svc > $svc.log
done
sha256sum *.log > logs.sha256
tar czf logs.tar.gz *.log logs.sha256
```

### 5.3 System logs

```bash
sudo journalctl --since "2026-05-10" > /tmp/incident-IRO-2026-005/journal.log
sudo cp /var/log/auth.log /tmp/incident-IRO-2026-005/
sudo cp /var/log/syslog /tmp/incident-IRO-2026-005/
sudo cp /var/log/ufw.log /tmp/incident-IRO-2026-005/
```

### 5.4 Paskutinis backup (švarus)

```bash
# Paimti backup'ą iš PRIEŠ incidento data
ls -la /var/lib/docker/volumes/mdm_backup-data/_data/
cp /var/lib/docker/volumes/mdm_backup-data/_data/backup-20260510-020001.sql.gpg \
  /tmp/incident-IRO-2026-005/
# Hash'ą saugoti chain-of-custody
sha256sum backup-20260510-020001.sql.gpg > backup.sha256
```

### 5.5 Disk image (tik kritiniam P1 atveju)

```bash
# Iš live LiveCD / rescue mode (kad sistema nebūtų write'inta)
sudo dd if=/dev/sda of=/mnt/external/disk-image.img bs=4M status=progress
sudo sha256sum /mnt/external/disk-image.img > /mnt/external/disk-image.sha256
```

### 5.6 Chain-of-custody

Visi artefaktai turi SHA-256 hash'ą. Sukuriamas centralizuotas
`chain-of-custody.txt` failas su:

- Artefakto pavadinimas
- SHA-256
- Kas paėmė (vardas, laikas)
- Kam perduota (jei perduota toliau)
- Saugojimo vieta

LKT TIS žurnalinių įrašų valdymo tvarka
(`reference/04.Zurnaliniu_irasu_valdymo_tvarka.docx`) nustato saugojimo
terminus forensiniam paketui (rekomenduojama 7 m.).

---

## 6. Komunikacija

### 6.1 Vidinė LKT komunikacija

| Adresatas              | Kada                  | Kanalas                 |
|------------------------|------------------------|--------------------------|
| LKT IT vadovas         | Iškart (P1/P2)         | Telefonas, el. paštas    |
| LKT CISO               | Per 30 min. (P1/P2)    | Telefonas, el. paštas    |
| LKT direktorius        | Per 1 val. (P1)        | Telefonas (per vadovą)   |
| LKT DPO                | Per 1 val. (jei asmens duomenys) | El. paštas       |
| Visi vartotojai        | Po atstatymo (P1)      | LKT intranet, el. laiškas|

### 6.2 Išorinė komunikacija

| Adresatas              | Kada                  | Kanalas                 |
|------------------------|------------------------|--------------------------|
| NKSC                   | Per 24 val. (early warning), 72 val. (notification), 1 mėn. (final) | https://www.nksc.lt |
| ADTAĮ inspekcija       | Per 72 val. (jei asmens duomenys) | https://vdai.lrv.lt |
| MASTERNODE             | Iškart (P1/P2)        | mdm-l3@masternode.lt + 24/7 tel. |
| Google Cloud Support   | Jei AMAPI compromise   | GCP konsolė              |
| Viešumas / žiniasklaida| Po LKT direktoriaus patvirtinimo | LKT vidinė koordinacija |
| Įrenginių vartotojai (LKT darbuotojai) | Po atstatymo | LKT intranet  |

### 6.3 Komunikacijos draudimai

- **Niekuomet** detalios klaidos pranešimai į išorę be CISO patvirtinimo
- **Niekuomet** IOC publikavimas, kuris gali padėti atakuotojui suprasti,
  kaip aptikimas vyko
- Su žiniasklaida bendrauja **tik** LKT viešųjų ryšių skyrius arba LKT
  direktoriaus paskirtas asmuo

---

## 7. Lessons learned procedūra

Per **2 savaites** nuo incidento uždarymo:

### 7.1 Post-mortem susitikimas

Dalyviai:

- LKT IT vadovas
- LKT CISO
- MASTERNODE techninis lyderis
- Saugumo budėtojas, kuris reagavo
- (Opcionaliai) LKT direktorius P1 atveju

Darbotvarkė:

1. Chronologijos peržiūra (laiko juosta)
2. Kas vyko gerai (positive)
3. Kas vyko blogai (negative)
4. Šaknų priežastys (5 Whys)
5. Korekcinės priemonės (su deadline'ais)
6. Procedūrų peržiūra (ar šis dokumentas adekvatus?)

### 7.2 Lessons learned report

Po susitikimo — dokumentas saugomas LKT TIS žurnale (`reference/03`).
Šablonas:

```markdown
# Lessons Learned: IRO-2026-005 (P1 ransomware)

## Chronologija
[laikų juosta]

## Šaknų priežastis
[techninis aprašymas]

## Kas vyko gerai
- ...

## Kas vyko blogai
- ...

## Korekcinės priemonės
| Veiksmas | Atsakingas | Terminas | Statusas |
|----------|------------|----------|----------|
| ...      | ...        | YYYY-MM-DD| open    |

## Procedūrų atnaujinimai
- ...
```

### 7.3 Korekcinių priemonių stebėsena

LKT CISO kas mėnesį peržiūri korekcinių priemonių sąrašą; uždarytos
priemonės pažymimos `closed`, su data ir patvirtinimu.

---

## 8. Šablonai

### 8.1 Incident log šablonas

```
# Incident Log: IRO-YYYY-NNN

Pavadinimas: [trumpas aprašas]
Klasifikacija: [P1/P2/P3/P4/P5]
Aptikimo data: YYYY-MM-DD HH:MM UTC
Aptiko: [vardas]
Uždaryta: YYYY-MM-DD HH:MM UTC

## Veiksmai
| Laikas (UTC) | Veiksmas | Atsakingas | Pastabos |
|--------------|----------|------------|----------|
| 03:42        | Alert'as gautas iš Sentinel | budėtojas | ... |
| 03:48        | Patikrinta /readyz — 500 | ... |
...

## NKSC pranešimai
- Early warning: 2026-05-11 14:00 (IRO-2026-005)
- Notification: 2026-05-13 14:00
- Final: 2026-06-11 14:00

## Forensikos paketas
- audit-export-2026-05-11.zip (sha256: ...)
- logs.tar.gz (sha256: ...)
- backup-20260510-020001.sql.gpg (sha256: ...)
```

### 8.2 Communication template (vidinis LKT)

```
Tema: [LKT MDM] Sistema laikinai nepasiekiama (IRO-2026-005)

Gerbiamieji kolegos,

Š. m. 2026-05-11, ~03:45 UTC, MDM sprendimas buvo laikinai sustabdytas
dėl saugumo incidento. Mūsų komanda dirba atkurti normalų darbą.

Numatomas atstatymo laikas: iki 2026-05-11 07:45 UTC (4 val.).

Per šį laiką:
- Įrenginiai veikia su paskutine žinoma politika
- Naujų įrenginių onboardingas laikinai sustabdytas
- Audit eksportas neprieinamas

Atnaujinimai kas valandą šiuo el. paštu.

Klausimai: it@kaldep.lt
```

---

## 9. Versijos

| Versija | Data       | Pakeitimai                       |
|---------|------------|-----------------------------------|
| 1.0.0   | 2026-05-11 | Pradinė procedūros versija       |

Peržiūros terminas: kasmet arba po didelio incidento (lessons learned).
