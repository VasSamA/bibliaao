#!/usr/bin/env bash
# Espera que a revisão mais recente da Container App fique a correr com 100% do
# tráfego. Falha se a revisão falhar ou se o tempo limite passar.
#
# Uso: APP=... RG=... bash infra/deploy/esperar-revisao.sh
# Escreve em $GITHUB_OUTPUT: revisao=<nome>, fqdn=<host da API>
set -euo pipefail
: "${APP:?APP não definido}" "${RG:?RG não definido}"
LIMITE_S="${LIMITE_S:-420}"

rev="$(az containerapp show -n "$APP" -g "$RG" --query properties.latestRevisionName -o tsv)"
fqdn="$(az containerapp show -n "$APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
echo "Revisão nova: $rev"
[ -n "${GITHUB_OUTPUT:-}" ] && { echo "revisao=$rev"; echo "fqdn=$fqdn"; } >> "$GITHUB_OUTPUT"

inicio=$(date +%s)
while :; do
  estado="$(az containerapp revision show -n "$APP" -g "$RG" --revision "$rev" \
    --query "[properties.provisioningState, properties.runningState, properties.trafficWeight]" -o tsv | tr '\n\t' '  ')"
  read -r prov corre trafego <<< "$estado" || true
  echo "$(date -u +%H:%M:%S)  provisionamento=$prov  estado=$corre  tráfego=$trafego"
  case "$prov/$corre" in
    Provisioned/Running|Provisioned/RunningAtMaxScale)
      if [ "$trafego" = "100" ]; then echo "Revisão $rev a correr com 100% do tráfego."; exit 0; fi ;;
    Failed/*|*/Failed|*/Stopped)
      echo "::error::A revisão $rev falhou ($prov/$corre)."; exit 1 ;;
  esac
  if [ $(( $(date +%s) - inicio )) -ge "$LIMITE_S" ]; then
    echo "::error::A revisão $rev não ficou pronta em ${LIMITE_S}s ($prov/$corre, tráfego $trafego)."; exit 1
  fi
  sleep 10
done
