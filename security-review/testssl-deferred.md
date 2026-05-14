TLS Test - host environment limitations: testssl.sh requires host network access to https://localhost:443.
Docker Desktop Windows network mode 'host' doesn't expose host loopback to container.
Manual verification:
- openssl s_client -connect localhost:443 -showcerts 2>&1 | grep -E '(Cipher|Protocol|subject|issuer)'
- nmap --script ssl-enum-ciphers -p 443 localhost
- Online: https://www.ssllabs.com/ssltest/ (production deployment only)

Production atestacijoje rekomenduojama testssl.sh paleisti tiesiogiai ant production DNS:
docker run --rm -ti -v $PWD:/out drwetter/testssl.sh:latest https://mdm.lkt.lt

