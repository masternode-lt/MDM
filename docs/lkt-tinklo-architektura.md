# LKT MDM tinklo architektūra

**Tikslinė auditorija:** LKT tinklo administratoriai, MASTERNODE
diegimo inžinieriai, NKSC tinklo segmentavimo auditas

**Sprendimo versija:** 1.0.0
**Dokumento data:** 2026-05-12

Šis dokumentas detalizuoja siūlomą tinklo topologiją MDM sprendimo
diegimui Lietuvos kalėjimų tarnybos (LKT) infrastruktūroje. Apima
tinklo segmentavimą, užkardos taisykles, DNS, TLS sertifikatus, tarpinių
serverių konfigūraciją ir atitikties analizę pagal LKT TIS dokumentus.

---

## 1. Aukšto lygio diagrama

Diagrama parodo pagrindinius MDM sprendimo komponentus ir jų sąsajas su
LKT vidiniu tinklu bei išorinėmis sistemomis.

```mermaid
flowchart TB
  subgraph INET["Internet"]
    GAMAPI["Google AMAPI<br/>androidmanagement.googleapis.com"]
    GPLAY["Managed Google Play<br/>play.google.com"]
    AZSENT["Microsoft Sentinel<br/>*.ingest.monitor.azure.com"]
    AZAAD["Entra ID OIDC<br/>login.microsoftonline.com"]
    ADM_REMOTE["LKT administratorius<br/>(nuotolinis VPN)"]
  end

  subgraph LKT_NET["LKT WAN / LAN"]
    direction TB

    subgraph LKT_EDGE["LKT tinklo kraštas"]
      FW_EXT["FortiGate WAF<br/>HSTS, rate-limit"]
      VPN_GW["LKT VPN šliuzas<br/>(IPsec / SSL VPN)"]
    end

    subgraph DMZ["DMZ segmentas (VLAN 10)"]
      MDM_HOST["MDM serveris<br/>Caddy + Backend + FE<br/>+ PG + Redis"]
    end

    subgraph LAN_ADM["Administravimo LAN (VLAN 20)"]
      ADM_LOCAL["LKT administratorius<br/>(vietoje)"]
    end

    subgraph LAN_PRISON["Kalėjimų LAN (VLAN 30+)"]
      DEV_AND["Android įrenginiai<br/>(personalas / kioskos)"]
    end

    subgraph BACKUP_NET["Backup VLAN (VLAN 40)"]
      NAS["LKT NAS<br/>GPG šifruotos kopijos"]
    end

    subgraph SIEM_NET["SIEM VLAN (VLAN 50)"]
      FORTISIEM["LKT FortiSIEM<br/>(jei diegiamas)"]
    end

    FW_INT["LKT vidinė užkarda<br/>(tarp VLAN'ų)"]
  end

  ADM_REMOTE -->|HTTPS 443| FW_EXT
  FW_EXT -->|HTTPS 443<br/>tik admin tinklas| MDM_HOST
  ADM_LOCAL -->|HTTPS 443| FW_INT
  FW_INT -->|HTTPS 443| MDM_HOST

  DEV_AND -->|HTTPS 443 outbound| FW_INT
  FW_INT -->|HTTPS 443| GAMAPI
  FW_INT -->|HTTPS 443| GPLAY

  MDM_HOST -->|HTTPS 443 outbound| GAMAPI
  MDM_HOST -->|HTTPS 443 outbound| AZSENT
  MDM_HOST -->|HTTPS 443 outbound| AZAAD
  MDM_HOST -->|rsync SSH 22| NAS
  MDM_HOST -->|syslog TCP 6514 TLS| FORTISIEM

  ADM_REMOTE -.->|IPsec / SSL VPN| VPN_GW
  VPN_GW --> FW_INT
```

**Pastabos prie diagramos:**

- MDM serveris yra **DMZ** segmente, **atskirtas** nuo LKT vidinių LAN
  segmentų (ADR-006);
- Android įrenginiai komunikuoja su MDM **NETIESIOGIAI** — visa
  policy sinchronizacija vyksta per Google AMAPI, kuris yra outbound
  įrenginio pusėje;
- Outbound srautai į Internet (AMAPI, Sentinel, Entra ID) eina per
  LKT vidinę užkardą su griežtai apibrėžtomis taisyklėmis;
- Nuotolinė administratoriaus prieiga **privalo** eiti per LKT VPN
  šliuzą (jokio tiesioginio HTTPS iš Internet į MDM be VPN).

