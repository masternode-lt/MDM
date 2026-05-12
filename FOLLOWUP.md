# Užduotis: MDM sprendimo antra fazė — KSRA detalizavimas, SIEM integracijos, LKT adaptacija

## Kontekstas

Tai antra sesija ant projekto, sukurto pagal `PROMPT.md`. Pirmojoje sesijoje pastatytas multi-tenant Android MDM sprendimas Lietuvos kalėjimų tarnybai (LKT) — NIS2 esminis subjektas. Dabar reikia papildyti sprendimą trimis kryptimis:

1. **KSRA atitikties matricos detalizavimas** — placeholder'ių (`[KSRA p. X.X.X — tikslinti]`) pakeitimas į konkrečius galiojančios KSRA redakcijos punktus
2. **SIEM integracijos** — JSON log forwarding į Microsoft Sentinel (LKT turi licencijas) ir FortiSIEM (atsarginis variantas, jeigu pasikeis kliento setup)
3. **LKT specifinė adaptacija** — Entra ID SSO, integracija su esama LKT Microsoft licencijų ekosistema (Office 365 E1/E3, M365 Business Standard/Premium, Azure Sentinel)

Dirbk **autonomiškai**: programuok, paleisk, testuok, taisyk klaidas, kartok kol veikia end-to-end. Naudok `Task` sub-agentus paraleliam darbui.

---

## 0. Pirmas žingsnis — perskaityk pirmosios sesijos rezultatus

Prieš pradedant:

1. Perskaityk `DECISIONS.md` — kokie architektūriniai sprendimai jau priimti
2. Perskaityk `RUNBOOK.md` — kaip sprendimas paleidžiamas
3. Perskaityk `docs/saugumas-nksc.md` — esama KSRA matrica su placeholder'iais
4. Perskaityk `docs/architektura.md` — komponentų išdėstymas
5. Paleisk `make up`, įsitikink kad sprendimas dar veikia (`docker compose ps` + `curl -k https://localhost/healthz`)
6. Jei kažkas neveikia po pirmosios sesijos — pirmiausia sutaisyk, tada eik prie naujų užduočių

---

## 1. KSRA atitikties matricos detalizavimas

### 1.1 KSRA dokumento kontekstas

Galiojanti KSRA redakcija — **Kibernetinio saugumo reikalavimų aprašas**, patvirtintas LRV nutarimu Nr. 716 (su pakeitimais po NIS2 perkėlimo į LR teisę 2024-2025 m.). Dokumentą galima rasti:

- Teisės aktų registras (TAR): https://www.e-tar.lt
- NKSC svetainė: https://www.nksc.lt

**Jeigu KSRA tekstas dar nepateiktas šioje sesijoje** — paklausk vartotojo, ar gali pateikti PDF arba nuorodą. Be aktualaus KSRA teksto **negalima** užpildyti tikslių punktų numerių — neišgalvok jų. Jei vartotojas pateikia PDF — perskaityk per skill'us, parsisiųsk ir indeksuok.

### 1.2 Atitikties matricos atnaujinimas

`docs/saugumas-nksc.md` faile pakeisk visus `[KSRA p. X.X.X — tikslinti]` placeholder'ius į **konkrečius KSRA punktus** pagal pateiktą KSRA tekstą. Jeigu konkretus reikalavimas KSRA nenurodytas tiesiogiai, bet kyla iš ISO 27001/27002 ar NIS2 direktyvos — pažymėk `[Išvestinis iš NIS2 Art. X / ISO 27002 §X.X]` ir paaiškink kontekstą.

Atnaujinta matrica turi turėti šiuos papildomus stulpelius (pridėk prie esamų):

| KSRA punktas | Reikalavimo formuluotė (citata iš KSRA) | Sprendimo elementas | Įrodymas / artefaktas | Testavimo metodas | Statusas | Pastabos |

