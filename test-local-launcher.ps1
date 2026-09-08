# Isolated tests: all process creation, lookup, termination and sockets are mocked.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-stack.ps1')
$checks = 0
function Assert-Local($Condition, $Label) {
    if (-not $Condition) { throw "FAIL: $Label" }
    $script:checks++
    Write-Host "PASS: $Label"
}
foreach ($file in @('start-local.ps1', 'stop-local.ps1', 'local-stack.ps1')) {
    $tokens = $null; $errors = $null
    $ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $file), [ref]$tokens, [ref]$errors)
    Assert-Local ($errors.Count -eq 0) "syntax $file"
    if ($file -eq 'start-local.ps1') { $startText = $ast.Extent.Text }
}
$testDirectory = Join-Path ([IO.Path]::GetTempPath()) ('launcher-tests-' + [guid]::NewGuid())
$script:StateDirectory = Join-Path $testDirectory 'pids'
$script:LogDirectory = Join-Path $testDirectory 'logs'
New-Item -ItemType Directory -Path $script:StateDirectory, $script:LogDirectory -Force | Out-Null
$instant = [datetime]::UtcNow
$java = Join-Path $PSScriptRoot 'tools/jdk-21.0.12.1+1/bin/java.exe'
$directory = Join-Path $PSScriptRoot 'lavalink'
$script:fakeProcess = [pscustomobject]@{
    Id = 987654; StartTime = $instant; Path = $java; HasExited = $false; ExitCode = $null; Handle = 123
}
$script:fakeProcess | Add-Member ScriptMethod Refresh { }
$script:fakeProcess | Add-Member ScriptMethod WaitForExit { param($milliseconds) return $this.HasExited }
$script:javaProcess = $script:fakeProcess
$script:lookups = @()
$script:stops = @()
function Get-Process { param($Id, $ErrorAction)
    $script:lookups += $Id
    if ($Id -eq $script:javaProcess.Id) { return $script:fakeProcess }
    return $null # The old parent shell is gone.
}
function Stop-Process { param($InputObject, [switch]$Force, $ErrorAction)
    $script:stops += $InputObject.Id
    $InputObject.HasExited = $true
}
function Start-Process { param($FilePath, $ArgumentList, $WorkingDirectory, $WindowStyle,
    [switch]$PassThru, $RedirectStandardOutput, $RedirectStandardError)
    $script:launch = $PSBoundParameters
    $script:inherited = @{}
    foreach ($key in $script:secretNames) { $script:inherited[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }
    return $script:fakeProcess
}
$script:probes = 0
$script:readyAfter = 1
$script:dieOnProbe = $false
function Test-LocalPort { param($Port)
    $script:probes++
    if ($script:dieOnProbe) { $script:fakeProcess.HasExited = $true }
    return ($script:probes -ge $script:readyAfter)
}
$script:secretNames = @('YOUTUBE_REFRESH_TOKEN', 'YT_CIPHER_PASSWORD', 'LAVALINK_PASSWORD', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET')
$oldEnvironment = @{}
try {
    foreach ($key in $script:secretNames) {
        $oldEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
        [Environment]::SetEnvironmentVariable($key, "fake-test-value-$key", 'Process')
    }
    $record = Start-StackService 'lavalink' $java @('-jar', 'Lavalink.jar') $directory
    $saved = Get-Content (Join-Path $script:StateDirectory 'lavalink.json') -Raw | ConvertFrom-Json
    Assert-Local ($saved.pid -eq $script:javaProcess.Id -and $saved.executable -eq $java -and $saved.started -eq $instant.Ticks.ToString()) 'real Java identity persisted'
    Assert-Local ($script:launch.FilePath -eq $java -and ($script:launch.ArgumentList -join ' ') -eq '-jar Lavalink.jar' -and $script:launch.WorkingDirectory -eq $directory) 'direct portable Java command and working directory'
    Assert-Local ($script:launch.PassThru -and $script:launch.WindowStyle -eq 'Hidden') 'direct process returned and hidden'
    Assert-Local ($script:launch.RedirectStandardOutput -eq (Join-Path $script:LogDirectory 'lavalink.out.log') -and $script:launch.RedirectStandardError -eq (Join-Path $script:LogDirectory 'lavalink.err.log')) 'separate stdout and stderr files'
    foreach ($key in $script:secretNames) { Assert-Local ($script:inherited[$key] -eq "fake-test-value-$key") "loaded environment preserved: $key" }
    Assert-Local ($startText -notmatch 'EncodedCommand|Supervisor|UseNewEnvironment') 'no intermediate shell or replacement environment'
    Assert-Local ($startText -match 'ValidateRange\(5, 120\)' -and $startText -match 'TimeoutSeconds = 120') 'startup defaults to and caps at 120 seconds'
    Assert-Local ($null -ne (Get-OwnedStackProcess $saved)) 'real Java process alive'
    Wait-StackPort $saved 2333 5
    Assert-Local (($script:lookups | Where-Object { $_ -ne $saved.pid }).Count -eq 0) 'exited parent shell never monitored while child lives'
    $script:probes = 0; $script:readyAfter = 8
    $timer = [Diagnostics.Stopwatch]::StartNew()
    Wait-StackPort $saved 2333 5
    Assert-Local ($script:probes -eq 8 -and $timer.Elapsed.TotalSeconds -ge 2) 'port opens after several seconds with live Java'

    'stdout sample' | Set-Content (Join-Path $script:LogDirectory 'lavalink.out.log')
    ('failure fake-test-value-YOUTUBE_REFRESH_TOKEN' + "`nAuthorization: Bearer unknown-test-token") | Set-Content (Join-Path $script:LogDirectory 'lavalink.err.log')
    $script:fakeProcess.HasExited = $true; $script:fakeProcess.ExitCode = 17
    $caught = ''
    try { Wait-StackPort $saved 2333 5 } catch {
        Assert-Local ([bool]$_.Exception.Data['LocalStackSafe']) 'early exit error marked safe'
        $caught = $_.Exception.Message
    }
    Assert-Local ($caught -match 'Exit code: 17' -and $caught -match '\.local-logs/lavalink.sanitized.log' -and $caught -notmatch 'fake-test-value|unknown-test-token') 'early exit includes code and safe log path without secrets'
    $sanitized = Get-Content (Join-Path $script:LogDirectory 'lavalink.sanitized.log') -Raw
    Assert-Local ($sanitized -notmatch 'fake-test-value|unknown-test-token' -and $sanitized -match 'stdout sample') 'diagnostic log redacts secrets and retains ordinary output'
    $script:fakeProcess.ExitCode = $null
    Assert-Local ((Get-StackFailureDetail 'lavalink') -match 'Exit code: indisponivel') 'unavailable exit code handled'
    $script:fakeProcess.HasExited = $false
    $script:readyAfter = 1; $script:dieOnProbe = $true
    $caught = $false
    try { Wait-StackPort $saved 2333 5 } catch { $caught = [bool]$_.Exception.Data['LocalStackSafe'] }
    Assert-Local $caught 'exit during successful port probe rejected'
    $script:dieOnProbe = $false; $script:fakeProcess.HasExited = $false
    $caught = $false
    try { Wait-StackPort $saved 2333 0 } catch { $caught = $_.Exception.Message -match 'Timeout' }
    Assert-Local $caught 'closed port timeout produces safe diagnostic'
    $script:fakeProcess.StartTime = $instant.AddSeconds(1)
    Stop-OwnedStackProcess $saved
    Assert-Local ($script:stops.Count -eq 0) 'stop rejects reused PID with different creation time'
    $script:fakeProcess.StartTime = $instant; $script:fakeProcess.Path = 'X:\other.exe'
    Stop-OwnedStackProcess $saved
    Assert-Local ($script:stops.Count -eq 0) 'stop rejects different executable'
    $script:fakeProcess.Path = $java
    $wrongPid = [pscustomobject]@{ pid = 987655; started = $saved.started; executable = $saved.executable }
    Stop-OwnedStackProcess $wrongPid
    Assert-Local ($script:stops.Count -eq 0) 'stop uses only saved PID'
    # Exercise stop-local itself with the saved JSON, while all process calls remain mocked.
    function Get-LocalStackLock { return [IO.MemoryStream]::new() }
    # Keep mocked helpers and isolated state: do not dot-source them again in stop.
    $stopText = Get-Content (Join-Path $PSScriptRoot 'stop-local.ps1') -Raw
    $stopText = $stopText.Replace(". (Join-Path `$PSScriptRoot 'local-stack.ps1')", '')
    . ([scriptblock]::Create($stopText))
    Assert-Local ($script:stops.Count -eq 1 -and $script:stops[0] -eq $saved.pid) 'stop-local terminates precisely saved real Java PID'
    Assert-Local (-not (Test-Path (Join-Path $script:StateDirectory 'lavalink.json'))) 'stop-local removes stopped PID record'
    $script:fakeProcess.HasExited = $false
    $null = Start-StackService 'yt-cipher' $java @('test') $directory
    Assert-Local ($script:launch.RedirectStandardOutput -eq (Join-Path $script:LogDirectory 'yt-cipher.out.log') -and $script:launch.RedirectStandardError -eq (Join-Path $script:LogDirectory 'yt-cipher.err.log')) 'yt-cipher also redirects both streams'
    $script:fakeProcess.HasExited = $true; $script:fakeProcess.ExitCode = 23
    $caught = ''
    try { $null = Start-StackService 'instant-exit' $java @('-jar', 'Lavalink.jar') $directory }
    catch { $caught = $_.Exception.Message }
    Assert-Local ($caught -match 'Exit code: 23' -and -not (Test-Path (Join-Path $script:StateDirectory 'instant-exit.json'))) 'exit during spawn gives diagnostics without saving invalid PID'
    Assert-Local ((Get-Content (Join-Path $PSScriptRoot '.gitignore')) -contains '.local-logs/') 'local logs ignored by Git'
} finally {
    foreach ($key in $oldEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key, $oldEnvironment[$key], 'Process') }
    $resolved = [IO.Path]::GetFullPath($testDirectory)
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    if ($resolved.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and (Split-Path $resolved -Leaf) -like 'launcher-tests-*') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
Write-Host "$checks checks passed. No real services, sockets or process termination."
