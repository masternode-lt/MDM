# Microsoft Sentinel integracijos diegimas

Šis dokumentas — žingsnis po žingsnio instrukcija, kaip sukurti Azure resursus, kad MDM backend'as galėtų persiųsti audit įvykius į Microsoft Sentinel per Logs Ingestion API (modernus, ne legacy HTTP Data Collector API).

Skirta:
- LKT IT administratoriams, kurie diegia MDM produkciją
- MASTERNODE inžinieriams, kurie palaiko sprendimą

Trukmė: pirmas setup'as — apie 60 min. Pakartotinis (kitam tenant'ui) — apie 15 min.

---

## 0. Prielaidos

Prieš pradedant patikrinkite:

- [ ] Turite Azure subscription'ą su Azure Sentinel licenzija (LKT — Microsoft Enterprise Agreement).
- [ ] Turite teisę kurti Resource Group'ą, DCE, DCR ir Entra ID App Registration'us. Reikalingos role'ės:
  - `Owner` arba `Contributor` ant resource group'o
  - `Application Administrator` arba `Cloud Application Administrator` Entra ID'e
- [ ] `az` CLI instaliuotas ir prisijungę (`az login`).
- [ ] MDM backend'as paleistas ir pasiekiamas (`docker compose ps` rodo `backend` running).

---

## 1. Log Analytics Workspace

Sentinel veikia ant Log Analytics Workspace. Jei LKT jau turi Sentinel workspace'ą — naudokite jį. Jei ne — sukurkite naują.

### 1.1 Workspace'o sukūrimas per Azure Portal

1. Azure Portal → **Log Analytics Workspaces** → **Create**
2. Užpildykite:
   - **Resource Group**: `rg-mdm-sentinel-prod`
   - **Name**: `log-mdm-sentinel`
   - **Region**: `West Europe` (rekomendacija — GDPR/duomenų rezidentija ES'oje)
   - **Pricing Tier**: `Pay-as-you-go (Per GB)` arba `Commitment Tier` (priklauso nuo apimties)
3. **Review + Create** → palaukti, kol bus paskleista (1–2 min).

### 1.2 Workspace ID išsaugojimas

```powershell
$workspaceId = (az monitor log-analytics workspace show `
  --resource-group rg-mdm-sentinel-prod `
  --workspace-name log-mdm-sentinel `
  --query customerId -o tsv)
Write-Output "Workspace ID: $workspaceId"
```

### 1.3 Sentinel aktyvavimas ant workspace'o

1. Azure Portal → **Microsoft Sentinel** → **Add**
2. Pasirinkti `log-mdm-sentinel` workspace'ą → **Add**

---

## 2. Custom Log Table — `MDM_AuditLog_CL`

Sentinel'e custom log lentelės turi pasibaigti `_CL` suffix'u.

### 2.1 Schemos apibrėžimas

Lentelė `MDM_AuditLog_CL` turi šiuos stulpelius:

| Stulpelis        | Tipas       | Komentaras                                                     |
|------------------|-------------|----------------------------------------------------------------|
| `TimeGenerated`  | `datetime`  | Privalomas Sentinel stulpelis (į jį mapinama `event.timestamp`) |
| `TenantId`       | `string`    | Tenant slug'as (pvz. `lkt-test`)                               |
| `ActorUserId`    | `string`    | Veiksmo autoriaus UUID                                         |
| `ActorEmail`     | `string`    | Veiksmo autoriaus el. paštas                                   |
| `Action`         | `string`    | `AuditAction` enum'as (pvz. `LOGIN_FAILED`)                    |
| `ResourceType`   | `string`    | `user`, `device`, `policy`, ...                                |
| `ResourceId`     | `string`    | Resurso ID (UUID arba slug)                                    |
| `BeforeJson`     | `dynamic`   | JSON reikšmės prieš pakeitimą                                  |
| `AfterJson`      | `dynamic`   | JSON reikšmės po pakeitimo                                     |
| `IpAddress`      | `string`    | Klientinis IP                                                  |
| `UserAgent`      | `string`    | User-Agent header'is                                           |
| `Success`        | `boolean`   | Veiksmo rezultatas                                             |
| `ErrorMessage`   | `string`    | Klaidos pranešimas (jei `Success=false`)                       |
| `Category`       | `string`    | `STANDARD` arba `SECURITY_EVENT`                               |
| `Severity`       | `string`    | `Informational` / `Low` / `Medium` / `High` / `Critical`       |

### 2.2 Lentelės sukūrimas per CLI

```powershell
$schemaFile = "mdm-auditlog-schema.json"
@'
{
  "properties": {
    "schema": {
      "name": "MDM_AuditLog_CL",
      "columns": [
        { "name": "TimeGenerated", "type": "datetime" },
        { "name": "TenantId",      "type": "string"   },
        { "name": "ActorUserId",   "type": "string"   },
        { "name": "ActorEmail",    "type": "string"   },
        { "name": "Action",        "type": "string"   },
        { "name": "ResourceType",  "type": "string"   },
        { "name": "ResourceId",    "type": "string"   },
        { "name": "BeforeJson",    "type": "dynamic"  },
        { "name": "AfterJson",     "type": "dynamic"  },
        { "name": "IpAddress",     "type": "string"   },
        { "name": "UserAgent",     "type": "string"   },
        { "name": "Success",       "type": "boolean"  },
        { "name": "ErrorMessage",  "type": "string"   },
        { "name": "Category",      "type": "string"   },
        { "name": "Severity",      "type": "string"   }
      ]
    }
  }
}
'@ | Out-File -FilePath $schemaFile -Encoding utf8

