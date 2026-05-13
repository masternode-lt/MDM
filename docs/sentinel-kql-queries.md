# MDM Sentinel — KQL queries biblioteka

Paruoštos Kusto Query Language užklausos LKT SOC analitikams, skirtos `MDM_AuditLog_CL` lentelei.

Visos užklausos testuotos prieš Sentinel demo workspace'ą su mock duomenimis. Lentelės struktūra dokumentuota `docs/sentinel-setup.md` 2 skyriuje.

Naudojimas: Sentinel portale → **Logs** → įklijuokite užklausą → **Run**.

---

## 1. Failed logins burst (brute-force indicator)

5+ nesėkmingi prisijungimai per 10 minučių iš to paties IP.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(24h)
| where Action == "LOGIN_FAILED"
| summarize FailCount = count() by IpAddress, bin(TimeGenerated, 10m)
| where FailCount > 5
| order by TimeGenerated desc
```

**Naudojimo scenarijus**: SOC dashboard'as turi monitorinti šią užklausą realtime'u. >5 failures = potential brute-force.

---

## 2. Account lockouts per 24 val

Vartotojai, kurie buvo užrakinti dėl per daug nesėkmingų login'ų.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(24h)
| where Action == "ACCOUNT_LOCKED"
| project TimeGenerated, ActorEmail, IpAddress, UserAgent, TenantId, AfterJson
| order by TimeGenerated desc
```

---

## 3. Privilege escalation (rolės pakeitimai)

`USER_ROLE_CHANGED` ir `PRIVILEGE_ESCALATION` įvykiai.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(7d)
| where Action in ("USER_ROLE_CHANGED", "PRIVILEGE_ESCALATION")
| extend OldRole = tostring(BeforeJson.role),
         NewRole = tostring(AfterJson.role)
| project TimeGenerated, ActorEmail, ResourceId, OldRole, NewRole, TenantId, Severity
| order by TimeGenerated desc
```

**Naudojimo scenarijus**: kasdien peržiūrėti — ar visi rolių pakeitimai turėjo CR (change request)?

---

## 4. Įrenginio WIPE komandos

WIPE = destruktyvi komanda. Reikalauja audit'o.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(30d)
| where Action == "DEVICE_COMMAND_ISSUED"
| where AfterJson.commandType == "WIPE"
| project TimeGenerated, ActorEmail, ResourceId, AfterJson, IpAddress, TenantId
| order by TimeGenerated desc
```

---

## 5. Policy pakeitimai

Politikų CRUD veiksmai — pakeitimai gali paveikti įrenginių saugumo postūrį.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(7d)
| where Action in ("POLICY_CREATED", "POLICY_UPDATED", "POLICY_DELETED")
| project TimeGenerated, ActorEmail, Action, ResourceId, BeforeJson, AfterJson, TenantId
| order by TimeGenerated desc
```

---

## 6. MFA disable įvykiai

MFA išjungimas — visada didelis saugumo signalas.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(30d)
| where Action == "MFA_DISABLED"
| project TimeGenerated, ActorEmail, ResourceId, IpAddress, TenantId, Success
| order by TimeGenerated desc
```

**Analytics rule rekomendacija**: aliarmas, jei `MFA_DISABLED` įvyko vartotojui, kuris turi `TENANT_ADMIN` rolę.

---

## 7. Tenant CRUD veiksmai (SUPER_ADMIN)

Platformos lygmens veiksmai — naujų tenant'ų sukūrimas, modifikavimas, šalinimas.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(30d)
| where Action in ("TENANT_CREATED", "TENANT_UPDATED", "TENANT_DELETED")
| project TimeGenerated, ActorEmail, Action, ResourceId, AfterJson, IpAddress
| order by TimeGenerated desc
```

---

## 8. Audit eksporto įvykiai (data exfiltration indicator)

Daug audit eksportų iš to paties vartotojo per trumpą laiką — galimas duomenų ekstrakcijos požymis.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(24h)
| where Action == "AUDIT_EXPORTED"
| summarize ExportCount = count(), Tenants = make_set(TenantId) by ActorEmail, bin(TimeGenerated, 1h)
| where ExportCount > 3
| order by TimeGenerated desc
```

**Analytics rule rekomendacija**: aliarmas, jei >3 eksportai per 1 val arba >10 per 24 val iš to paties vartotojo.

---

## 9. Aktyvios sesijos per IP (multi-account abuse)

