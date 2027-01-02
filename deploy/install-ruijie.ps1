param(
    [Parameter(Position = 0)]
    [string]$Target = "admin@192.168.1.1"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir

$SshOpts = @(
    "-o", "ConnectTimeout=10",
    "-o", "ServerAliveInterval=5",
    "-o", "ServerAliveCountMax=3",
    "-o", "HostKeyAlgorithms=+ssh-rsa",
    "-o", "PubkeyAcceptedAlgorithms=+ssh-rsa"
)

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("ruijie-deploy-" + [System.Guid]::NewGuid().ToString("N"))
$TmpStage = Join-Path $TmpDir "stage"
$TmpBundle = Join-Path $TmpDir "ruijie-dashboard.tar.gz"

Write-Host "1/3 Building Ruijie RG-MA3063 Dashboard production bundle..." -ForegroundColor Cyan
Push-Location $RootDir
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }

    Write-Host "    Pre-compressing static JS/CSS assets for uhttpd..." -ForegroundColor Gray
    Get-ChildItem -Path "dist\assets" -File | Where-Object { $_.Extension -in ".js", ".css" } | ForEach-Object {
        $srcPath = $_.FullName
        $gzPath = "$srcPath.gz"
        $inStream = [System.IO.File]::OpenRead($srcPath)
        $outStream = [System.IO.File]::Create($gzPath)
        $gzipStream = New-Object System.IO.Compression.GZipStream($outStream, [System.IO.Compression.CompressionLevel]::Optimal)
        try {
            $inStream.CopyTo($gzipStream)
        } finally {
            $gzipStream.Dispose()
            $outStream.Dispose()
            $inStream.Dispose()
        }
    }

    Write-Host "2/3 Packaging verified OpenWrt bundle (POSIX ustar, single SSH transfer)..." -ForegroundColor Cyan
    $stageDirs = @(
        "www\dashboard\agent",
        "www\cgi-bin",
        "etc\dashboard",
        "etc\init.d",
        "usr\sbin",
        "usr\lib\lua\luci\controller\admin",
        "usr\lib\lua\luci\view\dashboard"
    )
    foreach ($dir in $stageDirs) {
        New-Item -ItemType Directory -Force -Path (Join-Path $TmpStage $dir) | Out-Null
    }

    Copy-Item -Path "dist\*" -Destination (Join-Path $TmpStage "www\dashboard") -Recurse -Force
    Copy-Item -Path "openwrt\agent\armlogin-agent.py", "openwrt\agent\armlogin-agent-openwrt.uc", "openwrt\agent\install-agent.sh" -Destination (Join-Path $TmpStage "www\dashboard\agent") -Force
    Copy-Item -Path "openwrt\www\favicon.ico" -Destination (Join-Path $TmpStage "www\favicon.ico") -Force
    Copy-Item -Path "openwrt\www\cgi-bin\dashboard-api" -Destination (Join-Path $TmpStage "www\cgi-bin\dashboard-api") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-alert-monitor" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-alert-monitor") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-client-control" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-client-control") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-speedtest" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-speedtest") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-schedule-runner" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-schedule-runner") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-wifi-manager" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-wifi-manager") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-traffic-collector" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-traffic-collector") -Force
    Copy-Item -Path "openwrt\usr\sbin\dashboard-updater" -Destination (Join-Path $TmpStage "usr\sbin\dashboard-updater") -Force
    Copy-Item -Path "openwrt\etc\init.d\dashboard-client-control" -Destination (Join-Path $TmpStage "etc\init.d\dashboard-client-control") -Force
    Copy-Item -Path "openwrt\etc\init.d\dashboard-schedules" -Destination (Join-Path $TmpStage "etc\init.d\dashboard-schedules") -Force
    Copy-Item -Path "openwrt\etc\init.d\dashboard-traffic" -Destination (Join-Path $TmpStage "etc\init.d\dashboard-traffic") -Force
    Copy-Item -Path "openwrt\etc\firewall.dashboard-clients" -Destination (Join-Path $TmpStage "etc\firewall.dashboard-clients") -Force
    Copy-Item -Path "openwrt\usr\lib\lua\luci\controller\admin\dashboard.lua" -Destination (Join-Path $TmpStage "usr\lib\lua\luci\controller\admin\dashboard.lua") -Force
    Copy-Item -Path "openwrt\usr\lib\lua\luci\view\dashboard\overview.htm" -Destination (Join-Path $TmpStage "usr\lib\lua\luci\view\dashboard\overview.htm") -Force
    Copy-Item -Path "openwrt\etc\dashboard\servers.json" -Destination (Join-Path $TmpStage "etc\dashboard\servers.json.example") -Force

    $remoteInstaller = @'
