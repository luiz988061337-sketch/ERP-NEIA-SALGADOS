#requires -Version 7.0
[CmdletBinding()]
param([switch]$VerificarPacote,[switch]$ManterCopia)

$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'restaurar-backup-local.ps1')
$repo=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$origem='C:\Users\User\ERP-NEIA-BACKUPS\LFL-NATIVO-20261204-071018-921f915f'
$storage=Join-Path $repo '.vercel/e02-10-lab/storage-1204-7e24e6981f5641c5b930d9c1923d1f02'
$ref='lflzlcqinarrcgncafol'
$nativeHash='DE97837AF9BB99ED8B951A732DE303150224E48438BEBAE3E95A755B867B28E4'
$storageHash='95D98B3177BEB7F47CF39CB0AEF400FA40A57785910E118A80910A620F1B326E'
$integratedHash='227E5D94A0974FB8F20FE93D741251B413507372E21DFB079F0D1FF2F220F715'

function Read-VerifiedArtifact([string]$File,[string]$Sha256,[long]$Size=-1){
  $item=Get-Item -LiteralPath $File
  if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
     ($Size -ge 0 -and $item.Length -ne $Size) -or
     (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash -ne $Sha256){
    throw ('Artefato divergente: '+$item.Name)
  }
  $item.FullName
}

$native=Read-VerifiedArtifact (Join-Path $origem 'SHA256-initial.json') $nativeHash
$initial=@(Get-Content -LiteralPath $native -Raw | ConvertFrom-Json)
$expected=@('RESULT.json','database-contents.txt','database-full.dump','inventory-private.json','roles-no-passwords.sql')
if((@($initial.file | Sort-Object) -join '|') -cne ((@($expected | Sort-Object)) -join '|')){throw 'Manifesto nativo divergente'}
foreach($entry in $initial){Read-VerifiedArtifact (Join-Path $origem $entry.file) $entry.sha256 $entry.size|Out-Null}
$result=Get-Content -LiteralPath (Join-Path $origem 'RESULT.json') -Raw|ConvertFrom-Json
if($result.project -cne $ref -or $result.stage -cne 'EXPORTS_READY'){throw 'Projeto ou estágio do pacote divergente'}
$integrado=Read-VerifiedArtifact (Join-Path $storage 'sha256-pacote-integrado.json') $integratedHash
$pair=Get-Content -LiteralPath $integrado -Raw | ConvertFrom-Json
if($pair.project -cne $ref -or $pair.native_backup.sha256 -ne $nativeHash -or $pair.storage.sha256 -ne $storageHash){throw 'Manifestos sem vínculo'}
$media=Get-Content -LiteralPath (Read-VerifiedArtifact (Join-Path $storage 'storage-manifest-private.json') $storageHash) -Raw|ConvertFrom-Json
if($media.project -cne $ref -or $media.databasePackage -cne (Split-Path $origem -Leaf) -or @($media.objects).Count -ne 3){throw 'Inventário de Storage divergente'}
foreach($obj in $media.objects){
  if($obj.file -cnotmatch '^[a-f0-9]{64}\.bin$' -or $obj.status -cne 'EXPORTED'){throw 'Entrada do Storage inválida'}
  Read-VerifiedArtifact (Join-Path (Join-Path $storage 'storage-files') $obj.file) $obj.sha256 $obj.size|Out-Null
}

if($VerificarPacote){[pscustomobject]@{Status='PACOTE_E_STORAGE_VERIFICADOS';Projeto=$ref;ArquivosNativos=$initial.Count;ObjetosStorage=$media.objects.Count};return}

$docker=(Get-Command docker.exe -CommandType Application -ErrorAction Stop).Source
$context='desktop-linux'
$image='public.ecr.aws/supabase/postgres:17.11.0.006'
$endpoint=(& $docker context inspect $context --format '{{.Endpoints.docker.Host}}')
if($LASTEXITCODE -ne 0 -or $endpoint -cne 'npipe:////./pipe/dockerDesktopLinuxEngine'){throw 'Contexto Docker difere do motor local autorizado'}

$logs=New-NeiaPrivateDirectory ([IO.Path]::GetTempPath()) 'neia-e02103-'
$name='neia-e02103-'+[Guid]::NewGuid().ToString('N')
$utf8=[Text.UTF8Encoding]::new($false)