Statusų reikšmės:
- `IMPLEMENTED` — pilnai įgyvendinta
- `IMPLEMENTED_PARTIAL` — įgyvendinta dalinai (su paaiškinimu)
- `OUT_OF_SCOPE` — ne sprendimo lygmens (organizacinis, fizinis ir t.t.)
- `REQUIRES_CONFIG` — reikalauja kliento konfigūracijos diegimo metu
- `LKT_PROVIDED` — turi būti LKT pateikta papildomai (pvz., fizinė serverio vieta, organizaciniai dokumentai)

### 1.3 Papildomi dokumentai

Sukurk arba atnaujink:

- `docs/saugumas-nksc-santrauka.md` — vykdomoji santrauka LKT vadovybei: kiek reikalavimų `IMPLEMENTED`, kiek `OUT_OF_SCOPE`, kokie kliento veiksmai būtini diegimui
- `docs/saugumas-nksc-gap-analize.md` — gap analizė: kas dar trūksta pilnai atitikčiai, kokie kompensaciniai kontroliai siūlomi
- `docs/saugumas-nksc-deployment-checklist.md` — diegimo metu LKT atsakingo asmens checklist'as (TLS sertifikatas, disko šifravimas, backup vieta, NKSC kontaktinio asmens nustatymas, incident response telefonas ir t.t.)

---

## 2. Microsoft Sentinel integracija

LKT turi Azure Sentinel licenciją (žinoma iš ankstesnių MASTERNODE projektų). Sprendimas turi forward'inti audit ir saugumo įvykius į Sentinel kaip pagrindinį SIEM.

### 2.1 Integracijos metodas

Naudok **Logs Ingestion API** (modern approach, ne legacy HTTP Data Collector API):

- Endpoint pattern: `https://<DCE-NAME>.<REGION>.ingest.monitor.azure.com/dataCollectionRules/<DCR-IMMUTABLE-ID>/streams/<STREAM-NAME>?api-version=2023-01-01`
- Autentifikacija: Entra ID Service Principal su `Monitoring Metrics Publisher` role ant DCR
- Naudok `@azure/identity` + `@azure/monitor-ingestion` npm paketus
- Payload: JSON array su audit įrašais
- Batch size: max 1 MB per request, max 500 records

### 2.2 Implementacija

Sukurk `backend/src/modules/siem/` modulį:

```
siem/
├── siem.module.ts
├── siem.service.ts                    # Pagrindinis service su adapter pattern
├── siem.controller.ts                 # Test connection, manual flush endpoint'ai
├── adapters/
│   ├── siem-adapter.interface.ts     # Bendras interface
│   ├── sentinel.adapter.ts            # Microsoft Sentinel via Logs Ingestion API
│   ├── fortisiem.adapter.ts           # FortiSIEM via syslog RFC 5424 TCP/TLS
│   └── noop.adapter.ts                # Default — nieko nedaro
├── processors/
│   └── audit-forward.processor.ts     # BullMQ processor batch'inimui
├── dto/
│   ├── sentinel-config.dto.ts
│   └── fortisiem-config.dto.ts
└── entities/
    └── siem-config.entity.ts          # Per-tenant SIEM konfigūracija
```

### 2.3 Adapter interface

```typescript
export interface SiemAdapter {
  testConnection(): Promise<{ success: boolean; message: string; latencyMs: number }>;
  forwardEvents(events: AuditEvent[]): Promise<ForwardResult>;
  getName(): string;
}

export interface ForwardResult {
  successCount: number;
  failureCount: number;
  errors: Array<{ eventId: string; error: string }>;
}
```

### 2.4 Sentinel custom log schema

Sukurk DCR schemą (dokumentuok `docs/sentinel-setup.md`):

```json
{
  "TimeGenerated": "datetime",
  "TenantId": "string",
  "ActorUserId": "string",
  "ActorEmail": "string",
  "Action": "string",
  "ResourceType": "string",
  "ResourceId": "string",
  "BeforeJson": "dynamic",
  "AfterJson": "dynamic",
  "IpAddress": "string",
  "UserAgent": "string",
  "Success": "boolean",
  "ErrorMessage": "string",
  "Category": "string",
  "Severity": "string"
}
```

