# Mosquitto + mosquitto-go-auth — Setup Cookbook (Coolify)

Ovaj vodič opisuje **ispravan i jedini provjereno radeći** način za pokrenuti Mosquitto s `mosquitto-go-auth` HTTP backend pluginom na Coolifyju.

## Zašto ovaj pristup

Službeni `eclipse-mosquitto` Docker image koristi **Alpine Linux (musl libc)**.
Prebuilt `go-auth.so` iz iegomez/mosquitto-go-auth releasea je kompajliran za **Debian (glibc)** i **NE radi na Alpineu** (`Error relocating ... runtime.tlsg: initial-exec TLS resolves to dynamic definition`).

Build iz sourcea na Alpineu je dokumentirano problematičan (vidi issues #14, #15, #20 u repu) — README **eksplicitno preporuča Debian-based image**.

Maintainer pluginova već objavljuje **kombinirani Docker image** (`iegomez/mosquitto-go-auth`) koji sadrži:
- Mosquitto broker (Debian-based)
- Plugin `go-auth.so` na `/mosquitto/go-auth.so`
- Sve dependencije

To je rješenje koje koristimo.

---

## Naš trenutni setup (referentne vrijednosti)

```
CID (trenutni Mosquitto container) = c3add4006e00
CONF                                = /mosquitto/config/mosquitto.conf
API service hostname (Coolify)      = ckwwswo0og4gwg0gwswcc0go-223204760509
API port                            = 3000
Mosquitto network                   = qc8gs0oskokos8o8kkwgg0cw
```

API i Mosquitto su oba na Coolify mreži `coolify`, pa su dosezivi po service hostname-u.

---

## 1. Spremi postojeći config (referentno)

```bash
docker exec c3add4006e00 cat /mosquitto/config/mosquitto.conf > /tmp/mosquitto.conf.old
cat /tmp/mosquitto.conf.old
```

Naš trenutni config (referenca):

```
persistence true
persistence_location /mosquitto/data/
log_dest stdout
listener 1883 0.0.0.0
allow_anonymous false
listener 8883 0.0.0.0
```

---

## 2. Pripremi novi config s plugin postavkama

Plugin koristi prefix `auth_opt_` (NE `plugin_opt_`). U `iegomez/mosquitto-go-auth` imageu plugin `.so` se nalazi na `/mosquitto/go-auth.so`.

Snimi novi config na host:

```bash
mkdir -p /tmp/mosq-new-config
cat > /tmp/mosq-new-config/mosquitto.conf << 'EOF'
persistence true
persistence_location /mosquitto/data/
log_dest stdout

listener 1883 0.0.0.0
allow_anonymous false

listener 8883 0.0.0.0

# mosquitto-go-auth plugin
auth_plugin /mosquitto/go-auth.so
auth_opt_backends http
auth_opt_http_host ckwwswo0og4gwg0gwswcc0go-223204760509
auth_opt_http_port 3000
auth_opt_http_getuser_uri /internal/mqtt-auth/user
auth_opt_http_aclcheck_uri /internal/mqtt-auth/acl
auth_opt_http_response_mode status
auth_opt_http_params_mode json
auth_opt_cache false
auth_opt_log_level info
EOF
```

---

## 3. U Coolifyju zamijeni Docker image Mosquitto resursa

U Coolify UI:

1. Otvori Mosquitto resource (`Phasmida` → `production` → `Mosquitto`).
2. Idi u **Configuration → General**.
3. Promijeni **Docker Image** s `eclipse-mosquitto:latest` na:
   ```
   iegomez/mosquitto-go-auth:latest
   ```
4. **Save** ali NEMOJ još restartati.

---

## 4. Zamijeni stari config s novim u volume

```bash
# backup starog
docker cp c3add4006e00:/mosquitto/config/mosquitto.conf /tmp/mosquitto.conf.bak

# novi config u container (pisat će u mountan volume)
docker cp /tmp/mosq-new-config/mosquitto.conf c3add4006e00:/mosquitto/config/mosquitto.conf

# verify
docker exec c3add4006e00 cat /mosquitto/config/mosquitto.conf
```

Provjeri da postoji točno onaj sadržaj iz koraka 2.

---

## 5. Restart u Coolifyju

U Coolify UI klikni **Restart** (ili **Redeploy** ako je promijenjen image). Coolify će:
- skinuti `iegomez/mosquitto-go-auth:latest`
- pokrenuti container s istim volumeima
- novi container već ima `/mosquitto/go-auth.so` ugrađen

---

## 6. Provjeri da je pokrenut s pluginom

```bash
# nađi novi CID (image se promijenio)
NEW_CID="$(docker ps --format '{{.ID}} {{.Image}}' | awk '/iegomez\/mosquitto-go-auth/{print $1; exit}')"
echo "NEW_CID=$NEW_CID"

# provjeri da je proces mosquitto i da je config učitan
docker exec "$NEW_CID" sh -lc 'ps -ef | grep [m]osquitto'

# provjeri da .so postoji u containeru
docker exec "$NEW_CID" ls -lh /mosquitto/go-auth.so

# pogledaj logove — trebaš vidjeti "Loading plugin: /mosquitto/go-auth.so" bez errora
docker logs --tail=100 "$NEW_CID"
```

Očekivano u logovima:

```
Loading plugin: /mosquitto/go-auth.so
... (bez "Error relocating" ili "Unable to load plugin")
mosquitto version 2.x.x running
```

---

## 7. Provjeri da plugin može doseći API

Iz Mosquitto containera testiraj HTTP endpoint:

```bash
docker exec "$NEW_CID" sh -lc "wget -qO- --post-data='{\"username\":\"test\",\"password\":\"wrong\",\"clientid\":\"test\"}' \
  --header='Content-Type: application/json' \
  http://ckwwswo0og4gwg0gwswcc0go-223204760509:3000/internal/mqtt-auth/user; echo"
```

Očekivano:

- `200` ili `403` — endpoint radi.
- `404` — endpoint još nije implementiran u API-ju (story v1.4 nije deployan). To je OK za sada — plugin svejedno radi i odbija klijente dok se v1.4 ne deploya.
- timeout / `connection refused` — mreža/hostname/port problem, vrati se na korak 2 i provjeri vrijednosti.

---

## 8. Test MQTT konekcije

Iz Mosquitto containera (ima `mosquitto_sub` ugrađen):

```bash
# bez kredencijala — mora odbiti
docker exec "$NEW_CID" mosquitto_sub -h localhost -p 1883 -t test -W 3 || echo "OK - odbijen bez kredencijala"

# s krivim kredencijalima — isto mora odbiti
docker exec "$NEW_CID" mosquitto_sub -h localhost -p 1883 -u test -P wrong -t test -W 3 || echo "OK - odbijen krive kredencijale"
```

Kad story v1.4 (`/internal/mqtt-auth/*` endpointi) bude deployan, valjani user/pass će proći.

---

## Najčešći problemi

- **`Unable to load plugin` / `Error relocating ... runtime.tlsg`** — koristiš Alpine image. Vrati se na korak 3 i postavi `iegomez/mosquitto-go-auth:latest`.
- **`auth_plugin not found`** — putanja `.so` mora biti `/mosquitto/go-auth.so` (ne `/mosquitto/config/go-auth.so`) u tom Docker imageu.
- **Plugin se učita ali svi klijenti odbijaju** — API hostname/port krivi ili API ne odgovara. Provjeri korak 7.
- **HTTP 404 na endpoint** — backend story v1.4 nije deployan. Spec: `_bmad-output/implementation-artifacts/spec-backend-v1-4-mqtt-broker-auth.md`.

---

## Brza checklist

```bash
NEW_CID="$(docker ps --format '{{.ID}} {{.Image}}' | awk '/iegomez\/mosquitto-go-auth/{print $1; exit}')"

# 1) novi image se koristi
docker ps --format '{{.Names}}\t{{.Image}}' | grep mosquitto

# 2) plugin .so postoji u novom containeru
docker exec "$NEW_CID" ls -lh /mosquitto/go-auth.so

# 3) config sadrži auth_plugin liniju
docker exec "$NEW_CID" grep -E '^auth_plugin|^auth_opt_' /mosquitto/config/mosquitto.conf

# 4) logovi nemaju "Error" / "Unable to load"
docker logs --tail=200 "$NEW_CID" | grep -Ei 'error|unable|fail' || echo "Clean."
```
