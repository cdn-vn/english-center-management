#!/usr/bin/env bash
# =============================================================================
# EduFlow — Production Deploy Setup
# =============================================================================
# Interactive bootstrap script that wires up the Vercel project and Supabase
# production project for the english-center-management repo.
#
# This script is IDEMPOTENT — re-running it on an already-linked project is
# safe; commands that have already succeeded will no-op or print a notice.
#
# Prerequisites (the script will check):
#   - Node.js 20+ (for Vercel CLI)
#   - npm
#   - vercel CLI  (npm i -g vercel)
#   - supabase CLI (npm i -g supabase)
#   - GitHub CLI logged in (gh auth status)
#
# Usage:
#   bash scripts/deploy-setup.sh
# =============================================================================

set -euo pipefail

# ---- pretty printing -------------------------------------------------------
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
RESET='\033[0m'

log_info()  { printf "${BLUE}[info]${RESET} %s\n" "$*"; }
log_ok()    { printf "${GREEN}[ ok ]${RESET} %s\n" "$*"; }
log_warn()  { printf "${YELLOW}[warn]${RESET} %s\n" "$*"; }
log_err()   { printf "${RED}[fail]${RESET} %s\n" "$*" 1>&2; }
section()   { printf "\n${BOLD}=== %s ===${RESET}\n" "$*"; }

# ---- config ----------------------------------------------------------------
REPO="harrynggg/english-center-management"
VERCEL_PROJECT_NAME="${VERCEL_PROJECT_NAME:-eduflow}"
SUPABASE_PROJECT_NAME="${SUPABASE_PROJECT_NAME:-eduflow-prod}"
SUPABASE_REGION="${SUPABASE_REGION:-ap-southeast-1}"
VERCEL_REGION="${VERCEL_REGION:-sin1}"
PRODUCT_YML=".pms/product.yml"

# ---- preflight -------------------------------------------------------------
require_cmd() {
  local name="$1"
  local install_hint="$2"
  if ! command -v "$name" >/dev/null 2>&1; then
    log_err "Missing required CLI: $name"
    log_err "Install with: $install_hint"
    exit 1
  fi
  log_ok "$name installed: $(command -v "$name")"
}

confirm() {
  local prompt="$1"
  read -r -p "$prompt [y/N]: " ans || return 1
  case "${ans:-}" in
    y|Y|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}

prompt_value() {
  local prompt="$1"
  local default="${2:-}"
  local var
  if [[ -n "$default" ]]; then
    read -r -p "$prompt [$default]: " var || true
    printf "%s" "${var:-$default}"
  else
    read -r -p "$prompt: " var || true
    printf "%s" "${var:-}"
  fi
}

# prompt_secret — like prompt_value but with hidden input (read -rs).
# Echoes a newline after the prompt because `-s` suppresses the user's Enter.
# The captured value is printed to stdout via `printf` so callers can capture
# with command substitution; no value is ever logged.
prompt_secret() {
  local prompt="$1"
  local var
  # Send the prompt to stderr so command substitution `$(prompt_secret ...)`
  # captures ONLY the secret on stdout — not the prompt text.
  printf "%s: " "$prompt" 1>&2
  read -rs var || true
  printf "\n" 1>&2
  printf "%s" "${var:-}"
}

# ---- step 0: sanity checks -------------------------------------------------
section "Preflight"

if [[ ! -f "$PRODUCT_YML" ]]; then
  log_err "Run this script from the repo root (cannot find $PRODUCT_YML)"
  exit 1
fi
log_ok "Running from repo root"

require_cmd node "https://nodejs.org/ (LTS)"
require_cmd npm  "ships with Node.js"
require_cmd git  "https://git-scm.com/downloads"

if ! command -v vercel >/dev/null 2>&1; then
  log_warn "Vercel CLI missing. Installing globally..."
  npm install -g vercel
fi
require_cmd vercel "npm install -g vercel"

if ! command -v supabase >/dev/null 2>&1; then
  log_warn "Supabase CLI missing. Installing globally..."
  npm install -g supabase
fi
require_cmd supabase "npm install -g supabase"

if ! command -v gh >/dev/null 2>&1; then
  log_warn "GitHub CLI (gh) missing — recommended for verifying repo link."
  log_warn "Install: https://cli.github.com/"
else
  log_ok "gh installed"
fi

# ---- step 1: vercel login + link ------------------------------------------
section "Vercel: login + link project"

if [[ ! -d ".vercel" ]]; then
  log_info "Project not yet linked to Vercel."
  vercel login
  log_info "Linking repo to Vercel project '$VERCEL_PROJECT_NAME'..."
  # `vercel link` is interactive; it will prompt for scope + project name.
  vercel link --yes --project "$VERCEL_PROJECT_NAME" || vercel link --project "$VERCEL_PROJECT_NAME"
  log_ok "Vercel project linked"
else
  log_ok "Vercel project already linked (.vercel exists) — skipping"
fi

# ---- step 2: connect vercel to GitHub repo --------------------------------
section "Vercel: connect to GitHub repo for auto-deploy"

log_info "Connecting Vercel project to github.com/$REPO so pushes to main auto-deploy"
if vercel git connect "https://github.com/$REPO" 2>/dev/null; then
  log_ok "GitHub repo connected"
else
  log_warn "vercel git connect failed or already connected — verify in Vercel dashboard"
fi

# ---- step 3: supabase login + create project ------------------------------
section "Supabase: login + create production project"

supabase login
log_ok "Supabase auth complete"

log_info "Creating Supabase project '$SUPABASE_PROJECT_NAME' in region $SUPABASE_REGION"
log_warn "If the project already exists, choose 'use existing' at the prompt and supply the project-ref."