Custom log table pavadinimas Sentinel'e: `MDM_AuditLog_CL` (`_CL` suffix privalomas custom log'ams).

### 2.5 KQL queries dokumentavimas

`docs/sentinel-kql-queries.md` — paruošk LKT SOC analitikams gatavas KQL queries:

- Visi nesėkmingi login bandymai per 24 val.
- Account lockout įvykiai
- Privilege escalation (rolės pakeitimas)
- Įrenginio wipe komandos
- Politikos pakeitimai
- MFA disable įvykiai
- Tenant CRUD veiksmai (SUPER_ADMIN)
- Audit log eksporto įvykiai (galimas data exfiltration indikatorius)
- Analytics rules siūlymai (Sentinel detection rules) — JSON formatu, kad galima būtų importuoti

Pateik **bent 10 analytics rules** YAML formatu, suderinamų su Sentinel Content Hub. Pavyzdys:

```yaml
id: mdm-failed-logins-burst
name: "MDM: Multiple failed login attempts"
description: "5+ failed logins from same IP within 10 minutes"
severity: Medium
queryFrequency: 10m
queryPeriod: 10m
triggerOperator: gt
triggerThreshold: 5
tactics: [CredentialAccess]
techniques: [T1110]
query: |
  MDM_AuditLog_CL
  | where Action == "LOGIN_FAILED"
  | summarize FailCount = count() by IpAddress, bin(TimeGenerated, 10m)
  | where FailCount > 5
```

### 2.6 Mock režimas

`SENTINEL_MODE=mock` — `MockSentinelAdapter` logina į konsolę kas būtų išsiųsta į Sentinel, bet realiai nesiunčia. Production paleidimui — `SENTINEL_MODE=production`.

### 2.7 .env papildomi laukai

```
# Microsoft Sentinel
SENTINEL_MODE=mock                          # mock | production | disabled
SENTINEL_TENANT_ID=                         # Entra ID tenant
SENTINEL_CLIENT_ID=                         # Service principal client ID
SENTINEL_CLIENT_SECRET=                     # (šifruotas DB lygyje, env tik bootstrap'ui)
SENTINEL_DCE_ENDPOINT=                      # https://xxx.region.ingest.monitor.azure.com
SENTINEL_DCR_IMMUTABLE_ID=                  # dcr-xxxxxxxxxxxx
SENTINEL_STREAM_NAME=Custom-MDM_AuditLog_CL
SENTINEL_BATCH_SIZE=100
SENTINEL_FLUSH_INTERVAL_SEC=30
```

---

## 3. FortiSIEM integracija (atsarginis SIEM)

### 3.1 Metodas

Naudok **syslog RFC 5424 over TCP/TLS** (port 6514 default). JSON payload syslog `MSG` lauke. FortiSIEM parser'iai supranta JSON-in-syslog formatą.

Naudok `syslog-pro` arba `winston-syslog` npm paketą.

### 3.2 Syslog formatas

```
<134>1 2026-05-11T10:30:00.000Z mdm.lkt.lt mdm-backend 1234 MDM_AUDIT - {"tenant_id":"...","action":"LOGIN_SUCCESS","actor":"admin@lkt.lt",...}
```

- Facility: `local0` (16) — pasirenkama
- Severity: `info` (6) default; `warning` (4) saugumo įvykiams; `error` (3) nesėkmingiems
- MSGID: `MDM_AUDIT` arba `MDM_SECURITY`
- STRUCTURED-DATA: `-` (none) arba pridėk vendor SDID
- MSG: pilnas JSON

### 3.3 FortiSIEM parser

Pridėk `docs/fortisiem-setup.md` su:

- FortiSIEM parser XML pavyzdys MDM event'ams
- Device type registracija
- Custom event types mapping į FortiSIEM standartines event categorijas (`Authentication`, `Configuration Change`, `Security Alert`)
- Correlation rules pavyzdžiai (`docs/fortisiem-correlation-rules.md`)

### 3.4 .env papildomi laukai