function Invoke-RestoreDocker([string[]]$Arguments,[string]$InputFile,[string]$OutputFile,[string]$Step='docker'){
  $info=[Diagnostics.ProcessStartInfo]::new()
  $info.FileName=$docker
  $info.UseShellExecute=$false;$info.CreateNoWindow=$true
  $info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true
  $info.RedirectStandardInput=[bool]$InputFile
  $info.StandardOutputEncoding=$utf8;$info.StandardErrorEncoding=$utf8
  foreach($arg in (@('--context',$context)+$Arguments)){$info.ArgumentList.Add($arg)}
  $process=[Diagnostics.Process]::Start($info)
  $source=$null;$output=$null
  try{
    $err=$process.StandardError.ReadToEndAsync()
    if($OutputFile){
      $output=[IO.File]::Open($OutputFile,[IO.FileMode]::CreateNew)
      $out=$process.StandardOutput.BaseStream.CopyToAsync($output)
    }else{$out=$process.StandardOutput.ReadToEndAsync()}
    if($InputFile){
      $source=[IO.File]::OpenRead($InputFile)
      $send=$source.CopyToAsync($process.StandardInput.BaseStream)
      if(-not $send.Wait(60000)){throw "Tempo limite de cópia em $Step"}
      $send.GetAwaiter().GetResult()
      $process.StandardInput.BaseStream.Close()
    }
    if(-not $process.WaitForExit(180000)){throw "Tempo limite em $Step"}
    $value=$out.GetAwaiter().GetResult()
    $detail=$err.GetAwaiter().GetResult()
    if($detail){[IO.File]::AppendAllText((Join-Path $logs 'docker-private.log'),"[$Step]"+[Environment]::NewLine+$detail,$utf8)}
    if($process.ExitCode -ne 0){throw "Falha em $Step. Consulte o registro privado em $logs."}
    return $value
  }finally{
    if(-not $process.HasExited){$process.Kill();$process.WaitForExit()}
    if($source){$source.Dispose()}
    if($output){$output.Dispose()}
    $process.Dispose()
  }
}

function Get-SchemaSections([string]$File){
  $body=[IO.File]::ReadAllText($File,$utf8).Replace([string][char]13,'')
  $sections=[Collections.Generic.Dictionary[string,string]]::new([StringComparer]::Ordinal)
  $policyOrder=[Text.RegularExpressions.MatchEvaluator]{param($m)
    $m.Groups[1].Value+(($m.Groups[2].Value -split ', '|Sort-Object -CaseSensitive) -join ', ')+$m.Groups[3].Value}
  foreach($section in [regex]::Split($body,'(?m)(?=^-- Name: )')){
    if($section -notmatch '(?m)^-- Name: (.+; Type: .+; Schema: .+; Owner: .+)$'){continue}
    $key=$Matches[1]
    $statement=[regex]::Replace($section,'(?m)^\\(?:un)?restrict .*(?:\n|$)|^--\s*$|^-- PostgreSQL database dump complete\s*$','').Trim()
    if($key -like '*; Type: POLICY;*'){
      $statement=[regex]::Replace($statement,'(?m)^(CREATE POLICY .* TO )([^ ]+(?:, [^ ]+)*)( (?:USING|WITH CHECK) .*)$',$policyOrder)
    }elseif($key -like '*; Type: DEFAULT ACL;*'){
      $lines=$statement -split "`n"
      $statement=(@($lines|Where-Object {$_ -notmatch '^ALTER DEFAULT PRIVILEGES '})+
        @($lines|Where-Object {$_ -match '^ALTER DEFAULT PRIVILEGES '}|Sort-Object -CaseSensitive)) -join "`n"
    }
    if($sections.ContainsKey($key)){throw 'Seção de schema duplicada'}
    $sections.Add($key,[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($utf8.GetBytes($statement))))
  }
  $sections
}

