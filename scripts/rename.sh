#!/usr/bin/env bash
#
# Rebrand this boilerplate for a new project.
#
#   ./scripts/rename.sh "<App Name>" [slug]
#
# Example:
#   ./scripts/rename.sh "My App" my-app
#
# Rewrites (mechanical, safe — review with `git diff` afterwards):
#   - package.json  "name"                     -> slug
#   - docker-compose.yml container/network ids -> snake_case(slug)  (nodejs_core_*)
#   - .env          APP_NAME + fresh JWT_* secrets (openssl, if available)
#
# Does NOT touch prose (CLAUDE.md / USAGE.md / README) — edit those by hand.
set -euo pipefail

if [ $# -lt 1 ] || [ -z "${1:-}" ]; then
  echo "Usage: $0 \"<App Name>\" [slug]" >&2
  exit 1
fi

APP_NAME="$1"

# Derive slug: lowercase, non-alnum -> '-', trim repeats/edges.
default_slug=$(printf '%s' "$APP_NAME" \
  | tr '[:upper:]' '[:lower:]' \
  | sed -E 's/[^a-z0-9]+/-/g; s/^-+//; s/-+$//')
SLUG="${2:-$default_slug}"
SNAKE=$(printf '%s' "$SLUG" | tr '-' '_')

if [ -z "$SLUG" ]; then
  echo "Could not derive a slug from \"$APP_NAME\" — pass one explicitly." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "App name : $APP_NAME"
echo "Slug     : $SLUG   (package.json name)"
echo "Snake    : $SNAKE  (docker container/network names)"
echo

# Portable in-place edit (BSD/macOS + GNU sed differ; perl is consistent).
edit() { perl -i -pe "$1" "$2"; }

# 1. package.json name (only the boilerplate's known name, not arbitrary matches).
edit "s/\"name\": \"nodejs-backend-boilerplate\"/\"name\": \"$SLUG\"/" package.json
echo "✓ package.json name -> $SLUG"

# 2. docker-compose identifiers. Scoped to this file so template references in docs
#    (ktul15/nodejs_core) are left intact.
if [ -f docker-compose.yml ]; then
  edit "s/nodejs_core/$SNAKE/g" docker-compose.yml
  echo "✓ docker-compose.yml nodejs_core_* -> ${SNAKE}_*"
fi

# 3. .env — create from example if missing, set APP_NAME, regenerate secrets.
[ -f .env ] || { cp .env.example .env; echo "✓ created .env from .env.example"; }
edit "s/^APP_NAME=.*/APP_NAME=$APP_NAME/" .env
echo "✓ .env APP_NAME -> $APP_NAME"

if command -v openssl >/dev/null 2>&1; then
  acc=$(openssl rand -base64 48 | tr -d '\n')
  ref=$(openssl rand -base64 48 | tr -d '\n')
  # '|' delimiter: base64 contains '/' and '+', not '|'.
  edit "s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$acc|" .env
  edit "s|^JWT_REFRESH_SECRET=.*|JWT_REFRESH_SECRET=$ref|" .env
  echo "✓ generated fresh JWT_ACCESS_SECRET / JWT_REFRESH_SECRET"
else
  echo "! openssl not found — set JWT_ACCESS_SECRET / JWT_REFRESH_SECRET (>=32 chars) by hand"
fi

echo
echo "Done. Next:"
echo "  - review:  git diff"
echo "  - edit prose by hand: CLAUDE.md, USAGE.md/README"
echo "  - run:     npm run dev"
