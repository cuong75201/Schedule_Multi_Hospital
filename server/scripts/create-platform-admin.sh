#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

USERNAME=""
PASSWORD=""
FULL_NAME=""
EMAIL=""
COMPOSE_FILE=""
ENV_FILE=""
DB_URL=""
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_NAME="${POSTGRES_DB:-carepath}"
DB_USER="${POSTGRES_USER:-carepath}"
DB_PASSWORD="${POSTGRES_PASSWORD:-}"
MODE="auto" # auto | compose | direct
UPDATE_EXISTING="false"

usage() {
  cat <<'EOF'
Tạo tài khoản Platform Admin (SUPERADMIN) cho CarePath.

Cách dùng:
  ./server/scripts/create-platform-admin.sh [tùy chọn]

Tùy chọn tài khoản:
  -u, --username <name>     Tên đăng nhập (3-50 ký tự: chữ, số, ., _, -)
  -p, --password <pass>     Mật khẩu (6-72 ký tự; bỏ trống sẽ hỏi ẩn trên terminal)
  -n, --full-name <name>    Họ tên hiển thị (mặc định: "Platform Super Admin")
  -e, --email <email>       Email (tùy chọn)
      --update              Nếu username đã tồn tại thì cập nhật mật khẩu, thông tin và kích hoạt lại (ACTIVE)

Tùy chọn kết nối DB:
  -f, --compose-file <path> Chạy qua container postgres của Docker Compose (vd: docker-compose.dev.yml)
      --env-file <path>     File .env truyền cho docker compose (vd: .env.prod)
      --direct              Kết nối trực tiếp bằng psql trên máy host
      --db-url <url>        PostgreSQL connection URI cho psql (tự bật --direct)
      --db-host <host>      PostgreSQL host (mặc định: $POSTGRES_HOST hoặc localhost)
      --db-port <port>      PostgreSQL port (mặc định: $POSTGRES_PORT hoặc 5432)
      --db-name <name>      PostgreSQL database (mặc định: $POSTGRES_DB hoặc carepath)
      --db-user <user>      PostgreSQL user (mặc định: $POSTGRES_USER hoặc carepath)
      --db-password <pass>  PostgreSQL password (mặc định: $POSTGRES_PASSWORD)
  -h, --help                Hiển thị hướng dẫn này

Ví dụ:
  # Chạy tương tác (tự nhận diện Docker Compose đang chạy)
  ./server/scripts/create-platform-admin.sh

  # Truyền tham số cho môi trường dev
  ./server/scripts/create-platform-admin.sh -f docker-compose.dev.yml -u superadmin -n "Quản trị nền tảng" -e admin@carepath.vn

  # Môi trường production
  ./server/scripts/create-platform-admin.sh -f docker-compose.prod.yml --env-file .env.prod -u superadmin
EOF
}

die() {
  echo "Lỗi: $*" >&2
  exit 1
}

sql_quote() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/''/g")"
}

validate_no_newlines() {
  local label="$1"
  local value="$2"
  case "$value" in
    *$'\n'*|*$'\r'*)
      die "${label} không được chứa ký tự xuống dòng."
      ;;
  esac
}

validate_username() {
  local u="$1"
  if [[ ! "$u" =~ ^[a-zA-Z0-9._-]{3,50}$ ]]; then
    die "Username phải có 3-50 ký tự và chỉ gồm chữ, số, dấu chấm (.), gạch dưới (_) hoặc gạch ngang (-)."
  fi
}

