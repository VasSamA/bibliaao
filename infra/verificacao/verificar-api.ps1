<#
.SYNOPSIS
  Verifica a API pública do Biblia.ao para a Bíblia inteira, como o browser faz.

.DESCRIPTION
  Para cada livro da versão:
    - pede cada capítulo (GET /biblia/<versao>/<livro>/<capitulo>);
    - pede as referências cruzadas do 1.º versículo de cada capítulo;
    - envia o cabeçalho Origin do site e confirma que a API responde com CORS.
  No fim mostra um resumo e grava os erros em verificar-api-erros.csv.

.EXAMPLE
  ./infra/verificacao/verificar-api.ps1
  ./infra/verificacao/verificar-api.ps1 -Origem 'https://www.biblia.ao' -TodosVersiculos
#>
param(
  [string]$Api = 'https://biblia-production-api.bluerock-46375666.westeurope.azurecontainerapps.io/api/v1',
  [string]$Versao = 'JFA',
  [string]$Origem = 'https://biblia.ao',
  # Testa as referências de TODOS os versículos (cerca de 31 mil pedidos, demora mais de 1 hora).
  [switch]$TodosVersiculos
)

$ErrorActionPreference = 'Stop'
$erros = [System.Collections.Generic.List[object]]::new()
$ok = 0
$cab = @{ Origin = $Origem }

function Testar([string]$Caminho, [string]$Tipo) {
  try {
    $r = Invoke-WebRequest -Uri "$Api$Caminho" -Headers $cab -TimeoutSec 60 -UseBasicParsing
    $cors = [string](@($r.Headers['Access-Control-Allow-Origin']) | Select-Object -First 1)
    if (-not $cors -or ($cors -ne $Origem -and $cors -ne '*')) {
      $script:erros.Add([pscustomobject]@{ Tipo = $Tipo; Caminho = $Caminho; Erro = "CORS em falta para $Origem" })
      return $null
    }
    $script:ok++
    return ($r.Content | ConvertFrom-Json)
  } catch {
    $codigo = $_.Exception.Response.StatusCode.value__
    $script:erros.Add([pscustomobject]@{ Tipo = $Tipo; Caminho = $Caminho; Erro = "HTTP $codigo $($_.Exception.Message)" })
    return $null
  }
}

Write-Host "A acordar a API (o primeiro pedido pode demorar)..."
$livros = Testar "/biblia/$Versao/livros" 'livros'
if (-not $livros) { $erros | Format-Table -AutoSize | Out-String -Width 200 | Write-Host; throw 'Não foi possível obter a lista de livros.' }
Write-Host "$($livros.Count) livros. A verificar capítulos e referências..."

$inicio = Get-Date
$i = 0
foreach ($l in $livros) {
  $i++
  Write-Progress -Activity "Verificação da API ($Versao)" -Status "$($l.name) ($i/$($livros.Count))" -PercentComplete ($i / $livros.Count * 100)
  for ($c = 1; $c -le $l.chaptersCount; $c++) {
    $cap = Testar "/biblia/$Versao/$($l.slug)/$c" 'capitulo'
    if (-not $cap) { continue }
    $versos = @($cap.chapter.verses)
    if ($versos.Count -eq 0) {
      $erros.Add([pscustomobject]@{ Tipo = 'capitulo'; Caminho = "/biblia/$Versao/$($l.slug)/$c"; Erro = 'Capítulo sem versículos' })
      continue
    }
    $alvos = if ($TodosVersiculos) { $versos } else { @($versos[0]) }
    foreach ($v in $alvos) {
      [void](Testar "/biblia/$Versao/$($l.slug)/$c/$($v.number)/referencias" 'referencias')
    }
  }
}
Write-Progress -Activity "Verificação da API ($Versao)" -Completed

$dur = (Get-Date) - $inicio
Write-Host ''
Write-Host ("Pedidos com sucesso: {0}   Erros: {1}   Duração: {2:mm\:ss}" -f $ok, $erros.Count, $dur)
if ($erros.Count -gt 0) {
  $ficheiro = Join-Path $PSScriptRoot 'verificar-api-erros.csv'
  $erros | Export-Csv -Path $ficheiro -NoTypeInformation -Encoding UTF8
  Write-Host "Erros gravados em $ficheiro. Primeiros 20:"
  Write-Host ($erros | Select-Object -First 20 | Format-Table -AutoSize | Out-String -Width 220)
} else {
  Write-Host 'Tudo certo: todos os capítulos e referências responderam, com CORS correcto.'
}