az monitor log-analytics workspace table create `
  --resource-group rg-mdm-sentinel-prod `
  --workspace-name log-mdm-sentinel `
  --name MDM_AuditLog_CL `
  --schema "@$schemaFile" `
  --retention-time 365 `
  --total-retention-time 730
```

> **Pastaba**: `retention-time` — aktyvi paieška Sentinel'e (default 30 d.). `total-retention-time` — archive saugojimas (LKT'ui rekomenduojama bent 730 d. dėl NIS2 reikalavimų).

---

## 3. Data Collection Endpoint (DCE)

DCE — Azure pusės API gateway'us, į kurį MDM backend'as siunčia HTTP POST'us.

### 3.1 DCE sukūrimas

1. Azure Portal → **Monitor** → **Data Collection Endpoints** → **Create**
2. Užpildykite:
   - **Name**: `dce-mdm-sentinel-we`
   - **Resource Group**: `rg-mdm-sentinel-prod`
   - **Region**: `West Europe` (turi sutapti su Workspace region'u)
3. **Review + Create**

### 3.2 DCE URL'o gavimas

```powershell
$dceUrl = (az monitor data-collection endpoint show `
  --resource-group rg-mdm-sentinel-prod `
  --name dce-mdm-sentinel-we `
  --query "logsIngestion.endpoint" -o tsv)
Write-Output "DCE URL: $dceUrl"
# Pavyzdys: https://dce-mdm-sentinel-we-abcd.westeurope.ingest.monitor.azure.com
```

Šitą URL įrašysite į MDM web konsolę kaip `SENTINEL_DCE_ENDPOINT`.

---

## 4. Data Collection Rule (DCR)

DCR — pas Azure laikoma "transformacijos taisyklė", kuri nukreipia gaunamus log'us į konkrečią Workspace lentelę.

### 4.1 DCR JSON template

Sukurkite failą `dcr-template.json`:

```json
{
  "location": "westeurope",
  "properties": {
    "dataCollectionEndpointId": "<DCE_RESOURCE_ID>",
    "streamDeclarations": {
      "Custom-MDM_AuditLog_CL": {
        "columns": [
          { "name": "TimeGenerated", "type": "datetime" },
          { "name": "TenantId",      "type": "string"   },
          { "name": "ActorUserId",   "type": "string"   },
          { "name": "ActorEmail",    "type": "string"   },
          { "name": "Action",        "type": "string"   },
          { "name": "ResourceType",  "type": "string"   },
          { "name": "ResourceId",    "type": "string"   },
          { "name": "BeforeJson",    "type": "dynamic"  },
          { "name": "AfterJson",     "type": "dynamic"  },
          { "name": "IpAddress",     "type": "string"   },
          { "name": "UserAgent",     "type": "string"   },
          { "name": "Success",       "type": "boolean"  },
          { "name": "ErrorMessage",  "type": "string"   },
          { "name": "Category",      "type": "string"   },
          { "name": "Severity",      "type": "string"   }
        ]
      }
    },
    "destinations": {
      "logAnalytics": [
        {
          "workspaceResourceId": "<WORKSPACE_RESOURCE_ID>",
          "name": "logMdmSentinel"
        }
      ]
    },
    "dataFlows": [
      {
        "streams": [ "Custom-MDM_AuditLog_CL" ],
        "destinations": [ "logMdmSentinel" ],
        "transformKql": "source",
        "outputStream": "Custom-MDM_AuditLog_CL"
      }
    ]
  }
}
```

Pakeiskite placeholder'ius:

```powershell
$dceResourceId = (az monitor data-collection endpoint show `
  --resource-group rg-mdm-sentinel-prod `
  --name dce-mdm-sentinel-we --query id -o tsv)
$workspaceResourceId = (az monitor log-analytics workspace show `
  --resource-group rg-mdm-sentinel-prod `
  --workspace-name log-mdm-sentinel --query id -o tsv)

(Get-Content dcr-template.json) `
  -replace '<DCE_RESOURCE_ID>', $dceResourceId `
  -replace '<WORKSPACE_RESOURCE_ID>', $workspaceResourceId `
  | Set-Content dcr-final.json
```

### 4.2 DCR diegimas

```powershell
az monitor data-collection rule create `
  --resource-group rg-mdm-sentinel-prod `
  --name dcr-mdm-auditlog `
  --rule-file dcr-final.json
```

### 4.3 DCR Immutable ID gavimas

```powershell
$dcrImmutableId = (az monitor data-collection rule show `
  --resource-group rg-mdm-sentinel-prod `
  --name dcr-mdm-auditlog `
  --query immutableId -o tsv)
