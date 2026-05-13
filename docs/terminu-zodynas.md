# Terminų žodynas (LT — EN — RU)

**Tikslinė auditorija:** MDM sprendimo administratoriai, LKT IT
komanda, dokumentacijos vertėjai

**Dokumento data:** 2026-05-12
**Sprendimo versija:** 1.0.0

---

## 1. Įvadas

Šis žodynas sudaro vieningą terminologinį pagrindą MDM sprendimo
dokumentacijai ir naudotojo sąsajai. Trijų kalbų sąrašas naudojamas dėl
šių priežasčių:

- **LT (lietuvių)** — pagrindinė projekto kalba (ADR-020). Visa UI,
  oficiali dokumentacija ir audit log naudoja LT terminus;
- **EN (anglų)** — techninė kalba kodo bazėje (NestJS modulių, DB
  laukų pavadinimuose, API endpoint'uose) ir tarptautinėje
  dokumentacijoje. Naudojama dirbant su išorinėmis priemonėmis (Google
  AMAPI, Microsoft Sentinel KQL, NPM paketų dokumentacija);
- **RU (rusų)** — **pagalbinis** stulpelis. LKT padaliniuose dirba
  rusakalbis personalas, kuriam suprasti UI gali būti sudėtinga.
  Žodynas padeda tokiems naudotojams susiorientuoti. **SVARBU: RU
  variantai NĖRA oficialiai išvedami sprendimo UI** — UI lokalizuotas
  tik LT ir EN (ADR-008). RU stulpelis yra **tik vidinis pagalbinis
  įrankis** vertimams paaiškinti ir mokymams.

Visi terminai turi būti vartojami vienodai per visus projekto
dokumentus ir UI tekstus. Jei pastebite, kad UI vartoja terminą,
neatitinkantį šio žodyno — užregistruokite klaidą per
[`incidentu-procedura.md`](./incidentu-procedura.md) procesą.

---

## 2. Bendri MDM terminai

| LT                     | EN                          | RU (pagalba)              | Kontekstas (kur vartojama) |
|------------------------|-----------------------------|---------------------------|----------------------------|
| Įrenginys              | Device                      | устройство                | `devices` modulis, UI sąrašas „Įrenginiai" |
| Įrenginio savininkas   | Device owner                | владелец устройства       | Įrenginio detalių ekranas |
| Politika               | Policy                      | политика                  | `policies` modulis; AMAPI Policy resource |
| Politikos versija      | Policy version              | версия политики           | Versijavimas (ADR-018) |
| Naudotojas             | User (admin/operator)       | пользователь              | `users` lentelė, RBAC kontekste |
| Vartotojas             | End-user                    | конечный пользователь     | Įrenginio galutinis vartotojas (kontingentas / personalas) |
| Administratorius       | Administrator               | администратор             | RBAC rolė `TENANT_ADMIN` |
| Operatorius            | Operator                    | оператор                  | RBAC rolė `TENANT_OPERATOR` |
| Stebėtojas             | Viewer                      | наблюдатель               | RBAC rolė `TENANT_VIEWER` |
| Platforma              | Platform                    | платформа                 | SUPER_ADMIN konteksto operacijos |
| Tenantas               | Tenant                      | арендатор / тенант        | Logiškai izoliuota įstaiga / padalinys |
| Daugia-tenantinis      | Multi-tenant                | мультитенантный           | ADR-001 |
| Kioskas                | Kiosk                       | киоск                     | Įrenginio režimas su viena leidžiama programa |
| Kioskos režimas        | Kiosk mode                  | режим киоска              | Politika su `kioskCustomization` |
| Registracija           | Enrollment                  | регистрация / зачисление  | Įrenginio prijungimas prie MDM |
| Registracijos token'as | Enrollment token            | токен регистрации         | AMAPI vienkartinis QR kodo turinys |
| QR kodas               | QR code                     | QR-код                    | Įrenginio enrollment'o metu |
| Atšaukimas             | Revocation                  | отзыв / отмена            | Token'o ar sertifikato atšaukimas |
| Wipe (visas trynimas)  | Wipe                        | полное стирание (wipe)    | AMAPI komanda |
| Lock (užrakinimas)     | Lock                        | блокировка                | AMAPI komanda |
| Reboot                 | Reboot                      | перезагрузка              | AMAPI komanda |
| Lost mode              | Lost mode                   | режим утери               | Įrenginio prarasto režimo politika |
| Asset tag              | Asset tag                   | инвентарный номер         | Inventorizacijos žyma (LKT vidinis) |
| Įstaiga                | Institution / facility      | учреждение                | LKT padalinio sinonimas konkretiems kalėjimams |

---

## 3. Kibernetinio saugumo terminai

| LT                     | EN                          | RU (pagalba)              | Kontekstas |
|------------------------|-----------------------------|---------------------------|------------|
| Incidentas             | Incident                    | инцидент                  | Kibernetinis incidentas KSRA / NIS2 kontekste |
| Reikšmingas incidentas | Significant incident        | значительный инцидент     | NIS2 24h pranešimo riba |
| Pažeidžiamumas         | Vulnerability               | уязвимость                | CVE įrašas, SBOM scan |
| Ataka                  | Attack                      | атака                     | Saugumo įvykio rūšis |
| Kompromitavimas        | Compromise                  | компрометация             | Sėkminga ataka |
| Grėsmė                 | Threat                      | угроза                    | Rizikos registre |
| Rizika                 | Risk                        | риск                      | [`rizikos-registras-sablonas.md`](./rizikos-registras-sablonas.md) |
| Auditas                | Audit                       | аудит                     | KSRA atitikties patikra |
| Audit log              | Audit log                   | журнал аудита             | Append-only log su SHA-256 chain |
| Atestacija             | Attestation                 | аттестация                | NKSC atestacijos procesas |
| Vertinimas             | Assessment                  | оценка                    | Vidinis saugumo vertinimas |
| Brandos lygis          | Maturity level              | уровень зрелости          | KSRA brandos modelis |
| Rizikos vertinimas     | Risk assessment             | оценка рисков             | [`reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx`](../reference/02.Kibernetinio_saugumo_rizikos_valdymo_tvarka.docx) |
| Reagavimas             | Response                    | реагирование              | Incident response |
| Atkūrimas              | Recovery                    | восстановление            | DR planas |
| Nuolatinis stebėjimas  | Continuous monitoring       | непрерывный мониторинг    | SIEM rolė |
| Prevencija             | Prevention                  | предотвращение            | Saugumo kontrolės pirmoji linija |
| Saugumo įvykis         | Security event              | событие безопасности      | Sentinel/FortiSIEM forwarding |
| Saugumo signalas       | Security alert              | предупреждение безопасности | Sentinel analytics rule trigger |
| WORM (rašoma vieną kartą) | WORM (Write-Once-Read-Many) | WORM (только запись)   | Audit log savybė (ADR-010) |
| Hash grandinė          | Hash chain                  | цепочка хешей             | SHA-256 chain audit log'e |

---

## 4. Kriptografija ir autentifikacija

| LT                     | EN                          | RU (pagalba)              | Kontekstas |
|------------------------|-----------------------------|---------------------------|------------|
| Šifravimas             | Encryption                  | шифрование                | AES-256-GCM (ADR-003) |
| Iššifravimas           | Decryption                  | расшифровка               | Atvirkštinė operacija |
| Sertifikatas           | Certificate                 | сертификат                | TLS sertifikatas Caddy'iui |
| TLS sertifikatas       | TLS certificate             | TLS-сертификат            | HTTPS / mTLS |
| Pasirašytas sertifikatas | Signed certificate        | подписанный сертификат    | CA pasirašytas |
| Savaime pasirašytas    | Self-signed                 | самоподписанный           | Test environment only |
| CA (sertifikatų autoritetas) | Certificate Authority   | удостоверяющий центр      | LKT vidinė CA arba Let's Encrypt |
| Raktas                 | Key                         | ключ                      | Šifravimo / pasirašymo raktas |
| Pagrindinis šifravimo raktas | Master encryption key | главный ключ шифрования  | `MASTER_ENCRYPTION_KEY` env (ADR-003) |
| Rakto rotacija         | Key rotation                | ротация ключей            | [`raktu-rotacija.md`](./raktu-rotacija.md) |
| Parašas                | Signature                   | подпись                   | Digital signature |
| Skaitmeninis parašas   | Digital signature           | цифровая подпись          | JWT signing, audit chain |
| Hash funkcija          | Hash function               | хеш-функция               | SHA-256, bcrypt |
| Slaptažodis            | Password                    | пароль                    | Naudotojo prisijungimo slaptažodis |
| Slaptažodžių istorija  | Password history            | история паролей           | Paskutinių N slaptažodžių saugojimas |
| Maišos algoritmas      | Hashing algorithm           | алгоритм хеширования      | bcrypt (cost 12) slaptažodžiams |
| Druska                 | Salt                        | соль                      | Hash druska (bcrypt automatas) |
| MFA (kelių veiksnių autentifikacija) | MFA (Multi-Factor Authentication) | МФА (многофакторная аутентификация) | TOTP arba Entra ID MFA |
| TOTP                   | TOTP (Time-based OTP)       | TOTP                      | Authenticator app kodas |
| OTP                    | OTP (One-Time Password)     | одноразовый пароль        | TOTP arba email/SMS OTP |
| OIDC                   | OIDC (OpenID Connect)       | OIDC                      | SSO standartas (Entra ID) |
| OAuth 2.0              | OAuth 2.0                   | OAuth 2.0                 | Authorization framework |
| JWT                    | JWT (JSON Web Token)        | JWT                       | Access token / refresh token |
| Sesija                 | Session                     | сессия                    | Naudotojo prisijungimo sesija |
| Refresh token          | Refresh token               | refresh-токен             | Sesijos pratęsimui (ADR-005) |
| Atšauktas token'as     | Revoked token               | отозванный токен          | Blacklist mechanizmas |
| Break-glass paskyra    | Break-glass account         | аварийная учётная запись  | SUPER_ADMIN lokalus prisijungimas (ADR-012) |

---

## 5. Tinklas ir infrastruktūra

| LT                     | EN                          | RU (pagalba)              | Kontekstas |
|------------------------|-----------------------------|---------------------------|------------|
| Tinklas                | Network                     | сеть                      | Bendras |
| Vietinis tinklas (LAN) | LAN (Local Area Network)    | локальная сеть (LAN)      | LKT vidinis tinklas |
| Plačiosios apimties tinklas (WAN) | WAN (Wide Area Network) | глобальная сеть (WAN) | LKT tarpkalėjiminis ryšys |
| DMZ (atskirta zona)    | DMZ (Demilitarized Zone)    | ДМЗ (демилитаризованная зона) | Tarpinė saugumo zona |
| IP adresas             | IP address                  | IP-адрес                  | IPv4 / IPv6 |
| Portas                 | Port                        | порт                      | TCP/UDP portas |
| Tarpinis serveris      | Proxy                       | прокси-сервер             | LKT outbound HTTPS proxy |
| VPN                    | VPN (Virtual Private Network) | VPN                     | Nuotolinė prieiga |
| Užkarda                | Firewall                    | межсетевой экран (файрвол) | FortiGate / pan. |
| WAF (web užkarda)      | WAF (Web Application Firewall) | WAF                    | FortiWeb / pan. |
| Reverse proxy          | Reverse proxy               | обратный прокси           | Caddy 2 (ADR-006) |
| Tinklo segmentavimas   | Network segmentation        | сегментация сети          | DMZ + LAN + backup VLAN |
| VLAN                   | VLAN (Virtual LAN)          | VLAN                      | Logiškai atskirti tinklai |
| NAT (adresų vertimas)  | NAT (Network Address Translation) | NAT                  | Outbound NAT į Internet |
| DNS                    | DNS (Domain Name System)    | DNS                       | Vardo skaidymas į IP |
| Split DNS              | Split DNS                   | разделённый DNS           | Skirtingi atsakymai vidiniame / išoriniame tinkle |
| Mažiausias privilegijų principas | Least privilege principle | принцип наименьших привилегий | RBAC pagrindas |
| Inbound / įeinantis    | Inbound                     | входящий                  | Tinklo srauto kryptis |
| Outbound / išeinantis  | Outbound                    | исходящий                 | Tinklo srauto kryptis |
| Egress filtravimas     | Egress filtering            | фильтрация исходящего трафика | Outbound užkardos taisyklės |

---

## 6. Operacijos ir DevOps

| LT                     | EN                          | RU (pagalba)              | Kontekstas |
|------------------------|-----------------------------|---------------------------|------------|
| Paleidimas             | Start / launch              | запуск                    | `docker compose up` |
| Sustabdymas            | Stop                        | остановка                 | `docker compose stop` |
| Perkrovimas            | Restart / reboot            | перезагрузка              | Servisų ar OS perkrovimas |
| Diegimas               | Deployment                  | развёртывание             | [`diegimas.md`](./diegimas.md) |
| Migracija              | Migration                   | миграция                  | DB schema migracijos (ADR-009) |
| Atsarginė kopija       | Backup                      | резервная копия           | [`reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx`](../reference/06.Atsarginiu_duomenu_kopiju_valdymo.docx) |
| Atstatymas             | Restore                     | восстановление            | DR procesas |
| Sveikatos patikra      | Health check                | проверка здоровья         | `/healthz` endpoint |
| Stebėsena              | Monitoring                  | мониторинг                | Prometheus / pan. |
| Žurnalavimas           | Logging                     | журналирование            | Pino JSON output (ADR-017) |
| Žurnalo įrašas         | Log entry                   | запись журнала            | Pavienis log lygmens įrašas |
| Atnaujinimas           | Update                      | обновление                | [`atnaujinimu-procedura.md`](./atnaujinimu-procedura.md) |
| Versijavimas           | Versioning                  | управление версиями       | Semantic versioning |
| Konteineris            | Container                   | контейнер                 | Docker konteineris |
| Vaizdas (image)        | Image                       | образ                     | Docker image |
| Talpykla (registry)    | Registry                    | реестр                    | Docker / npm registry |
| SBOM                   | SBOM (Software Bill of Materials) | SBOM (спецификация ПО) | ADR-022 |
| CI/CD                  | CI/CD                       | CI/CD                     | Continuous Integration / Delivery |
| Eilė                   | Queue                       | очередь                   | BullMQ (ADR-004) |
| DLQ (mirusių laiškų eilė) | DLQ (Dead Letter Queue)  | DLQ (очередь мёртвых сообщений) | Nepavykę BullMQ darbai |
| Naujas darbas (job)    | Job                         | задание                   | BullMQ job |

---

## 7. NIS2, KSRA, NKSC terminologija

| LT                     | EN                          | RU (pagalba)              | Kontekstas |
|------------------------|-----------------------------|---------------------------|------------|
| NIS2                   | NIS2 Directive              | директива NIS2            | ES direktyva 2022/2555 |
| Esminis subjektas      | Essential entity            | существенный субъект      | NIS2 statusas; LKT yra esminis subjektas |
| Svarbus subjektas      | Important entity            | важный субъект            | NIS2 antros kategorijos subjektas |
| KSRA                   | Cybersecurity Requirements Description | КSRA (описание требований кибербезопасности) | LR LRV nutarimas Nr. 716 |
| NKSC                   | National Cyber Security Centre (LT) | НЦКБ (Литва)         | Nacionalinis kibernetinio saugumo centras |
| TIS                    | Technical Information Security (LKT vidinis) | ТИС (внутренний) | LKT vidiniai TIS dokumentai (`reference/*`) |
| Pranešimas apie incidentą | Incident notification    | уведомление об инциденте  | 24h preliminarus, 72h pilnas |
| Ankstyvas perspėjimas (24h) | Early warning (24h)     | раннее предупреждение (24 ч) | NIS2 Art. 23 |
| Tarpinė ataskaita (72h) | Intermediate report (72h)  | промежуточный отчёт (72 ч) | NIS2 Art. 23 |
| Galutinė ataskaita (30d) | Final report (30 days)    | окончательный отчёт (30 дней) | NIS2 Art. 23 |
| Atitiktis              | Compliance                  | соответствие              | KSRA atitiktis |
| Atitikties matrica     | Compliance matrix           | матрица соответствия      | [`saugumas-nksc.md`](./saugumas-nksc.md) |
| Gap analizė            | Gap analysis                | анализ пробелов           | Spragų KSRA atžvilgiu analizė |
| Auditorius             | Auditor                     | аудитор                   | NKSC arba trečios šalies auditorius |
| Kontrolė               | Control                     | контроль                  | Saugumo kontrolė |
| Kompensacinė kontrolė  | Compensating control        | компенсирующий контроль   | Alternatyva primary kontrolei |
| OOSP (ne sprendimo lygmens) | OUT_OF_SCOPE            | вне области применения    | KSRA matricos statusas |

---

## 8. RBAC ir prieigos valdymas

| LT                     | EN                          | RU (pagalba)              | Kontekstas |
|------------------------|-----------------------------|---------------------------|------------|
| Vaidmuo / rolė         | Role                        | роль                      | RBAC rolė |
| RBAC                   | RBAC (Role-Based Access Control) | RBAC (управление доступом на основе ролей) | Prieigos modelis |
| Leidimas               | Permission                  | разрешение                | Individualus leidimas |
| Grupė                  | Group                       | группа                    | Naudotojų grupė (Entra ID arba lokali) |
| Grupių susiejimas      | Group mapping               | сопоставление групп       | Entra ID group → MDM rolė |
| JIT provisioning       | JIT provisioning            | JIT-провизионинг          | Just-In-Time naudotojo sukūrimas SSO metu |
| SSO                    | SSO (Single Sign-On)        | единый вход (SSO)         | Entra ID OIDC SSO |
| SUPER_ADMIN rolė       | SUPER_ADMIN role            | роль SUPER_ADMIN          | Platformos lygmens administratorius (ADR-012) |
| TENANT_ADMIN rolė      | TENANT_ADMIN role           | роль TENANT_ADMIN         | Tenanto administratorius |
| TENANT_OPERATOR rolė   | TENANT_OPERATOR role        | роль TENANT_OPERATOR      | Kasdienis tenanto operatorius |
| TENANT_VIEWER rolė     | TENANT_VIEWER role          | роль TENANT_VIEWER        | Tik skaityti |
| Prieiga                | Access                      | доступ                    | Bendras |
| Conditional Access     | Conditional Access          | условный доступ           | Entra ID feature |

---

## 9. Akronymai ir santrumpos

Šis sąrašas paaiškina santrumpas, kurios sutinkamos visoje dokumentacijoje
ir UI tekstuose.

| Santrumpa     | Pilnas pavadinimas (EN)                                  | Paaiškinimas (LT)                                                |
|---------------|----------------------------------------------------------|------------------------------------------------------------------|
| MDM           | Mobile Device Management                                 | Mobiliųjų įrenginių valdymas                                     |
| EMM           | Enterprise Mobility Management                           | Įmonės mobilumo valdymas (platesnė koncepcija nei MDM)           |
| AMAPI         | Android Management API                                   | Google API mobiliųjų įrenginių valdymui                          |
| AER           | Android Enterprise Recommended                           | Google sertifikuotų Android įrenginių sąrašas                    |
| MAM           | Mobile Application Management                            | Mobiliųjų aplikacijų valdymas (Intune kontekste)                 |
| KSRA          | Cybersecurity Requirements Description (LT)              | Kibernetinio saugumo reikalavimų aprašas                         |
| NKSC          | National Cyber Security Centre                           | Nacionalinis kibernetinio saugumo centras (LT)                   |
| NIS2          | Network and Information Security Directive 2             | ES tinklų ir informacijos saugumo direktyva (2022/2555)          |
| SIEM          | Security Information and Event Management                | Saugumo įvykių agregavimo platforma                              |
| SOAR          | Security Orchestration, Automation and Response          | Saugumo orkestravimas ir automatizuotas atsakas                  |
| SOC           | Security Operations Center                               | Saugumo operacijų centras                                        |
| SSO           | Single Sign-On                                           | Vienkartinis prisijungimas                                       |
| OIDC          | OpenID Connect                                           | SSO protokolas, paremtas OAuth 2.0                               |
| TOTP          | Time-based One-Time Password                             | Laiku grįstas vienkartinis slaptažodis (RFC 6238)                |
| MFA           | Multi-Factor Authentication                              | Kelių veiksnių autentifikacija                                   |
| RBAC          | Role-Based Access Control                                | Prieigos valdymas pagal vaidmenis                                |
| JWT           | JSON Web Token                                           | JSON formato saugos žetonas (RFC 7519)                           |
| ABAC          | Attribute-Based Access Control                           | Atributais grįstas prieigos valdymas                             |
| TLS           | Transport Layer Security                                 | Transporto sluoksnio saugumas                                    |
| HSTS          | HTTP Strict Transport Security                           | Privalomas HTTPS naršyklėje                                      |
| CSP           | Content Security Policy                                  | Turinio saugumo politika (HTTP antraštė)                         |
| CSRF          | Cross-Site Request Forgery                               | Užkrečiamosios svetainės užklausų klastojimas (ADR-019)          |
| XSS           | Cross-Site Scripting                                     | Skriptų injekcija svetainėje                                     |
| SQLi          | SQL Injection                                            | SQL injekcija                                                    |
| WORM          | Write-Once-Read-Many                                     | Įrašyti vieną kartą, skaityti daug kartų                         |
| DLQ           | Dead Letter Queue                                        | Mirusių pranešimų eilė (BullMQ kontekste)                        |
| DR            | Disaster Recovery                                        | Atstatymas po nelaimės                                           |
| BCP           | Business Continuity Plan                                 | Veiklos tęstinumo planas                                         |
| RTO           | Recovery Time Objective                                  | Atstatymo laiko tikslas                                          |
| RPO           | Recovery Point Objective                                 | Atstatymo taško tikslas (max duomenų prarasties leistinas kiekis)|
| SBOM          | Software Bill of Materials                               | Programinės įrangos sudedamųjų dalių sąrašas                     |
| CVE           | Common Vulnerabilities and Exposures                     | Bendrinis pažeidžiamumų katalogas                                |
| CVSS          | Common Vulnerability Scoring System                      | Pažeidžiamumų vertinimo sistema                                  |
| GDPR          | General Data Protection Regulation                       | Bendrasis duomenų apsaugos reglamentas (ES 2016/679)             |
| LRV           | Lietuvos Respublikos Vyriausybė                          | Lietuvos vyriausybė                                              |
| TAR           | Teisės aktų registras                                    | LR teisės aktų registras (e-tar.lt)                              |
| TIS           | Technical Information Security                           | LKT vidinė TIS dokumentų grupė (`reference/*`)                   |
| LKT           | Lietuvos kalėjimų tarnyba                                | LKT — pagrindinis sprendimo užsakovas                            |
| ISO 27001     | ISO/IEC 27001                                            | Informacijos saugumo valdymo sistemos standartas                 |
| ISO 27002     | ISO/IEC 27002                                            | Saugumo kontrolės kodeksas                                       |

---

## 10. Susiję dokumentai

- [`README.md`](./README.md) — dokumentacijos turinys;
- [`architektura.md`](./architektura.md) — terminai sistemos kontekste;
- [`saugumas-nksc.md`](./saugumas-nksc.md) — KSRA terminai;
- [`administravimo-vadovas.md`](./administravimo-vadovas.md) —
  administratoriaus UI terminija;
- [`lkt-licenciju-kontekstas.md`](./lkt-licenciju-kontekstas.md) —
  Microsoft licencijų terminai;
- [`lkt-tinklo-architektura.md`](./lkt-tinklo-architektura.md) —
  tinklo terminai.

---

**Dokumento istorija:**

| Versija | Data       | Autorius                 | Pakeitimai         |
|---------|------------|--------------------------|--------------------|
| 1.0     | 2026-05-12 | MASTERNODE / MDM komanda | Pirminis variantas |
