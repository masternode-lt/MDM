# FortiSIEM integracijos paruošimas

## 1. Įvadas

FortiSIEM adapter'is yra **atsarginis** SIEM integracijos kelias MDM
sprendime. Pirmasis pasirinkimas — **Microsoft Sentinel** (LKT turi Azure
Sentinel licencijas per esamą M365 ekosistemą; žr. `docs/sentinel-setup.md`).

Kada naudoti FortiSIEM:

- **Vidinė LKT infrastruktūra.** LKT turi vidinį FortiSIEM diegimą ir nori
  laikyti audit srautą savo perimetre, neeksporto į Azure.
- **Offline / izoliuoti kolonijiniai padaliniai.** Jei vienas iš LKT
  padalinių neturi WAN ryšio su Azure, bet turi LAN ryšį su vidiniu
  FortiSIEM kolektoriumi.
- **Atsarginis kanalas.** Sentinel ir FortiSIEM gali būti **įjungti
  vienu metu** — `SiemService` siunčia event'ą į abu adapter'ius
  lygiagrečiai (žr. FOLLOWUP.md §3.5).
- **Audit duomenų suverenumas.** Kai NIS2 ar vidiniai LKT TIS dokumentai
  reikalauja, kad saugumo įvykiai pirmiausia būtų saugomi LT teritorijoje.

## 2. Prielaidos (prerequisites)

Prieš diegdami integraciją įsitikinkite:

| Reikalavimas | Detalė |
|---|---|
| Veikiantis FortiSIEM Supervisor + Collector | Versija ≥ 6.5 (TLS 1.2+ palaikymas) |
| TCP/TLS portas | 6514 (standartinis syslog-tls) atvertas tarp MDM serverio ir FortiSIEM kolektoriaus |
| Vidinė CA infrastruktūra | FortiSIEM kolektoriaus serverio TLS sertifikatas pasirašytas LKT vidinės CA arba viešos CA |
| CA sertifikato kelias | CA cert PEM formatu, prieinamas MDM konteineriui (`/run/secrets/fortisiem-ca.pem` — rekomenduojama per Docker secrets) |
| DNS resolve | MDM serveris gali resolve'inti `FORTISIEM_HOST` FQDN |
| Tinklo politika | Outbound TCP 6514 iš MDM DMZ į vidinį FortiSIEM segmentą leistas FortiGate / pfSense politikoje |
| FortiSIEM admin rolė | Galimybė kurti custom parser'ius, device types ir correlation rules |

> **Saugumas.** Naudokite tik `tcp-tls` protokolą produkcijoje. `tcp` (plain)
> palaikomas tik laboratorijai. UDP — nerekomenduojamas (paketai gali būti
> pamesti, KSRA atitikčiai netinka).

## 3. Aplinkos kintamieji

Pridėkite į `.env`:

```env
FORTISIEM_MODE=production
FORTISIEM_HOST=fortisiem-collector.lkt.internal
FORTISIEM_PORT=6514
FORTISIEM_PROTOCOL=tcp-tls
FORTISIEM_CA_CERT_PATH=/run/secrets/fortisiem-ca.pem
FORTISIEM_FACILITY=local0
FORTISIEM_APP_NAME=mdm-backend
FORTISIEM_HOSTNAME=mdm.lkt.lt
```

Reikšmės paaiškinimas:

- **FORTISIEM_MODE** — `mock` testams; `production` produkcijai;
  `disabled` — adapter'is į registry'i nepatenka.
- **FORTISIEM_HOST / FORTISIEM_PORT** — kolektoriaus adresas. Privalomas,
  kai režimas `production`.
- **FORTISIEM_PROTOCOL** — `tcp-tls` (rekomenduojama), `tcp` (plain — tik
  laboratorijai), `udp` (atgalinis suderinamumas).
- **FORTISIEM_CA_CERT_PATH** — CA sertifikato kelias serverio
  verifikacijai. Privalomas, kai `tcp-tls`.
- **FORTISIEM_FACILITY** — Syslog facility. `local0..local7` rezervuoti
  custom aplikacijoms.
- **FORTISIEM_APP_NAME** — RFC 5424 APP-NAME laukas; pasirodys
  FortiSIEM event'o `procName` atribute.