Write-Output "DCR Immutable ID: $dcrImmutableId"
# Pavyzdys: dcr-1234567890abcdef1234567890abcdef
```

---

## 5. Entra ID Service Principal (autentifikacija)

MDM backend'as autentifikuojasi Sentinel'iui per Entra ID Service Principal (OAuth2 client_credentials flow).

### 5.1 App Registration

```powershell
$app = (az ad app create --display-name "MDM-Sentinel-Ingestion" | ConvertFrom-Json)
$appClientId = $app.appId
Write-Output "App Client ID: $appClientId"

# Service Principal sukūrimas
$sp = (az ad sp create --id $appClientId | ConvertFrom-Json)
$spObjectId = $sp.id
```

### 5.2 Client secret sukūrimas

```powershell
$secret = (az ad app credential reset --id $appClientId --append --years 1 | ConvertFrom-Json)
$clientSecret = $secret.password
Write-Warning "ATSARGIAI: client secret matomas TIK dabar. Įrašykite į saugią vietą:"
Write-Output "Client Secret: $clientSecret"
```

### 5.3 Role assignment ant DCR'o

```powershell
$dcrResourceId = (az monitor data-collection rule show `
  --resource-group rg-mdm-sentinel-prod `
  --name dcr-mdm-auditlog --query id -o tsv)

az role assignment create `
  --assignee $spObjectId `
  --role "Monitoring Metrics Publisher" `
  --scope $dcrResourceId
```

> **SVARBU**: Role assignment'as propaguojasi 3–5 min. Bandant testConnection iškart — gali grąžinti 403.

### 5.4 Tenant ID

```powershell
$entraTenantId = (az account show --query tenantId -o tsv)
Write-Output "Entra Tenant ID: $entraTenantId"
```

---

## 6. MDM web konsolės konfigūracija

Surinkę visus reikšmes:

| Laukas              | Reikšmė                                                                |
|---------------------|------------------------------------------------------------------------|
| `tenantId`          | `$entraTenantId` (iš 5.4)                                              |
| `clientId`          | `$appClientId` (iš 5.1)                                                |
| `clientSecret`      | `$clientSecret` (iš 5.2)                                               |
| `dceEndpoint`       | `$dceUrl` (iš 3.2)                                                     |
| `dcrImmutableId`    | `$dcrImmutableId` (iš 4.3)                                             |
| `streamName`        | `Custom-MDM_AuditLog_CL` (default)                                     |
| `isActive`          | `true`                                                                 |

### 6.1 Per UI (rekomenduojama)

1. Prisijunkite į MDM web konsolę kaip `TENANT_ADMIN`.
2. Eikite **Nustatymai → SIEM integracija → Microsoft Sentinel**.
3. Užpildykite formą ir spauskite **Įrašyti**. `clientSecret` po įrašymo nebebus rodomas (`***`).
4. Spauskite **Testuoti ryšį**. Atsakymas turi būti:
   ```json
   { "success": true, "message": "Sėkmingai prisijungta prie Sentinel DCE (...)", "latencyMs": 320 }
   ```