---

## 2. Tinklo segmentavimas

Tinklo segmentavimas atitinka KSRA principą „defense in depth" ir LKT
TIS dokumento
[`08.Tinklu_ir_IS_isigijimo`](../reference/08.Tinklu_ir_IS_isigijimo.docx)
reikalavimus.

### 2.1 VLAN paskirstymas

| VLAN ID  | Pavadinimas          | Paskirtis                                            | IP segmentas (pvz.) |
|----------|----------------------|------------------------------------------------------|---------------------|
| VLAN 10  | DMZ                  | MDM serveris, kiti DMZ servisai                      | 10.10.10.0/24       |
| VLAN 20  | Administravimo LAN   | LKT IT administratorių darbo vietos                  | 10.10.20.0/24       |
| VLAN 30+ | Kalėjimų LAN         | Atskirų kalėjimų vidinis tinklas (vienas VLAN viena įstaiga) | 10.20.X.0/24 |
| VLAN 40  | Backup VLAN          | LKT NAS atsarginėms kopijoms                         | 10.10.40.0/24       |
| VLAN 50  | SIEM VLAN            | LKT FortiSIEM, log kolektoriai                       | 10.10.50.0/24       |
| VLAN 100 | Valdymo (management) | Tinklo įrangos OOB management                        | 10.10.100.0/24      |

IP segmentai pavyzdiniai — realūs LKT segmentai apibrėžiami diegimo metu.

### 2.2 Segmentavimo principai

1. **MDM serveris DMZ'e** — nei tiesiogiai ekspozicija į Internet (be
   FortiGate WAF), nei tiesioginis ryšys su LKT vidiniu LAN'u (yra
   FortiGate vidinė užkarda);
2. **Backup target — atskira VLAN** — LKT NAS yra atskiroje VLAN 40, su
   užkardos taisykle, leidžiančia **tik** rsync SSH (port 22) iš MDM
   serverio. Joks kitas srautas nepraeina (joks SMB, joks NFS — užkarda
   blokuoja);
3. **Sentinel forwarding per Azure outbound NAT** — MDM serveris turi
   outbound prieigą prie `*.ingest.monitor.azure.com` per LKT vidinę
   užkardą su NAT'u. Nei vienas kitas srautas į Internet **nėra
   leidžiamas** iš DMZ;
4. **FortiSIEM forwarding** — jei LKT diegia vidinį FortiSIEM, MDM
   siunčia syslog TCP/TLS (port 6514) į SIEM VLAN. Užkarda leidžia tik
   šį konkretų portą iš MDM serverio IP;
