[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-stack.ps1')
$stackLock = $null
$failed = $false
try {
    $stackLock = Get-LocalStackLock
    foreach ($name in @('mahiron', 'lavalink', 'yt-cipher')) {
        $recordPath = Join-Path $script:StateDirectory "$name.json"
        if (-not (Test-Path -LiteralPath $recordPath)) { continue }
        try {
            $record = Get-Content -LiteralPath $recordPath -Raw | ConvertFrom-Json
            if ($record.name -ne $name) { throw 'Registro invalido.' }
            Stop-OwnedStackProcess $record
            Remove-Item -LiteralPath $recordPath
            Write-Host "$name`: encerrado ou ja inativo."
        } catch {
            $failed = $true
            Write-Host "Nao foi possivel validar/encerrar $name. Registro preservado; nenhum processo generico sera encerrado." -ForegroundColor Red
        }
    }
} catch {
    $failed = $true
    Write-Host 'Nao foi possivel obter acesso exclusivo ao estado local. Aguarde outro launcher terminar.' -ForegroundColor Red
} finally { if ($null -ne $stackLock) { $stackLock.Dispose() } }
if ($failed) { exit 1 }
Write-Host 'Stack local parado.'