### 6.2 Per API (alternative)

```bash
curl -X PUT https://mdm.lkt.lt/api/tenants/lkt-prod/siem/configs/sentinel \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "<entra-tenant-id>",
    "clientId": "<app-client-id>",
    "clientSecret": "<client-secret>",
    "dceEndpoint": "https://dce-mdm-sentinel-we-abcd.westeurope.ingest.monitor.azure.com",
    "dcrImmutableId": "dcr-1234567890abcdef1234567890abcdef",
    "streamName": "Custom-MDM_AuditLog_CL",
    "isActive": true
  }'
```

Test connection:

```bash
curl -X POST https://mdm.lkt.lt/api/tenants/lkt-prod/siem/test-connection \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "adapterName": "sentinel" }'
```

---

## 7. .env perjungimas į production

Po sėkmingo test connection — perjunkite backend'ą į production mode:

```bash
# .env faile
SENTINEL_MODE=production
```

Po `docker compose restart backend` — pirmas tikras įvykis (pvz., login) per ~30 sek pateks į Sentinel.

---

## 8. Verifikacija Sentinel pusėje

Atidarykite Sentinel → **Logs** ir vykdykite:

```kql
MDM_AuditLog_CL
| order by TimeGenerated desc
| take 10
```

Per 1–2 min nuo pirmo įvykio turi atsirasti eilutės.

Jei nematote — žr. `docs/trikciu-salinimas.md` skyrių „Sentinel integracija".

---

## 9. Analytics rules importas

Po pradinio sėkmingo log ingest'inimo:

1. Atsisiųskite `docs/sentinel-analytics-rules.yaml` failą.
2. Sentinel portale → **Analytics** → **Import** → įkelkite YAML.
3. Patvirtinkite kiekvieną rule (default'iškai jos `Disabled` po importo).
4. Suaktyvinkite priklausomai nuo LKT SOC procesų prioritetų.

Detalūs KQL queries SOC analitikams — žr. `docs/sentinel-kql-queries.md`.

---

## 10. Klaidų troubleshooting

| Klaida                              | Priežastis                                          | Veiksmas                                                    |
|-------------------------------------|-----------------------------------------------------|-------------------------------------------------------------|
| `401 Unauthorized`                  | Client secret pasibaigęs / klaidingas               | Sukurti naują secret per `az ad app credential reset`       |
| `403 Forbidden`                     | Trūksta `Monitoring Metrics Publisher` role'ės     | Patikrinti role assignment per `az role assignment list`    |
| `404 Stream not found`              | `streamName` neatitinka DCR `streamDeclarations`   | DCR stream'as turi būti `Custom-MDM_AuditLog_CL`            |
| `429 Too Many Requests`             | DCR throughput limit'as viršytas                    | Sumažinti `SENTINEL_BATCH_SIZE` arba padidinti DCR ingestion limit |
| `data is delayed` Sentinel'e        | Ingestion latency'is — normalu                      | Palaukti 2–5 min; jei ilgiau — žr. Azure status page         |
| `Negaliojantis Sentinel DCR formatas` (DTO) | Frontend forma — neteisingas DCR ID formatas | Patikrinti, ar prasideda `dcr-` ir turi 32 hex simbolius     |

---

## 11. Atsakomybės pasidalinimas

| Komponentas                       | Atsakingas              |
|-----------------------------------|-------------------------|
| Azure resursų sukūrimas (1–5 sk.) | LKT IT administratorius |
| MDM konsolės konfigūracija (6 sk.) | LKT IT administratorius |
| Analytics rules tuning            | LKT SOC analitikas      |
| Backend'o palaikymas              | MASTERNODE              |
| KQL queries plėtra                | LKT SOC + MASTERNODE konsultacija |

---

## 12. Susiję dokumentai

- `docs/sentinel-kql-queries.md` — SOC analitikų KQL biblioteka
- `docs/sentinel-analytics-rules.yaml` — Sentinel Content Hub formatu
- `docs/saugumas-nksc.md` — KSRA atitikties matrica (SIEM dalys)
- `DECISIONS.md` ADR-022 — kodėl Logs Ingestion API, ne legacy Data Collector
- `RUNBOOK.md` skyrius „SIEM eilės monitoring'as" — operatyvinė priežiūra
