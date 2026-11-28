param(
  [Parameter(Mandatory = $true)][string]$Scratch,
  [string]$PgBin = 'C:\Program Files\PostgreSQL\17\bin',
  [ValidateRange(1024, 65535)][int]$Port = 55444
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$parent = (Resolve-Path -LiteralPath $Scratch).Path
if ($parent -eq $repo -or $parent.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Escolha um diretório de testes fora do ERP.'
}
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
  throw "Porta $Port já está em uso."
}

$work = Join-Path $parent ('neia-0143-0144-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
$data = Join-Path $work 'data'
$log = Join-Path $work 'ensaio.log'
$pgCtl = Join-Path $PgBin 'pg_ctl.exe'
$psql = Join-Path $PgBin 'psql.exe'
$postgres = Join-Path $PgBin 'postgres.exe'
$initdb = Join-Path $PgBin 'initdb.exe'
$pgIsReady = Join-Path $PgBin 'pg_isready.exe'

if (-not (Test-Path -LiteralPath $psql) -or -not (Test-Path -LiteralPath $initdb)) {
  throw 'PostgreSQL 17 não encontrado no caminho informado.'
}
$versao = & $postgres --version
if ($LASTEXITCODE -ne 0 -or $versao -notmatch 'PostgreSQL\) 17\.') {
  throw 'PostgreSQL 17.x é obrigatório.'
}

$env:PGPASSWORD = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$pwfile = Join-Path $work 'init-password'
[IO.File]::WriteAllText($pwfile, $env:PGPASSWORD)

function Write-Log([string]$Texto) {
  Add-Content -LiteralPath $log -Value $Texto -Encoding UTF8
}

function Run-Sql([string]$File, [string]$Db, [string]$Marker = '') {
  $preferencia = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $saida = & $psql -X -w -h 127.0.0.1 -p "$Port" -U neia_homologador `
      -v ON_ERROR_STOP=1 -d $Db -f $File 2>&1 | Out-String
  } finally {
    $ErrorActionPreference = $preferencia
  }
  Write-Log ("COMANDO: {0} [{1}]" -f (Split-Path -Leaf $File), $Db)
  Write-Log $saida
  if ($LASTEXITCODE -ne 0) {
    Write-Host $saida
    throw "Falhou: $File (banco $Db)"
  }
  if ($Marker -and $saida -notmatch [regex]::Escape($Marker)) {
    Write-Host $saida
    throw "Marcador ausente '$Marker' em $File"
  }
  Write-Host "OK $(Split-Path -Leaf $File) [$Db]"
}

$servidor = $null
try {
  & $initdb -D $data -U neia_homologador --encoding=UTF8 --locale=C `
    --auth=scram-sha-256 --no-sync "--pwfile=$pwfile" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'initdb falhou.' }
  Remove-Item -LiteralPath $pwfile

  $servidor = Start-Process -FilePath $postgres `
    -ArgumentList @('-D', ('"' + $data + '"'), '-h', '127.0.0.1', '-p', "$Port") `
    -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $work 'server.out') `
    -RedirectStandardError (Join-Path $work 'server.err')

  $pronto = $false
  for ($i = 0; $i -lt 100; $i++) {
    $servidor.Refresh()
    if ($servidor.HasExited) { throw "Servidor encerrou. Consulte $work\server.err." }
    & $pgIsReady -h 127.0.0.1 -p $Port -q
    if ($LASTEXITCODE -eq 0) { $pronto = $true; break }
    Start-Sleep -Milliseconds 200
  }
  if (-not $pronto) { throw "Servidor não ficou pronto. Consulte $work\server.err." }

  $dir = & $psql -X -w -h 127.0.0.1 -p "$Port" -U neia_homologador `
    -d postgres -At -c 'SHOW data_directory'
  if ($LASTEXITCODE -ne 0 -or $dir.Replace('/', '\') -ne $data) {
    throw 'A porta não pertence ao cluster descartável.'
  }

  foreach ($banco in @('ensaio0143', 'ensaio0144')) {
    & $psql -X -w -h 127.0.0.1 -p "$Port" -U neia_homologador `
      -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $banco"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao criar banco $banco" }
  }

  $stub = Join-Path $PSScriptRoot 'stub-0143-0144.sql'
  Run-Sql $stub 'ensaio0143'
  Run-Sql $stub 'ensaio0144'
  Run-Sql (Join-Path $repo 'drizzle\migrations\0143_pdv_retirada_sem_telefone.sql') 'ensaio0143'
  Run-Sql (Join-Path $PSScriptRoot 'ensaio-0143.verificar.sql') 'ensaio0143' '0143_OK'

  Run-Sql (Join-Path $PSScriptRoot 'criar-pedido-stub-0144.sql') 'ensaio0144'
  Run-Sql (Join-Path $repo 'drizzle\migrations\0142_forma_efetiva_pagamentos.sql') 'ensaio0144'
  Run-Sql (Join-Path $repo 'drizzle\migrations\0144_pdv_atomico_contrato_0142.sql') 'ensaio0144'
  Run-Sql (Join-Path $PSScriptRoot 'ensaio-0144.test.sql') 'ensaio0144' '0144_OK'
  Run-Sql (Join-Path $PSScriptRoot 'reverter-0144.sql') 'ensaio0144'
  Run-Sql (Join-Path $PSScriptRoot 'ensaio-0144.verificar.sql') 'ensaio0144' '0144_REVERSAO_OK'

  Write-Host "ENSAIO_FINAL_0143_0144_OK ($work)"
} finally {
  if ($servidor -and -not $servidor.HasExited) {
    & $pgCtl -D $data -m immediate stop | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-Process -Id $servidor.Id -Force -ErrorAction SilentlyContinue }
  }
  if (Test-Path -LiteralPath $pwfile) { Remove-Item -LiteralPath $pwfile -Force }
}
