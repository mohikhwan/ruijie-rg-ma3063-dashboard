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
[![Footprint](https://img.shields.io/badge/Overlay-~1.7%20MB-10b981?style=for-the-badge)](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-f59e0b?style=for-the-badge)](https://www.conventionalcommits.org/)

<p align="center">
  <strong>Modern Crisp Light &amp; Dark Glass web dashboard built natively for Ruijie RG-MA3063 routers running OpenWrt LuCI on port <code>8088</code>.</strong><br />
  Runs directly on the router's stock <strong>Lua + <code>uhttpd</code> + <code>ubus</code> + <code>nixio</code></strong> stack — <strong>zero Node.js or <code>ucode</code> required on the router</strong>.
</p>

<p align="center">
  <a href="#-spotlight-features-in-v030">What's New in v0.3.0</a> •
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-key-features">Key Features</a> •
  <a href="#%EF%B8%8F-architecture">Architecture</a> •
  <a href="#-preparation-on-ruijie-rg-ma3063">Preparation</a> •
  <a href="#-installation--upgrade">Installation &amp; Upgrade</a> •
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

## 🚀 Spotlight Features in `v0.3.0`

> Built natively on stock **OpenWrt 15.05.1 (IPQ5018 / Kernel 4.4.60 / Lua 5.1)** — expanding the dashboard into a complete wireless, RF spectrum, bandwidth accounting, and family-control command center with zero extra router packages.

<table>
  <tr>
    <td width="33%" valign="top" align="center">
      <h3>📶 Wi-Fi &amp; Guest Manager + VLANs</h3>
      <p><strong>Extra SSIDs, Local/WAN VLANs &amp; Offline QR</strong></p>
      <p align="left">
        Manage 2.4G/5G radios &amp; SSIDs in a 2-column glass card grid with 90s auto-rollback safety, Isolated Guest Wi-Fi (timer + speed cap), up to 3 extra SSIDs with <strong>Local Routed VLAN</strong> (<code>eth1.&lt;vid&gt;</code>) or <strong>WAN VLAN Bridge</strong> (<code>eth0.&lt;vid&gt;</code> for upstream MikroTik Hotspot), and offline <strong>QR Sharing</strong> (SVG/PNG).
      </p>
    </td>
    <td width="33%" valign="top" align="center">
      <h3>📡 Channel Analyzer &amp; 1-Click RF</h3>
      <p><strong>2.4 GHz Overlap &amp; 5 GHz UNII Spectrum</strong></p>
      <p align="left">
        Run on-demand dual-band neighbor AP surveys (<code>iwinfo</code>/<code>iwlist</code>/<code>wlanconfig</code> with 15s cooldown lock), visualize interference on custom SVG 2.4G bell-curve and 5G UNII-1/DFS/UNII-3 charts, inspect <code>0–100</code> congestion scores, and optimize one or both bands in 1 click.
      </p>
    </td>
    <td width="33%" valign="top" align="center">
      <h3>📊 Bandwidth History &amp; ISP FUP Quota</h3>
      <p><strong>NAND-Safe WAN &amp; Per-Client Usage</strong></p>
      <p align="left">
        Stages high-frequency deltas in RAM with 2-hour flash flushes, handles 32-bit wraparounds &amp; PPPoE reconnects, tracks 7d hourly / 90d daily / 36m monthly WAN totals with <strong>ISP FUP Quota</strong> &amp; 24/7 alerts, and ranks <strong>Per-Client Bandwidth Usage</strong> with CSV export.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" align="center" colspan="1">
      <h3>👨‍👩‍👧 Parental Controls &amp; DNS Domain Blocking</h3>
      <p align="left">
        Dedicated <strong>Parental Controls</strong> workspace combining conflict-safe per-client bedtime/study WAN schedules (overnight windows + instant <code>+30m</code>/<code>+1h</code> allow overrides via <code>DASH_CLIENT_PARENTAL_FWD</code>) with global <code>dnsmasq</code> domain blocking, editable/custom category presets, and multi-domain input.
      </p>
    </td>
    <td width="50%" valign="top" align="center" colspan="2">
      <h3>⚡ Telemetry Ring-Buffer, Bot Templates &amp; Streamlined UX</h3>
      <p align="left">
        Persistent 30-point RAM real-time telemetry ring-buffer (0% flash wear) with interactive crosshair tooltips on WAN &amp; ISP charts, reorganized 10-item sidebar with custom Ruijie/OpenWrt marks, unified 3-tier <strong>Block Device</strong> modal, and a redesigned <strong>Bot Message Templates</strong> manager (17 templates, <code>1m–60m</code> dynamic cron interval, rich Telegram HTML / Discord Embeds / ntfy).
      </p>
    </td>
  </tr>
</table>

<br />

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/v0.3.0/wifi-manager-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/v0.3.0/wifi-manager-light.png" />
    <img alt="v0.3.0 Wi-Fi and Guest Manager with Extra VLAN SSIDs" src="docs/assets/v0.3.0/wifi-manager-dark.png" width="100%" />
  </picture>
  <sub><em>New in v0.3.0 — Wi-Fi &amp; Guest Manager featuring 2-column glass cards, Local Routed VLAN, WAN VLAN Bridge (MikroTik Hotspot), Isolated Guest Wi-Fi &amp; offline QR Sharing.</em></sub>
</div>

---

## 📸 Screenshots

### New in `v0.3.0` — Wi-Fi & VLAN Manager, RF Analyzer, Bandwidth History & Parental Controls

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Wi-Fi &amp; Guest Manager + VLAN Modes (Light)</strong><br /><br />
      <img src="docs/assets/v0.3.0/wifi-manager-light.png" alt="v0.3.0 Wi-Fi and Guest Manager with Local Routed and WAN Bridge VLANs Light" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Offline Wi-Fi QR Code Sharing Modal (Dark)</strong><br /><br />
      <img src="docs/assets/v0.3.0/wifi-qr-modal-dark.png" alt="v0.3.0 Offline Wi-Fi QR Code Sharing Modal Dark" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Channel Analyzer — 2.4 GHz Overlap Spectrum (Light)</strong><br /><br />
      <img src="docs/assets/v0.3.0/wifi-channel-analyzer-24g-light.png" alt="v0.3.0 Channel Analyzer 2.4 GHz Spectrum Overlap Light" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Channel Analyzer — 5 GHz UNII-1 / DFS / UNII-3 (Dark)</strong><br /><br />
      <img src="docs/assets/v0.3.0/wifi-channel-analyzer-5g-dark.png" alt="v0.3.0 Channel Analyzer 5 GHz UNII Utilization Dark" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>WAN Bandwidth History, FUP Quota &amp; Live Traffic (Light)</strong><br /><br />
      <img src="docs/assets/v0.3.0/network-bandwidth-fup-light.png" alt="v0.3.0 WAN Bandwidth History and ISP FUP Quota Light" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>WAN Bandwidth History &amp; ISP FUP Quota (Dark)</strong><br /><br />
      <img src="docs/assets/v0.3.0/network-bandwidth-fup-dark.png" alt="v0.3.0 WAN Bandwidth History and ISP FUP Quota Dark" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Per-Client Bandwidth Usage Ranking (Light)</strong><br /><br />
      <img src="docs/assets/v0.3.0/clients-bandwidth-usage-light.png" alt="v0.3.0 Per-Client Bandwidth Usage Ranking Light" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Parental Controls &amp; DNS Domain Blocking (Dark)</strong><br /><br />
      <img src="docs/assets/v0.3.0/parental-controls-dark.png" alt="v0.3.0 Parental Controls and DNS Domain Blocking Dark" width="100%" />
    </td>
  </tr>
</table>

### Highlights from `v0.2.0` — QoS, 4-Stream Speedtest, Port Controls, Automation & OTA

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
      <h4>📡 Router Overview &amp; Persistent Telemetry Ring-Buffer</h4>
      Live WAN (<code>pppoe-wan</code>) throughput &amp; ISP latency charts backed by a <strong>30-point RAM ring-buffer</strong> (<code>/tmp/dashboard-telemetry-history.json</code>, 0% flash wear) with interactive hover/touch crosshair tooltips, 4-zone IPQ5018 thermal sensors (<code>Z0</code>–<code>Z3</code>), CPU &amp; memory monitor with 1-click <strong>Release RAM</strong>, Conntrack, RJ45 port mapping, and quick links to Ruijie Web &amp; LuCI Admin.
    </td>
    <td width="50%" valign="top">
      <h4>🔐 OpenWrt Session Authentication</h4>
      Protected login screen backed by OpenWrt system credentials (<code>root</code> LuCI or <code>admin</code> SSH via <code>nixio.crypt</code>), <code>HttpOnly</code> session cookies, brute-force rate limiting, and strict <code>401</code> API protection.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>📶 Wi-Fi &amp; Guest Manager, Extra VLANs &amp; QR Sharing</h4>
      Manage 2.4G/5G SSIDs, security (<code>None</code> / <code>WPA2-PSK</code> / <code>WPA2/WPA3</code>), live TX power, strict radio modes, and Isolated Guest Wi-Fi (auto-off timer + speed cap) with <strong>90-second automatic rollback</strong> (plus opt-in immediate apply). Add up to <strong>3 extra SSIDs</strong> with <strong>Local Routed VLAN</strong> (<code>switch1</code>/<code>eth1.&lt;vid&gt;</code>) or <strong>WAN VLAN Bridge</strong> (<code>eth0.&lt;vid&gt;</code> L2 passthrough for upstream MikroTik Hotspot), and export offline QR codes (SVG/PNG).
    </td>
    <td width="50%" valign="top">
      <h4>📡 RF Channel Analyzer &amp; 1-Click Optimization</h4>
      On-demand 2.4 GHz &amp; 5 GHz neighbor AP scanner (<code>iwinfo</code> → <code>iwlist</code> → <code>wlanconfig</code> fallback with 15s cooldown lock), custom SVG 2.4G overlap curves &amp; 5G UNII-1/DFS/UNII-3 congestion tiles, <code>0–100</code> smart scoring, and 1-click single or dual-band channel optimization.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>📊 WAN &amp; Per-Client Bandwidth History + ISP FUP Quota</h4>
      NAND-friendly collector (<code>dashboard-traffic-collector</code>) staging deltas in RAM with 2-hour flash flushes, 32-bit wraparound &amp; PPPoE reconnect safety, 7d hourly / 90d daily / 36m monthly WAN totals, monthly <strong>ISP FUP Quota</strong> tracker &amp; 24/7 warning alerts, MAC-keyed <strong>Per-Client Bandwidth Usage</strong> ranking (with Qualcomm ECM offload detection), and CSV export.
    </td>
    <td width="50%" valign="top">
      <h4>👨‍👩‍👧 Parental Controls &amp; Customizable DNS Blocking</h4>
      Dedicated <strong>Parental Controls</strong> page featuring conflict-safe per-client bedtime/study WAN schedules (<code>DASH_CLIENT_PARENTAL_FWD</code>, overnight windows, instant <code>+30m</code>/<code>+1h</code> allow overrides) alongside global <code>dnsmasq</code> domain blocking (<code>/tmp/dnsmasq.d/dashboard-blocklist.conf</code>) with editable built-in categories, custom categories, and multi-domain input.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>🌐 24/7 ISP Health &amp; Multi-Stream WAN Speedtest</h4>
      Multi-target ICMP probe (Cloudflare <code>1.1.1.1</code>, Google <code>8.8.8.8</code>, ISP Gateway) with latency, jitter, packet loss &amp; WAN outage history — paired with a native <strong>4-Stream On-Demand WAN Speedtest</strong> featuring a live 240° <strong>SVG Speedometer Gauge</strong>, 60fps number counters, and <code>HTTP Fast</code> / <code>HTTPS</code> toggle.
    </td>
    <td width="50%" valign="top">
      <h4>🎛️ Per-Client QoS, Unified Blocking &amp; Static DHCP ACL</h4>
      Dedicated <strong>Clients</strong> workspace (<em>Connected Clients</em> &amp; <em>Client Bandwidth Usage</em>) with per-device Download/Upload caps (<code>tc</code> HTB + Kernel 4.4 <code>iptables</code> fallback + automatic IPQ5018 ECM/SFE bypass), unified 3-tier <strong>Block Device</strong> modal (Internet Only, Full Network, Permanent Ban + DHCP Blacklist), 1-click static IP binding, device aliases/icons, and RJ45 port ON/OFF switches.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>🌙 Automation Schedules, Mini Servers &amp; IP Cameras</h4>
      Zero-daemon cron automation for <strong>Scheduled Reboot</strong> (<code>&lt; 300s</code> anti-bootloop guard), LED Night Mode &amp; Wi-Fi Night Schedule, plus <strong>Mini Servers</strong> telemetry agent (<code>:9109</code>) and <strong>IP Cameras (CCTV)</strong> ICMP + non-blocking RTSP TCP probe (<code>:554</code>) with FLIP drag-and-drop reordering.
    </td>
    <td width="50%" valign="top">
      <h4>🔔 Rich Bot Templates &amp; ⬆️ 1-Click GitHub OTA Updates</h4>
      24/7 Lua alert monitor with <strong>17 customizable message templates</strong>, dynamic cron check interval (<code>1m–60m</code>), and provider-aware formatting (<strong>Telegram HTML</strong>, <strong>Discord Embeds</strong>, <strong>ntfy</strong>), paired with 1-click verified <strong>GitHub Release OTA</strong>, complete 15-section JSON Backup &amp; Restore, <code>Cmd/Ctrl + K</code> global search, and fullscreen <strong>PWA</strong>.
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
    RUNNERS["Native Lua 5.1 Runners (/usr/sbin)<br/>alert-monitor · client-control · speedtest · schedule-runner<br/>wifi-manager · traffic-collector · updater"]
    SYS["OpenWrt ubus · uci · iw/iwinfo · dnsmasq · tc/iptables · ECM<br/>/proc · /sys/leds · /etc/dashboard/*.json · /tmp/*.json"]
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

### Router Scripts, Services & Persistent Configs

| Component | Path on Router | Purpose |
| :--- | :--- | :--- |
| **CGI Backend API** | `/www/cgi-bin/dashboard-api` | Authenticated JSON API (`overview`, Wi-Fi, RF scan, traffic history, parental, QoS, speedtest, backup/restore, OTA) |
| **Wi-Fi & RF Manager** | `/usr/sbin/dashboard-wifi-manager` | Main/Extra/Guest SSIDs, Local Routed & WAN Bridge VLANs, 90s auto-rollback, live TX power, dual-band RF channel scan & optimize |
| **Traffic Collector** | `/usr/sbin/dashboard-traffic-collector` | NAND-safe WAN & per-client bandwidth accounting (`DASH_TRAFFIC_ACCT`), 30-point RAM telemetry ring-buffer, FUP cycle stats |
| **Client Control & Parental** | `/usr/sbin/dashboard-client-control` | Per-client QoS (`tc`/HTB + `iptables`), manual blocks, conflict-safe parental schedules (`DASH_CLIENT_PARENTAL_FWD`), `dnsmasq` blocklist |
| **Schedule Runner** | `/usr/sbin/dashboard-schedule-runner` | Cron-native Scheduled Reboot, LED Night Mode, Wi-Fi Night Schedule, and per-minute parental schedule evaluation |
| **Alert Monitor** | `/usr/sbin/dashboard-alert-monitor` | 24/7 health monitor (SoC temp, servers, CCTV, WAN/ISP, unknown devices, FUP quota) with 17 customizable templates |
| **WAN Speedtest** | `/usr/sbin/dashboard-speedtest` | 4-stream parallel router WAN speedtest with zero RAM buffering (`HTTP Fast` / `HTTPS`) |
| **OTA Self-Updater** | `/usr/sbin/dashboard-updater` | Verified GitHub Releases downloader, SHA256 + `/overlay` guard, atomic installer preserving `/etc/dashboard/*.json` |
| **Boot & Firewall Hooks** | `/etc/init.d/dashboard-{client-control,schedules,traffic}`<br/>`/etc/firewall.dashboard-clients` | Boot-time reconciliation for QoS, schedules, parental rules, traffic collector daemon, and firewall reload persistence |
| **Persistent Configs** | `/etc/dashboard/*.json`<br/>`/tmp/dnsmasq.d/dashboard-blocklist.conf` | Servers, cameras, alerts, schedules, parental rules, known devices, aliases, client policies, port states, speedtest & traffic history |

### Target Hardware & Footprint

| Spec | Value |
| :--- | :--- |
| **Target Router** | Ruijie RG-MA3063 (`Qualcomm IPQ5018`, 2-Core ARM, 185 MB RAM) |
| **Firmware** | Stock OpenWrt Chaos Calmer `15.05.1` (`ipq/ipq50xx`, Kernel `4.4.60`) |
| **Router Runtime** | Native `/usr/bin/lua`, `cjson`, `ubus`, `nixio`, `uhttpd` (No Node.js / `ucode`) |
| **Storage Used** | `~1.7 MB` staged on `/overlay` (`~1.44 MB` uncompressed + pre-compressed `.js.gz`/`.css.gz`; `~614 KB` `.tar.gz` release archive) |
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

## 🚀 Installation & Upgrade

> [!IMPORTANT]
> **Upgrading from `v0.2.0` to `v0.3.0`:** Run **Option 1** (pre-built tarball) or the installer script (**Option 2 / Option 3**) **once**. The older `v0.2.0` OTA updater does not yet know about the new `v0.3.0` backend scripts and services (`dashboard-wifi-manager`, `dashboard-traffic-collector`, and `/etc/init.d/dashboard-traffic`). All existing `/etc/dashboard/*.json` configurations are preserved automatically. Starting from `v0.3.0`, future updates can be installed in 1 click via **System & Logs → Dashboard Version & OTA Update**.

### Option 1: Quick Install / Upgrade from Pre-built Release (No Node.js Required)

Download `ruijie-rg-ma3063-dashboard-v0.3.0-openwrt.tar.gz` from the [**Latest GitHub Release**](https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard/releases/latest), then upload and extract it directly onto the router:

```bash
# 1. Upload pre-built bundle to router
scp -O -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa \
  ruijie-rg-ma3063-dashboard-v0.3.0-openwrt.tar.gz admin@<ROUTER_IP>:/tmp/

# 2. Extract, enable boot hooks, start traffic collector, and reload uhttpd (preserves /etc/dashboard/*.json)
ssh -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa admin@<ROUTER_IP> '
  rm -rf /www/dashboard/assets /www/dashboard/index.html &&
  tar -xzf /tmp/ruijie-rg-ma3063-dashboard-v0.3.0-openwrt.tar.gz -C / &&
  rm -f /tmp/ruijie-rg-ma3063-dashboard-v0.3.0-openwrt.tar.gz &&
  [ -f /etc/dashboard/servers.json ] || cp /etc/dashboard/servers.json.example /etc/dashboard/servers.json &&
  chmod +x /www/cgi-bin/dashboard-api /usr/sbin/dashboard-* /etc/init.d/dashboard-* /etc/firewall.dashboard-clients &&
  chown -R root:root /www/dashboard /www/favicon.ico /www/cgi-bin/dashboard-api /usr/sbin/dashboard-* /etc/init.d/dashboard-* /etc/firewall.dashboard-clients /etc/dashboard /usr/lib/lua/luci/controller/admin/dashboard.lua /usr/lib/lua/luci/view/dashboard &&
  /etc/init.d/dashboard-client-control enable >/dev/null 2>&1 || true &&
  /etc/init.d/dashboard-schedules enable >/dev/null 2>&1 || true &&
  /etc/init.d/dashboard-traffic enable >/dev/null 2>&1 || true &&
  /etc/init.d/dashboard-traffic start </dev/null >/dev/null 2>&1 || true &&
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