Vienas IP — daug skirtingų vartotojų. Galimas pasidalintas account abuse.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(1h)
| where Action == "LOGIN_SUCCESS"
| summarize UniqueUsers = dcount(ActorUserId), Users = make_set(ActorEmail, 10) by IpAddress
| where UniqueUsers > 5
| order by UniqueUsers desc
```

---

## 10. Brute-force pattern across multiple tenants

Tas pats IP — neapaki bandymai kelis tenant'us per trumpą laiką (kryžminio tenant atakos indikatorius).

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(1h)
| where Action == "LOGIN_FAILED"
| summarize 
    FailCount = count(),
    TenantsTargeted = dcount(TenantId),
    Tenants = make_set(TenantId)
    by IpAddress
| where TenantsTargeted >= 2 and FailCount > 10
| order by FailCount desc
```

---

## 11. WORM violation attempts (saugumo alarm)

Bandymai UPDATE / DELETE audit_log lentelėje — turi visada būti nulis. Bet koks įvykis = saugumo incidentas.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(7d)
| where Action == "WORM_VIOLATION_ATTEMPT"
| project TimeGenerated, ActorEmail, IpAddress, UserAgent, AfterJson, TenantId, Severity
| order by TimeGenerated desc
```

**Analytics rule rekomendacija**: bet koks atvejis — `Critical` severity, instant page'inti SOC.

---

## 12. Cross-tenant access attempts

Vartotojas iš tenant'o A bando pasiekti tenant'o B duomenis.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(7d)
| where Action == "CROSS_TENANT_ATTEMPT"
| project TimeGenerated, ActorEmail, BeforeJson, AfterJson, IpAddress, Severity
| order by TimeGenerated desc
```

---

## 13. Įrenginio compliance pokyčiai

Įrenginiai, kurie tapo non-compliant.

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(7d)
| where Action == "DEVICE_COMPLIANCE_CHANGED"
| where AfterJson.complianceState == "NON_COMPLIANT"
| project TimeGenerated, ResourceId, BeforeJson, AfterJson, TenantId
| order by TimeGenerated desc
```

---

## 14. Heat-map: veiksmai per valandas

Vizualizacija, kuriomis valandomis daugiausiai aktyvumo (anomalijos detection).

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(7d)
| extend HourOfDay = hourofday(TimeGenerated),
         DayOfWeek = dayofweek(TimeGenerated)
| summarize EventCount = count() by HourOfDay, DayOfWeek
| render heatmap
```

---

## 15. Top 10 aktyviausių vartotojų

```kql
MDM_AuditLog_CL
| where TimeGenerated > ago(24h)
| summarize ActionCount = count() by ActorEmail
| top 10 by ActionCount desc
```

---

## Naudojimo patarimai

1. **Workbooks**: užklausų rinkinį galima paversti Sentinel Workbook'u (vizualus dashboard'as) — sukurkite naują Workbook'ą ir įdėkite šias užklausas kaip query widget'us.

2. **Saved Functions**: dažnai naudojamus filter'ius galima išsaugoti kaip KQL funkcijas:
   ```kql
   .create-or-alter function MDM_SecurityEvents() {
     MDM_AuditLog_CL
     | where Category == "SECURITY_EVENT"
   }
   ```
   Tada vietoj kartoti filter'į — kviečia `MDM_SecurityEvents() | where TimeGenerated > ago(1h)`.

3. **Bookmark'ai**: interesuojančius incidentus pažymėkite `bookmark`'u (Sentinel UI) — kad būtų galima grįžti vėliau atlikti forensic'ą.

4. **Sąsaja su Incidents**: Analytics rules (žr. `sentinel-analytics-rules.yaml`) automatiškai kuria Sentinel Incidents iš tų užklausų, kurios atitinka trigger threshold'ą. SOC analitikai dirba su Incidents tab.

---

## Trūkstantys / atviri taškai

- [ ] `BeforeJson.role` extract — priklauso nuo to, ar visada saugoma struktūra (`{ role: "TENANT_ADMIN" }`). Patikrinti backend `UsersService.updateTenantUser`.
- [ ] Tenant cross-correlation queries — kai turėsime kelis production tenant'us.
- [ ] User Entity Behavior Analytics (UEBA) integracija — Sentinel Premium feature.

---

## Susiję dokumentai

- `docs/sentinel-setup.md` — pradinis Sentinel diegimas
- `docs/sentinel-analytics-rules.yaml` — analytics rules YAML
- `docs/incidentu-procedura.md` — kaip reaguoti į Sentinel Incidents
