#!/bin/sh
# ============================================================
# pg_dump backup'as su GPG šifravimu.
# Saugomas /backups volume'e. Retention pagal BACKUP_RETENTION_DAYS.
# ============================================================
set -eu

TS=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR=/backups
mkdir -p "$BACKUP_DIR"

FILE="$BACKUP_DIR/backup-$TS.sql"

echo "[backup] $TS — pradedu pg_dump..."
pg_dump --format=plain --no-owner --no-privileges --clean --if-exists \
        --dbname="$PGDATABASE" > "$FILE"

# Patikriname dydį
SIZE=$(wc -c < "$FILE")
if [ "$SIZE" -lt 1024 ]; then
  echo "[backup] KLAIDA: backup'as per mažas ($SIZE B). Galimas DB sutrikimas."
  rm -f "$FILE"
  exit 1
fi

# GPG šifravimas (jei nustatytas BACKUP_GPG_RECIPIENT)
if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  echo "[backup] Šifruoju su GPG recipient: $BACKUP_GPG_RECIPIENT"
  gpg --batch --yes --trust-model always --encrypt \
      --recipient "$BACKUP_GPG_RECIPIENT" \
      --output "$FILE.gpg" "$FILE"
  rm -f "$FILE"
  FINAL="$FILE.gpg"
else
  echo "[backup] ĮSPĖJIMAS: BACKUP_GPG_RECIPIENT nenustatytas — backup'as NEŠIFRUOTAS"
  FINAL="$FILE"
fi

# SHA-256 hash chain-of-custody
sha256sum "$FINAL" > "$FINAL.sha256"

echo "[backup] ✓ Sukurta: $FINAL ($(wc -c < "$FINAL") B)"

# Retention
echo "[backup] Valomos senesnės nei ${BACKUP_RETENTION_DAYS:-30} d. kopijos..."
find "$BACKUP_DIR" -name "backup-*.sql*" -mtime "+${BACKUP_RETENTION_DAYS:-30}" -delete

echo "[backup] Baigta."