#!/bin/sh
set -eu
STAGE="$1"

if [ -d /overlay ]; then
  AVAIL_KB="$(df -k /overlay | awk 'END {print $(NF-2)}')"
  if [ -n "$AVAIL_KB" ] && [ "$AVAIL_KB" -lt 1536 ] 2>/dev/null; then
    echo "ERROR: Insufficient /overlay free space (${AVAIL_KB} KB available, need >= 1536 KB)" >&2
    exit 1
  fi
fi

if [ ! -f "$STAGE/www/dashboard/index.html" ] || [ ! -f "$STAGE/www/cgi-bin/dashboard-api" ]; then
  echo "ERROR: Deployment bundle missing required files" >&2
  exit 1
fi

mkdir -p /www/dashboard/agent /www/cgi-bin /etc/dashboard /etc/init.d /usr/sbin /usr/lib/lua/luci/controller/admin /usr/lib/lua/luci/view/dashboard

install_file() {
  src="$1"
  dst="$2"
  mode="$3"
  tmp_dst="${dst}.deploy.$$"
  cp -f "$src" "$tmp_dst"
  chmod "$mode" "$tmp_dst"
  chown root:root "$tmp_dst"
  mv -f "$tmp_dst" "$dst"
}

rm -rf /www/dashboard/assets
cp -r "$STAGE/www/dashboard/." /www/dashboard/
install_file "$STAGE/www/favicon.ico" /www/favicon.ico 644
install_file "$STAGE/www/cgi-bin/dashboard-api" /www/cgi-bin/dashboard-api 755
install_file "$STAGE/usr/sbin/dashboard-alert-monitor" /usr/sbin/dashboard-alert-monitor 755
install_file "$STAGE/usr/sbin/dashboard-client-control" /usr/sbin/dashboard-client-control 755
install_file "$STAGE/usr/sbin/dashboard-speedtest" /usr/sbin/dashboard-speedtest 755
install_file "$STAGE/usr/sbin/dashboard-schedule-runner" /usr/sbin/dashboard-schedule-runner 755
install_file "$STAGE/usr/sbin/dashboard-wifi-manager" /usr/sbin/dashboard-wifi-manager 755
install_file "$STAGE/usr/sbin/dashboard-traffic-collector" /usr/sbin/dashboard-traffic-collector 755
install_file "$STAGE/usr/sbin/dashboard-updater" /usr/sbin/dashboard-updater 755
install_file "$STAGE/etc/init.d/dashboard-client-control" /etc/init.d/dashboard-client-control 755
install_file "$STAGE/etc/init.d/dashboard-schedules" /etc/init.d/dashboard-schedules 755
install_file "$STAGE/etc/init.d/dashboard-traffic" /etc/init.d/dashboard-traffic 755
install_file "$STAGE/etc/firewall.dashboard-clients" /etc/firewall.dashboard-clients 755
install_file "$STAGE/usr/lib/lua/luci/controller/admin/dashboard.lua" /usr/lib/lua/luci/controller/admin/dashboard.lua 644
install_file "$STAGE/usr/lib/lua/luci/view/dashboard/overview.htm" /usr/lib/lua/luci/view/dashboard/overview.htm 644

