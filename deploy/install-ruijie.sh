#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-admin@192.168.1.1}"
SSH_OPTS=(
  -o ConnectTimeout=10
  -o ServerAliveInterval=5
  -o ServerAliveCountMax=3
  -o HostKeyAlgorithms=+ssh-rsa
  -o PubkeyAcceptedAlgorithms=+ssh-rsa
)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

TMP_DIR="$(mktemp -d)"
TMP_STAGE="${TMP_DIR}/stage"
TMP_BUNDLE="${TMP_DIR}/ruijie-dashboard.tar.gz"
cleanup_local() {
  rm -rf "${TMP_DIR}"
}
trap cleanup_local EXIT INT TERM

echo "1/3 Building Ruijie RG-MA3063 Dashboard production bundle..."
cd "${ROOT_DIR}"
npm run build
echo "    Pre-compressing static JS/CSS assets for uhttpd..."
find dist/assets -type f \( -name '*.js' -o -name '*.css' \) -exec gzip -9 -k -f {} +

echo "2/3 Packaging verified OpenWrt bundle (POSIX ustar, single SSH transfer)..."
mkdir -p \
  "${TMP_STAGE}/www/dashboard/agent" \
  "${TMP_STAGE}/www/cgi-bin" \
  "${TMP_STAGE}/etc/dashboard" \
  "${TMP_STAGE}/etc/init.d" \
  "${TMP_STAGE}/usr/sbin" \
  "${TMP_STAGE}/usr/lib/lua/luci/controller/admin" \
  "${TMP_STAGE}/usr/lib/lua/luci/view/dashboard"

cp -R dist/. "${TMP_STAGE}/www/dashboard/"
cp openwrt/agent/armlogin-agent.py openwrt/agent/armlogin-agent-openwrt.uc openwrt/agent/install-agent.sh "${TMP_STAGE}/www/dashboard/agent/"
cp openwrt/www/favicon.ico "${TMP_STAGE}/www/favicon.ico"
cp openwrt/www/cgi-bin/dashboard-api "${TMP_STAGE}/www/cgi-bin/dashboard-api"
cp openwrt/usr/sbin/dashboard-alert-monitor "${TMP_STAGE}/usr/sbin/dashboard-alert-monitor"
cp openwrt/usr/sbin/dashboard-client-control "${TMP_STAGE}/usr/sbin/dashboard-client-control"
cp openwrt/usr/sbin/dashboard-speedtest "${TMP_STAGE}/usr/sbin/dashboard-speedtest"
cp openwrt/usr/sbin/dashboard-schedule-runner "${TMP_STAGE}/usr/sbin/dashboard-schedule-runner"
cp openwrt/usr/sbin/dashboard-wifi-manager "${TMP_STAGE}/usr/sbin/dashboard-wifi-manager"
cp openwrt/usr/sbin/dashboard-traffic-collector "${TMP_STAGE}/usr/sbin/dashboard-traffic-collector"
cp openwrt/usr/sbin/dashboard-updater "${TMP_STAGE}/usr/sbin/dashboard-updater"
cp openwrt/etc/init.d/dashboard-client-control "${TMP_STAGE}/etc/init.d/dashboard-client-control"
cp openwrt/etc/init.d/dashboard-schedules "${TMP_STAGE}/etc/init.d/dashboard-schedules"
cp openwrt/etc/init.d/dashboard-traffic "${TMP_STAGE}/etc/init.d/dashboard-traffic"
cp openwrt/etc/firewall.dashboard-clients "${TMP_STAGE}/etc/firewall.dashboard-clients"
cp openwrt/usr/lib/lua/luci/controller/admin/dashboard.lua "${TMP_STAGE}/usr/lib/lua/luci/controller/admin/dashboard.lua"
cp openwrt/usr/lib/lua/luci/view/dashboard/overview.htm "${TMP_STAGE}/usr/lib/lua/luci/view/dashboard/overview.htm"
cp openwrt/etc/dashboard/servers.json "${TMP_STAGE}/etc/dashboard/servers.json.example"

COPYFILE_DISABLE=1 tar --format=ustar -czf "${TMP_BUNDLE}" -C "${TMP_STAGE}" .
BUNDLE_SIZE="$(du -h "${TMP_BUNDLE}" | awk '{print $1}')"
echo "    Bundle ready: ${BUNDLE_SIZE}"

echo "3/3 Uploading, verifying & activating on ${TARGET} (1x SSH session)..."
REMOTE_SCRIPT='
set -eu
TMP_TAR="/tmp/ruijie-dashboard-deploy.$$.tar.gz"
TMP_STAGE="/tmp/ruijie-dashboard-stage.$$"
cleanup_remote() {
  rm -rf "$TMP_STAGE" "$TMP_TAR"
}
trap cleanup_remote EXIT INT TERM

