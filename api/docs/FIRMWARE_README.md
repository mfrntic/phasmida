# Phasmida Firmware

Firmware for **M5Stack CoreS3** devices in the Phasmida sensor network. The device samples I²C sensor probes (ENV III, ENV PRO, …), renders readings on a local touchscreen UI, and exchanges telemetry and downlink commands with the Phasmida backend over MQTT.

> Build system: [PlatformIO](https://platformio.org/) · Framework: Arduino-ESP32 · Hardware: M5Stack CoreS3

---

## Features

- **Multi-probe architecture** — runtime I²C detection via `ProbeRegistry`; adding a new sensor only requires implementing `ISensorProbe` and registering an instance.
- **Supported probes (out of the box):**
  - M5Stack **ENV III** (SHT30 + QMP6988): temperature, humidity, pressure.
  - M5Stack **ENV PRO** (BME688 driven by Bosch BSEC2): temperature, humidity, pressure, gas resistance, IAQ + accuracy.
- **Hot-plug** — probes can be connected/disconnected at runtime; their dedicated UI screens are added or removed automatically; plug/unplug fires a `probe-connected` / `probe-disconnected` event to the backend.
- **MQTT telemetry** following the [Phasmida MQTT Protocol v1](docs/MQTT-PROTOCOL-v1.md) (UTF-8 JSON, QoS 1, MAC-slug topics, one message per probe per cycle).
- **Downlink commands** — `request-telemetry`, `set-config`, `reboot`, `set-led` (WS2812 LED strip), `factory-reset`; with `cmdId` deduplication, `ttlMs` TTL validation, and ACK with result payload on `cmd/ack`.
- **Events uplink** — device publishes lifecycle events (probe connect/disconnect, factory-reset) to `phasmida/<slug>/events`.
- **Wi-Fi provisioning** — captive portal AP (`Phasmida-Setup-XXXX`) via `WiFiManager` when no credentials are stored in NVS.
- **Persistent configuration** — `ConfigStore` (NVS) holds Wi-Fi credentials, MQTT host/port and telemetry interval.
- **Time synchronization** — NTP-backed `TimeSync` providing Unix-epoch-ms timestamps for every payload.
- **Touchscreen UI** — boot log, one screen per active probe, ENV PRO IAQ extras, settings screen with QR for the provisioning AP.

---

## Hardware

| Component | Notes |
|-----------|-------|
| **M5Stack CoreS3** | ESP32-S3, 320×240 IPS touchscreen, USB-C |
| **M5Stack ENV III** and/or **ENV PRO** | I²C unit on the Grove PORT.A connector |
| **M5GO3 Bottom** *(optional)* | Adds 10× WS2812 RGB LEDs on GPIO5; controlled by the `set-led` MQTT command |
| **RGB Unit U003** *(optional)* | Additional 3× WS2812 strip on PORT.B (GPIO8); uncomment two lines in `app_config.h` and `LedManager.cpp` to enable |
| **DLight Unit (BH1750FVI)** *(planned)* | Ambient light sensor (lux) via I²C; will be implemented as an `ISensorProbe` |

The I²C bus is scanned at boot and on hot-plug; matching probes are activated automatically.

---

## Project layout

```
include/
  app_config.h            # Compile-time defaults, NVS keys, MQTT params, LED pin constants
  ConfigStore.h           # NVS read/write wrapper (incl. factory-reset clear())
  DeviceIdentity.h        # MAC, slug, MQTT topic builders (incl. eventsTopic)
  net/                    # WifiManager, MqttClient, TimeSync
  sensors/                # ISensorProbe + ProbeRegistry + drivers
  ui/                     # Screens, ScreenManager, splash, common UI
  led/
    LedManager.h          # WS2812 LED control (FastLED-backed, multi-strip capable)
src/                      # Implementations matching the headers
  led/
    LedManager.cpp
docs/
  MQTT-PROTOCOL-v1.md     # Backend contract (topics, payloads, ACL)
platformio.ini            # PlatformIO configuration
tools/                    # Host-side helpers (e.g. asset packing)
```

Application entry point: [src/main.cpp](src/main.cpp).

---

## Build & flash

Prerequisites:

- VS Code with the [PlatformIO IDE](https://platformio.org/install/ide?install=vscode) extension.
- USB-C cable and the appropriate CoreS3 USB driver (CH9102 / native CDC).

### Recommended — VS Code PlatformIO tasks

Open the workspace and run from the Command Palette → `Tasks: Run Task`:

- `Build (m5stack_cores3)`
- `Upload (m5stack_cores3)`
- `Monitor (m5stack_cores3)`

### Command line

The PlatformIO CLI ships with the extension but is not added to the system `PATH` by default. Invoke it via the bundled virtualenv:

```powershell
$env:USERPROFILE\.platformio\penv\Scripts\platformio.exe run -e m5stack_cores3
$env:USERPROFILE\.platformio\penv\Scripts\platformio.exe run -e m5stack_cores3 -t upload
$env:USERPROFILE\.platformio\penv\Scripts\platformio.exe device monitor -e m5stack_cores3
```

Activating the penv (`& "$env:USERPROFILE\.platformio\penv\Scripts\Activate.ps1"`) makes the shorter `platformio …` form available. The `pio` shortcut is not installed by default on Windows.

`upload_port` and `monitor_port` in [platformio.ini](platformio.ini) are currently pinned to `COM6` — adjust to match your machine.

---

## Configuration

### Compile-time defaults

All compile-time defaults live in [include/app_config.h](include/app_config.h):

| Constant | Default | Purpose |
|----------|---------|---------|
| `kTelemetryIntervalMs` | `30000` | Telemetry publish period (ms) |
| `kMinTelemetryIntervalMs` | `5000` | Lower bound enforced on `set-config` |
| `kMqttDefaultPort` | `1883` | Default broker port (plain TCP) |
| `kMqttKeepAliveSec` | `60` | MQTT keep-alive |
| `kMqttQos` | `1` | QoS for publish/subscribe |
| `kStatusHeartbeatMs` | `300000` | Status heartbeat period |
| `kMqttReconnectBaseDelayMs` / `kMqttReconnectMaxDelayMs` | `1000` / `60000` | Reconnect backoff window |
| `kMqttAuthFailureInitialDelayMs` | `30000` | Backoff after CONNACK auth failure |
| `kWifiConnectTimeoutMs` | `20000` | Wi-Fi connect timeout |
| `kNtpSyncTimeoutMs` | `20000` | NTP sync timeout |
| `kEnableWifiProvisioning` | `true` | Enable captive portal when no Wi-Fi |
| `kDefaultMqttHost` | `api.phasmida.eu` | Default broker host |
| `kMqttApiKey` | *hardcoded* | MQTT password (per-device API key) |
| `kDefaultWifiSsid` / `kDefaultWifiPassword` | *hardcoded* | Bootstrap Wi-Fi |
| `kFwVersion` | `1.0.0` | Firmware version string |
| `kApiVersion` | `1` | MQTT payload schema version |

### Runtime configuration (NVS)

`ConfigStore` uses the `phasmida` NVS namespace:

| Key | Type | Notes |
|-----|------|-------|
| `wifi_ssid`, `wifi_pass` | string | Written by the captive portal |
| `mqtt_host`, `mqtt_port` | string / u16 | Override broker endpoint |
| `tlm_int_ms` | u32 | Telemetry interval; updated by the `set-config` command |

NVS can be cleared via the Wi-Fi reset button on the Settings screen, or by sending a `factory-reset` MQTT command (requires `confirm: true`). Both paths publish an `offline` status and an event before wiping.

### Wi-Fi provisioning

If no Wi-Fi credentials are stored (or the connection fails), the device starts an AP named `Phasmida-Setup-<last 4 chars of MAC slug>` (default password `phasmida123`) and runs the WiFiManager captive portal. The Settings screen shows a QR code for joining the AP.

---

## MQTT communication

The full contract — topic shape, payload schema, retained semantics, ACL — is defined in [docs/MQTT-PROTOCOL-v1.md](docs/MQTT-PROTOCOL-v1.md).

> ⚠️ **Deviation from protocol v1:** The protocol mandates `mqtts://phasmida.eu:8883` (TLS). The current firmware connects with **plain TCP on port 1883** to `api.phasmida.eu` (`PubSubClient` over `WiFiClient`, see [src/net/MqttClient.cpp](src/net/MqttClient.cpp)). Switching to `WiFiClientSecure` with a CA bundle and port 8883 is required before production rollout.

Connection summary:

- **Broker:** `api.phasmida.eu:1883` (plain TCP, today).
- **Client ID:** `phasmida-<slug>`, **username:** `<slug>`, **password:** `kMqttApiKey`.
- **Last Will and Testament:** retained `offline` payload on `phasmida/<slug>/status`.
- **Topics**
  - `phasmida/<slug>/telemetry` — uplink, one message per active probe per cycle.
  - `phasmida/<slug>/status` — uplink, retained `online`/`offline` lifecycle + heartbeat.
  - `phasmida/<slug>/events` — uplink, lifecycle events (probe connect/disconnect, factory-reset, …).
  - `phasmida/<slug>/cmd` — downlink, backend → device.
  - `phasmida/<slug>/cmd/ack` — uplink, command acknowledgement with optional `result` object.

Supported downlink commands (handled in `handleMqttCommand` in [src/main.cpp](src/main.cpp)):

| `type` | Behavior |
|--------|----------|
| `request-telemetry` | Forces an immediate telemetry publish |
| `set-config` | Updates `telemetryIntervalMs` (clamped to `kMinTelemetryIntervalMs`), persists to NVS; ACK includes `result.telemetryIntervalMs` with the effective value |
| `reboot` | ACK, optional `delayMs`, publishes `offline` status, then `ESP.restart()` |
| `set-led` | Controls WS2812 LEDs via `LedManager` — `mode` (off/solid/blink), `color` (named or #RRGGBB hex), `durationMs` (0 = permanent) |
| `factory-reset` | Requires `confirm: true`; ACK, publish event + `offline` status, wipe NVS, restart |

All commands are **deduplicated** by `cmdId` — a repeated delivery is re-acknowledged without re-executing. Expired commands (current time > `issuedAt + ttlMs`) are acknowledged with status `expired`; unknown types are rejected with `unsupported_command`.

---

## Adding a new sensor probe

1. Implement `ISensorProbe` (see [include/sensors/ISensorProbe.h](include/sensors/ISensorProbe.h)) — `name()`, `telemetryType()`, `detect()`, `init()`, `sample(SensorReading&)`, and optionally `service()` for per-loop work.
2. If the probe produces a metric not yet in `SensorReading`, add a `hasFoo` flag and value field to [include/sensors/SensorReading.h](include/sensors/SensorReading.h) and map it in `publishProbe()` inside [src/main.cpp](src/main.cpp). No other files need changing — telemetry serialization picks it up automatically.
3. Reuse `EnvSensorScreen` / `MeasurementCard` for the standard layout, or implement a dedicated `IScreen` for richer views.
4. Declare a global instance in [src/main.cpp](src/main.cpp) and register it in `setup()` via `g_probes.addProbe(&yourProbe)`. Registration order determines screen ordering in the carousel.

---

## UI

| Screen | Contents |
|--------|----------|
| `BootLogScreen` | Scrollable boot log; remains reachable after boot for diagnostics |
| `EnvSensorScreen` | Per-probe basic readings (temperature, humidity, pressure cards) |
| `EnvProScreen` | ENV PRO extras: gas resistance, IAQ value, IAQ accuracy |
| `SettingsScreen` | Network status, MAC slug, Wi-Fi reset, provisioning AP QR code |

`ScreenManager` handles touch swipes and hardware buttons to switch between screens.

---

## Dependencies

Declared in [platformio.ini](platformio.ini) under `lib_deps`:

- `m5stack/M5Unified ^0.2.5` — display, touch, power, button API
- `m5stack/M5Unit-ENV ^1.3.2` — ENV III drivers (SHT30, QMP6988)
- `knolleary/PubSubClient ^2.8` — MQTT client
- `bblanchon/ArduinoJson ^7.0.4` — JSON serialization/parsing
- `tzapu/WiFiManager ^2.0.17` — captive portal provisioning
- `fastled/FastLED ^3.7.0` — WS2812 LED strip control (M5GO3 Bottom + future RGB units)

ENV PRO support additionally relies on the **Bosch BSEC2** library (`bsec2.h` / `Bsec2`), pulled in transitively through PlatformIO's library manager. The `lib/` directory only contains the default PlatformIO placeholder.

---

## Security notes

- `kMqttApiKey` and the bootstrap Wi-Fi credentials (`kDefaultWifiSsid` / `kDefaultWifiPassword`) are currently **hardcoded** in [include/app_config.h](include/app_config.h). Production builds should source them from build-time secrets or an explicit provisioning step into NVS; they must not be committed.
- **MQTT traffic is not encrypted** — the CONNECT packet (including `kMqttApiKey`) and all telemetry travel in cleartext over TCP/1883. Migrating to `WiFiClientSecure` with a CA bundle on port 8883 is required to match the protocol contract.
- Backend revocation is enforced at the broker (see §16 of the protocol). The firmware honors a backoff window on auth failures (`kMqttAuthFailureInitialDelayMs`, `kMqttReconnectMaxDelayMs`) to avoid hammering the broker after a key is revoked.

---

## License

TBD.