- **FORTISIEM_HOSTNAME** — RFC 5424 HOSTNAME laukas; tipiškai MDM
  serverio FQDN. Šis vardas atsiras kaip FortiSIEM "Reporting Device".

## 4. Syslog formatas

MDM siunčia kiekvieną audit event'ą kaip atskirą RFC 5424 syslog eilutę
TCP framing'u (`\n` separatorius pagal nutylėjimą):

```
<PRIVAL>1 ISO_TIMESTAMP HOSTNAME APPNAME PROCID MSGID - JSON_BODY
```

### 4.1 Pavyzdys (LOGIN_SUCCESS)

```
<134>1 2026-05-11T10:30:00.000Z mdm.lkt.lt mdm-backend 1234 MDM_AUDIT - {"event_id":"5b3c...","timestamp":"2026-05-11T10:30:00.000Z","tenant_id":"lkt-vilnius","actor_email":"jonas.jonaitis@lkt.lt","action":"LOGIN_SUCCESS","resource_type":"session","resource_id":null,"before":null,"after":null,"ip":"10.20.30.40","user_agent":"Mozilla/5.0","success":true,"error_message":null,"category":"STANDARD"}
```

### 4.2 Pavyzdys (LOGIN_FAILED — saugumo įvykis)

```
<131>1 2026-05-11T10:30:05.123Z mdm.lkt.lt mdm-backend 1234 MDM_SECURITY - {"event_id":"7a1d...","timestamp":"2026-05-11T10:30:05.123Z","tenant_id":"lkt-vilnius","actor_email":"jonas.jonaitis@lkt.lt","action":"LOGIN_FAILED","resource_type":"session","resource_id":null,"before":null,"after":null,"ip":"10.20.30.40","user_agent":"Mozilla/5.0","success":false,"error_message":"Neteisingas slaptažodis","category":"SECURITY_EVENT"}
```

### 4.3 PRIVAL skaičiavimas

`PRIVAL = facility * 8 + severity`. MDM mapping:

| Sąlyga | Severity | PRIVAL (local0) |
|---|---|---|
| `category = SECURITY_EVENT` (LOGIN_FAILED, USER_ROLE_CHANGED, ir kt.) | 4 (Warning) | 132 |
| `success = false` (bet kuri kita) | 3 (Error) | 131 |
| Standartiniai įvykiai | 6 (Informational) | 134 |

> **Pastaba:** jei `success=false` IR `category=SECURITY_EVENT`, prioritetą
> turi `success=false` (severity 3) — pasirinkta sąmoningai, kad
> nesėkmingi saugumo įvykiai sąraše būtų matomi virš sėkmingų.

### 4.4 MSGID kodavimas

- `MDM_AUDIT` — standartiniai audit įrašai (LOGIN_SUCCESS, POLICY_CREATED,
  DEVICE_COMMAND_ISSUED, ir t.t.)
- `MDM_SECURITY` — `category = SECURITY_EVENT` (LOGIN_FAILED, MFA_DISABLED,
  ACCOUNT_LOCKED, USER_ROLE_CHANGED, PRIVILEGE_ESCALATION, CROSS_TENANT_ATTEMPT,
  WORM_VIOLATION_ATTEMPT)
- `MDM_TEST_CONNECTION` — `testConnection()` test'inis paket'as

## 5. FortiSIEM parser

### 5.1 Parser XML

FortiSIEM custom parser'is, atpažįstantis MDM JSON-in-syslog formatą.
Importuokite per **Admin → Device Support → Parsers → New**:

