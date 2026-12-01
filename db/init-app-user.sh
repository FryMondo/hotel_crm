#!/usr/bin/env bash
# Creates a least-privilege application MySQL user (SELECT, INSERT, UPDATE, DELETE only)
# for Docker MySQL 8.4 entrypoint (/docker-entrypoint-initdb.d/02-app-user.sh) or standalone use.
#
# Environment variables:
#   DB_NAME             Target database name (defaults to MYSQL_DATABASE, then 'hotel_crm')
#   DB_USER             Application MySQL username (defaults to 'hotel_crm_app', must not be 'root')
#   DB_PASSWORD         Application MySQL password (required, non-empty)
#   DB_USER_HOST        Allowed client host pattern (defaults to '%')
#   MYSQL_ROOT_PASSWORD Admin password for MySQL connection (optional if socket auth / empty)
#   MYSQL_HOST          Optional MySQL host; when unset, connects over local Unix socket
#                       (required inside mysql:8.4 docker-entrypoint-initdb.d temporary server)
#   MYSQL_PORT          MySQL TCP port when MYSQL_HOST is set (defaults to 3306)
#   MYSQL_ADMIN_USER    Admin username (defaults to 'root')
#
# Docker Compose usage:
#   volumes:
#     - ./db/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro
#     - ./db/init-app-user.sh:/docker-entrypoint-initdb.d/02-app-user.sh:ro
#   Note: Do NOT set MYSQL_USER to the app user (or rely on this script revoking excess privileges).
#
# Wrapped in a subshell so sourcing this file (when non-executable on Windows mounts)
# never mutates the caller shell options or exits the parent entrypoint script.
(
  set -euo pipefail

  DB_NAME="${DB_NAME:-${MYSQL_DATABASE:-hotel_crm}}"
  DB_USER="${DB_USER:-hotel_crm_app}"
  DB_USER_HOST="${DB_USER_HOST:-%}"
  DB_PASSWORD="${DB_PASSWORD:-}"
  MYSQL_ADMIN_USER="${MYSQL_ADMIN_USER:-root}"
  MYSQL_PORT="${MYSQL_PORT:-3306}"

  if [ -z "${DB_PASSWORD}" ]; then
    echo "Error: DB_PASSWORD must be set and non-empty to initialize '${DB_USER}'." >&2
    exit 1
  fi

  if [ "${DB_USER}" = "root" ]; then
    echo "Error: DB_USER must not be 'root'. Configure a dedicated least-privilege user." >&2
    exit 1
  fi

  if [[ ! "${DB_NAME}" =~ ^[A-Za-z0-9_]+$ ]]; then
    echo "Error: DB_NAME contains invalid characters. Allowed: [A-Za-z0-9_]+" >&2
    exit 1
  fi

  if [[ ! "${DB_USER}" =~ ^[A-Za-z0-9_]+$ ]]; then
    echo "Error: DB_USER contains invalid characters. Allowed: [A-Za-z0-9_]+" >&2
    exit 1
  fi

  if [[ ! "${DB_USER_HOST}" =~ ^[A-Za-z0-9._%-]+$ ]]; then
    echo "Error: DB_USER_HOST contains invalid characters. Allowed: [A-Za-z0-9._%-]+" >&2
    exit 1
  fi

  # Escape backslashes and single quotes for SQL string literal
  ESCAPED_PASSWORD="${DB_PASSWORD//\\/\\\\}"
  ESCAPED_PASSWORD="${ESCAPED_PASSWORD//\'/\'\'}"

  MYSQL_CMD=(mysql -u "${MYSQL_ADMIN_USER}")
  if [ -n "${MYSQL_HOST:-}" ]; then
    MYSQL_CMD+=(-h "${MYSQL_HOST}" -P "${MYSQL_PORT}")
  else
    MYSQL_CMD+=(--protocol=socket)
  fi

  MYSQL_PWD="${MYSQL_ROOT_PASSWORD:-}" "${MYSQL_CMD[@]}" <<EOSQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'${DB_USER_HOST}' IDENTIFIED BY '${ESCAPED_PASSWORD}';
ALTER USER '${DB_USER}'@'${DB_USER_HOST}' IDENTIFIED BY '${ESCAPED_PASSWORD}';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${DB_USER}'@'${DB_USER_HOST}';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`${DB_NAME}\`.* TO '${DB_USER}'@'${DB_USER_HOST}';
FLUSH PRIVILEGES;
EOSQL
)
