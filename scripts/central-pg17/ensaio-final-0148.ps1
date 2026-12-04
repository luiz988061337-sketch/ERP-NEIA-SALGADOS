param(
  [Parameter(Mandatory = $true)][string]$Scratch,
  [string]$PgBin = 'C:\Program Files\PostgreSQL\17\bin',
  [ValidateRange(1024, 65535)][int]$Port = 55446,
  [switch]$IncluirE0292,
  [switch]$SomenteE0292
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

$work = Join-Path $parent ('neia-0148-' + [Guid]::NewGuid().ToString('N'))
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

  if (-not $SomenteE0292) {
  & $psql -X -w -h 127.0.0.1 -p "$Port" -U neia_homologador `
    -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE ensaio0148'
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar banco ensaio0148' }

  Run-Sql (Join-Path $PSScriptRoot 'stub-0146-0148.sql') 'ensaio0148'
  Run-Sql (Join-Path $repo 'drizzle\migrations\0146_e02_5_catalogo_comercial.sql') 'ensaio0148'
  Run-Sql (Join-Path $repo 'drizzle\migrations\0147_e02_8_escrita_catalogo_comercial.sql') 'ensaio0148'
  Run-Sql (Join-Path $repo 'drizzle\migrations\0148_e02_8_fabricacao_multipla.sql') 'ensaio0148'
  Run-Sql (Join-Path $PSScriptRoot 'ensaio-0148.test.sql') 'ensaio0148' '0148_OK'
  }

  if ($IncluirE0292 -or $SomenteE0292) {
    & $psql -X -w -h 127.0.0.1 -p "$Port" -U neia_homologador -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE ensaio0292'
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar banco ensaio0292' }
    Run-Sql (Join-Path $PSScriptRoot 'stub-e02-9-2.sql') 'ensaio0292'
    foreach ($migration in @(
      '0089_reservar_pedido_atomico.sql','0090_liberar_pedido_atomico.sql','0092_reserva_proveniencia.sql',
      '0143_pdv_retirada_sem_telefone.sql','0146_e02_5_catalogo_comercial.sql',
      '0147_e02_8_escrita_catalogo_comercial.sql','0149_e02_9_2_reserva_kits.sql',
      '0150_e02_9_2_baixa_embalagens.sql'
    )) {
      Run-Sql (Join-Path $repo "drizzle\migrations\$migration") 'ensaio0292'
    }
    Run-Sql (Join-Path $PSScriptRoot 'ensaio-e02-9-2.test.sql') 'ensaio0292' 'E02_9_2_OK'
  }

  Write-Host "ENSAIO_FINAL_0148_OK ($work)"
} finally {
  if ($servidor -and -not $servidor.HasExited) {
    & $pgCtl -D $data -m immediate stop | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-Process -Id $servidor.Id -Force -ErrorAction SilentlyContinue }
  }
  if (Test-Path -LiteralPath $pwfile) { Remove-Item -LiteralPath $pwfile -Force }
}
