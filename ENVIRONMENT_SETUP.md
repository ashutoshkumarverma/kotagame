# Environment Setup — Kota: Maut Ka Khel

## 1. Environment Variables
Copy `.env.example` to `.env` if customizing local values:

```bash
cp .env.example .env
```

Available variables:
- `PORT`: HTTP & WebSocket server port (default `3000`).
- `NODE_ENV`: `development` or `production`.
- `LOG_LEVEL`: `debug` | `info` | `warn` | `error` (default `info`).
- `CORS_ORIGIN`: Allowed frontend origin (default `http://localhost:3000`).
- `APP_URL`: Public URL in hosted environments.

## 2. Database & Authentication Configuration
- Firebase Web SDK and Firestore database configuration live in `firebase-applet-config.json`.
- Firestore security rules are defined in `firestore.rules` and verified using `@firebase/eslint-plugin-security-rules`.
- Never commit secrets or service-account private keys into `.env.example` or client bundles.
