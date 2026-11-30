$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$stamp=Get-Date -Format yyyyMMdd-HHmmss
$dest=Join-Path (Split-Path (Get-Location) -Parent) "WorkSphere-Backup-$stamp.dump"
docker compose exec -T db pg_dump -U worksphere -d worksphere -Fc -f /tmp/worksphere.dump
if($LASTEXITCODE -ne 0){throw 'Backup failed'}
docker compose cp db:/tmp/worksphere.dump $dest
if($LASTEXITCODE -ne 0){throw 'Copy failed'}
docker compose exec -T db pg_restore -l /tmp/worksphere.dump
if($LASTEXITCODE -ne 0){throw 'Archive validation failed'}
Write-Host "Backup saved outside repository: $dest. Restore into a separate test database before claiming recovery verified."
