Nuclei + ZAP DAST atidėti: Docker Desktop on Windows host networking apribojimai
(host.docker.internal:443 nepalaikoma šio testavimo aplinkoje pilnai).

Production atestacijoje rekomenduojama:
- OWASP ZAP baseline: docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://mdm.lkt.lt -I
- Nuclei: docker run --rm projectdiscovery/nuclei:latest -u https://mdm.lkt.lt -severity high,critical -jsonl

Šio etapo patikra atlikta per:
- HTTP security headers (curl -kI https://localhost — žemiau)
- TLS protokolas (openssl s_client — openssl-tls-check.txt)
- Caddy konfigūracija (caddy/Caddyfile review — manual)

Production'e papildomai paleisti:
- testssl.sh tiesiogiai ant DNS
- ssllabs.com online scan (production DNS)
- OWASP ZAP active scan (staging environment ONLY)

