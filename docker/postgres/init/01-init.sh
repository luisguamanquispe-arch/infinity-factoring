#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'infinity_app') THEN
    CREATE ROLE infinity_app LOGIN PASSWORD '${APP_DB_PASSWORD}'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
\$\$;
GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO infinity_app;
SQL

if [ "$(psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_database WHERE datname = 'infinity_factoring_test'")" != "1" ]; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE DATABASE infinity_factoring_test OWNER \"${POSTGRES_USER}\";"
fi

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "infinity_factoring_test" -c "GRANT CONNECT ON DATABASE infinity_factoring_test TO infinity_app;"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "GRANT USAGE ON SCHEMA public TO infinity_app;"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "infinity_factoring_test" -c "GRANT USAGE ON SCHEMA public TO infinity_app;"