5. **Android įrenginiai NEPRISIJUNGIA prie MDM** — jie kalbasi tik su
   Google AMAPI (kuris yra Internet'e). Tarp Android įrenginių LAN ir
   MDM DMZ **nėra** tiesioginio tinklo srauto.

### 2.3 Tinklo srauto sąveika

```mermaid
flowchart LR
  subgraph Internal["LKT vidinis"]
    ADM["Admin LAN<br/>VLAN 20"]
    BKP["Backup NAS<br/>VLAN 40"]
    SIEM["FortiSIEM<br/>VLAN 50"]
  end

  subgraph Mid["DMZ"]
    MDM["MDM serveris<br/>VLAN 10"]
  end

  subgraph Ext["Internet"]
    G["Google AMAPI"]
    M["Microsoft Sentinel + Entra ID"]
  end

  ADM -->|HTTPS 443 inbound| MDM
  MDM -->|rsync SSH 22 outbound| BKP
  MDM -->|syslog 6514 TLS outbound| SIEM
  MDM -->|HTTPS 443 outbound| G
  MDM -->|HTTPS 443 outbound| M
```

---

## 3. Firewall taisyklės

Žemiau pateiktas pagrindinių užkardos taisyklių sąrašas. Konkrečios
FortiGate / Cisco ASA / iptables taisyklės adaptuojamos pagal LKT
naudojamą įrangą.

### 3.1 Inbound taisyklės (į MDM serverį)

| #   | Šaltinis (IP/VLAN)           | Tikslas             | Protokolas | Portas | Veiksmas | Paaiškinimas                                                |
|-----|------------------------------|---------------------|------------|--------|----------|-------------------------------------------------------------|
| 1   | LKT Admin LAN (VLAN 20)      | MDM (10.10.10.10)   | TCP        | 443    | ALLOW    | Administratorių UI prieiga                                  |
| 2   | LKT VPN pool                 | MDM (10.10.10.10)   | TCP        | 443    | ALLOW    | Nuotoliniai administratoriai per VPN                        |
| 3   | LKT Admin LAN (VLAN 20)      | MDM (10.10.10.10)   | TCP        | 22     | ALLOW    | SSH į MDM hostą (tik administravimas)                       |
| 4   | LKT monitoring (VLAN 100)    | MDM (10.10.10.10)   | TCP        | 9100   | ALLOW    | Node exporter (Prometheus), jei naudojamas                  |
| 99  | bet kuris kitas              | MDM                 | bet koks   | bet koks | DENY     | Default deny (užkarda log'ina)                              |

### 3.2 Outbound taisyklės (iš MDM serverio)

| #   | Šaltinis           | Tikslas                                       | Protokolas | Portas    | Veiksmas | Paaiškinimas                                          |
|-----|--------------------|-----------------------------------------------|------------|-----------|----------|-------------------------------------------------------|
| 10  | MDM (10.10.10.10)  | `androidmanagement.googleapis.com`           | TCP        | 443       | ALLOW    | Google AMAPI                                          |
| 11  | MDM (10.10.10.10)  | `oauth2.googleapis.com`                       | TCP        | 443       | ALLOW    | Google OAuth2 token endpoint                          |
| 12  | MDM (10.10.10.10)  | `*.ingest.monitor.azure.com`                 | TCP        | 443       | ALLOW    | Microsoft Sentinel Logs Ingestion                     |
| 13  | MDM (10.10.10.10)  | `login.microsoftonline.com`                  | TCP        | 443       | ALLOW    | Entra ID OIDC                                         |
| 14  | MDM (10.10.10.10)  | `*.docker.io`, `*.docker.com`                | TCP        | 443       | ALLOW    | Docker image atnaujinimai (tik windowed maintenance)  |
| 15  | MDM (10.10.10.10)  | `registry.npmjs.org`                         | TCP        | 443       | ALLOW    | NPM paketų atnaujinimai (tik dev/staging)             |
| 20  | MDM (10.10.10.10)  | NAS (10.10.40.10)                            | TCP        | 22        | ALLOW    | rsync SSH atsarginės kopijos                          |
| 21  | MDM (10.10.10.10)  | FortiSIEM (10.10.50.10)                      | TCP        | 6514      | ALLOW    | Syslog TCP/TLS RFC 5424                               |
| 22  | MDM (10.10.10.10)  | SMTP relay (10.10.X.X)                       | TCP        | 587 / 465 | ALLOW    | El. pašto siuntimas pranešimams                       |
| 30  | MDM (10.10.10.10)  | DNS (10.10.X.X)                              | UDP/TCP    | 53        | ALLOW    | DNS užklausos                                         |
| 31  | MDM (10.10.10.10)  | NTP (10.10.X.X arba `pool.ntp.org`)          | UDP        | 123       | ALLOW    | Laiko sinchronizacija (kritinė TOTP MFA)              |
| 99  | MDM                | bet kuris kitas                              | bet koks   | bet koks  | DENY     | Default deny outbound                                  |

### 3.3 Android įrenginių užkardos taisyklės (kalėjimo LAN)

| #   | Šaltinis (VLAN 30+)      | Tikslas                               | Protokolas | Portas | Veiksmas | Paaiškinimas                                  |
|-----|--------------------------|---------------------------------------|------------|--------|----------|-----------------------------------------------|
| 40  | Android įrenginiai       | `*.googleapis.com`                    | TCP        | 443    | ALLOW    | AMAPI klientas                                |
| 41  | Android įrenginiai       | `play.google.com`, `*.gvt1.com`       | TCP        | 443    | ALLOW    | Managed Google Play                           |
| 42  | Android įrenginiai       | `*.gstatic.com`, `*.googleusercontent.com` | TCP    | 443    | ALLOW    | Google CDN (app downloads)                    |
| 43  | Android įrenginiai       | NTP                                   | UDP        | 123    | ALLOW    | Laiko sinchronizacija                         |
| 44  | Android įrenginiai       | DNS                                   | UDP/TCP    | 53     | ALLOW    | DNS                                           |
| 99  | Android įrenginiai       | bet kuris kitas                       | bet koks   | bet koks | DENY   | Joks kitas srautas (ne email, ne web naršymas)|

**SVARBU:** kalėjimų aplinkos Android įrenginiai pagal politiką **NETURI
turėti** prieigos prie bendrų Internet svetainių (Google paieška,
YouTube, soc. tinklai). Visa naršymo funkcija yra išjungta kioskoje
politikoje.

---

## 4. DNS konfigūracija

### 4.1 Privatus DNS (vidiniam tinklui)

LKT vidinis DNS serveris turi turėti A įrašą:

```
mdm.lkt.lt.          IN  A   10.10.10.10
```

Visi LKT vidiniai administratoriai ir įrenginiai (per LKT WAN)
prisijungia per šį vardą. Tai užtikrina, kad:

- Caddy SNI veikia korektiškai (TLS sertifikatas išduotas šiam vardui);
- Audit log įrašai turi konsistentų host name kaip šaltinį;
- DNS gedimas sukelia švarią klaidą, ne IP timeout.

### 4.2 Public DNS (jeigu MDM eksponuojamas Internet'e)

**Rekomenduojamas pasirinkimas:** MDM **NĖRA** eksponuojamas Internet'e
tiesiogiai. Nuotoliniai administratoriai pasiekia per LKT VPN.

**Alternatyvus pasirinkimas:** jei dėl organizacinių priežasčių MDM turi
būti pasiekiamas iš Internet'o (pvz., partneriams iš kitų institucijų),
tada:

```
mdm.lkt.lt.          IN  A   <vieša-LKT-edge-IP>
```

Su griežtais FortiGate WAF apribojimais:

- Geografinis filtras: prieiga tik iš Lietuvos IP'ų;
- Rate-limit: 60 req/min per IP;
- Source IP allowlist: tik žinomi LKT partneriai (sąrašas
  administruojamas atskirai);
- HTTPS only (HTTP redirect į HTTPS);
- HSTS antraštė įjungta (Caddy ją prideda automatiškai).

### 4.3 Split DNS scenarijus

Jeigu naudojamas tas pats DNS vardas (`mdm.lkt.lt`) ir vidiniam, ir
išoriniam dažniui, taikomas Split DNS:

| DNS zona           | Užklausos šaltinis            | Atsakymas (A įrašas)            |
|--------------------|--------------------------------|---------------------------------|
| Vidinė LKT DNS     | LKT vidinis klientas / VPN     | 10.10.10.10 (vidinis MDM IP)    |
| Vieša DNS (jei naudojama) | Internet klientas        | `<LKT-edge-IP>` (vieša FortiGate IP) |

LKT DNS serveris konfigūruojamas su atskira zona arba response-policy
zone (RPZ).

---

## 5. TLS sertifikatai

Caddy 2 (ADR-006) tvarko TLS terminaciją MDM serveryje. Yra trys
sertifikatų gavimo variantai pagal diegimo scenarijų.

### 5.1 Variantas A: viešas Let's Encrypt

**Kada naudoti:** jeigu MDM eksponuojamas Internet'e (žr. 4.2) su
visuomenei žinomu DNS vardu.

**Pranašumai:**

- Automatinis sertifikato atnaujinimas (Caddy ACME klientas);
- Nemokama;
- Naršyklės pripažįsta be papildomos konfigūracijos.

**Trūkumai:**

- Reikalauja viešo HTTP-01 arba DNS-01 challenge;
- Sertifikato pirminis raktų generavimas yra Caddy konteinerio viduje
  (LKT kriptografijos tvarka gali to nepriimti — žr.
  [`reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`](../reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx)).

### 5.2 Variantas B: LKT vidinė CA (REKOMENDUOJAMA)

**Kada naudoti:** standartinis MDM diegimas LKT vidinėje
infrastruktūroje.

**Procedūra:**

1. LKT vidinė CA generuoja **server certificate** vardui `mdm.lkt.lt` su
   2048+ bit RSA arba ECDSA P-256/P-384 raktu;
2. CA atitinkamas root + intermediate sertifikatai įdiegiami visuose
   LKT administratorių darbo vietose (per GPO Windows aplinkoje arba
   Configuration Profile MacOS aplinkoje);
3. MDM serveryje sukonfigūruojama Caddy su explicit cert/key path:

```caddyfile
mdm.lkt.lt {
  tls /etc/caddy/certs/mdm.lkt.lt.crt /etc/caddy/certs/mdm.lkt.lt.key
  # ... kita konfigūracija
}
```

4. Sertifikato atnaujinimo periodiškumas — pagal LKT vidinę CA politiką
   (paprastai 1 metai, su 30 dienų pranešimu).

**Atitiktis:** atitinka
[`reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx`](../reference/11.Kriptografijos_ir_sifravimo_naudojimo_tvarka_v10.0.docx)
reikalavimus dėl LKT kontroliuojamos PKI.

### 5.3 Variantas C: savaime pasirašytas (TIK testavimui)

**Kada naudoti:** lokali dev/staging aplinka. **NIEKADA** production
aplinkoje.

```caddyfile
mdm.lkt.lt {
  tls internal
  # ... Caddy generuoja self-signed
}
```

Naršyklėje teks rankiniu būdu priimti įspėjimą; tai akivaizdžiai
**nepriimtina** production.

### 5.4 TLS politika (visiems variantams)

- **Minimali TLS versija:** 1.2 (TLS 1.3 prioritizuojama);
- **Cipher suites:** tik AEAD (AES-GCM, ChaCha20-Poly1305);
- **HSTS:** `max-age=31536000; includeSubDomains` (Caddy nustato
  automatiškai);
- **OCSP stapling:** įjungtas;
- **Sertifikato pakeitimo aliarmas:** 30 dienų prieš galiojimo pabaigą
  (LKT monitoring sistema turi tai stebėti).

---

## 6. Tarpinių serverių (proxy) konfigūracija

LKT vidinis tinklas gali turėti outbound HTTPS proxy. Jei taip — MDM
backend turi būti sukonfigūruotas naudoti šį proxy AMAPI ir Sentinel
sąsajoms.

### 6.1 Environment kintamieji

`.env` faile (žr. [`diegimas.md`](./diegimas.md)) galima nustatyti:

```bash
# HTTP/HTTPS proxy (jei LKT naudoja outbound proxy)
HTTP_PROXY=http://proxy.lkt.lt:8080
HTTPS_PROXY=http://proxy.lkt.lt:8080

# Hostai, su kuriais komunikuoti TIESIOGIAI (be proxy)
NO_PROXY=localhost,127.0.0.1,10.10.0.0/16,*.lkt.lt
```

Šie kintamieji yra automatiškai paimami Node.js `undici` ir `axios`
klientais, todėl visas backend outbound HTTPS srautas eis per proxy.

### 6.2 Proxy autentifikacija

Jei LKT proxy reikalauja autentifikacijos:

```bash
HTTPS_PROXY=http://mdm-service:PROXY_PASSWORD@proxy.lkt.lt:8080
```

Slaptažodis turi būti saugomas atskirai (per docker secrets arba
`docker-compose.yml` `secrets` sekcijoje), ne plain text `.env` faile.

### 6.3 Proxy CA pasitikėjimas

Jei LKT proxy daro TLS interception (re-encrypt MITM), Caddy ir
backend turi pasitikėti LKT proxy CA sertifikatu:

1. LKT proxy CA root sertifikatas įdedamas į MDM serverio host OS:
   ```bash
   sudo cp lkt-proxy-ca.crt /usr/local/share/ca-certificates/
   sudo update-ca-certificates
   ```

2. Node.js procese reikia papildomai nurodyti:
   ```bash
   NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
   ```

3. Docker konteineriuose — sumount'inti host CA bundle į konteinerio
   `/etc/ssl/certs/`.

**ATSARGIAI:** TLS interception į Google AMAPI / Microsoft Azure
endpoint'us gali pažeisti Google sertifikato pinning ir sukelti
nepageidaujamų prijungimo klaidų. LKT atvejui rekomenduojama
**konfigūruoti proxy bypass** būtent šiems hostams (žr. `NO_PROXY`
sąrašą).

---

## 7. Saugumo zonos atitikties analizė pagal LKT TIS

Šis skyrius parodo, kaip tinklo architektūra atitinka LKT TIS dokumentų
reikalavimus.

### 7.1 `08.Tinklu_ir_IS_isigijimo` atitiktis

| TIS reikalavimas (apibendrintai)             | MDM tinklo architektūros sprendimas                       |
|----------------------------------------------|-----------------------------------------------------------|
| Tinklo segmentavimas tarp zonų               | DMZ / Admin LAN / Backup VLAN / SIEM VLAN atskyrimas      |
| Užkardos tarp segmentų                       | FortiGate vidinė užkarda tarp VLAN'ų; default deny        |
| Logų stebėsena                               | Visi užkardos veiksmai log'inami į SIEM (žr. 3 skyr.)     |
| Stebėtoji prieigų matrica                    | Žr. 3 skyrių (firewall taisyklių lentelė)                 |
| Saugumo zonų izoliacija                      | MDM serveris DMZ'e, neturi tiesioginio prieigos prie LAN'o |
| Outbound srauto kontrolė                     | Egress filtering — tik žinomi hostai (3.2 skyr.)          |
| TLS visiems valdymo kanalams                 | Caddy TLS 1.2+ (5 skyr.)                                  |

### 7.2 `12.Fizines_apsaugos_tvarka` atitiktis

| TIS reikalavimas                              | MDM tinklo architektūros sprendimas                       |
|-----------------------------------------------|-----------------------------------------------------------|
| Serverio fizinė vieta apsaugotame patalpoje  | LKT duomenų centras / serverių patalpa (KSRA reikalavimas) |
| Tinklo įrangos OOB management                 | VLAN 100 — atskira valdymo VLAN, nepasiekiama iš production |
| Backup media saugojimas                       | LKT NAS — fizinė vieta atskira nuo MDM serverio (skirtingoje serverių patalpoje rekomenduojama) |

### 7.3 `11.Kriptografijos_ir_sifravimo_naudojimo_tvarka` atitiktis

Žr. 5 skyrių (TLS sertifikatai). Atitiktis pasiekiama per Variantą B
(LKT vidinė CA).

### 7.4 Tinklo segmentavimo principų atitikties patvirtinimas

LKT MDM tinklo architektūra **atitinka** šiuos saugumo segmentavimo
principus:

1. **Defense in depth** — keli užkardos sluoksniai (FortiGate WAF
   priekyje + vidinė užkarda tarp VLAN'ų);
2. **Least privilege** — kiekvienas VLAN turi minimalų leistinų
   ryšių sąrašą; visa kita blokuojama (default deny);
3. **Zero trust prielaida** — net vidinis srautas tarp VLAN'ų yra
   tikrinamas, ne pasitikimas;
4. **Segregation of duties** — Admin LAN atskirtas nuo Kalėjimų LAN,
   nuo Backup VLAN, nuo SIEM VLAN.

Atitikties patvirtinimui — LKT vidinė saugumo komanda turi atlikti
**penetracijos testavimą** prieš MDM atestavimą NKSC'ui (žr.
[`saugumas-nksc.md`](./saugumas-nksc.md) ir
[`atestacija/`](./atestacija/) katalogą).

---

## 8. Susiję dokumentai

- [`architektura.md`](./architektura.md) — bendra MDM komponentų
  architektūra;
- [`diegimas.md`](./diegimas.md) — Docker Compose diegimo procedūros;
- [`saugumas-nksc.md`](./saugumas-nksc.md) — KSRA atitikties matrica;
- [`lkt-licenciju-kontekstas.md`](./lkt-licenciju-kontekstas.md) —
  Microsoft licencijų kontekstas;
- [`terminu-zodynas.md`](./terminu-zodynas.md) — terminologijos
  žodynas;
- [`incidentu-procedura.md`](./incidentu-procedura.md) — incidentų
  reagavimas tinklo įvykiams;
- [`dr-planas.md`](./dr-planas.md) — DR planas tinklo
  gedimams.

---

## 9. Architektūriniai sprendimai (ADR atitiktis)

| ADR     | Pavadinimas                              | Sąsaja su tinklo architektūra                  |
|---------|------------------------------------------|------------------------------------------------|
| ADR-001 | TypeORM `schema-per-tenant` izoliacija   | DB tinklo lygyje pasiekiama tik iš backend     |
| ADR-002 | AMAPI dvigubas režimas                   | Outbound HTTPS į `androidmanagement.googleapis.com` |
| ADR-003 | AES-256-GCM šifravimas                   | Raktas saugomas LKT viduje, ne tinklu perduodamas |
| ADR-006 | Caddy 2 reverse proxy                    | TLS terminacija MDM tinklo įvade               |
| ADR-014 | LKT priedų (TIS) integracija             | Šio dokumento pagrindas                        |

---

**Dokumento istorija:**

| Versija | Data       | Autorius                 | Pakeitimai         |
|---------|------------|--------------------------|--------------------|
| 1.0     | 2026-05-12 | MASTERNODE / MDM komanda | Pirminis variantas |
