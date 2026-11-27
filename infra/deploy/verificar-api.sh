#!/usr/bin/env bash
# Verifica que a API em BASE (com /api/v1) está saudável e tem os endpoints de que
# o site desta versão precisa. Só faz pedidos de leitura e um refresh inválido.
#
# Uso: bash infra/deploy/verificar-api.sh https://<host>/api/v1 [versao-esperada]
#   versao-esperada: commit que /saude deve indicar (opcional).
set -euo pipefail
BASE="${1:?indique a URL da API com /api/v1}"
BASE="${BASE%/}"
VERSAO="${2:-}"
corpo="$(mktemp)"
falhas=0

pedido() { # metodo caminho [dados] -> código HTTP; corpo em $corpo
  local m="$1" c="$2" d="${3:-}"
  if [ -n "$d" ]; then
    curl -sS -o "$corpo" -w '%{http_code}' --max-time 30 -X "$m" -H 'Content-Type: application/json' -d "$d" "$BASE$c" 2>/dev/null || true
  else
    curl -sS -o "$corpo" -w '%{http_code}' --max-time 30 -X "$m" "$BASE$c" 2>/dev/null || true
  fi
}

verificar() { # descrição código-esperado metodo caminho [dados]
  local desc="$1" esperado="$2"; shift 2
  local cod; cod="$(pedido "$@")"
  if [ "$cod" = "$esperado" ]; then echo "OK    $desc ($cod)"
  else echo "::error::FALHA $desc: esperado $esperado, recebido $cod"; head -c 300 "$corpo"; echo; falhas=$((falhas+1)); fi
}

# 1. Saúde, com tentativas (arranque a frio da réplica e do Neon).
for i in $(seq 1 12); do
  cod="$(pedido GET /saude)"
  [ "$cod" = "200" ] && break
  echo "  /saude ainda não responde ($cod), tentativa $i/12"; sleep 10
done
if [ "$cod" != "200" ]; then
  echo "::error::/saude não respondeu 200 ($cod)."; head -c 300 "$corpo"; echo; exit 1
fi
versao_api="$(jq -r .versao "$corpo")"; base_api="$(jq -r .base "$corpo")"
echo "OK    /saude: versao=$versao_api base=$base_api"
[ "$base_api" = "ok" ] || { echo "::error::A API não consegue usar a base."; exit 1; }
if [ -n "$VERSAO" ] && [ "$versao_api" != "$VERSAO" ]; then
  echo "::error::A API a responder é a versão $versao_api, esperada $VERSAO."; exit 1
fi

# 2. Endpoints usados pelo site.
verificar "Bíblia: versões"                    200 GET  /biblia/versoes
[ "$(jq 'length' "$corpo" 2>/dev/null || echo 0)" -gt 0 ] || { echo "::error::/biblia/versoes veio vazio"; falhas=$((falhas+1)); }
verificar "Biblioteca: árvore pública"         200 GET  /biblioteca
verificar "Entrar com: fornecedores"           200 GET  /auth/externo/fornecedores
verificar "Sessões: refresh inválido recusado" 401 POST /auth/refresh '{"refreshToken":"verificacao-deploy-invalido"}'
verificar "Área autenticada sem token"         401 GET  /auth/sessoes

rm -f "$corpo"
if [ "$falhas" -gt 0 ]; then echo "::error::$falhas verificação(ões) da API falharam."; exit 1; fi
echo "API saudável e compatível com o site."
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "### API: saudável (versão $versao_api)" >> "$GITHUB_STEP_SUMMARY" || true
