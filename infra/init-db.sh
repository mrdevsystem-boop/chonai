#!/bin/sh
# Creates the dedicated test database (D6, docs/DECISIONS.md) alongside the
# POSTGRES_DB dev database, so integration tests never touch dev/seed data.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE DATABASE chonai_test OWNER $POSTGRES_USER;
EOSQL
