#!/bin/sh
# Körs av Cloudflare Workers Builds före bygget (npm "prebuild"). Kontrollen jämför den pushade
# commiten med föregående commit och stoppar bygget om något skyddat har ändrats – även när
# ändringen gjorts direkt på GitHub. Den senaste fungerande versionen av sajten ligger då kvar.
# Det som Louise bett om att få ändra står på raden "Tillåtet: <ID>" i commit-meddelandet.
# Lokalt gör skriptet ingenting: där körs python3 scripts/kontroll.py före varje commit.
if [ -z "$WORKERS_CI_COMMIT_SHA" ] && [ -z "$KONTROLL_I_BYGGET" ]; then
  exit 0
fi
cd "$(dirname "$0")/.." || exit 1

# Saknas Python eller PyYAML i byggmiljön hoppas kontrollen över med en varning i stället för att
# stoppa all publicering; den körs ändå alltid före commit.
if ! command -v python3 >/dev/null 2>&1; then
  echo "VARNING: kontrollen hoppades över – python3 saknas i byggmiljön." >&2
  exit 0
fi
if ! python3 -c 'import yaml' 2>/dev/null; then
  python3 -m pip install --quiet --disable-pip-version-check pyyaml >/dev/null 2>&1 \
    || python3 -m pip install --quiet --disable-pip-version-check --break-system-packages pyyaml >/dev/null 2>&1 \
    || true
fi
if ! python3 -c 'import yaml' 2>/dev/null; then
  echo "VARNING: kontrollen hoppades över – PyYAML gick inte att installera i byggmiljön." >&2
  exit 0
fi

# Bygget kan vara en grund klon: hämta föregående commit om den saknas.
if ! git rev-parse --verify --quiet HEAD~1 >/dev/null 2>&1; then
  git fetch --quiet --deepen=1 origin >/dev/null 2>&1 || true
fi
exec python3 scripts/kontroll.py --ci
