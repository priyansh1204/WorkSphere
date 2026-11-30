$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Run-Docker { docker @args; if ($LASTEXITCODE -ne 0) { throw "Docker command failed: $args" } }
if (!(Test-Path .env)) { throw 'Create .env from .env.example with unique passwords and a random JWT secret first.' }
Run-Docker run --rm -v "${PWD}/backend:/app" -w /app node:22-alpine npm uninstall minio --package-lock-only
Run-Docker run --rm -v "${PWD}/backend:/app" -w /app node:22-alpine npm install --package-lock-only --save-exact @aws-sdk/client-s3
Run-Docker compose up --build -d
Run-Docker compose exec -T api npm test
Run-Docker compose exec -T analytics pytest -q
Run-Docker compose ps
Write-Host 'Run the smoke tests and audit next. Do not push if they fail.'
