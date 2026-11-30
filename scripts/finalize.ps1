$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Run([scriptblock]$Command) { & $Command; if($LASTEXITCODE -ne 0){throw "Command failed: $Command"} }
Run { docker compose up -d --build api worker frontend }
$ready=$false
for($i=0;$i -lt 60;$i++){try{if((Invoke-RestMethod http://localhost:4000/health -TimeoutSec 3).ok){$ready=$true;break}}catch{};Start-Sleep 2}
if(!$ready){throw 'API did not become ready'}
Run { docker compose exec -T api npm test }
Run { docker compose exec -T analytics pytest -q }
Run { docker compose cp scripts/smoke.mjs api:/tmp/final-smoke.mjs }
Run { docker compose exec -T api node /tmp/final-smoke.mjs }
Run { docker compose exec -T api npm audit --omit=dev --audit-level=high }
Run { docker compose exec -T frontend npm audit --omit=dev --audit-level=high }
if((Invoke-WebRequest http://localhost:3000 -UseBasicParsing).StatusCode -ne 200){throw 'Frontend unavailable'}
Run { docker compose exec -T db pg_dump -U worksphere -d worksphere -Fc -f /tmp/final-restore.dump }
$testDb='worksphere_restore_'+(Get-Date -Format yyyyMMddHHmmss)
Run { docker compose exec -T db createdb -U worksphere $testDb }
try {
 Run { docker compose exec -T db pg_restore --exit-on-error -U worksphere -d $testDb /tmp/final-restore.dump }
 $original = docker compose exec -T db psql -U worksphere -d worksphere -Atc 'SELECT count(*) FROM projects; SELECT count(*) FROM tasks;'
 if($LASTEXITCODE -ne 0){throw 'Source count failed'}
 $restored = docker compose exec -T db psql -U worksphere -d $testDb -Atc 'SELECT count(*) FROM projects; SELECT count(*) FROM tasks;'
 if($LASTEXITCODE -ne 0 -or ($original -join ',') -ne ($restored -join ',')){throw 'Restore count mismatch'}
 Write-Host 'PASS: PostgreSQL backup restored into separate database; project/task counts match.'
} finally { Run { docker compose exec -T db dropdb -U worksphere $testDb } }
Write-Host 'PASS: local final verification. Cloud deployment and browser E2E are separate requirements.'
