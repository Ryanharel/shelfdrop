<#
.SYNOPSIS
    Runs Supabase CLI commands strictly scoped to the shelfdrop project (qjnmzmndfqobxuogcavc)
    without modifying global Supabase CLI login or global MCP credentials.
.EXAMPLE
    .\supabase-cli.ps1 projects list
    .\supabase-cli.ps1 db query --remote --read-only "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';"
    .\supabase-cli.ps1 functions list
#>
param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$CliArgs
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$envFile = Join-Path $projectRoot '.env.supabase.local'

if (-not (Test-Path $envFile)) {
    Write-Error "Missing $envFile. Create it with SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF."
    exit 1
}

$prevToken = $env:SUPABASE_ACCESS_TOKEN
$prevRef = $env:SUPABASE_PROJECT_REF

try {
    Get-Content $envFile | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith('#')) { return }
        $idx = $line.IndexOf('=')
        if ($idx -gt 0) {
            $k = $line.Substring(0, $idx).Trim()
            $v = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
            [Environment]::SetEnvironmentVariable($k, $v, 'Process')
        }
    }

    Push-Location $projectRoot
    try {
        & npx -y supabase @CliArgs
        $code = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    exit $code
} finally {
    [Environment]::SetEnvironmentVariable('SUPABASE_ACCESS_TOKEN', $prevToken, 'Process')
    [Environment]::SetEnvironmentVariable('SUPABASE_PROJECT_REF', $prevRef, 'Process')
}