```xml
<patternDefinitions></patternDefinitions>
<eventFormatRecognizer><![CDATA[
  <_appName_>mdm-backend</_appName_>
]]></eventFormatRecognizer>

<parsingInstructions><![CDATA[
  <!-- RFC 5424 header išrenkamas FortiSIEM core parser'iu. -->
  <!-- Žemiau dirbame su MSG payload'u, kuris yra JSON. -->
  <pattern name="mdmJsonBody"><!\[CDATA\[\{(.*?)\}\s*$\]\]\></pattern>
  <choose>
    <when test="$_msgId$ = 'MDM_AUDIT' OR $_msgId$ = 'MDM_SECURITY' OR $_msgId$ = 'MDM_TEST_CONNECTION'">
      <collectFieldsByJSON src="$_body$">
        <attrKeyMap attr="srcUserName" key="actor_email"/>
        <attrKeyMap attr="userId" key="actor_user_id"/>
        <attrKeyMap attr="eventType" key="action"/>
        <attrKeyMap attr="customerId" key="tenant_id"/>
        <attrKeyMap attr="objType" key="resource_type"/>
        <attrKeyMap attr="objName" key="resource_id"/>
        <attrKeyMap attr="srcIpAddr" key="ip"/>
        <attrKeyMap attr="httpUserAgent" key="user_agent"/>
        <attrKeyMap attr="eventStatusBool" key="success"/>
        <attrKeyMap attr="msg" key="error_message"/>
        <attrKeyMap attr="eventCategoryName" key="category"/>
        <attrKeyMap attr="eventSeverityCat" key="severity"/>
        <attrKeyMap attr="oldValue" key="before"/>
        <attrKeyMap attr="newValue" key="after"/>
      </collectFieldsByJSON>

      <!-- Map MDM action į FortiSIEM standartinius event tipus -->
      <choose>
        <when test="$action REGEXP 'LOGIN_'"><setEventType evtType="Authentication"/></when>
        <when test="$action REGEXP '(MFA_|ACCOUNT_LOCKED)'"><setEventType evtType="Security Alert"/></when>
        <when test="$action REGEXP '(POLICY_|USER_|TENANT_|SETTINGS_)'"><setEventType evtType="Configuration Change"/></when>
        <when test="$action REGEXP 'DEVICE_'"><setEventType evtType="System Activity"/></when>
        <when test="$action REGEXP '(PRIVILEGE_ESCALATION|CROSS_TENANT_ATTEMPT|WORM_VIOLATION_ATTEMPT)'"><setEventType evtType="Security Alert"/></when>
        <otherwise><setEventType evtType="System Activity"/></otherwise>
      </choose>
    </when>
  </choose>
]]></parsingInstructions>
```

> **Pastaba:** tikslus FortiSIEM parser XML schema priklauso nuo
> diegiamos versijos. Aukščiau pateiktas pavyzdys — pseudokodas, kurį
> reikia patikslinti pagal `FortiSIEM Custom Parser Reference`
> dokumentą savo versijoje. Pilną pavyzdį ras LKT IT komanda po pirmojo
> testavimo (`make siem-test-fortisiem` įdiegimo metu pažymės kuriuos
> atributus parser'is praleidžia).

### 5.2 Atributų mapping į FortiSIEM standartą

| MDM JSON laukas | FortiSIEM atributas | Aprašymas |
|---|---|---|
| `actor_email` | `srcUserName` | Veiksmą atlikęs vartotojas |
| `actor_user_id` | `userId` | UUID iš MDM users lentelės |
| `action` | `eventType` | Pvz., `LOGIN_SUCCESS` |
| `tenant_id` | `customerId` | LKT tenant'as |
| `resource_type` | `objType` | `session`, `device`, `policy`, ... |
| `resource_id` | `objName` | UUID arba slug |
| `ip` | `srcIpAddr` | Vartotojo IP |
| `user_agent` | `httpUserAgent` | Naršyklės/aplikacijos UA |
| `success` | `eventStatusBool` | true/false |
| `error_message` | `msg` | Klaidos pranešimas LT |
| `category` | `eventCategoryName` | `STANDARD` / `SECURITY_EVENT` |
| `before` | `oldValue` | JSON prieš pakeitimą |
| `after` | `newValue` | JSON po pakeitimo |

### 5.3 Event Type registracija

Sukurkite šiuos custom event tipus FortiSIEM'e (**Admin → Device Support
→ Event Types → New**):

