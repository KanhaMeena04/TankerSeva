# Troubleshooting

- **`pnpm` not recognized on Windows**: Run `corepack enable --install-directory "$env:APPDATA\npm"` and ensure `%APPDATA%\npm` is in `PATH`.
- **Database connection fails locally**: Start MongoDB (`docker compose up -d mongodb`) or set `MONGODB_URI` in `backend/.env` to a MongoDB Atlas connection string.
- **Atlas reports `querySrv ECONNREFUSED`**: The configured DNS resolver cannot resolve the `mongodb+srv` SRV record. Fix the network DNS resolver, or use a standard `mongodb://` connection string with the Atlas SRV hosts, replica set, TLS, and auth source. Background schedulers are disabled in development mode.
- **Mobile emulator cannot reach `localhost:5000`**: Android Emulator uses `http://10.0.2.2:5000/api/v1` (already configured as fallback in `EXPO_PUBLIC_API_BASE_URL`). Physical devices require your LAN IP.
- **Push notifications in Expo**: Remote FCM push notifications require an Expo Development Build (`eas build --profile development`), not standard Expo Go.
