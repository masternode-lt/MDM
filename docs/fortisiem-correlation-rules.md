# FortiSIEM Correlation Rules — MDM saugumo įvykiai

Šis dokumentas pateikia **10 correlation rules** MDM audit srautui
FortiSIEM'e. Taisyklės padengia identity, privilege escalation,
data exfiltration ir operacinio saugumo scenarijus.

## Bendros pastabos

- FortiSIEM neturi viešo "Content Hub" importo formato (skirtingai nuo
  Sentinel'o), todėl kiekvienai taisyklei pateikiame: (a) sub-pattern
  pseudo-aprašymą, (b) žingsnis-po-žingsnio UI instrukciją, (c)
  pseudo-XML, kurį LKT IT komanda gali konvertuoti į savo FortiSIEM
  versiją.
- Taisyklės kuriamos per: **Admin → Resources → Rules → New**.
- Visos taisyklės naudoja parser'yje sukurtus atributus
  (žr. `docs/fortisiem-setup.md` §5).
- Tipiškai rule turi `Sub-Pattern`, `Threshold`, `Time Window`, `Group By`
  ir `Notification Action`.
- Notification: visi `Severity ≥ HIGH` siunčia į MDM admin email
  (`SECURITY_ALERT_EMAIL` env) + LKT SOC ticket'inimo sistemą.

---

## Rule 1: Daug nesėkmingų prisijungimų iš to paties šaltinio (Brute-force)

**Aprašymas.** 5 ar daugiau `LOGIN_FAILED` įvykių iš to paties IP per
5 minutes — galima brute-force ataka.

- **Severity:** HIGH
- **Time window:** 5 min
- **Threshold:** ≥ 5
- **Group By:** `srcIpAddr`

UI žingsniai:
1. Admin → Resources → Rules → "+ New"
2. Vardas: `MDM: Brute-force login attempts`
3. Sub-Pattern: filter `eventType = "MDM-Login-Failed"`,
   aggregate `COUNT(*) >= 5`, group by `srcIpAddr`
4. Time window: 5 min, sliding
5. Notification: SOC email + Severity HIGH ticket

Pseudo-XML:
```xml
<Rule severity="HIGH" name="MDM: Brute-force login attempts">
  <SubPatterns>
    <SubPattern name="failedLogins">
      <Filter>eventType = "MDM-Login-Failed"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcIpAddr"/>
      <Threshold operator=">=" value="5"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="300" unit="sec"/>
  <Trigger>failedLogins</Trigger>
</Rule>
```

---

## Rule 2: Account lockout sekvencija

**Aprašymas.** `MDM-Account-Locked` įvykis, kuriam predecedavo ≥ 5
`MDM-Login-Failed` to paties `srcUserName`. Patvirtinto brute-force požymis.

- **Severity:** HIGH
- **Time window:** 15 min
- **Threshold:** ≥ 5 failed logins, then 1 lockout
- **Group By:** `srcUserName`

UI žingsniai:
1. Sub-Pattern A: `eventType = "MDM-Login-Failed"`, `COUNT >= 5`,
   group by `srcUserName`
2. Sub-Pattern B: `eventType = "MDM-Account-Locked"`, `COUNT >= 1`,
   group by `srcUserName`
3. Rule trigger: A AND B (TIME-ORDERED, B po A)
4. Notification: SOC, sukurti incident'ą jei eskaluota

Pseudo-XML:
```xml
<Rule severity="HIGH" name="MDM: Account brute-force confirmed by lockout">
  <SubPatterns>
    <SubPattern name="manyFailures">
      <Filter>eventType = "MDM-Login-Failed"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName"/>
      <Threshold operator=">=" value="5"/>
    </SubPattern>
    <SubPattern name="lockoutAfter">
      <Filter>eventType = "MDM-Account-Locked"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName"/>
      <Threshold operator=">=" value="1"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="900" unit="sec"/>
  <Trigger sequence="ordered">manyFailures THEN lockoutAfter</Trigger>
</Rule>
```

---

## Rule 3: Admin prisijungimas ne darbo metu

**Aprašymas.** SUPER_ADMIN arba TENANT_ADMIN sėkmingas prisijungimas po
18:00 arba prieš 07:00 LT laiku — gali būti incidentas (kompromituota
paskyra ar pamiršti reikalavimai).

- **Severity:** MEDIUM
- **Time window:** "schedule"
- **Filter:** `eventType = "MDM-Login-Success"` AND user role IN
  ("SUPER_ADMIN", "TENANT_ADMIN")

UI žingsniai:
1. Sub-Pattern: filter `eventType = "MDM-Login-Success"`
2. Atribute filter: vartotojo role iš `after.role` arba pažymėtas LDAP
   grupėje (taip pat galima naudoti CMDB tag'us)
3. Use **Schedule** sąlygą: aktyvuoti tik 18:00–07:00 Europe/Vilnius
4. Group by `srcUserName`
5. Notification: jei MEDIUM ar HIGH — Email LKT IT vadovui

Pseudo-XML:
```xml
<Rule severity="MEDIUM" name="MDM: After-hours admin login">
  <SubPatterns>
    <SubPattern name="adminLogin">
      <Filter>eventType = "MDM-Login-Success" AND adminRole IN ("SUPER_ADMIN","TENANT_ADMIN")</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName"/>
      <Threshold operator=">=" value="1"/>
    </SubPattern>
  </SubPatterns>
  <Schedule timezone="Europe/Vilnius" hours="18:00-07:00"/>
  <Trigger>adminLogin</Trigger>
</Rule>
```

> Pastaba: vartotojo rolės atributo (`adminRole`) išėmimas reikalauja
> papildomo audit'inimo arba CMDB sinchronizacijos. Jei neturime
> šios info — naudokite alternatyvą: `actor_email REGEXP '^admin'`.

---

## Rule 4: Cross-tenant prieigos bandymas

**Aprašymas.** `CROSS_TENANT_ATTEMPT` — TenantGuard 403 atsakymai
(vartotojas iš tenant A bando pasiekti tenant B duomenis). Net 1 toks
įvykis yra incidentas.

- **Severity:** HIGH
- **Time window:** 1 min
- **Threshold:** ≥ 1
- **Group By:** `srcUserName`, `customerId`

UI žingsniai:
1. Sub-Pattern: `eventType = "MDM-Cross-Tenant-Attempt"`
2. Threshold ≥ 1 per 1 min
3. Notification: SOC + LKT IT saugumo administratorius, automatinis
   ticket'as

Pseudo-XML:
```xml
<Rule severity="HIGH" name="MDM: Cross-tenant access attempt">
  <SubPatterns>
    <SubPattern name="crossTenant">
      <Filter>eventType = "MDM-Cross-Tenant-Attempt"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName,customerId"/>
      <Threshold operator=">=" value="1"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="60" unit="sec"/>
  <Trigger>crossTenant</Trigger>
</Rule>
```

---

## Rule 5: Mass device wipe

**Aprašymas.** > 10 `MDM-Device-Wiped` ar wipe `DEVICE_COMMAND_ISSUED`
to paties admin'o per 1 valandą — galimas piktnaudžiavimas ar
kompromituota paskyra.

- **Severity:** CRITICAL
- **Time window:** 1 val.
- **Threshold:** > 10
- **Group By:** `srcUserName`

UI žingsniai:
1. Sub-Pattern: `eventType = "MDM-Device-Wiped"` ARBA
   (`eventType = "MDM-Device-Command-Issued"` AND `action contains "WIPE"`)
2. Group by `srcUserName`
3. Threshold > 10 per 60 min
4. Action: automatinis paskyros suspend'inimas per FortiSIEM Remediation
   webhook'ą į MDM admin API (`/api/admin/users/:id/suspend`); SOC
   eskalacija

Pseudo-XML:
```xml
<Rule severity="CRITICAL" name="MDM: Mass device wipe">
  <SubPatterns>
    <SubPattern name="manyWipes">
      <Filter>eventType = "MDM-Device-Wiped" OR (action = "DEVICE_COMMAND_ISSUED" AND msg CONTAINS "WIPE")</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName"/>
      <Threshold operator=">" value="10"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="3600" unit="sec"/>
  <Trigger>manyWipes</Trigger>
  <Remediation webhook="https://mdm.lkt.lt/api/admin/users/$srcUserName/suspend"/>
</Rule>
```

---

## Rule 6: Privilege escalation

**Aprašymas.** Vartotojo rolės pakeitimas į SUPER_ADMIN arba TENANT_ADMIN
(`USER_ROLE_CHANGED` su `after.role` viename iš išvardytų).

- **Severity:** HIGH
- **Time window:** real-time (1 įvykis)
- **Threshold:** ≥ 1

UI žingsniai:
1. Sub-Pattern: `eventType = "MDM-User-Role-Changed"`
2. Atributo filter: `after.role` REGEXP `(SUPER_ADMIN|TENANT_ADMIN)`
3. Notification: change advisory board, MFA re-validation reikalavimas

Pseudo-XML:
```xml
<Rule severity="HIGH" name="MDM: Privilege escalation to admin role">
  <SubPatterns>
    <SubPattern name="rolePromotion">
      <Filter>eventType IN ("MDM-User-Role-Changed","MDM-Privilege-Escalation") AND newValue REGEXP "SUPER_ADMIN|TENANT_ADMIN"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName,userId"/>
      <Threshold operator=">=" value="1"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="60" unit="sec"/>
  <Trigger>rolePromotion</Trigger>
</Rule>
```

---

## Rule 7: MFA disable burst

**Aprašymas.** Bet kuriame tenant'e per 1 val. > 1 `MFA_DISABLED` event'as
— gali būti vidinis grėsmės agentas, bandantis išjungti MFA prieš atakų
fazę.

- **Severity:** HIGH
- **Time window:** 1 val.
- **Threshold:** > 1
- **Group By:** `customerId`

UI žingsniai:
1. Sub-Pattern: `eventType = "MDM-MFA-Disabled"`
2. Threshold > 1 per 60 min, group by `customerId`
3. Notification: SOC, tenant administratorius

Pseudo-XML:
```xml
<Rule severity="HIGH" name="MDM: MFA disable burst">
  <SubPatterns>
    <SubPattern name="mfaDisableBurst">
      <Filter>eventType = "MDM-MFA-Disabled"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="customerId"/>
      <Threshold operator=">" value="1"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="3600" unit="sec"/>
  <Trigger>mfaDisableBurst</Trigger>
</Rule>
```

---

## Rule 8: Audit log export burst (data exfiltration indikatorius)

**Aprašymas.** > 3 `MDM-Audit-Exported` to paties admin'o per 1 valandą.
Audit log eksportas yra teisėtas veiksmas, bet daug eksportų greitai —
įtartinas.

- **Severity:** MEDIUM (eskaluoja į HIGH jei > 10)
- **Time window:** 1 val.
- **Threshold:** > 3
- **Group By:** `srcUserName`

UI žingsniai:
1. Sub-Pattern: `eventType = "MDM-Audit-Exported"`
2. Threshold > 3 per 60 min, group by `srcUserName`
3. Secondary sub-pattern: > 10 → severity HIGH
4. Notification: tenant admin, data protection officer

Pseudo-XML:
```xml
<Rule severity="MEDIUM" name="MDM: Audit export burst (potential exfiltration)">
  <SubPatterns>
    <SubPattern name="exportBurst">
      <Filter>eventType = "MDM-Audit-Exported"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="srcUserName"/>
      <Threshold operator=">" value="3"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="3600" unit="sec"/>
  <Trigger>exportBurst</Trigger>
  <EscalationRule severity="HIGH" when="exportBurst.count > 10"/>
</Rule>
```

---

## Rule 9: Stale device sync (proaktyvi)

**Aprašymas.** Įrenginio paskutinė sinchronizacija > 7 dienos (offline,
prarastas, atjungtas). Tai operacinė alert'a, ne saugumo, bet padeda
LKT IT komandai matyti "lost device" požymius.

- **Severity:** LOW
- **Time window:** 24 val.
- **Threshold:** ≥ 1 (per device)
- **Šaltinis:** MDM gali generuoti specialų `DEVICE_STALE_SYNC` audit
  įvykį per cron (atskira įvedimo užduotis pagrindiniam agentui).
  Iki tol — alternatyvi taisyklė per Inventory query.

UI žingsniai (event'inė versija):
1. Sub-Pattern: `eventType = "MDM-Device-Stale-Sync"`
2. Aggregate per `objName` (device ID)
3. Group by `customerId`, daily notification digest

UI žingsniai (inventory query versija — jei MDM nesiunčia stale event'ų):
1. Sukurkite **Analytic Query** prieš FortiSIEM CMDB:
   ```
   SELECT objName, lastSyncTime FROM mdm_devices
   WHERE lastSyncTime < NOW() - INTERVAL '7' DAY
   ```
2. Sukurkite **Scheduled Report** kasdien 09:00 LT su išvedimu el.
   paštu LKT IT.

Pseudo-XML:
```xml
<Rule severity="LOW" name="MDM: Stale device sync (>7 days)">
  <SubPatterns>
    <SubPattern name="staleDevice">
      <Filter>eventType = "MDM-Device-Stale-Sync"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="objName,customerId"/>
      <Threshold operator=">=" value="1"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="86400" unit="sec"/>
  <Trigger>staleDevice</Trigger>
  <NotificationDigest frequency="daily"/>
</Rule>
```

---

## Rule 10: Backup failure

**Aprašymas.** `BACKUP_FAILED` audit įvykis. Bet net 1 toks įvykis
yra problema — KSRA reikalauja sėkmingo backup'o periodiškumo. (MDM
backend generuoja šį event'ą iš `backups-cron` BullMQ procesoriaus.)

- **Severity:** HIGH (jei > 1 backup'o iš eilės nepavyko — CRITICAL)
- **Time window:** 24 val.
- **Threshold:** ≥ 1
- **Group By:** `customerId`

UI žingsniai:
1. Sub-Pattern A: `action = "BACKUP_FAILED"` su `COUNT >= 1` (group
   `customerId`)
2. Sub-Pattern B: A su `COUNT >= 2` per 48 val. → severity CRITICAL
3. Notification: LKT IT operacijos, backup operatorius
4. Pridėti runbook nuorodą `docs/dr-planas.md`

Pseudo-XML:
```xml
<Rule severity="HIGH" name="MDM: Backup failure">
  <SubPatterns>
    <SubPattern name="backupFail">
      <Filter>action = "BACKUP_FAILED"</Filter>
      <Aggregate function="COUNT" attr="*" groupBy="customerId"/>
      <Threshold operator=">=" value="1"/>
    </SubPattern>
  </SubPatterns>
  <TimeWindow value="86400" unit="sec"/>
  <Trigger>backupFail</Trigger>
  <EscalationRule severity="CRITICAL" when="backupFail.count >= 2 within 48h"/>
</Rule>
```

---

## Suvestinė

| # | Taisyklė | Severity | Time window | Threshold |
|---|---|---|---|---|
| 1 | Brute-force login | HIGH | 5 min | ≥ 5 |
| 2 | Account lockout sequence | HIGH | 15 min | ≥ 5 failed + 1 lockout |
| 3 | After-hours admin login | MEDIUM | schedule | ≥ 1 (18:00-07:00) |
| 4 | Cross-tenant attempt | HIGH | 1 min | ≥ 1 |
| 5 | Mass device wipe | CRITICAL | 1 val. | > 10 |
| 6 | Privilege escalation | HIGH | 1 min | ≥ 1 |
| 7 | MFA disable burst | HIGH | 1 val. | > 1 |
| 8 | Audit export burst | MEDIUM/HIGH | 1 val. | > 3 / > 10 |
| 9 | Stale device sync | LOW | 24 val. | ≥ 1 |
| 10 | Backup failure | HIGH/CRITICAL | 24 val. | ≥ 1 / ≥ 2 |

## Diegimo žingsniai

1. **Pirmiausia** sukurkite parser'į (`docs/fortisiem-setup.md` §5.1)
2. Užregistruokite custom event types (§5.3)
3. Importuokite šias 10 taisyklių per UI (Admin → Resources → Rules)
4. Paleiskite smoke test'ą: vienu metu generuokite atitinkamus MDM
   event'us per test sesiją (5 nesėkmingi login'ai, role pakeitimas,
   ir t.t.)
5. Patikrinkite **Incident** ekrane, kad alert'os atsiranda per ≤ 1 min
6. Sukonfigūruokite notification destinations (SOC email, ServiceNow
   webhook, Teams kanalas — pagal LKT preferencijas)

## Tolesnis darbas

Šios taisyklės — bazinis rinkinys. Po diegimo ir 30 dienų stebėsenos
rekomenduojama patikrinti:

- **False positive rate** kiekvienai taisyklei
- **Tuning** threshold'ų (pvz., LKT vartotojų skaičius gali reikalauti
  Rule 1 threshold = 10, ne 5)
- **Naujos taisyklės** atsiradus naujiems MDM audit action'ams
  (`AuditAction` enum'as gali būti plečiamas FOLLOWUP fazėse)
- **Cross-correlation su Sentinel'u** — jei abu SIEM įjungti, suderinkite
  alert'inimo strategiją, kad nedubl'inotumėte ticket'ų