| Event Type | Severity | Category |
|---|---|---|
| `MDM-Login-Success` | 3 (Info) | Authentication |
| `MDM-Login-Failed` | 7 (Warning) | Security Alert |
| `MDM-MFA-Disabled` | 8 (Major) | Security Alert |
| `MDM-Account-Locked` | 7 (Warning) | Security Alert |
| `MDM-Policy-Changed` | 4 (Notice) | Configuration Change |
| `MDM-User-Role-Changed` | 8 (Major) | Security Alert |
| `MDM-Privilege-Escalation` | 9 (Critical) | Security Alert |
| `MDM-Cross-Tenant-Attempt` | 9 (Critical) | Security Alert |
| `MDM-Device-Wiped` | 6 (Minor) | System Activity |
| `MDM-Tenant-Created` | 4 (Notice) | Configuration Change |
| `MDM-WORM-Violation-Attempt` | 9 (Critical) | Security Alert |
| `MDM-Audit-Exported` | 5 (Notice) | System Activity |

### 5.4 Device Type registracija

**Admin → Device Support → Device Types → New:**

- Vendor: `MASTERNODE`
- Model: `MDM-LKT`
- Version: `1.0`
- Device/App Group: `Application Server`
- Parser: `MDM_LKT_Custom_Parser` (sukurtas 5.1 žingsnyje)

## 6. Custom event types mapping į FortiSIEM standartines kategorijas

| MDM AuditAction | FortiSIEM kategorija | Komentaras |
|---|---|---|
| `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT` | **Authentication** | Standartinis identity event |
| `MFA_SETUP_INITIATED`, `MFA_ENABLED`, `MFA_FAILED` | **Authentication** | Submap'inti į MFA |
| `MFA_DISABLED`, `ACCOUNT_LOCKED` | **Security Alert** | Aukšto prioriteto |
| `POLICY_*`, `USER_*` (išskyrus `USER_ROLE_CHANGED`), `TENANT_*`, `SETTINGS_CHANGED`, `APP_CATALOG_CHANGED` | **Configuration Change** | Audit-pagal-Politiką |
| `USER_ROLE_CHANGED`, `PRIVILEGE_ESCALATION` | **Security Alert** | Privilege escalation indikatorius |
| `CROSS_TENANT_ATTEMPT`, `WORM_VIOLATION_ATTEMPT` | **Security Alert** | Tikslinis incidentas |
| `DEVICE_*`, `ENROLLMENT_*` | **System Activity** | Standartinė ūkinė veikla |
| `AUDIT_EXPORTED` | **System Activity** | Galimas data exfiltration indikatorius — žr. correlation rules |

## 7. Testavimas

### 7.1 Mock režimas

```env
FORTISIEM_MODE=mock
```

Mock adapter'is kiekvienam audit event'ui rašys RFC 5424 eilutę į backend
log'ą:

```
[FORTISIEM MOCK] <134>1 2026-05-11T10:30:00.000Z mdm.lkt.lt mdm-backend 1234 MDM_AUDIT - {...}
```

Naudokite tai integration test'uose ir lokalioje aplinkoje.

### 7.2 Production režimo connectivity test'as

