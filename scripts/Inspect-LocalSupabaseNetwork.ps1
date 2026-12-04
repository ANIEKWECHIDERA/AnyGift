param([string]$Ports = '54321,54322,54323,54324')

$ErrorActionPreference = 'Stop'
$portNumbers = @($Ports.Split(',') | ForEach-Object {
    $number = [int]$_
    if ($number -lt 1 -or $number -gt 65535) { throw 'Invalid inspection port.' }
    $number
} | Select-Object -Unique)

# Read-only measurements of Windows host forwarding, not Docker VM metadata.
$listeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object {
    $_.LocalPort -in $portNumbers
} | ForEach-Object {
    [pscustomobject]@{ address = $_.LocalAddress; port = [int]$_.LocalPort; pid = $_.OwningProcess }
})
$udpListeners = @(Get-NetUDPEndpoint -ErrorAction Stop | Where-Object {
    $_.LocalPort -in $portNumbers
} | ForEach-Object {
    [pscustomobject]@{ address = $_.LocalAddress; port = [int]$_.LocalPort }
})
$nonLoopback = @(Get-NetIPAddress -AddressState Preferred -ErrorAction Stop | Where-Object {
    $_.IPAddress -notin @('127.0.0.1', '::1', '0.0.0.0', '::')
} | Select-Object -ExpandProperty IPAddress -Unique)
$probes = @(foreach ($port in $portNumbers) {
    foreach ($address in (@('127.0.0.1', '::1') + $nonLoopback)) {
        $ip = [Net.IPAddress]::Parse($address)
        $client = [Net.Sockets.TcpClient]::new($ip.AddressFamily)
        $result = 'failed'
        try {
            $pending = $client.ConnectAsync($ip, $port)
            if ($pending.Wait(750)) {
                if ($client.Connected) { $result = 'connected' }
            } else {
                $result = 'timeout'
            }
        } catch {
            $exception = $_.Exception
            while ($exception.InnerException) { $exception = $exception.InnerException }
            if ($exception -is [Net.Sockets.SocketException] -and $exception.SocketErrorCode -eq 'ConnectionRefused') {
                $result = 'refused'
            }
        } finally {
            $client.Dispose()
        }
        [pscustomobject]@{ address = $address; port = $port; result = $result }
    }
})
[pscustomobject]@{
    listeners = $listeners
    udpListeners = $udpListeners
    nonLoopbackAddresses = $nonLoopback
    probes = $probes
} | ConvertTo-Json -Depth 5 -Compress
