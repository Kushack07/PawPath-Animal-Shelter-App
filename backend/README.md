# PawPath API

Standalone Express API used by the React/Vite frontend in the repository root.

## Local

1. Copy `.env.example` to `.env`.
2. Install dependencies with `npm ci`.
3. Run `npm run dev` for the API at `http://localhost:3001`.
4. Health check: `GET /api/health`.

## Render

Create a **Web Service** with this directory as the service root:

- Build command: `npm ci`
- Start command: `npm start`
- Health check path: `/api/health`

Set `FRONTEND_ORIGIN` to the exact deployed frontend origin. Add server-only email/storage settings in Render's environment settings, not in frontend variables.