Per Makefile (jei sukonfigūruotas; priešingu atveju vykdykite analogišką
curl'o ar `openssl s_client` patikrinimą):

```bash
make siem-test-fortisiem
```

arba tiesiogiai admin UI'e (`/admin/siem` → "Test connection"). Tikėtinas
atsakas:

```json
{
  "success": true,
  "message": "FortiSIEM (tcp-tls) pasiekiamas adresu fortisiem-collector.lkt.internal:6514.",
  "latencyMs": 87
}
```

### 7.3 Žemos lygmens TLS rankenėlių patikra

```bash
openssl s_client -connect fortisiem-collector.lkt.internal:6514 \
  -CAfile /run/secrets/fortisiem-ca.pem \
  -tls1_2 \
  -servername fortisiem-collector.lkt.internal < /dev/null
```

Sėkmės požymis: `Verify return code: 0 (ok)` ir `Server certificate`
matomas. Klaida `unable to get local issuer certificate` reiškia, kad
trūksta CA grandinės.

### 7.4 Smoke event siuntimas iš shell'o

```bash
printf '<134>1 %s mdm.lkt.lt mdm-backend %d MDM_TEST_CONNECTION - {"event_id":"smoke","action":"TEST_CONNECTION"}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)" "$$" | \
openssl s_client -quiet -connect fortisiem-collector.lkt.internal:6514 \
  -CAfile /run/secrets/fortisiem-ca.pem -tls1_2
```

FortiSIEM Analytics → Real-time → `Reporting Device = mdm.lkt.lt`
turi parodyti įrašą per ≤ 30 sek.

## 8. Trikčių šalinimas

| Simptomas | Galima priežastis | Sprendimas |
|---|---|---|
| `TLS prisijungimas / handshake prie ...:6514 viršijo 5000 ms` | FW blokuoja TCP 6514, arba kolektorius nesiklauso TLS | Patikrinkite `netstat -tlnp` kolektoriuje; FortiGate politika; `FORTISIEM_PORT` reikšmė |
| `FortiSIEM TLS sertifikato verifikacijai nepavyko: unable to verify the first certificate` | Trūksta CA arba intermediate cert | Pridėkite pilną CA chain'ą į `FORTISIEM_CA_CERT_PATH` |
| `Hostname/IP does not match certificate's altnames` | `FORTISIEM_HOST` neatitinka cert'o CN/SAN | Naudokite FQDN, kurį padengia cert'as, arba pakeiskite cert'ą su tinkamu SAN |
| FortiSIEM gauna event'us, bet parser'is jų neparser'ina (eventType = "GENERIC SYSLOG") | Parser'is neaktyvuotas arba `eventFormatRecognizer` neatitinka | Patikrinkite parser'io priskyrimą device type'ui; `mdm-backend` string'as turi būti `APP-NAME` lauke |
| FortiSIEM correlation rule never fires | Atributai parser'yje neišrenkami | Žiūrėkite raw event'ą Analytics — turi būti `srcUserName`, `eventType` ir kt. užpildyti |
| `EHOSTUNREACH` log'uose | DNS resolve nepavyksta arba routing nėra | `nslookup`, `traceroute` iš MDM konteinerio |
| Vidiniai `ECONNRESET` po pirmųjų event'ų | FortiSIEM rate-limiting arba per ilgas keep-alive | Sumažinkite batch dydį (`SIEM_BATCH_SIZE`); įjunkite `FORTISIEM_TRAILER=crlf` |
| Mock režime nieko nesimato log'uose | Adapter'is `disabled` arba LOG_LEVEL=warn | Patikrinkite `FORTISIEM_MODE`, `LOG_LEVEL=info` |

## 9. Saugumo apsvarstymai

- TLS 1.2 minimumas užtikrintas kode (`minVersion: 'TLSv1.2'`).
- `rejectUnauthorized=true` pagal nutylėjimą — niekada nestabdykite
  CA verifikacijos produkcijoje.
- CA cert PEM kelias turi būti read-only kontejneryje, mount'intas per
  Docker secret arba volume su `:ro`.
- Audit event'ai gali turėti **jautrios PII** (vartotojų email, IP).
  Visi siuntimai eina per TLS — bet vidinis FortiSIEM saugojimas turi
  laikytis tų pačių KSRA reikalavimų (žr. LKT TIS).
- Neperduokite slaptažodžių, TOTP secret'ų ir refresh token'ų į SIEM.
  MDM audit log'as šių laukų savaime nebepatalpina — patikrinkite
  papildomai jeigu plečiate `AuditLogInput`.

## 10. Operacinės procedūros

- **Lygiagretus forwarding.** Galima naudoti kartu su Sentinel adapter'iu;
  `SiemService` šaukia abu lygiagrečiai. Vieno adapter'io failure
  neblokuoja kito (žr. `siem-failure-isolation.e2e-spec.ts`).
- **DLQ.** Nepavykę event'ai patenka į `audit-forward-dlq` BullMQ queue.
  Admin UI (`/admin/siem`) leidžia matyti DLQ ilgį ir retry'inti.
- **Stebėsena.** FortiSIEM Reporting → naujas dashboard'as `MDM Audit
  Overview`. Pridėkite metrikas: events/min, failure rate, top actions.
- **Retention.** FortiSIEM saugo audit srautą pagal vidinę LKT retention
  politiką. MDM atskirai laiko `audit_log` lentelėje 550 dienų
  (`AUDIT_RETENTION_DAYS=550`).

---

Žr. taip pat:
- `docs/fortisiem-correlation-rules.md` — alert'inimo taisyklės
- `docs/sentinel-setup.md` — pagrindinis SIEM kelias
- `docs/saugumas-nksc.md` — KSRA atitikties matrica
