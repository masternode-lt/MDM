#!/bin/sh
# ============================================================
# Atstatymas iš backup'o failo (.sql arba .sql.gpg)
# Naudojimas: restore.sh /backups/backup-YYYYmmdd-HHMMSS.sql.gpg
# ============================================================
set -eu

FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Naudojimas: restore.sh <path/to/backup.sql[.gpg]>"
  exit 1
fi

echo "[restore] Failas: $FILE"

# SHA-256 validacija (jei manifest yra)
if [ -f "$FILE.sha256" ]; then
  echo "[restore] Tikrinama SHA-256..."
  cd "$(dirname "$FILE")" && sha256sum -c "$(basename "$FILE").sha256"
fi

WORK="/tmp/restore-$(date +%s).sql"

# Iššifruojame jei reikia
case "$FILE" in
  *.gpg)
    echo "[restore] Iššifruoju GPG..."
    gpg --batch --yes --decrypt --output "$WORK" "$FILE"
    ;;
  *)
    cp "$FILE" "$WORK"
    ;;
esac

echo "[restore] Vykdomas psql restore į $PGDATABASE..."
psql --dbname="$PGDATABASE" < "$WORK"
rm -f "$WORK"

echo "[restore] ✓ Atstatymas baigtas. Patikrinkite duomenis ir audit log."