$cid=$null;$aprovado=$false
try{
  $engine=(Invoke-RestoreDocker @('info','--format','{{.OSType}}') -Step 'motor').Trim()
  if($engine -cne 'linux'){throw 'Motor precisa ser Linux'}
  $imageInfo=@((Invoke-RestoreDocker @('image','inspect',$image) -Step 'imagem') | ConvertFrom-Json)[0]
  if($imageInfo.Os -cne 'linux' -or $imageInfo.Id -cnotmatch '^sha256:[a-f0-9]{64}$'){throw 'Imagem local incompatível'}
  $volumes=@($imageInfo.Config.Volumes.PSObject.Properties.Name | Where-Object {$_})
  if(@($volumes | Where-Object {$_ -cne '/var/lib/postgresql/data'}).Count){throw 'Volume inesperado na imagem'}
  $arguments=@('run','--detach','--rm','--pull','never','--name',$name,'--label','neia.ensaio=e02-10-3',
    '--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
    '--no-healthcheck','--tmpfs','/tmp:rw,noexec,nosuid,nodev,mode=1777,size=1g')
  if($volumes.Count){$arguments+=@('--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,nodev,mode=0700')}
  $arguments+=@('--user','postgres','--entrypoint','/bin/sh',$imageInfo.Id,'-c',
    'set -eu; test "$(id -un)" = postgres; umask 077; mkdir /tmp/neia-e02103; exec sleep infinity')
  $cid=(Invoke-RestoreDocker $arguments -Step 'contêiner exclusivo').Trim()
  if($cid -cnotmatch '^[a-f0-9]{64}$'){$cid=$null;throw 'ID retornado pelo Docker é inválido'}
  $state=@((Invoke-RestoreDocker @('container','inspect',$cid) -Step 'isolamento') | ConvertFrom-Json)[0]
  if($state.Id -cne $cid -or $state.Name -cne "/$name" -or $state.Image -cne $imageInfo.Id -or
     $state.Config.Labels.'neia.ensaio' -cne 'e02-10-3' -or -not $state.State.Running -or
     $state.HostConfig.NetworkMode -cne 'none' -or $state.HostConfig.PublishAllPorts -or
     @($state.HostConfig.PortBindings.PSObject.Properties | Where-Object Value).Count -or
     @($state.Mounts | Where-Object { $_.Type -ne 'tmpfs' }).Count -or -not $state.HostConfig.ReadonlyRootfs){
    throw 'Isolamento do contêiner não confirmado'
  }

  $worker=Join-Path $PSScriptRoot 'restaurar-e02-10-3.sh'
  $workerLf=Join-Path $logs 'worker.sh'
  [IO.File]::WriteAllText($workerLf,[IO.File]::ReadAllText($worker,$utf8).Replace([string][char]13,''),$utf8)
  foreach($part in @(
    @{Name='database-full.dump';Path=(Join-Path $origem 'database-full.dump')},
    @{Name='roles-no-passwords.sql';Path=(Join-Path $origem 'roles-no-passwords.sql')},
    @{Name='worker.sh';Path=$workerLf}
  )){
    Invoke-RestoreDocker @('exec','-i',$cid,'/bin/sh','-c','umask 077; cat > "/tmp/neia-e02103/$1"','sh',$part.Name) -InputFile $part.Path -Step ('cópia '+$part.Name)|Out-Null
    $digest=(Invoke-RestoreDocker @('exec',$cid,'/usr/bin/sha256sum',"/tmp/neia-e02103/$($part.Name)") -Step ('hash '+$part.Name)).Split()[0]
    $esperado=if($part.Name -eq 'worker.sh'){(Get-FileHash -LiteralPath $workerLf).Hash}
      else{($initial | Where-Object file -ceq $part.Name).sha256}
    if($digest -ne $esperado){throw ('Cópia divergente dentro do contêiner: '+$part.Name)}
  }

  $replay=(Invoke-RestoreDocker @('exec',$cid,'/bin/sh','/tmp/neia-e02103/worker.sh') -Step 'replay integral').Trim()
  if($replay -cne 'REPLAY_COMPLETO_AGUARDANDO_COMPARACAO'){throw 'Replay sem marcador de execução'}
  foreach($file in @('source.schema','source.data','restored.schema','restored.data','restored.roles','catalog.json')){
    Invoke-RestoreDocker @('exec',$cid,'/bin/cat',"/tmp/neia-e02103/$file") -OutputFile (Join-Path $logs $file) -Step ('evidência '+$file)|Out-Null
  }

  $sourceRows=@(Read-NeiaCopyFingerprints (Join-Path $logs 'source.data') | Sort-Object schema,table)
  $restoredRows=@(Read-NeiaCopyFingerprints (Join-Path $logs 'restored.data') | Sort-Object schema,table)
  if($sourceRows.Count -ne 147 -or $restoredRows.Count -ne 147){throw 'Contagem de tabelas fora do contrato'}
  $tableProof=foreach($i in 0..($sourceRows.Count-1)){
    $before=$sourceRows[$i];$after=$restoredRows[$i]
    if($before.schema -cne $after.schema -or $before.table -cne $after.table -or
       $before.columns -cne $after.columns -or $before.count -ne $after.count -or $before.sha256 -cne $after.sha256){
      throw ('Dados divergentes em '+$before.schema+'.'+$before.table)
    }
    $before
  }
  $tableNames=@($tableProof | ForEach-Object {$_.schema+'.'+$_.table})
  foreach($table in @('cron.job','cron.job_run_details','vault.secrets')){
    if($table -cnotin $tableNames){throw ('Tabela gerenciada sem prova: '+$table)}
  }
  $sequencePattern='^SELECT pg_catalog\.setval\('
  $seqSource=@(Get-Content -LiteralPath (Join-Path $logs 'source.data') | Where-Object {$_ -match $sequencePattern}|Sort-Object -CaseSensitive)
  $seqTarget=@(Get-Content -LiteralPath (Join-Path $logs 'restored.data') | Where-Object {$_ -match $sequencePattern}|Sort-Object -CaseSensitive)
  if(-not $seqSource.Count -or ($seqSource -join '|') -cne ($seqTarget -join '|')){throw 'Sequências divergentes'}
  $beforeDDL=Get-SchemaSections (Join-Path $logs 'source.schema')
  $afterDDL=Get-SchemaSections (Join-Path $logs 'restored.schema')
  $ddlDiff=@(foreach($key in $beforeDDL.Keys){if(-not $afterDDL.ContainsKey($key) -or $beforeDDL[$key] -cne $afterDDL[$key]){$key}})
  $ddlExtra=@(foreach($key in $afterDDL.Keys){if(-not $beforeDDL.ContainsKey($key)){$key}})
  if($beforeDDL.Count -lt 157 -or $ddlDiff.Count -or $ddlExtra.Count){
    [IO.File]::WriteAllLines((Join-Path $logs 'schema-divergencias.txt'),[string[]]@($ddlDiff+$ddlExtra),$utf8)
    throw 'Schema, funções, triggers, ACL ou RLS divergem. Consulte os arquivos privados.'
  }
  $rolePattern='^(CREATE ROLE |ALTER ROLE |GRANT )'
  $roleSource=@(Get-Content -LiteralPath (Join-Path $origem 'roles-no-passwords.sql') | Where-Object {$_ -match $rolePattern}|Sort-Object -CaseSensitive)
  $roleTarget=@(Get-Content -LiteralPath (Join-Path $logs 'restored.roles') | Where-Object {$_ -match $rolePattern}|Sort-Object -CaseSensitive)
  if($roleSource.Count -ne 70 -or ($roleSource -join [char]10) -cne ($roleTarget -join [char]10)){throw 'Papéis, opções ou grantors divergentes'}

  $catalog=Get-Content -LiteralPath (Join-Path $logs 'catalog.json') -Raw|ConvertFrom-Json
  if($catalog.cron_launch_active_jobs -cne 'off' -or $catalog.bootstrap_grantor -cne 'supabase_admin' -or
     -not $catalog.extensions.pg_cron -or -not $catalog.extensions.supabase_vault -or
     $catalog.ledger -ne 18 -or $catalog.ledger_last -cne '20261128071003' -or $catalog.policies -lt 157 -or
     $catalog.fk -ne 190 -or $catalog.invalid_indexes -ne 0 -or
     ($catalog.source_unvalidated -join ',') -cne 'messages_payload_exclusive' -or
     $catalog.pdv_0145_md5 -cne '811ecf6606108cbea0c7c42e5da36fff'){throw 'Inventário pós-restauração divergente'}
  $tableProof|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $logs 'tabelas-verificadas.json') -Encoding UTF8
  $report=[ordered]@{Status='RESTAURACAO_INTEGRAL_VERIFICADA';Projeto=$ref;Container=$name;ContainerId=$cid;
    Tabelas=$tableProof.Count;SecoesSQL=$beforeDDL.Count;Sequencias=$seqSource.Count;InstrucoesPapeis=$roleSource.Count;
    Storage=$media.objects.Count;Inventario=$catalog;PastaPrivada=$logs;CopiaMantida=[bool]$ManterCopia}
  $report|ConvertTo-Json -Depth 7|Set-Content -LiteralPath (Join-Path $logs 'resultado.json') -Encoding UTF8
  $aprovado=$true
  [pscustomobject]$report
}catch{
  Write-Warning "Evidência privada local: $logs"
  if($cid){
    foreach($entry in @('init.log','start.log','postgres.log','roles.log','drop-empty.log','db-create.log','schemas.log','extensions.log','database-entries.log','restore.log','source.list')){
      if(-not(Test-Path -LiteralPath (Join-Path $logs $entry))){
        try{Invoke-RestoreDocker @('exec',$cid,'/bin/cat',"/tmp/neia-e02103/$entry") -OutputFile (Join-Path $logs $entry) -Step ('log '+$entry)|Out-Null}catch{}
      }
    }
  }
  throw
}finally{
  if($cid -and -not($aprovado -and $ManterCopia)){
    Invoke-RestoreDocker @('container','rm','--force',$cid) -Step 'encerrar somente a cópia criada'|Out-Null
  }
}
