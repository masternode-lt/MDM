#!/bin/sh
# ============================================================
# Postgres init skriptas — paleidžiamas vieną kartą per init.
# Sukuria papildomus DB vartotojus su ribotomis teisėmis:
#   - app_user: pagrindinis aplikacijos vartotojas
#     (audit_log lentelėms — be UPDATE/DELETE — KSRA WORM)
#   - readonly_user: tik SELECT, ataskaitoms / monitoring'ui
# Tikrieji GRANT/REVOKE komandos audit lentelėms vykdomos
# TypeORM migracijos metu kiekvienam tenant schema.
# ============================================================
set -eu

echo "[postgres-init] Kuriami papildomi DB vartotojai..."

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
  -- pgcrypto bcrypt'ui ir UUID
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

  -- Readonly vartotojas (tik SELECT)
  DO \$\$
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'mdm_readonly') THEN
      CREATE ROLE mdm_readonly LOGIN PASSWORD 'readonly_placeholder_change_me';
    END IF;
  END
  \$\$;

  GRANT CONNECT ON DATABASE "$POSTGRES_DB" TO mdm_readonly;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO mdm_readonly;
EOSQL

echo "[postgres-init] Init baigtas."