```
# FortiSIEM (alternatyvus SIEM)
FORTISIEM_MODE=disabled                     # mock | production | disabled
FORTISIEM_HOST=
FORTISIEM_PORT=6514
FORTISIEM_PROTOCOL=tcp-tls                  # tcp | udp | tcp-tls
FORTISIEM_CA_CERT_PATH=                     # CA cert serverio verifikacijai
FORTISIEM_FACILITY=local0
FORTISIEM_APP_NAME=mdm-backend
```

### 3.5 Lygiagretus forwarding

Vienam tenant gali būti įjungti **abu** SIEM (Sentinel + FortiSIEM) — `SiemService` turi siųsti į visus aktyvius adapter'ius lygiagrečiai. Vienas failure neturi blokuoti kito.

---

## 4. LKT specifinė adaptacija

### 4.1 Entra ID SSO

LKT turi M365 ekosistemą (Office 365 E1/E3, M365 Business Premium/Standard, Teams EEA). Admin prisijungimą papildomai padaryk per **Entra ID OIDC** (Authorization Code Flow + PKCE).

- Naudok `passport-azure-ad` arba `openid-client` npm paketą
- Login flow: vartotojas pasirenka "Prisijungti su LKT paskyra" → redirect į `https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/authorize` → callback į `/auth/oidc/callback`
- Vartotojo email iš Entra ID claim mapinasi į MDM `users` lentelės email
- **JIT (Just-In-Time) provisioning:** jei vartotojas neegzistuoja MDM DB, bet yra leistinoje Entra ID security grupėje — automatiškai sukurk su default rolę `TENANT_VIEWER`
- Group-to-role mapping konfigūruojamas per UI: Entra ID group object ID → MDM rolė
- **MFA per Entra ID** — jei vartotojas ateina iš SSO ir Entra ID jau pareikalavo MFA — MDM nereikalauja TOTP papildomai (pasitikim Entra ID `amr` claim)
- Lokalūs vartotojai (ne SSO) — ir toliau privalo TOTP MFA
- SUPER_ADMIN — visada lokalus, ne SSO (break-glass paskyra)

`.env` papildomi laukai:

```
# Entra ID SSO
SSO_MODE=disabled                           # disabled | enabled
SSO_TENANT_ID=
SSO_CLIENT_ID=
SSO_CLIENT_SECRET=                          # (šifruotas DB lygyje)
SSO_REDIRECT_URI=https://mdm.example.lt/auth/oidc/callback
SSO_ALLOWED_GROUPS=                         # CSV su Entra ID group object IDs
SSO_JIT_PROVISIONING=true
SSO_DEFAULT_ROLE=TENANT_VIEWER
```

### 4.2 LKT licencijų ekosistemos kontekstas dokumentacijoje

`docs/lkt-licenciju-kontekstas.md` — paaiškinimas LKT IT komandai:

- Kokios LKT licencijos jau dengia kuriuos KSRA reikalavimus (Microsoft Defender for Endpoint per E3 — endpoint security; Entra ID per M365 BP — identity; Azure Sentinel — SIEM)
- Kokius KSRA reikalavimus dengia šis MDM sprendimas, kurių LKT esamos licencijos NEDEGIA (Android device kiosk mode, custom multi-tenant audit log su WORM)
- Kodėl Microsoft Intune (kuris yra M365 Business Premium dalis) nebuvo pasirinktas: paaiškinimas (pvz., multi-tenant ribojimas, custom kiosk flexibility, on-prem audit log retention reikalavimai, sovereign hosting LKT serveriuose)
- Rekomenduojama paliečių/telefonų konfigūracija: device ownership modelis, BYOD vs corporate-owned

### 4.3 LT kalbos polish'as

UI ir dokumentacija LT — patikrink, kad nėra:

- Anglicizmų be būtinybės (vartoti "įrenginys" o ne "device", "naudotojas" o ne "user", "politika" o ne "policy")
- Mašininio vertimo artefaktų
- Nesutampančių terminų skirtinguose ekranuose

