#!/usr/bin/env bash
# Opens the site as a visitor does and fails when something is missing.
#   bash .github/scripts/vigia.sh [address] [seconds before the second try]
set -uo pipefail

SITE="${1:-https://casaphilidor.com}"
WAIT="${2:-60}"
PAGE="$(mktemp)"

# open <path> <text the page must have> <name>
# A page may answer 200 with the error inside, so the status alone proves nothing.
open() {
  local status
  status="$(curl --silent --location --max-time 20 --user-agent 'vigia-casa-philidor' --output "$PAGE" --write-out '%{http_code}' "$SITE$1")"
  if [ "$status" != 200 ]; then
    echo "$3: respondeu $status em $1"
    return 1
  fi
  if ! grep --quiet --extended-regexp "$2" "$PAGE"; then
    echo "$3: abriu sem o conteúdo esperado em $1"
    return 1
  fi
  echo "$3: ok"
}

check() {
  local failed=0 course
  open / '<title>Casa Philidor' 'Página inicial' || failed=1
  # The first course of the site map: no course is named here, so none can go stale.
  if open /sitemap.xml '/openings/[a-z0-9-]+</loc>' 'Lista de cursos'; then
    course="$(grep --only-matching --extended-regexp '/openings/[a-z0-9-]+</loc>' "$PAGE" | head -n 1)"
    open "${course%</loc>}" '<title>[^<]+ · Casa Philidor</title>' 'Página de um curso' || failed=1
  else
    failed=1
  fi
  open /saude '^no ar$' 'API e banco' || failed=1
  return "$failed"
}

check && exit 0
echo "Falhou. Tentando de novo em $WAIT segundos."
sleep "$WAIT"
check && exit 0
echo "::error::O site está fora do ar ou com uma página quebrada: $SITE"
exit 1
