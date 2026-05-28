# Phasmida Smart Cloud: Turning Terrarium Care Into a Real IoT Workflow

## Story

Terrarium automation usually starts with enthusiasm and ends with ad-hoc scripts, disconnected dashboards, and too many manual checks.

I wanted a system that feels reliable day after day: clear device onboarding, trustworthy sensor telemetry, cloud control from anywhere, and practical automations that are visible to the user.

That became **Phasmida Smart Cloud**.

It combines:

- ESP32-based edge devices (M5Stack CoreS3)
- Modular probes (ENV III, ENV PRO)
- MQTT-based device communication
- A cloud API with authentication, device lifecycle, and telemetry ingestion
- A web portal where users monitor biosystems, manage alerts, and control RGB scenes

This is not a single board demo. It is an end-to-end ecosystem designed for real terrarium operation.

## The Problem

For exotic invertebrate care, stable environmental conditions matter. In practice, common pain points are:

- No central history of temperature and humidity trends
- Device setup that is too technical for non-engineers
- Lighting that is manual, hard to repeat, and hard to preview
- Weak failure handling when connectivity drops

The goal was to make environment control **repeatable, understandable, and cloud-managed**.

## What I Built

Phasmida is split into three layers:

1. **Edge hardware + firmware**
2. **Core cloud backend (API + MQTT integration)**
3. **Web platform and user portal**

### 1) Edge Device Layer (M5Stack CoreS3)

The CoreS3 firmware samples I2C probes, renders data on local touchscreen screens, and publishes telemetry to the cloud.

Current capabilities:

- Runtime probe detection and hot-plug support
- Per-probe telemetry messages (QoS 1)
- Lifecycle event publishing (`probe-connected`, `probe-disconnected`, etc.)
- Downlink command execution (`request-telemetry`, `set-config`, `reboot`, `set-led`, `factory-reset`)
- Command deduplication with `cmdId` and TTL validation (`ttlMs`)
- Wi-Fi captive portal provisioning
- NVS-backed persistent settings

This gives a device that can be deployed, recovered, and updated in-place without constant manual intervention.

### 2) Cloud Core (API + MQTT)

The backend is a Node.js/Fastify service with MongoDB and MQTT client integration.

Core responsibilities:

- User auth (register/login/email verification, JWT)
- RBAC for admin/device operations
- Device provisioning and claiming flow (pairing code + API key lifecycle)
- HTTP telemetry ingest and MQTT ingest pipeline
- MQTT auth/ACL integration for broker-side enforcement
- Health and operational endpoints

In short: cloud acts as the source of truth for identities, permissions, and device state.

### 3) Web Platform (Public + Portal)

The Next.js app is both public-facing and product-facing:

- Public pages, blog, product catalog, contact/waitlist forms
- User authentication flow wired directly to Core API
- Protected `/portal` area for devices, telemetry, biosystems, and alerts
- RGB scene controls and timeline visualization

An important architectural boundary is enforced: user/device/telemetry ownership stays in Core API. Public-site content collections live in a separate web namespace.

## Cloud Architecture

```mermaid
flowchart LR
  U[User Browser] --> W[Next.js Web Platform]
  W -->|JWT/API Calls| A[Core API - Fastify]
  A --> M[(MongoDB)]

  D[M5Stack CoreS3 Device] -->|MQTT Telemetry/Status/Events| B[MQTT Broker]
  A -->|Subscribe + Downlink Commands| B

  B -->|Device Auth + ACL Checks| A
  A -->|Portal Queries| W
```

### MQTT Topic Model

- Uplink telemetry: `phasmida/{slug}/telemetry`
- Uplink status (retained): `phasmida/{slug}/status`
- Uplink events: `phasmida/{slug}/events`
- Downlink commands: `phasmida/{slug}/cmd`
- Command ACK: `phasmida/{slug}/cmd/ack`

Where `{slug}` is normalized device MAC.

## Device Identity and Security Model

Each device has a dedicated identity and credentials.

- Broker username: device MAC slug
- Broker password: per-device API key
- Client ID: `phasmida-{slug}`

Cloud-side protections include:

- JWT-based user authentication
- Admin/user role separation
- Device key verification for ingest operations
- Pairing-code based claiming flow
- ACL checks so a device can only operate inside its own topic branch

## RGB Lighting and Scene Engine

Lighting control is part of the same cloud workflow, not a separate toy feature.

What users can do:

- Activate RGB capability on compatible hardware
- Assign and schedule scenes
- Preview scene timeline in the portal
- Pause scene execution and force light-off behavior

Scene definitions are managed as deterministic schedules (currently fixed-time mode), compiled into execution plans that the worker applies to devices.

This makes lighting behavior reproducible instead of ad-hoc.

## Camera Streaming Path (Parallel Device Track)

In addition to CoreS3 sensor nodes, the platform also supports Timer Camera F as a separate firmware track:

- Outbound WebSocket from camera to backend
- JPEG frame push into backend frame buffer
- Tokenized stream delivery to portal viewers

This expands Phasmida from environment sensing into real-time visual monitoring.

## Why This Project Matters

Most IoT demos stop at “data reached the cloud.”

Phasmida focuses on operational reality:

- clear ownership boundaries between services
- robust device lifecycle management
- cloud-enforced permissions
- practical UX for non-technical users
- extensible firmware architecture for additional probes and peripherals

The result is a system that is useful in real terrarium workflows, not just in a lab demo.

## Build Notes

- Firmware stack: PlatformIO + Arduino-ESP32 on M5Stack CoreS3
- Cloud stack: Node.js, Fastify, MongoDB, MQTT broker integration
- Web stack: Next.js app router with portal + public content

## What Is Next

- Full production hardening of MQTT TLS path on all firmware builds
- Expanded ambient-light measurement (DLight/BH1750 direction)
- Richer scene capabilities beyond fixed-time scheduling
- More care automation signals and event-driven recommendations

## Suggested Media for Hackster Post

1. Hardware photo of chained RGB modules
2. CoreS3 device screen during live telemetry
3. Portal screenshot with scene timeline gradient
4. Architecture diagram screenshot (from mermaid above)
5. Optional camera-streaming screenshot

## Short Summary (for Hackster intro field)

Phasmida Smart Cloud is an end-to-end IoT platform for terrarium environments: M5Stack CoreS3 edge devices collect sensor data, cloud services handle identity and telemetry pipelines, and a web portal delivers monitoring, alerting, and scene-based RGB lighting control. The project is designed for real-world reliability, not just prototype demos.