validate_password() {
  local p="$1"
  validate_no_newlines "Mật khẩu" "$p"
  local len=${#p}
  if (( len < 6 || len > 72 )); then
    die "Mật khẩu phải có từ 6 đến 72 ký tự."
  fi
}

validate_full_name() {
  local n="$1"
  validate_no_newlines "Họ tên" "$n"
  if [[ -z "${n// }" ]]; then
    die "Họ tên không được để trống."
  fi
  if (( ${#n} > 100 )); then
    die "Họ tên tối đa 100 ký tự."
  fi
}

validate_email() {
  local e="$1"
  if [[ -z "$e" ]]; then
    return 0
  fi
  validate_no_newlines "Email" "$e"
  if (( ${#e} > 254 )) || [[ ! "$e" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; then
    die "Email không hợp lệ."
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -u|--username)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      USERNAME="$2"
      shift 2
      ;;
    -p|--password)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      PASSWORD="$2"
      shift 2
      ;;
    -n|--full-name)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      FULL_NAME="$2"
      shift 2
      ;;
    -e|--email)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      EMAIL="$2"
      shift 2
      ;;
    --update)
      UPDATE_EXISTING="true"
      shift
      ;;
    -f|--compose-file)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      COMPOSE_FILE="$2"
      MODE="compose"
      shift 2
      ;;
    --env-file)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      ENV_FILE="$2"
      shift 2
      ;;
    --direct)
      MODE="direct"
      shift
      ;;
    --db-url)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      DB_URL="$2"
      MODE="direct"
      shift 2
      ;;
    --db-host)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      DB_HOST="$2"
      shift 2
      ;;
    --db-port)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      DB_PORT="$2"
      shift 2
      ;;
    --db-name)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      DB_NAME="$2"
      shift 2
      ;;
    --db-user)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      DB_USER="$2"
      shift 2
      ;;
    --db-password)
      [[ $# -ge 2 ]] || die "Thiếu giá trị cho $1"
      DB_PASSWORD="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "Tham số không hợp lệ: $1 (dùng --help để xem hướng dẫn)"
      ;;
  esac
done

INTERACTIVE_PROMPT="false"

if [[ -z "$USERNAME" ]]; then
  if [[ ! -t 0 ]]; then
    die "Thiếu --username khi chạy non-interactive."
  fi
  INTERACTIVE_PROMPT="true"
  read -r -p "Username (3-50 ký tự [a-zA-Z0-9._-]): " USERNAME
fi
validate_username "$USERNAME"

if [[ -z "$PASSWORD" ]]; then
  if [[ ! -t 0 ]]; then
    die "Thiếu --password khi chạy non-interactive."
  fi
  INTERACTIVE_PROMPT="true"
  read -r -s -p "Mật khẩu (6-72 ký tự): " PASSWORD
  echo
  read -r -s -p "Nhập lại mật khẩu: " PASSWORD_CONFIRM
  echo
  if [[ "$PASSWORD" != "$PASSWORD_CONFIRM" ]]; then
    die "Mật khẩu xác nhận không khớp."
  fi
fi
validate_password "$PASSWORD"

if [[ -z "$FULL_NAME" ]]; then
  if [[ "$INTERACTIVE_PROMPT" == "true" && -t 0 ]]; then
    read -r -p "Họ tên [Platform Super Admin]: " FULL_NAME
  fi
  FULL_NAME="${FULL_NAME:-Platform Super Admin}"
fi
validate_full_name "$FULL_NAME"

if [[ -z "$EMAIL" && "$INTERACTIVE_PROMPT" == "true" && -t 0 ]]; then
  read -r -p "Email (tùy chọn, Enter để bỏ qua): " EMAIL
fi
validate_email "$EMAIL"

resolve_compose_cmd() {
  local file="$1"
  local envf="$2"
  local -a cmd=(docker compose -f "$file")
  if [[ -n "$envf" ]]; then
    cmd+=(--env-file "$envf")
  fi
  printf '%s\0' "${cmd[@]}"
}

is_compose_postgres_running() {
  local file="$1"
  local envf="$2"
  local -a cmd=()
  while IFS= read -r -d '' part; do
    cmd+=("$part")
  done < <(resolve_compose_cmd "$file" "$envf")

  local running_id
  running_id="$("${cmd[@]}" ps --status running -q postgres 2>/dev/null || true)"
  [[ -n "$running_id" ]]
}

if [[ "$MODE" == "auto" ]]; then
  if command -v docker >/dev/null 2>&1; then
    if [[ -f "${REPO_ROOT}/docker-compose.dev.yml" ]] && is_compose_postgres_running "${REPO_ROOT}/docker-compose.dev.yml" "$ENV_FILE"; then
      MODE="compose"
      COMPOSE_FILE="${REPO_ROOT}/docker-compose.dev.yml"
    elif [[ -f "${REPO_ROOT}/docker-compose.prod.yml" ]]; then
      local_prod_env="$ENV_FILE"
      if [[ -z "$local_prod_env" && -f "${REPO_ROOT}/.env.prod" ]]; then
        local_prod_env="${REPO_ROOT}/.env.prod"
      fi
      if is_compose_postgres_running "${REPO_ROOT}/docker-compose.prod.yml" "$local_prod_env"; then
        MODE="compose"
        COMPOSE_FILE="${REPO_ROOT}/docker-compose.prod.yml"
        ENV_FILE="$local_prod_env"
      fi
    fi
  fi

  if [[ "$MODE" == "auto" ]]; then
    if command -v psql >/dev/null 2>&1; then
      MODE="direct"
    else
      die "Không tìm thấy container postgres đang chạy và máy cũng chưa cài psql. Dùng -f <compose-file> hoặc cài postgresql-client."
    fi
  fi
fi

USERNAME_SQL="$(sql_quote "$USERNAME")"
PASSWORD_SQL="$(sql_quote "$PASSWORD")"
FULL_NAME_SQL="$(sql_quote "$FULL_NAME")"
if [[ -n "$EMAIL" ]]; then
  EMAIL_SQL="$(sql_quote "$EMAIL")"
else
  EMAIL_SQL="NULL"
fi

if [[ "$UPDATE_EXISTING" == "true" ]]; then
  CONFLICT_CLAUSE="ON CONFLICT (username) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  email = COALESCE(EXCLUDED.email, platform_admin.email),
  status = 'ACTIVE'"
else
  CONFLICT_CLAUSE="ON CONFLICT (username) DO NOTHING"
fi

SQL_SCRIPT=$(cat <<EOF
SET standard_conforming_strings = on;
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO platform_admin (id, username, password_hash, full_name, email, status, created_at)
VALUES (
  gen_random_uuid(),
  ${USERNAME_SQL},
  crypt(${PASSWORD_SQL}, gen_salt('bf', 10)),
  ${FULL_NAME_SQL},
  ${EMAIL_SQL},
  'ACTIVE',
  LOCALTIMESTAMP
)
${CONFLICT_CLAUSE}
RETURNING id, username, full_name, COALESCE(email, ''), status, created_at;
COMMIT;
EOF
)

run_sql() {
  if [[ "$MODE" == "compose" ]]; then
    command -v docker >/dev/null 2>&1 || die "Không tìm thấy lệnh docker."
    [[ -f "$COMPOSE_FILE" ]] || die "Không tìm thấy compose file: ${COMPOSE_FILE}"
    local -a cmd=()
    while IFS= read -r -d '' part; do
      cmd+=("$part")
    done < <(resolve_compose_cmd "$COMPOSE_FILE" "$ENV_FILE")

    "${cmd[@]}" exec -T postgres sh -c \
      'PGPASSWORD="$POSTGRES_PASSWORD" psql -v ON_ERROR_STOP=1 -t -A -F "$(printf "\037")" -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
      <<< "$SQL_SCRIPT"
  else
    command -v psql >/dev/null 2>&1 || die "Không tìm thấy lệnh psql."
    if [[ -n "$DB_URL" ]]; then
      psql "$DB_URL" -v ON_ERROR_STOP=1 -t -A -F $'\x1f' <<< "$SQL_SCRIPT"
    else
      PGPASSWORD="$DB_PASSWORD" psql \
        -h "$DB_HOST" \
        -p "$DB_PORT" \
        -U "$DB_USER" \
        -d "$DB_NAME" \
        -v ON_ERROR_STOP=1 -t -A -F $'\x1f' <<< "$SQL_SCRIPT"
    fi
  fi
}

if ! OUTPUT="$(run_sql 2>&1)"; then
  echo "$OUTPUT" >&2
  if [[ "$OUTPUT" == *"platform_admin"* && "$OUTPUT" == *"does not exist"* ]]; then
    echo "Gợi ý: Bảng platform_admin chưa được tạo. Hãy khởi động backend ít nhất 1 lần (với ddl-auto=update) rồi chạy lại script." >&2
  fi
  exit 1
fi

RESULT_LINE="$(printf '%s\n' "$OUTPUT" | grep -E "^[0-9a-fA-F-]{36}"$'\x1f' | head -n 1 || true)"

if [[ -z "$RESULT_LINE" ]]; then
  echo "Tài khoản Platform Admin '${USERNAME}' đã tồn tại (không thay đổi gì). Dùng thêm --update nếu muốn đặt lại mật khẩu/kích hoạt lại."
  exit 0
fi

IFS=$'\x1f' read -r ADMIN_ID ADMIN_USERNAME ADMIN_FULL_NAME ADMIN_EMAIL ADMIN_STATUS ADMIN_CREATED_AT <<< "$RESULT_LINE"

echo "Đã lưu tài khoản Platform Admin thành công:"
echo "  id        : ${ADMIN_ID}"
echo "  username  : ${ADMIN_USERNAME}"
echo "  full_name : ${ADMIN_FULL_NAME}"
echo "  email     : ${ADMIN_EMAIL:-<không có>}"
echo "  status    : ${ADMIN_STATUS}"
echo "  created_at: ${ADMIN_CREATED_AT}"
echo "Đăng nhập qua endpoint: POST /api/auth/login-admin"