Terminų žodynas — sukurk `docs/terminu-zodynas.md` su LT-EN-RU terminų atitikmenimis (LKT gali turėti rusakalbių darbuotojų kolonijose, todėl RU komentaras gali būti naudingas).

### 4.4 Tinklo aplinkos prielaidos LKT

`docs/lkt-tinklo-architektura.md` — siūloma LKT deployment topologija:

- MDM serveris DMZ segmente (komunikacija su Google AMAPI per outbound HTTPS)
- Reverse proxy / WAF priekyje (jei LKT turi FortiGate / pan.)
- Sentinel forwarding per Azure outbound (NAT)
- FortiSIEM forwarding į vidinį LKT FortiSIEM (jei diegiamas)
- Backup target — atskiras LKT NAS / dedicated backup storage
- Mermaid network diagrama

---

## 5. Testai

Pridėk šiuos integration test case'us:

### 5.1 SIEM forwarding testai

- `siem-sentinel-mock.e2e-spec.ts` — audit event sugeneruoja → MockSentinelAdapter gauna teisingą payload
- `siem-fortisiem-mock.e2e-spec.ts` — audit event → mock syslog server gauna teisingą RFC 5424 message su JSON payload
- `siem-dual-forwarding.e2e-spec.ts` — abu adapter'iai aktyvūs → abu gauna event
- `siem-failure-isolation.e2e-spec.ts` — vienas adapter'is failina → kitas vis tiek gauna; DLQ įrašas atsiranda
- `siem-batching.e2e-spec.ts` — 250 event'ų per 5 sek → batch'inami pagal `SENTINEL_BATCH_SIZE`

### 5.2 SSO testai

- `sso-oidc-mock.e2e-spec.ts` — mock Entra ID server (`openid-client` su mock IdP) → JIT provisioning sukuria vartotoją su teisinga role
- `sso-group-mapping.e2e-spec.ts` — vartotojas su Entra ID group ID grupėje X → gauna rolę Y pagal mapping
- `sso-mfa-skip.e2e-spec.ts` — SSO vartotojas su `amr=mfa` claim → TOTP nereikalaujamas
- `sso-disallowed-group.e2e-spec.ts` — vartotojas ne leistinoje grupėje → access denied
- `sso-break-glass-local.e2e-spec.ts` — SUPER_ADMIN lokalus login veikia net jei SSO sutrikęs

---

## 6. Paralelinis darbas

Naudok `Task` sub-agentus:

- **Sub-agent A — SIEM Sentinel adapter:** Logs Ingestion API integracija, KQL queries, analytics rules
- **Sub-agent B — SIEM FortiSIEM adapter:** syslog RFC 5424 TCP/TLS, parser XML, correlation rules
- **Sub-agent C — Entra ID SSO:** OIDC flow, JIT, group mapping, testai
- **Sub-agent D — KSRA matrica:** placeholder fill-in, gap analizė, deployment checklist (laukti kol vartotojas pateiks KSRA tekstą, arba dirbti su general categories ir pažymėti `[reikia KSRA teksto patikslinimui]`)
- **Sub-agent E — LT dokumentacija:** terminologijos polish'as, naujų LT dokumentų rašymas

Pagrindinis agentas integruoja, paleidžia testus, atnaujina `RUNBOOK.md` ir `DECISIONS.md`.

---

## 7. Darbo eiga

