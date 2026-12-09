param(
  [Parameter(Mandatory = $true)][string]$Scratch,
  [string]$PgBin = 'C:\Program Files\PostgreSQL\17\bin',
  [ValidateRange(1024, 65535)][int]$Port = 55437
)

# E02.12.4.1 — ensaio local descartável da persistência de receitas, custo de
# insumos, lote fabricado e CMV.
#
# Reaproveita exatamente as garantias do harness oficial:
#   * cluster novo fora do repositório;
#   * senha aleatória, loopback e ON_ERROR_STOP;
#   * `data_directory` conferido antes da primeira escrita;
#   * servidor encerrado ao final.
#
# Diferença: aplica 0124-0160 (o manifesto de instalação limpa para na 0123) e
# roda apenas o ensaio da E02.12.4.1. Nada é aplicado remotamente.

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$parent = (Resolve-Path -LiteralPath $Scratch).Path
$work = Join-Path $parent ('neia-pg17-e02124-' + [Guid]::NewGuid().ToString('N'))
if ($parent -eq $repo -or $parent.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Escolha um diretório de testes fora do ERP.'
}
if (Test-Path -LiteralPath $work) { throw 'Diretório de teste já existe.' }
New-Item -ItemType Directory -Path $work | Out-Null
$data = Join-Path $work 'data'
$log = Join-Path $work 'sql.log'
$postgres = Join-Path $PgBin 'postgres.exe'
$pgctl = Join-Path $PgBin 'pg_ctl.exe'
$psql = Join-Path $PgBin 'psql.exe'
$senhaAnterior = $env:PGPASSWORD
$env:PGPASSWORD = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$pwfile = Join-Path $work 'init-password'
[IO.File]::WriteAllText($pwfile, $env:PGPASSWORD)
$server = $null

function Run-Sql([string]$File, [bool]$Transactional = $true) {
  $opts = @()
  if ($Transactional) { $opts += '--single-transaction' }
  $preferenciaAnterior = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & $psql -X -w -h 127.0.0.1 -p $Port -U neia_homologador -d postgres -v ON_ERROR_STOP=1 @opts -f $File 2>&1 |
      Out-File -LiteralPath $log -Append -Encoding UTF8
  } finally {
    $ErrorActionPreference = $preferenciaAnterior
  }
  if ($LASTEXITCODE -ne 0) {
    Get-Content -LiteralPath $log -Tail 25
    throw "Falhou: $File"
  }
  Write-Host "OK $(Split-Path -Leaf $File)"
}

try {
  $version = & $postgres --version
  if ($LASTEXITCODE -ne 0 -or $version -notmatch 'PostgreSQL\) 17\.') { throw 'PostgreSQL 17 é obrigatório.' }
  & (Join-Path $PgBin 'initdb.exe') -D $data -U neia_homologador --encoding=UTF8 --locale=C --auth=scram-sha-256 --no-sync "--pwfile=$pwfile" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'initdb falhou.' }
  Remove-Item -LiteralPath $pwfile
  $server = Start-Process -FilePath $postgres -ArgumentList @('-D', ('"' + $data + '"'), '-h', '127.0.0.1', '-p', "$Port") -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $work 'server.out') -RedirectStandardError (Join-Path $work 'server.err')
  for ($i = 0; $i -lt 50; $i++) {
    $server.Refresh()
    if ($server.HasExited) { throw "Servidor de teste encerrou. Consulte $work\server.err." }
    & (Join-Path $PgBin 'pg_isready.exe') -h 127.0.0.1 -p $Port -q
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Milliseconds 200
  }
  $target = & $psql -X -w -h 127.0.0.1 -p $Port -U neia_homologador -d postgres -At -c 'SHOW data_directory'
  if ($LASTEXITCODE -ne 0 -or $target.Replace('/', '\') -ne $data) {
    throw 'A porta não pertence ao cluster descartável.'
  }
  Run-Sql (Join-Path $PSScriptRoot 'plataforma-sintetica.sql')

  $base = @(Get-Content (Join-Path $PSScriptRoot 'instalacao-limpa.txt') |
    Where-Object { $_ -notmatch '^\s*(#|$)' })
  if ($base.Count -eq 0) { throw 'O manifesto de instalação está vazio.' }
  foreach ($name in $base) {
    if ($name -notmatch '^[0-9]{4}_[a-z0-9_]+\.sql$') { throw "Nome inválido no manifesto: $name" }
    Run-Sql (Join-Path $repo "drizzle\migrations\$name") ($name -notmatch '^(0003|0079)_')
  }

  Run-Sql (Join-Path $PSScriptRoot 'plataforma-e02-12-4.sql')

  # Cadeia mínima posterior à 0123 exigida pela E02.12.4.1.
  # 0124-0128/0130-0155 dependem de objetos que só existem no Supabase
  # (producao_remessas etc.) e não são necessários aqui: as migrations desta
  # etapa dependem de 0129 (vínculos), 0146/0147/0148 (catálogo/fabricação),
  # 0152/0154 (registros de teste usados pela DRE) e das próprias 0156-0160.
  $necessarias = @(
    '0129_vinculos_operacionais_salgados.sql',
    '0146_e02_5_catalogo_comercial.sql',
    '0147_e02_8_escrita_catalogo_comercial.sql',
    '0148_e02_8_fabricacao_multipla.sql',
    '0152_e02_10_4_registros_teste.sql',
    '0154_e02_10_5_pedidos_teste_ids.sql',
    '0156_e02_12_4_receitas_fichas.sql',
    '0157_e02_12_4_custo_insumos_consumo.sql',
    '0158_e02_12_4_fabricacao_custo.sql',
    '0159_e02_12_4_cmv_eventos.sql',
    '0160_e02_12_4_rls_auditoria.sql'
  )
  foreach ($name in $necessarias) {
    $caminho = Join-Path $repo "drizzle\migrations\$name"
    if (-not (Test-Path -LiteralPath $caminho)) { throw "Migration ausente: $name" }
    Run-Sql $caminho
  }

  Run-Sql (Join-Path $PSScriptRoot 'e02-12-4-persistencia.test.sql')
  Write-Host "E02.12.4.1 ensaiada em PostgreSQL 17 local. Evidência: $log"
} finally {
  $env:PGPASSWORD = $senhaAnterior
  if ($server) {
    $server.Refresh()
    if (-not $server.HasExited) {
      & $pgctl -D $data stop -m fast -w -t 15 | Out-Null
      if ($LASTEXITCODE -ne 0) { Write-Host "ATENÇÃO: cluster pode continuar ativo em $data." }
    }
  }
}
