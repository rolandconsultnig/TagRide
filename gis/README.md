# Self-hosted map stack (Phase 2)

The backend talks to OSM services through three env overrides, so it works the
same against public demo servers and this local stack:

| Backend env | Local stack | Public default |
| --- | --- | --- |
| `NOMINATIM_BASE_URL` | `http://127.0.0.1:8080` | `https://nominatim.openstreetmap.org` |
| `OSRM_BASE_URL` | `http://127.0.0.1:5000` | `https://router.project-osrm.org` |
| `OSRM_FALLBACK_BASE_URL` | `http://127.0.0.1:5000` | `https://routing.openstreetmap.de/routed-car` |

With the stack running, no request leaves your infrastructure and there is no
public rate limit. Encoded polylines come from the same `/route/v1/driving`
response (the backend requests `overview=full&geometries=polyline`).

## 1. Redis (always)

```bash
docker compose up -d redis
```

The backend reads `REDIS_URL` (default `redis://127.0.0.1:6379`). Without it the
app still runs: sockets broadcast per instance, rate limits are per process and
dispatch falls back to the MongoDB `2dsphere` query.

## 2. Routing (OSRM)

```bash
# ~500 MB for Nigeria; pick any Geofabrik extract
./gis/scripts/download-region.sh nigeria
./gis/scripts/prepare-osrm.sh          # osrm-extract -> partition -> customize
docker compose --profile gis up -d osrm
```

`prepare-osrm.sh` can also take a path to an existing `.osm.pbf`. The MLD graph
lives in `gis/data/` (git-ignored). To update, rerun the script and restart the
container.

## 3. Geocoding (Nominatim)

```bash
export NOMINATIM_PASSWORD='<choose-a-strong-local-password>'
docker compose --profile gis up -d nominatim
```

The first boot downloads and imports the extract into Postgres, which takes a
long time. Watch progress with `docker compose logs -f nominatim`. Set
`NOMINATIM_PBF_URL` / `NOMINATIM_REPLICATION_URL` for a different region.

## Resource expectations

- OSRM Nigeria: ~4 GB RAM while routing.
- Nominatim Nigeria: ~8 GB RAM and several GB of disk during import.
- Both can run on one machine for a regional deployment; production should put
  each behind its own instance and reverse proxy.