1. Perskaityk pirmosios sesijos artefaktus (žr. skiltį 0)
2. Paklausk vartotojo: ar yra KSRA dokumento tekstas/PDF prieinamas šioje sesijoje. Jei taip — perskaityk. Jei ne — KSRA matricos detalizavimą atidėk, daryk likusį darbą, pabaigoje pateik išvardytą sąrašą placeholder'ių, kuriuos vartotojas užpildys rankiniu būdu, pateikdamas KSRA dokumentą sekančioje sesijoje.
3. Paleisk Sub-agent A ir Sub-agent B paraleliai (abu SIEM adapter'iai)
4. Po to — Sub-agent C (SSO)
5. Integracija: SiemModule į pagrindinį AppModule, AuthModule papildymas OIDC strategija
6. UI atnaujinimai:
   - SIEM konfigūracijos puslapis (`/admin/siem`) per-tenant: Sentinel ir FortiSIEM credentials forma, test connection mygtukas, last forward statistika
   - SSO konfigūracijos puslapis (`/platform/sso`) global
   - Login screen: "Prisijungti su LKT paskyra" mygtukas (jei `SSO_MODE=enabled`)
7. DB migracijos naujom lentelėm (`siem_configs`, `siem_forward_log`, `sso_group_mappings`)
8. Paleisk Sub-agent D (KSRA) ir Sub-agent E (LT docs) lygiagrečiai
9. `make migrate && make up && make test`
10. End-to-end testai (visi privalo praeiti):
    - Mock Sentinel gauna teisingą payload kai sugeneruojamas LOGIN_SUCCESS
    - Mock FortiSIEM (testinis TCP listener) gauna RFC 5424 syslog su JSON MSG
    - Dual forwarding veikia
    - Mock Entra ID OIDC flow → JIT user su teisinga role
    - SUPER_ADMIN local login veikia su SSO aktyvuotu
    - SIEM forwarding queue DLQ veikia kai adapter'is failina
11. Sugeneruok atnaujintą SBOM (`npx @cyclonedx/cyclonedx-npm`)
12. Atnaujink `RUNBOOK.md` su naujomis komandomis (SSO setup, SIEM test connection)
13. Atnaujink `DECISIONS.md` su naujais sprendimais
14. Pabaigoje atspausdink:
    - Atnaujintą katalogo struktūrą
    - `docker compose ps`
    - Visų testų rezultatus
    - Sąrašą KSRA placeholder'ių, kurie liko neužpildyti (jei taip)
    - Konkrečių LKT diegimo žingsnių checklist'ą

---

## 8. Sėkmės kriterijai

- [ ] Sentinel mock adapter siunčia validų Logs Ingestion API formato payload
- [ ] FortiSIEM mock adapter siunčia validų RFC 5424 syslog su JSON MSG
- [ ] Dual SIEM forwarding (abu vienu metu) veikia, nepriklausomi failure modes
- [ ] BullMQ batching ir retry logic veikia (testas su failure injection)
- [ ] DLQ saugo nepavykusius forward'inimus, su retry endpoint adminams
- [ ] Entra ID OIDC SSO veikia per mock IdP (`openid-client` mock setup)
- [ ] JIT provisioning sukuria vartotoją su teisinga role pagal group mapping
- [ ] MFA skip veikia SSO vartotojams su `amr=mfa` claim
- [ ] SUPER_ADMIN local login veikia nepriklausomai nuo SSO būsenos
- [ ] `docs/sentinel-setup.md`, `docs/sentinel-kql-queries.md`, `docs/fortisiem-setup.md`, `docs/fortisiem-correlation-rules.md` sukurti
- [ ] Bent 10 Sentinel analytics rules YAML formatu
- [ ] `docs/lkt-licenciju-kontekstas.md`, `docs/lkt-tinklo-architektura.md` sukurti
- [ ] `docs/terminu-zodynas.md` (LT-EN-RU) sukurtas
- [ ] KSRA matrica detalizuota (jei KSRA tekstas pateiktas) arba aiškiai paženklinta kas dar reikalauja teksto
- [ ] `docs/saugumas-nksc-santrauka.md`, `docs/saugumas-nksc-gap-analize.md`, `docs/saugumas-nksc-deployment-checklist.md` sukurti
- [ ] Visi nauji testai praeina
- [ ] `npm audit` švarus
- [ ] `RUNBOOK.md` ir `DECISIONS.md` atnaujinti
- [ ] SBOM atnaujintas

---

Pradėk dabar. Klausimų vartotojui klausk **tik vienu atveju** — ar KSRA dokumento tekstas/PDF prieinamas šioje sesijoje (žingsnis 2). Visa kita priimk pats. Nesustosk kol visi sėkmės kriterijai įvykdyti.
