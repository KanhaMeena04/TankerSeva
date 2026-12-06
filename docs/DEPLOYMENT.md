# Deployment Guide

## Docker Compose (Backend + Web Apps + Nginx + MongoDB + Redis)

```bash
docker compose up -d --build
```

Services:
- `backend`: Port `5000`, healthcheck at `/health`, readiness at `/ready`
- `customer-web`: Static Nginx container on port `3000`
- `admin-web`: Static Nginx container on port `3001`
- `nginx`: Reverse proxy routing `/api/`, `/socket.io/`, `/admin/`, and `/`
- `mongodb` & `redis`: Persistent volumes with healthchecks

## Mobile Releases (Expo EAS Build)

Each mobile app includes `eas.json` with `development`, `preview`, and `production` profiles:

```bash
cd apps/customer-mobile
eas build --platform all --profile production

cd apps/supplier-mobile
eas build --platform all --profile production
```

## MongoDB Backup
Run scheduled `mongodump --uri="$MONGODB_URI" --archive=backup-$(date +%F).gz --gzip` to object storage.
