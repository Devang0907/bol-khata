# Bol Khata

Bol Khata is a voice-first customer ledger for neighborhood shops. Speak in Hindi or English, review the recognized customer and amount, then confirm to save the entry. The selected language is sent to Groq Whisper for transcription and used for the spoken confirmation. A React frontend talks to a separate Node.js API; customer records and ledger entries are stored in Neon Postgres.

## Configure

The app starts without any environment file or secret keys. In that mode the landing page and prototype UI work; account storage requires Neon, and voice transcription requires Groq.

To enable those integrations, copy `.env.example` to `.env`, add the Groq key as `GROQ_API_KEY=...`, and copy the PostgreSQL connection string from Neon's **Connect** panel into `DATABASE_URL=postgresql://...`. This is a database connection string, not a Neon API key. Keep `.env` private; it is ignored by Git. `backend/.env.example` is also available for local backend development.

To install packages manually, use `npm install` from each of `frontend/` and `backend/`.

## Start with Docker

From the repository root, run:

```sh
docker compose up --build
```

Open `http://localhost:4174`. This starts the React production build and Node API in one container and does not require `.env`. To enable Neon and Groq, copy `.env.example` to `.env`, fill in the values, and run `docker compose up --build` again. If your keys are in `backend/.env`, run `docker compose --env-file backend/.env up --build` instead. Set `APP_PORT` in the root `.env` if port 4174 is already occupied.

Stop the app with `docker compose down`.

## Run locally

- In one terminal, run `cd backend`, `npm install`, then `npm run dev` to start the API at `http://127.0.0.1:4174`. It starts without `backend/.env`; that file is loaded automatically when present.
- In a second terminal, run `cd frontend`, `npm install`, then `npm run dev` and open `http://127.0.0.1:5173`.
- To serve the production build, run `npm run build` from `frontend/`, then `npm start` from `backend/`.
- Open the app in a current browser and allow microphone access. Tap the microphone, speak, then tap **Done**. Audio is sent to the API and forwarded to Groq's `whisper-large-v3-turbo` transcription endpoint. Recordings are limited to 30 seconds. Confirmations are spoken with the browser's Hindi or English speech voice, depending on the selection.

The API creates the `customers` and `ledger_entries` tables the first time it connects to Neon. Without `backend/.env`'s `DATABASE_URL`, the app reports that the database is disconnected and does not pretend a new customer was saved. Without `GROQ_API_KEY`, typed entries remain available while voice transcription is disabled.

## Checks

- `npm test` from `frontend/` or `backend/` runs that app's tests.
- `npm run check` from `backend/` checks API syntax.
