[CmdletBinding()]
param([ValidateRange(5, 120)][int]$TimeoutSeconds = 120)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-stack.ps1')
$stackLock = $null
$startedHere = @()
$previousEnvironment = @{}
$success = $false

function Set-StackEnvironment([string]$Name, [string]$Value) {
    if (-not $previousEnvironment.ContainsKey($Name)) {
        $previousEnvironment[$Name] = [Environment]::GetEnvironmentVariable($Name, 'Process')
    }
    [Environment]::SetEnvironmentVariable($Name, $Value, 'Process')
}

try {
    $stackLock = Get-LocalStackLock
    $java = Join-Path $PSScriptRoot 'tools/jdk-21.0.12.1+1/bin/java.exe'
    foreach ($relative in @('tools/jdk-21.0.12.1+1/bin/java.exe', 'lavalink/Lavalink.jar', 'lavalink/yt-cipher/server.ts', 'bot.js', 'node_modules/dotenv/package.json')) {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $relative) -PathType Leaf)) { Throw-LocalStackError "Dependencia ausente: $relative. Nada sera instalado automaticamente." }
    }
    $deno = Get-Command deno -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $deno) { Throw-LocalStackError 'Deno nao encontrado no PATH.' }
    if (-not $node) { Throw-LocalStackError 'Node.js nao encontrado no PATH.' }
    foreach ($name in @('yt-cipher', 'lavalink', 'mahiron')) {
        $recordPath = Join-Path $script:StateDirectory "$name.json"
        if (Test-Path -LiteralPath $recordPath) {
            $record = Get-Content -LiteralPath $recordPath -Raw | ConvertFrom-Json
            if ($null -ne (Get-OwnedStackProcess $record)) { Throw-LocalStackError 'O stack local ja possui processos ativos. Execute local:stop antes.' }
        }
    }
    foreach ($port in @(8001, 2333)) {
        if (Test-PortOccupied $port) { Throw-LocalStackError "Porta $port ocupada. Nenhum processo existente sera encerrado ou reutilizado." }
    }

    # Use the installed dotenv parser, without starting/importing the bot.
    $envFile = Join-Path $PSScriptRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        Push-Location $PSScriptRoot
        try {
            $parsed = & $node.Source -e "process.stdout.write(JSON.stringify(require('dotenv').parse(require('fs').readFileSync('.env'))))" 2>$null
            if ($LASTEXITCODE -ne 0) { Throw-LocalStackError 'Nao foi possivel ler o .env.' }
            $values = $parsed | ConvertFrom-Json
            foreach ($property in $values.PSObject.Properties) {
                if ($null -eq [Environment]::GetEnvironmentVariable($property.Name, 'Process')) {
                    Set-StackEnvironment $property.Name $property.Value
                }
            }
        } finally { Pop-Location }
    }
    foreach ($entry in @{
        LAVALINK_HOST = '127.0.0.1'; LAVALINK_PORT = '2333'; LAVALINK_SECURE = 'false'
        LAVALINK_PASSWORD = 'change-me'; YT_CIPHER_PASSWORD = 'change-me-cipher'
    }.GetEnumerator()) {
        if (-not [Environment]::GetEnvironmentVariable($entry.Key, 'Process')) { Set-StackEnvironment $entry.Key $entry.Value }
    }
    if ($env:LAVALINK_HOST -notin @('127.0.0.1', 'localhost') -or $env:LAVALINK_PORT -ne '2333' -or $env:LAVALINK_SECURE -ne 'false') {
        Throw-LocalStackError 'Este launcher exige Lavalink local em localhost:2333, sem TLS. Confira suas variaveis.'
    }
    if (-not $env:DISCORD_TOKEN) { Throw-LocalStackError 'DISCORD_TOKEN ausente no ambiente e no .env.' }
    if (-not $env:YOUTUBE_REFRESH_TOKEN) {
        $tokenPath = Join-Path $PSScriptRoot 'lavalink/secrets/youtube-refresh-token.dpapi'
        if (-not (Test-Path -LiteralPath $tokenPath)) { Throw-LocalStackError 'Token OAuth ausente. Carregue YOUTUBE_REFRESH_TOKEN ou prepare o arquivo DPAPI conforme lavalink/README.md.' }
        try {
            $secret = Get-Content -LiteralPath $tokenPath -Raw | ConvertTo-SecureString
            try { Set-StackEnvironment 'YOUTUBE_REFRESH_TOKEN' ([Net.NetworkCredential]::new('', $secret).Password) }
            finally { $secret.Dispose() }
        } catch { Throw-LocalStackError 'Nao foi possivel carregar o token DPAPI com este usuario Windows.' }
    }
    Set-StackEnvironment 'HOST' '127.0.0.1'
    Set-StackEnvironment 'PORT' '8001'
    Set-StackEnvironment 'API_TOKEN' $env:YT_CIPHER_PASSWORD
    Set-StackEnvironment 'OVERRIDE_PLAYER_VARIANT' 'IAS'
    Set-StackEnvironment 'MAX_THREADS' '2'

    Write-Host 'Iniciando stack local. Saida bruta oculta para proteger secrets.'
    $startedHere += Start-StackService 'yt-cipher' $deno.Source @('run', '--allow-net', '--allow-read', '--allow-write', '--allow-env', 'server.ts') (Join-Path $PSScriptRoot 'lavalink/yt-cipher')
    Wait-StackPort $startedHere[-1] 8001
    $startedHere += Start-StackService 'lavalink' $java @('-jar', 'Lavalink.jar') (Join-Path $PSScriptRoot 'lavalink')
    Wait-StackPort $startedHere[-1] 2333
    $startedHere += Start-StackService 'mahiron' $node.Source @('bot.js') $PSScriptRoot
    Start-Sleep -Milliseconds 800
    if ($null -eq (Get-OwnedStackProcess $startedHere[-1])) { Throw-LocalStackError 'Mahiron encerrou durante a inicializacao.' }
    $success = $true
    Write-Host 'Stack iniciado em segundo plano. Portas prontas; login Discord/playback nao verificados.'
    Write-Host 'Para encerrar: npm run local:stop ou .\stop-local.ps1'
} catch {
    # Do not print arbitrary exception content: parsers may include secrets.
    $safe = 'Falha no launcher local. Confira dependencias, permissoes e arquivos de estado.'
    if ($_.Exception.Data['LocalStackSafe']) { $safe = $_.Exception.Message }
    Write-Host "ERRO: $safe" -ForegroundColor Red
} finally {
    if (-not $success) {
        for ($index = $startedHere.Count - 1; $index -ge 0; $index--) {
            try { Stop-OwnedStackProcess $startedHere[$index] }
            catch { Write-Host 'Nao foi possivel concluir cleanup. Execute stop-local.ps1.' -ForegroundColor Red }
        }
    }
    foreach ($key in $previousEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key, $previousEnvironment[$key], 'Process') }
    if ($null -ne $stackLock) { $stackLock.Dispose() }
}
if (-not $success) { exit 1 }
