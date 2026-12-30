<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ruijie-hero-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/ruijie-hero-light.svg" />
  <img alt="Ruijie RG-MA3063 OpenWrt Dashboard" src="docs/assets/ruijie-hero-light.svg" width="100%" />
</picture>

<br />

[![Release](https://img.shields.io/github/v/release/mohikhwan/ruijie-rg-ma3063-dashboard?style=for-the-badge&color=0ea5e9&label=Release)](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard/releases/latest)
[![Hardware](https://img.shields.io/badge/Hardware-Ruijie%20RG--MA3063%20(IPQ5018)-00b894?style=for-the-badge)](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard)
[![OpenWrt](https://img.shields.io/badge/OpenWrt-Chaos%20Calmer%2015.05.1-4f46e5?style=for-the-badge)](https://openwrt.org/)
[![Stack](https://img.shields.io/badge/Stack-React%2019%20%2B%20Lua%20CGI-6366f1?style=for-the-badge)](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard)
[![Footprint](https://img.shields.io/badge/Overlay-~760%20KB-10b981?style=for-the-badge)](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-f59e0b?style=for-the-badge)](https://www.conventionalcommits.org/)

<p align="center">
  <strong>Modern Crisp Light &amp; Dark Glass web dashboard built natively for Ruijie RG-MA3063 routers running OpenWrt LuCI on port <code>8088</code>.</strong><br />
  Runs directly on the router's stock <strong>Lua + <code>uhttpd</code> + <code>ubus</code> + <code>nixio</code></strong> stack — <strong>zero Node.js or <code>ucode</code> required on the router</strong>.
</p>

<p align="center">
  <a href="#-spotlight-features-in-v020">What's New in v0.2.0</a> •
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-key-features">Key Features</a> •
  <a href="#%EF%B8%8F-architecture">Architecture</a> •
  <a href="#-preparation-on-ruijie-rg-ma3063">Preparation</a> •
  <a href="#-installation">Installation</a> •
  <a href="#-mini-server-telemetry-agent">Telemetry Agent</a>
</p>

</div>

---

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/desktop-overview-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/desktop-overview-light.png" />
    <img alt="Ruijie RG-MA3063 Dashboard Overview" src="docs/assets/desktop-overview-light.png" width="100%" />
  </picture>
  <sub><em>Adaptive preview — automatically switches between Light &amp; Dark Mode to match your GitHub theme.</em></sub>
</div>

---

## 🚀 Spotlight Features in `v0.2.0`

> Built natively on stock **OpenWrt 15.05.1 (IPQ5018 / Kernel 4.4.60 / Lua 5.1)** — bringing enterprise-grade router control, multi-stream diagnostics, cron automation, and 1-click GitHub OTA updates with zero extra dependencies.

<table>
  <tr>
    <td width="33%" valign="top" align="center">
      <h3>🏎️ Native 4-Stream WAN Speedtest</h3>
      <p><strong>Live 240° SVG Speedometer Gauge &amp; 60fps Counters</strong></p>
      <p align="left">
        Measures true ISP speed directly from the router via 4 parallel <code>curl</code>/<code>dd</code> streams with zero RAM buffering, <strong>HTTP Fast</strong> mode (bypassing IPQ5018 TLS CPU caps), live WAN byte-delta telemetry, trend sparkline &amp; history.
      </p>
    </td>
    <td width="33%" valign="top" align="center">
      <h3>🎛️ Per-Client QoS &amp; Access Control</h3>
      <p><strong>Bandwidth Limit + 1-Click Block (IPQ5018 Hardened)</strong></p>
      <p align="left">
        Dedicated sortable <strong>Network Limit</strong> column, presets (<code>2–50 Mbps</code> / custom), <code>tc</code> HTB + Kernel 4.4 <code>iptables</code> fallback with automatic <strong>Qualcomm ECM/SFE fast-path bypass</strong>, WAN / Full Network block + Wi-Fi kick, and self-lockout protection.
      </p>
    </td>
    <td width="33%" valign="top" align="center">
      <h3>🌙 Router Automation &amp; LED Night Mode</h3>
      <p><strong>Cron-Native Schedules + Boot Reconciliation</strong></p>
      <p align="left">
        Automate <strong>Scheduled Reboot</strong> (with <code>&lt; 5m</code> anti-bootloop guard), instant/nightly <strong>LED Dimming</strong>, and <strong>Wi-Fi Night Schedule</strong> (<code>2.4G</code>/<code>5G</code>/<code>Guest</code>) with zero background daemon overhead.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" align="center" colspan="1">
      <h3>🛡️ DHCP MAC ACL, Static Bindings &amp; Switch Port Control</h3>
      <p align="left">
        Redesigned 3-tab <strong>Network &amp; Clients</strong> workspace (<em>Clients &amp; DHCP</em>, <em>ISP &amp; WAN Traffic</em>, <em>Interfaces</em>) featuring <strong>Open / Blacklist / Whitelist</strong> DHCP MAC policies, connected-device picker, 1-click static IP binding (auto-trust), physical <strong>RJ45 Port ON/OFF</strong> switches, and custom device aliases, icons &amp; notes.
      </p>
    </td>
    <td width="50%" valign="top" align="center" colspan="2">
      <h3>⬆️ 1-Click GitHub OTA Self-Updater &amp; Full Config Backup</h3>
      <p align="left">
        Automatic SemVer release detection with sidebar <strong>Update available</strong> badge, 5-step OTA upgrade directly from <strong>GitHub Releases</strong> (SHA256 &amp; <code>/overlay</code> space verified, preserving all <code>/etc/dashboard/*.json</code> configs), single-SSH atomic deploy scripts, and complete 12-section JSON Backup &amp; Restore.
      </p>
    </td>
  </tr>
</table>

<br />

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/v0.2.0/network-speedtest-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/v0.2.0/network-speedtest-light.png" />
    <img alt="v0.2.0 On-Demand 4-Stream WAN Speedtest & Speedometer Gauge" src="docs/assets/v0.2.0/network-speedtest-dark.png" width="100%" />
  </picture>
  <sub><em>New in v0.2.0 — Native 4-Stream Router WAN Speedtest with 240° SVG Speedometer Gauge, 60fps Counters &amp; Live WAN Traffic.</em></sub>
</div>

---

## 📸 Screenshots

### New in `v0.2.0` — QoS, Speedtest, Port Controls, Automation & OTA

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Clients, DHCP MAC ACL &amp; Per-Client Network Limit (Light)</strong><br /><br />
      <img src="docs/assets/v0.2.0/network-clients-qos-light.png" alt="v0.2.0 Clients, DHCP MAC ACL and Network Limit" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>4-Stream WAN Speedtest &amp; Speedometer Gauge (Dark)</strong><br /><br />
      <img src="docs/assets/v0.2.0/network-speedtest-dark.png" alt="v0.2.0 WAN Speedtest and Speedometer Gauge Dark" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Interfaces, RJ45 Switch Port ON/OFF &amp; Live WAN (Light)</strong><br /><br />
      <img src="docs/assets/v0.2.0/network-interfaces-light.png" alt="v0.2.0 Interfaces and RJ45 Port ON/OFF" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Schedules, LED Night Mode, Full Backup &amp; GitHub OTA (Dark)</strong><br /><br />
      <img src="docs/assets/v0.2.0/system-schedules-ota-dark.png" alt="v0.2.0 Schedules, LED Night Mode and OTA Update Dark" width="100%" />
    </td>
  </tr>
</table>

### Desktop — Light & Dark Mode

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Overview — Crisp Light Glass</strong><br /><br />
      <img src="docs/assets/desktop-overview-light.png" alt="Desktop Overview Light Mode" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Overview — Deep Slate Dark Mode</strong><br /><br />
      <img src="docs/assets/desktop-overview-dark.png" alt="Desktop Overview Dark Mode" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Network, ISP Health &amp; Client Uptime (Light)</strong><br /><br />
      <img src="docs/assets/desktop-network-light.png" alt="Desktop Network & Clients Light Mode" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Network, ISP Health &amp; Client Uptime (Dark)</strong><br /><br />
      <img src="docs/assets/desktop-network-dark.png" alt="Desktop Network & Clients Dark Mode" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Mini Servers Fleet &amp; Live Gauges (Light)</strong><br /><br />
      <img src="docs/assets/desktop-servers-light.png" alt="Desktop Mini Servers Light Mode" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>IP Cameras (CCTV) &amp; RTSP Probe (Dark)</strong><br /><br />
      <img src="docs/assets/desktop-cameras-dark.png" alt="Desktop IP Cameras Dark Mode" width="100%" />
    </td>
  </tr>
</table>

### Mobile & PWA Experience

Install directly to your iOS or Android home screen as a fullscreen **Progressive Web App (PWA)** with safe-area support and sticky navigation.

<table>
  <tr>
    <td align="center" width="25%">
      <strong>Overview (Light)</strong><br /><br />
      <img src="docs/assets/mobile-overview-light.png" alt="Mobile Overview Light Mode" width="100%" />
    </td>
    <td align="center" width="25%">
      <strong>Overview (Dark)</strong><br /><br />
      <img src="docs/assets/mobile-overview-dark.png" alt="Mobile Overview Dark Mode" width="100%" />
    </td>
    <td align="center" width="25%">
      <strong>Network &amp; ISP (Light)</strong><br /><br />
      <img src="docs/assets/mobile-network-light.png" alt="Mobile Network & Clients Light Mode" width="100%" />
    </td>
    <td align="center" width="25%">
      <strong>IP Cameras (Dark)</strong><br /><br />
      <img src="docs/assets/mobile-cameras-dark.png" alt="Mobile IP Cameras Dark Mode" width="100%" />
    </td>
  </tr>
</table>

---

## ✨ Key Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>📡 Router Overview &amp; Hardware Telemetry</h4>
      Live WAN (<code>pppoe-wan</code>) throughput sparkline, 4-zone IPQ5018 thermal sensors (<code>Z0</code>–<code>Z3</code>), CPU &amp; process breakdown, memory monitor with 1-click <strong>Release RAM</strong>, Conntrack, physical RJ45 switch port mapping, OverlayFS usage, and quick launch links to Ruijie eWeb &amp; Classic LuCI.
    </td>
    <td width="50%" valign="top">
      <h4>🔐 OpenWrt Session Authentication</h4>
      Protected login screen backed by OpenWrt system credentials (<code>root</code> LuCI or <code>admin</code> SSH via <code>nixio.crypt</code>), <code>HttpOnly</code> session cookies, brute-force rate limiting, and strict <code>401</code> API protection.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>🌐 24/7 ISP Health &amp; Multi-Stream WAN Speedtest</h4>
      Multi-target ICMP probe (Cloudflare <code>1.1.1.1</code>, Google <code>8.8.8.8</code>, ISP Gateway) with latency, jitter, packet loss &amp; WAN outage history — paired with a native <strong>4-Stream On-Demand WAN Speedtest</strong> featuring a live 240° <strong>SVG Speedometer Gauge</strong>, 60fps number counters, and <code>HTTP Fast</code> / <code>HTTPS</code> toggle.
    </td>
    <td width="50%" valign="top">
      <h4>🎛️ Per-Client Bandwidth Limit &amp; Access Control</h4>
      Enforce per-device Download/Upload caps directly from a dedicated sortable <strong>Network Limit</strong> column using <code>tc</code> HTB + Kernel 4.4 <code>iptables</code> fallback with automatic <strong>IPQ5018 ECM/SFE fast-path bypass</strong>, plus 1-click <strong>Block WAN</strong> or <strong>Full Network + Wi-Fi Deauth</strong> with self-lockout protection and boot/firewall persistence.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>🛡️ Static DHCP, MAC Whitelist/Blacklist &amp; Device Aliases</h4>
      3-tab <strong>Network &amp; Clients</strong> workspace with 1-click <strong>Bind Static IP</strong> (synced to <code>/etc/config/dhcp</code> &amp; auto-trusted), <strong>Open / Blacklist / Whitelist</strong> DHCP MAC access policy with connected-device picker, custom device aliases/icons/notes, sortable columns, and per-port <strong>RJ45 ON/OFF</strong> &amp; interface power controls.
    </td>
    <td width="50%" valign="top">
      <h4>🌙 Scheduled Reboot, LED &amp; Wi-Fi Night Schedules</h4>
      Zero-daemon OpenWrt cron automation for <strong>Scheduled Reboot</strong> (<code>&lt; 300s</code> anti-bootloop guard), instant/nightly <strong>LED Control</strong>, and <strong>Wi-Fi Night Schedule</strong> (<code>2.4G</code>/<code>5G</code>/<code>Guest</code>) with boot-time reconciliation (<code>/etc/init.d/dashboard-schedules</code>).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>📶 Wi-Fi Manager &amp; QR Sharing</h4>
      Edit 2.4G/5G <strong>SSID, password, security and visibility</strong>, signal strength (<code>Low</code>/<code>Medium</code>/<code>High</code>), radio mode, channel (DFS-aware) and width on the <strong>Wi-Fi &amp; Guest</strong> page. Risky changes are <strong>undone automatically</strong> unless confirmed within 90 seconds. Add up to <strong>3 extra networks</strong> on one or both bands, each with an optional <strong>VLAN ID</strong> (own subnet, tagged on the LAN ports), refuse older devices with modes such as <code>AC only</code>, and share any network with an offline QR code.
    </td>
    <td width="50%" valign="top">
      <h4>🧳 Isolated Guest Wi-Fi</h4>
      Separate 2.4G guest network on its own subnet with <strong>internet-only access</strong>: LAN devices, private subnets and router admin ports are blocked by dedicated <code>iptables</code>/<code>ip6tables</code> chains. Optional auto-off timer and total speed limit.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>🖥️ Mini Servers Fleet &amp; 📷 IP Cameras (CCTV)</h4>
      Monitor LAN Linux/Armbian/OpenWrt servers via a zero-dependency telemetry agent (<code>:9109</code>) and IP Cameras via ICMP + non-blocking <strong>RTSP TCP probe (<code>:554</code>)</strong>, snapshot preview, LAN client picker, and FLIP drag-and-drop reordering.
    </td>
    <td width="50%" valign="top">
      <h4>🔔 24/7 Webhook Alerts &amp; ⬆️ 1-Click GitHub OTA Updates</h4>
      Background Lua alert monitor (<strong>Telegram</strong> Forum Topics, <strong>ntfy</strong>, <strong>Discord</strong>), sidebar <strong>Update available</strong> badge, 1-click verified <strong>GitHub Release OTA self-updater</strong>, 12-section JSON Backup &amp; Restore, <code>Cmd/Ctrl + K</code> global search, collapsible sidebar, and fullscreen <strong>PWA</strong>.
    </td>
  </tr>
</table>

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Client["Desktop Browser / Mobile PWA"]
    UI["React 19 + Tailwind v4 SPA<br/>Light & Dark Glass UI"]
  end

  subgraph Router["Ruijie RG-MA3063 (IPQ5018 · OpenWrt 15.05.1)"]
    UHTTPD["uhttpd (:8088)<br/>Serves /www/dashboard (.gz)"]
    API["Lua 5.1 CGI Backend<br/>/www/cgi-bin/dashboard-api"]
    RUNNERS["Native Lua 5.1 Runners (/usr/sbin)<br/>alert-monitor · client-control · speedtest<br/>schedule-runner · wifi-manager · updater"]
    SYS["OpenWrt ubus · uci · tc / iptables · ECM<br/>/proc · /sys/leds · /etc/dashboard/*.json"]
  end

  subgraph LAN["Local Network, ISP & Cloud"]
    SRV["Mini Servers<br/>Telemetry Agent (:9109)"]
    CAM["IP Cameras<br/>ICMP + RTSP TCP (:554)"]
    ISP["ISP & Speedtest<br/>1.1.1.1 · 8.8.8.8 · Cloudflare Edge"]
    HOOK["Telegram / ntfy / Discord<br/>& GitHub Releases OTA"]
  end

  UI <-->|HTTPS/HTTP + Session Cookie| UHTTPD
  UHTTPD --> API
  API <--> SYS
  API --> RUNNERS
  RUNNERS <--> SYS
  API --> SRV
  API --> CAM
  RUNNERS --> ISP
  RUNNERS -->|Webhook / OTA Release| HOOK
```

### Target Hardware & Footprint

| Spec | Value |
| :--- | :--- |
| **Target Router** | Ruijie RG-MA3063 (`Qualcomm IPQ5018`, 2-Core ARM, 185 MB RAM) |
| **Firmware** | Stock OpenWrt Chaos Calmer `15.05.1` (`ipq/ipq50xx`, Kernel `4.4.60`) |
| **Router Runtime** | Native `/usr/bin/lua`, `cjson`, `ubus`, `nixio`, `uhttpd` (No Node.js / `ucode`) |
| **Storage Used** | `~760 KB` total on `/overlay` (pre-compressed `.js.gz` & `.css.gz` assets) |
| **Ports** | `:8088` (LAN-only via `! -i br-lan` firewall rule; WAN stays blocked) |

---

## 🛠️ Preparation on Ruijie RG-MA3063

By default, Ruijie RG-MA3063 disables SSH and blocks LuCI port `8088` via `/etc/init.d/dev_port_config.sh` and `/etc/config/rg_firewall`. Perform these steps once to enable LuCI and permanently open port `8088` **on LAN only**.

> [!NOTE]
> Replace `<ROUTER_IP>` below with your router's LAN IP address (for example `192.168.1.1` or `192.168.110.1`).

<details open>
<summary><strong>Step-by-step Router Preparation (Click to expand/collapse)</strong></summary>

### 1. Enable Temporary SSH Access
Open this URL in your browser (or via `curl`):
```text
http://<ROUTER_IP>/__factory_verify_mode__
```

### 2. Connect to the Router via SSH
Because Chaos Calmer Dropbear uses legacy RSA host keys, pass `HostKeyAlgorithms=+ssh-rsa`:
```bash
ssh admin@<ROUTER_IP> -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa
```
Default SSH password: `wifi@cmcc`

### 3. Open Port `8088` Permanently on LAN (Keep WAN Blocked)

> [!IMPORTANT]
> On Ruijie RG-MA3063, `/etc/config/firewall` sets `wan` input to `ACCEPT` and relies on `rg_firewall` (`dev_no_8088`) to block port `8088`. **Do not delete `dev_no_8088` completely** — restrict it with `! -i br-lan` so LAN can always access port `8088` while WAN remains blocked.

Run these commands inside the router SSH session:
```sh
# 1. Backup original script
cp /etc/init.d/dev_port_config.sh /root/dev_port_config.sh.bak

# 2. Restrict port 8088 REJECT rule to non-LAN interfaces (! -i br-lan)
sed -i 's|iptables -w -I INPUT -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|iptables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|g' /etc/init.d/dev_port_config.sh
sed -i 's|ip6tables -w -I INPUT -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|ip6tables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|g' /etc/init.d/dev_port_config.sh

# 3. Apply immediately to rg_firewall config & live iptables
sh /sbin/rg_firewall del dev_no_8088
sh /sbin/rg_firewall del dev_no_8088_ipv6
sh /sbin/rg_firewall add dev_no_8088 "iptables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset"
sh /sbin/rg_firewall add dev_no_8088_ipv6 "ip6tables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset"

# 4. Persist to flash overlay & verify
sync
/etc/init.d/firewall restart
iptables -L INPUT -n -v --line-numbers
```
Verify that line 1 shows `!br-lan` for `REJECT tcp dpt:8088`.

### 4. Verify LuCI Access & Set OpenWrt Password
Open `http://<ROUTER_IP>:8088/cgi-bin/luci` and sign in (or set your `root` password under **System → Administration**). This same account (`root` or `admin`) is used to sign in to the dashboard.

</details>

---

## 🚀 Installation

### Option 1: Quick Install from Pre-built Release (No Node.js Required)

Download `ruijie-rg-ma3063-dashboard-v0.2.0-openwrt.tar.gz` from the [**Latest GitHub Release**](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard/releases/latest), then upload and extract it directly onto the router:

```bash
# 1. Upload pre-built bundle to router
scp -O -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa \
  ruijie-rg-ma3063-dashboard-v0.2.0-openwrt.tar.gz admin@<ROUTER_IP>:/tmp/

# 2. Extract, enable boot hooks, and reload uhttpd (preserves /etc/dashboard/*.json)
ssh -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa admin@<ROUTER_IP> '
  rm -rf /www/dashboard/assets /www/dashboard/index.html &&
  tar -xzf /tmp/ruijie-rg-ma3063-dashboard-v0.2.0-openwrt.tar.gz -C / &&
  rm -f /tmp/ruijie-rg-ma3063-dashboard-v0.2.0-openwrt.tar.gz &&
  [ -f /etc/dashboard/servers.json ] || cp /etc/dashboard/servers.json.example /etc/dashboard/servers.json &&
  chmod +x /www/cgi-bin/dashboard-api /usr/sbin/dashboard-* /etc/init.d/dashboard-* /etc/firewall.dashboard-clients &&
  chown -R root:root /www/dashboard /www/favicon.ico /www/cgi-bin/dashboard-api /usr/sbin/dashboard-* /etc/init.d/dashboard-* /etc/firewall.dashboard-clients /etc/dashboard /usr/lib/lua/luci/controller/admin/dashboard.lua /usr/lib/lua/luci/view/dashboard &&
  /etc/init.d/dashboard-client-control enable >/dev/null 2>&1 || true &&
  /etc/init.d/dashboard-schedules enable >/dev/null 2>&1 || true &&
  if ! uci -q show firewall | grep -q "firewall.dashboard-clients"; then
    uci set firewall.dashboard_clients=include
    uci set firewall.dashboard_clients.path="/etc/firewall.dashboard-clients"
    uci set firewall.dashboard_clients.reload="1"
    uci commit firewall >/dev/null 2>&1 || true
  fi &&
  rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/ &&
  /etc/init.d/uhttpd restart &&
  sync
'
```

> [!TIP]
> Once installed on `v0.2.0+`, future updates can be installed directly inside **System & Logs → Dashboard Version & OTA Update** in 1 click!
>
> Upgrading from `v0.2.0` by OTA: its updater does not know the new Wi-Fi manager file yet. If **Wi-Fi & Guest** reports that the manager is not installed, run the installer below once.

### Option 2: Build & Deploy from Source (macOS / Linux — Single SSH Session)

Prerequisites: **Node.js 18+ (LTS)**, `npm`, and **OpenSSH Client** (`ssh` & `scp`).

```bash
git clone https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard.git
cd ruijie-rg-ma3063-dashboard
npm install
chmod +x deploy/install-ruijie.sh
./deploy/install-ruijie.sh admin@<ROUTER_IP>
```

### Option 3: Build & Deploy from Source (Windows PowerShell)

Windows 10/11 includes OpenSSH by default. If `ssh` is unavailable, enable it via **Settings → Apps → Optional features → OpenSSH Client**.

```powershell
git clone https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard.git
cd ruijie-rg-ma3063-dashboard
npm install
powershell -ExecutionPolicy Bypass -File .\deploy\install-ruijie.ps1 -Target "admin@<ROUTER_IP>"
```

> [!TIP]
> You can also run `./deploy/install-ruijie.sh admin@<ROUTER_IP>` directly inside **Git Bash** or **WSL**. Both scripts already pass `-O` (legacy SCP) and `+ssh-rsa` for Chaos Calmer Dropbear compatibility.

---

## 🔗 Accessing the Dashboard

| Endpoint | URL |
| :--- | :--- |
| **Standalone Dashboard (PWA)** | `http://<ROUTER_IP>:8088/dashboard/` |
| **OpenWrt LuCI (`Status → Dashboard`)** | `http://<ROUTER_IP>:8088/cgi-bin/luci/admin/status/dashboard` |
| **Live JSON API (Auth Required)** | `http://<ROUTER_IP>:8088/cgi-bin/dashboard-api?action=overview` |

Sign in using your OpenWrt **`root`** (LuCI) or **`admin`** (SSH) credentials.

---

## 🤖 Mini Server Telemetry Agent

Stream real-time CPU, RAM, SoC Temperature, Disk, Uptime, and Docker container counts from your LAN mini servers (Armbian, Debian, Ubuntu, or secondary OpenWrt STBs) on port `9109`:

- **Armbian / Debian / Ubuntu (`systemd` + `python3`):**
  ```bash
  curl -fsSL http://<ROUTER_IP>:8088/dashboard/agent/install-agent.sh | sudo sh -s -- <ROUTER_IP>:8088
  ```
- **OpenWrt STB (`procd` + `python3` or native `ucode` + `uhttpd`):**
  ```sh
  curl -fsSL http://<ROUTER_IP>:8088/dashboard/agent/install-agent.sh | sh -s -- <ROUTER_IP>:8088
  ```

Verify locally on the node: `curl http://127.0.0.1:9109/metrics`

---

## 💻 Local Development & Contributing

<details>
<summary><strong>Local Vite Dev Server &amp; Conventional Commits Setup</strong></summary>

### Local Development
Point the Vite dev proxy to your router:
```bash
VITE_OPENWRT_URL=http://<ROUTER_IP>:8088 npm run dev
```

### Commit Message Convention
This repository enforces **[Conventional Commits v1.0.0](https://www.conventionalcommits.org/)** via `.githooks/commit-msg` and `.gitmessage`. See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and local hook setup.

</details>

---

<div align="center">
  <sub>Built for homelab &amp; OpenWrt enthusiasts running <strong>Ruijie RG-MA3063</strong>.<br />
  <em>Ruijie is a registered trademark of Ruijie Networks Co., Ltd. OpenWrt is a trademark of Software in the Public Interest, Inc. This project is an independent community dashboard.</em></sub>
</div>
