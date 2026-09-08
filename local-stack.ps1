# Shared helpers. Dot-source only; this file does not start services.
$script:StackProcesses = @{}
$script:LogDirectory = Join-Path $PSScriptRoot '.local-logs'

function Write-StackDiagnostic([string]$Name) {
    # Never display raw output. Redact environment values and common credential fields.
    $destination = Join-Path $script:LogDirectory "$Name.sanitized.log"
    try {
        $secrets = @([Environment]::GetEnvironmentVariables('Process').GetEnumerator() |
            Where-Object { $_.Key -match 'TOKEN|PASSWORD|SECRET|API_KEY|CLIENT_ID' -and $_.Value } |
            ForEach-Object { [string]$_.Value } | Sort-Object Length -Descending)
        $parts = foreach ($stream in @('out', 'err')) {
            $path = Join-Path $script:LogDirectory "$Name.$stream.log"
            if (Test-Path -LiteralPath $path) {
                $content = [IO.File]::ReadAllText($path)
                foreach ($secret in $secrets) { $content = $content.Replace($secret, '[REDACTED]') }
                $content = [regex]::Replace($content, '(?im)^.*(?:token|password|secret|authorization|api[_-]?key|client[_-]?id).*$','[REDACTED credential line]')
                $content
            }
        }
        $parts | Set-Content -LiteralPath $destination -Encoding UTF8
        return ".local-logs/$Name.sanitized.log"
    } catch { return 'log sanitizado indisponivel (falha de leitura/escrita)' }
}

function Get-StackFailureDetail([string]$Name) {
    $code = 'indisponivel'
    $process = $script:StackProcesses[$Name]
    if ($null -ne $process) {
        try {
            $process.Refresh()
            if ($process.HasExited -and $null -ne $process.ExitCode) { $code = [string][int]$process.ExitCode }
        } catch { }
    }
    $log = Write-StackDiagnostic $Name
    return "Exit code: $code. Log local sanitizado: $log."
}

function Start-StackService($Name, $Executable, $Arguments, $Directory) {
    New-Item -ItemType Directory -Path $script:LogDirectory -Force | Out-Null
    # Start-Process inherits the current process environment (including loaded .env).
    # No shell, UseNewEnvironment, or secrets in arguments.
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments `
        -WorkingDirectory $Directory -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $script:LogDirectory "$Name.out.log") `
        -RedirectStandardError (Join-Path $script:LogDirectory "$Name.err.log")
    $script:StackProcesses[$Name] = $process
    try {
        # Retain the native handle so ExitCode remains available after an early exit.
        $null = $process.Handle
        if ($process.HasExited) { throw 'Process exited during spawn.' }
        $record = [pscustomobject]@{
            name = $Name; pid = $process.Id
            started = $process.StartTime.ToUniversalTime().Ticks.ToString()
            executable = $process.Path
        }
        if (-not $record.executable -or $record.executable -ne $Executable) { throw 'Unexpected executable.' }
        $record | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $script:StateDirectory "$Name.json") -Encoding UTF8
        return $record
    } catch {
        if (-not $process.HasExited) { Stop-Process -InputObject $process -Force -ErrorAction SilentlyContinue }
        Throw-LocalStackError "Falha ao iniciar/registrar $Name. $(Get-StackFailureDetail $Name)"
    }
}

function Wait-StackPort($Record, [int]$Port, [int]$WaitSeconds = $TimeoutSeconds) {
    Write-Host "Aguardando $($Record.name) em 127.0.0.1:$Port..."
    $timer = [Diagnostics.Stopwatch]::StartNew()
    while ($timer.Elapsed.TotalSeconds -lt $WaitSeconds) {
        if ($null -eq (Get-OwnedStackProcess $Record)) {
            Throw-LocalStackError "$($Record.name) encerrou antes de abrir a porta $Port. $(Get-StackFailureDetail $Record.name)"
        }
        if (Test-LocalPort $Port) {
            # Check again after the socket probe: a listening socket alone is insufficient.
            if ($null -eq (Get-OwnedStackProcess $Record)) {
                Throw-LocalStackError "$($Record.name) encerrou durante a abertura da porta $Port. $(Get-StackFailureDetail $Record.name)"
            }
            Write-Host "$($Record.name): porta $Port pronta."
            return
        }
        Start-Sleep -Milliseconds 300
    }
    Throw-LocalStackError "Timeout aguardando $($Record.name) na porta $Port. $(Get-StackFailureDetail $Record.name)"
}

function Throw-LocalStackError([string]$Message) {
    $errorObject = New-Object InvalidOperationException($Message)
    $errorObject.Data['LocalStackSafe'] = $true
    throw $errorObject
}

function Get-LocalStackLock {
    $script:StateDirectory = Join-Path $PSScriptRoot '.local-pids'
    New-Item -ItemType Directory -Path $script:StateDirectory -Force | Out-Null
    try {
        return [IO.File]::Open((Join-Path $script:StateDirectory 'stack.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch { Throw-LocalStackError 'Outro launcher local esta em execucao. Aguarde e tente novamente.' }
}

function Get-OwnedStackProcess($Record) {
    if ($null -eq $Record -or $Record.pid -notmatch '^[1-9][0-9]*$' -or
        -not $Record.started -or -not $Record.executable) { throw 'Registro de processo invalido.' }
    $process = Get-Process -Id $Record.pid -ErrorAction SilentlyContinue
    if ($null -eq $process) { return $null }
    try {
        # Retain this instance's handle before checking identity or stopping it.
        $null = $process.Handle
        if ($process.HasExited -or $process.Id -ne $Record.pid -or
            $process.StartTime.ToUniversalTime().Ticks.ToString() -ne $Record.started -or
            $process.Path -ne $Record.executable) { return $null }
        return $process
    } catch { return $null }
}

function Stop-OwnedStackProcess($Record) {
    $process = Get-OwnedStackProcess $Record
    if ($null -ne $process) {
        # Stop only the verified executable instance, never a process name or tree.
        Stop-Process -InputObject $process -Force -ErrorAction Stop
        if (-not $process.WaitForExit(5000)) {
            throw "Nao foi possivel encerrar $($Record.name). Tente local:stop novamente."
        }
    }
}

function Test-LocalPort([int]$Port) {
    $connection = New-Object Net.Sockets.TcpClient
    try {
        $pending = $connection.ConnectAsync('127.0.0.1', $Port)
        if (-not $pending.Wait(300)) { return $false }
        return $connection.Connected
    } catch { return $false }
    finally { $connection.Dispose() }
}

function Test-PortOccupied([int]$Port) {
    return @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object { $_.Port -eq $Port }).Count -gt 0
}
