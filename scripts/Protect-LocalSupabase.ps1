[CmdletBinding(SupportsShouldProcess)]
param([switch]$Apply)

$ErrorActionPreference = 'Stop'
$ruleName = 'AnyGift-Supabase-Block-Network-Inbound'
$ports = @('54321', '54322', '54323', '54324')
$remoteAddresses = @(
    '0.0.0.0-126.255.255.255',
    '128.0.0.0-255.255.255.255',
    '::2-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'
)

function ConvertTo-NormalizedAddressRange([string]$Range) {
    (($Range -split '-') | ForEach-Object { ([System.Net.IPAddress]::Parse($_)).ToString() }) -join '-'
}

if ($Apply) {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Creating this host firewall rule requires an Administrator PowerShell window and explicit user approval.'
    }
    if (-not (Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue)) {
        if ($PSCmdlet.ShouldProcess('Windows Firewall', 'Block non-loopback inbound TCP traffic to local Supabase ports 54321-54324')) {
            New-NetFirewallRule -Name $ruleName `
                -DisplayName 'AnyGift local Supabase: block inbound network access' `
                -Description 'Local development only. Blocks non-loopback sources on Supabase API, PostgreSQL, Studio and Mailpit ports; leaves loopback sources available.' `
                -Group 'AnyGift local development' -Enabled True -Profile Any `
                -Direction Inbound -Action Block -Protocol TCP -LocalPort $ports `
                -RemoteAddress $remoteAddresses -EdgeTraversalPolicy Block | Out-Null
        }
    }
    if ($WhatIfPreference) { return }
}

if (@(Get-NetFirewallProfile | Where-Object { -not $_.Enabled }).Count -ne 0) {
    throw 'All Windows Firewall profiles must be enabled before using this fallback.'
}
$rule = Get-NetFirewallRule -PolicyStore ActiveStore -Name $ruleName -ErrorAction SilentlyContinue
if (-not $rule) {
    throw 'No approved AnyGift firewall rule is active. Keep Supabase stopped. See README for the Administrator-only setup step.'
}
if ($rule.Enabled -ne 'True' -or $rule.Direction -ne 'Inbound' -or $rule.Action -ne 'Block' -or $rule.Profile -ne 'Any') {
    throw 'The existing AnyGift firewall rule does not match the required policy; it was left unchanged.'
}
$portFilter = $rule | Get-NetFirewallPortFilter
$addressFilter = $rule | Get-NetFirewallAddressFilter
$actualPorts = @($portFilter.LocalPort | Sort-Object)
$expectedPorts = @($ports | Sort-Object)
$actualAddresses = @($addressFilter.RemoteAddress | ForEach-Object { ConvertTo-NormalizedAddressRange $_ } | Sort-Object)
$expectedAddresses = @($remoteAddresses | ForEach-Object { ConvertTo-NormalizedAddressRange $_ } | Sort-Object)
if ($portFilter.Protocol -notin @('TCP', '6') -or
    $portFilter.RemotePort -ne 'Any' -or
    ($actualPorts -join ',') -ne ($expectedPorts -join ',') -or
    ($actualAddresses -join ',') -ne ($expectedAddresses -join ',') -or
    $addressFilter.LocalAddress -ne 'Any') {
    throw 'The AnyGift firewall filters do not match the reviewed ports and non-loopback ranges.'
}
if (($rule | Get-NetFirewallApplicationFilter).Program -ne 'Any' -or
    ($rule | Get-NetFirewallServiceFilter).Service -ne 'Any' -or
    ($rule | Get-NetFirewallInterfaceTypeFilter).InterfaceType -ne 'Any') {
    throw 'The AnyGift firewall rule has unexpected restrictions and cannot be relied on for this stack.'
}
Write-Output '{"protected":true,"ports":[54321,54322,54323,54324]}'
