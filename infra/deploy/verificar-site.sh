#!/usr/bin/env bash
# Verifica que as páginas principais do site publicado respondem 200.
# Uso: bash infra/deploy/verificar-site.sh https://<site>
set -euo pipefail
SITE="${1:?indique a URL do site}"
SITE="${SITE%/}"
falhas=0
for p in / /biblia /estudos /estudos/biblioteca /login /registo; do
  cod=000
  for i in 1 2 3 4 5 6; do
    cod="$(curl -sS -L -o /dev/null -w '%{http_code}' --max-time 45 "$SITE$p" 2>/dev/null || true)"
    [ "$cod" = "200" ] && break
    sleep 10
  done
  if [ "$cod" = "200" ]; then echo "OK    $p"; else echo "::error::FALHA $p ($cod)"; falhas=$((falhas+1)); fi
done
if [ "$falhas" -gt 0 ]; then
  echo "::error::$falhas página(s) falharam. Para repor o site anterior: Run workflow, alvo web, no commit anterior (docs/PUBLICACAO.md)."
  exit 1
fi
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "### Site: páginas principais a responder" >> "$GITHUB_STEP_SUMMARY" || true