if [ ! -f /etc/dashboard/servers.json ]; then
  install_file "$STAGE/etc/dashboard/servers.json.example" /etc/dashboard/servers.json 644
fi

chmod +x /www/dashboard/agent/install-agent.sh /www/dashboard/agent/armlogin-agent.py /www/dashboard/agent/armlogin-agent-openwrt.uc
chown -R root:root /www/dashboard /etc/dashboard /usr/lib/lua/luci/controller/admin/dashboard.lua /usr/lib/lua/luci/view/dashboard

/etc/init.d/dashboard-client-control enable >/dev/null 2>&1 || true
/etc/init.d/dashboard-schedules enable >/dev/null 2>&1 || true
/etc/init.d/dashboard-traffic enable >/dev/null 2>&1 || true
/etc/init.d/dashboard-traffic start </dev/null >/dev/null 2>&1 || true
if ! uci -q show firewall | grep -q "firewall.dashboard-clients"; then
  uci set firewall.dashboard_clients=include
  uci set firewall.dashboard_clients.path="/etc/firewall.dashboard-clients"
  uci set firewall.dashboard_clients.reload="1"
  uci commit firewall >/dev/null 2>&1 || true
fi

rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/
/etc/init.d/uhttpd restart </dev/null >/dev/null 2>&1
sync
'@ -replace "`r`n", "`n"

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path $TmpStage "install-remote.sh"), $remoteInstaller, $utf8NoBom)

    & tar --format=ustar -czf $TmpBundle -C $TmpStage .
    if ($LASTEXITCODE -ne 0) { throw "Failed to package deployment archive with tar" }

    $bundleSizeKb = [Math]::Round((Get-Item $TmpBundle).Length / 1KB, 1)
    Write-Host "    Bundle ready: ${bundleSizeKb} KB" -ForegroundColor Gray

    Write-Host "3/3 Uploading, verifying & activating on $Target (1x SSH session)..." -ForegroundColor Cyan
    $remoteBootstrap = 'T=/tmp/ruijie-deploy.$$.tar.gz; D=/tmp/ruijie-stage.$$; trap "rm -rf $D $T" EXIT INT TERM; cat > $T && [ -s $T ] && tar -tzf $T >/dev/null && mkdir -p $D && tar -xzf $T -C $D && sh $D/install-remote.sh $D'

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "ssh"
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $false
    $psi.RedirectStandardError = $false

    $allArgs = @($SshOpts) + @($Target, $remoteBootstrap)
    $escapedArgs = $allArgs | ForEach-Object {
        if ($_ -match '[\s"]') {
            '"' + ($_ -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"'
        } else {
            $_
        }
    }
    $psi.Arguments = ($escapedArgs -join " ")

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()

    $bundleStream = [System.IO.File]::OpenRead($TmpBundle)
    try {
        $bundleStream.CopyTo($proc.StandardInput.BaseStream)
        $proc.StandardInput.BaseStream.Flush()
    } catch [System.IO.IOException] {
        # SSH may close stdin early on auth/network failure; surface its exit code below
    } finally {
        $bundleStream.Dispose()
        $proc.StandardInput.Close()
    }

    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0) {
        throw "Remote deployment failed with exit code $($proc.ExitCode)"
    }

    $HostIp = ($Target -split "@")[-1]
    Write-Host ""
    Write-Host "Deployment complete!" -ForegroundColor Green
    Write-Host "  -> Standalone Dashboard       : http://${HostIp}:8088/dashboard/"
    Write-Host "  -> OpenWrt LuCI Integration   : http://${HostIp}:8088/cgi-bin/luci/admin/status/dashboard"
    Write-Host "  -> Live API Endpoint          : http://${HostIp}:8088/cgi-bin/dashboard-api?action=overview"
} finally {
    Pop-Location
    if (Test-Path $TmpDir) {
        Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
    }
}