# Receive archive into RAM (/tmp) before touching /overlay
cat > "$TMP_TAR"
if [ ! -s "$TMP_TAR" ]; then
  echo "ERROR: Empty deployment archive received" >&2
  exit 1
fi

# Verify archive integrity before modifying any live router files
tar -tzf "$TMP_TAR" >/dev/null

# Guard /overlay free space (require >= 1536 KB) so flash never fills up
if [ -d /overlay ]; then
  AVAIL_KB="$(df -k /overlay | awk '\''END {print $(NF-2)}'\'')"
  if [ -n "$AVAIL_KB" ] && [ "$AVAIL_KB" -lt 1536 ] 2>/dev/null; then
    echo "ERROR: Insufficient /overlay free space (${AVAIL_KB} KB available, need >= 1536 KB)" >&2
    exit 1
  fi
fi

# Extract into /tmp first so system directory ownership (/, /etc, /usr, /www) is untouched
mkdir -p "$TMP_STAGE"
tar -xzf "$TMP_TAR" -C "$TMP_STAGE"

if [ ! -f "$TMP_STAGE/www/dashboard/index.html" ] || [ ! -f "$TMP_STAGE/www/cgi-bin/dashboard-api" ]; then
  echo "ERROR: Deployment bundle missing required files" >&2
  exit 1
fi

mkdir -p /www/dashboard/agent /www/cgi-bin /etc/dashboard /etc/init.d /usr/sbin /usr/lib/lua/luci/controller/admin /usr/lib/lua/luci/view/dashboard

# Helper for atomic executable replacement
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

# Replace SPA bundle cleanly after verification
rm -rf /www/dashboard/assets
cp -r "$TMP_STAGE/www/dashboard/." /www/dashboard/
install_file "$TMP_STAGE/www/favicon.ico" /www/favicon.ico 644
install_file "$TMP_STAGE/www/cgi-bin/dashboard-api" /www/cgi-bin/dashboard-api 755
install_file "$TMP_STAGE/usr/sbin/dashboard-alert-monitor" /usr/sbin/dashboard-alert-monitor 755
install_file "$TMP_STAGE/usr/sbin/dashboard-client-control" /usr/sbin/dashboard-client-control 755
install_file "$TMP_STAGE/usr/sbin/dashboard-speedtest" /usr/sbin/dashboard-speedtest 755
install_file "$TMP_STAGE/usr/sbin/dashboard-schedule-runner" /usr/sbin/dashboard-schedule-runner 755
install_file "$TMP_STAGE/usr/sbin/dashboard-wifi-manager" /usr/sbin/dashboard-wifi-manager 755
install_file "$TMP_STAGE/usr/sbin/dashboard-traffic-collector" /usr/sbin/dashboard-traffic-collector 755
install_file "$TMP_STAGE/usr/sbin/dashboard-updater" /usr/sbin/dashboard-updater 755
install_file "$TMP_STAGE/etc/init.d/dashboard-client-control" /etc/init.d/dashboard-client-control 755
install_file "$TMP_STAGE/etc/init.d/dashboard-schedules" /etc/init.d/dashboard-schedules 755
install_file "$TMP_STAGE/etc/init.d/dashboard-traffic" /etc/init.d/dashboard-traffic 755
install_file "$TMP_STAGE/etc/firewall.dashboard-clients" /etc/firewall.dashboard-clients 755
install_file "$TMP_STAGE/usr/lib/lua/luci/controller/admin/dashboard.lua" /usr/lib/lua/luci/controller/admin/dashboard.lua 644
install_file "$TMP_STAGE/usr/lib/lua/luci/view/dashboard/overview.htm" /usr/lib/lua/luci/view/dashboard/overview.htm 644

if [ ! -f /etc/dashboard/servers.json ]; then
  install_file "$TMP_STAGE/etc/dashboard/servers.json.example" /etc/dashboard/servers.json 644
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

# Clear LuCI cache & restart uhttpd with FDs detached so SSH never hangs
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/
/etc/init.d/uhttpd restart </dev/null >/dev/null 2>&1
sync
'

ssh "${SSH_OPTS[@]}" "${TARGET}" "${REMOTE_SCRIPT}" < "${TMP_BUNDLE}"

HOST_IP="${TARGET#*@}"
echo ""
echo "Deployment complete!"
echo "  -> Standalone Dashboard       : http://${HOST_IP}:8088/dashboard/"
echo "  -> OpenWrt LuCI Integration   : http://${HOST_IP}:8088/cgi-bin/luci/admin/status/dashboard"
echo "  -> Live API Endpoint          : http://${HOST_IP}:8088/cgi-bin/dashboard-api?action=overview"