SUPABASE_PROJECT_REF="$(prompt_value "Enter existing Supabase project-ref (leave blank to create new)")"

if [[ -z "$SUPABASE_PROJECT_REF" ]]; then
  # Use hidden input — the DB password is the production database admin
  # credential. Echoing it would expose it in shell history and terminal
  # scrollback.
  DB_PASSWORD="$(prompt_secret "Enter a strong DB password for the new Supabase project")"
  if [[ -z "$DB_PASSWORD" ]]; then
    log_err "DB password required to create a new project."
    exit 1
  fi
  # Pass the password via env var (SUPABASE_DB_PASSWORD), NOT via --db-password
  # on the command line. Command-line args are visible to other users on the
  # host via `ps`; environment variables are not (on modern Linux). The Supabase
  # CLI honours SUPABASE_DB_PASSWORD as of v1.140+ for `projects create`. If a
  # very old CLI is in use and the env-var path fails, we fall back to the
  # flag-based call so the deploy can still complete.
  #
  # Docs: https://supabase.com/docs/reference/cli/supabase-projects-create
  if SUPABASE_DB_PASSWORD="$DB_PASSWORD" supabase projects create "$SUPABASE_PROJECT_NAME" \
      --region "$SUPABASE_REGION" 2>/dev/null; then
    log_ok "Supabase project created via SUPABASE_DB_PASSWORD env var"
  else
    log_warn "SUPABASE_DB_PASSWORD env-var path failed — falling back to --db-password flag"
    log_warn "(password will be briefly visible in 'ps' output during this call)"
    supabase projects create "$SUPABASE_PROJECT_NAME" \
      --region "$SUPABASE_REGION" \
      --db-password "$DB_PASSWORD"
  fi
  # Scrub the local variable so it can't be accidentally logged later.
  DB_PASSWORD=""
  unset DB_PASSWORD
  log_ok "Supabase project created — copy the project-ref from output above"
  SUPABASE_PROJECT_REF="$(prompt_value "Paste the new project-ref")"
fi

if [[ -z "$SUPABASE_PROJECT_REF" ]]; then
  log_err "project-ref required to continue"
  exit 1
fi

# ---- step 4: supabase link + push migrations ------------------------------
section "Supabase: link + push migrations"

supabase link --project-ref "$SUPABASE_PROJECT_REF"
log_ok "Supabase project linked"

if [[ -d "supabase/migrations" ]] && compgen -G "supabase/migrations/*.sql" >/dev/null; then
  if confirm "Apply migrations in supabase/migrations to PRODUCTION via 'supabase db push'?"; then
    supabase db push
    log_ok "Migrations applied"
  else
    log_warn "Skipped supabase db push — run later when ready"
  fi
else
  log_warn "No supabase/migrations/*.sql found — skipping db push"
fi

# ---- step 5: env vars in Vercel -------------------------------------------
section "Vercel: env vars"

log_info "The following environment variables must be set on the Vercel project (production env):"
cat <<'ENVLIST'
  NEXT_PUBLIC_SUPABASE_URL
  NEXT_PUBLIC_SUPABASE_ANON_KEY
  SUPABASE_SERVICE_ROLE_KEY
  SUPABASE_DB_URL
  NEXT_PUBLIC_APP_URL
  AUTH_HOOK_SECRET
  ZALO_OA_APP_ID
  ZALO_OA_APP_SECRET
  ZALO_OA_ACCESS_TOKEN
  ZALO_OA_REFRESH_TOKEN
  ZALO_OA_WEBHOOK_SECRET
  MISA_API_BASE_URL
  MISA_API_KEY
  MISA_TENANT_ID
  SENTRY_DSN          (optional)
  SENTRY_AUTH_TOKEN   (optional)
  HEALTH_CHECK_TOKEN
ENVLIST

if confirm "Run 'vercel env add' interactively for required vars now?"; then
  for v in \
    NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY \
    SUPABASE_SERVICE_ROLE_KEY \
    SUPABASE_DB_URL \
    NEXT_PUBLIC_APP_URL \
    AUTH_HOOK_SECRET \
    HEALTH_CHECK_TOKEN
  do
    log_info "Adding $v (production scope)"
    vercel env add "$v" production || log_warn "$v add failed/skipped — set manually later"
  done
  log_warn "Zalo OA and Misa keys skipped (pending vendor onboarding) — add later with: vercel env add <NAME> production"
else
  log_warn "Skipped interactive env setup — set vars via dashboard or 'vercel env add <NAME> production'"
fi

# ---- step 6: trigger first production deploy ------------------------------
section "Trigger first production deploy"

if confirm "Trigger an initial production deploy now via 'vercel --prod'?"; then
  vercel --prod
else
  log_info "Skipping. To deploy: push to main, or run 'vercel --prod'."
fi

# ---- step 7: post-deploy guidance -----------------------------------------
section "Post-deploy verification (manual)"

cat <<'GUIDE'
1. Push any commit to 'main' — confirm Vercel auto-deploy triggers (Vercel → Deployments).
2. Open the production URL — confirm the login page loads.
3. curl -fsSL "$NEXT_PUBLIC_APP_URL/api/health" — must return HTTP 200.
4. Supabase dashboard → Project Settings → confirm region = ap-southeast-1.
5. Update .pms/product.yml production_deploy block with the real:
     - production_url
     - vercel.project_id
     - supabase.project_ref
     - supabase.db_url
6. Commit the updated .pms/product.yml on a follow-up PR (do NOT commit secrets).

Rollback: in Vercel dashboard → Deployments → select previous deployment → "Promote to Production".
GUIDE

log_ok "deploy-setup.sh finished."
