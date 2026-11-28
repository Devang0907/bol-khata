# Bol Khata

Bol Khata is a voice-first customer ledger for neighborhood shops. Speak in Hindi or English, review the recognized customer and amount, then confirm to save the entry. The selected language is sent to Groq Whisper for transcription and used for the spoken confirmation. A React frontend talks to a separate Node.js API; customer records and ledger entries are stored in Neon Postgres.

## Configure

1. Add your Groq key to `backend/.env` as `GROQ_API_KEY=...`.
2. In Neon, copy the PostgreSQL connection string from the project's **Connect** panel and put it in `backend/.env` as `DATABASE_URL=postgresql://...`. This is a database connection string, not a Neon API key. Keep `.env` private; it is ignored by Git.
3. Install each app's packages from its own directory with `npm install`.

## Run locally

- In one terminal, run `cd backend`, `npm install`, then `npm run dev` to start the API at `http://127.0.0.1:4174`.
- In a second terminal, run `cd frontend`, `npm install`, then `npm run dev` and open `http://127.0.0.1:5173`.
- To serve the production build, run `npm run build` from `frontend/`, then `npm start` from `backend/`.
- Open the app in a current browser and allow microphone access. Tap the microphone, speak, then tap **Done**. Audio is sent to the API and forwarded to Groq's `whisper-large-v3-turbo` transcription endpoint. Recordings are limited to 30 seconds. Confirmations are spoken with the browser's Hindi or English speech voice, depending on the selection.

The API creates the `customers` and `ledger_entries` tables the first time it connects to Neon. Without `backend/.env`'s `DATABASE_URL`, the app reports that the database is disconnected and does not pretend a new customer was saved. Without `GROQ_API_KEY`, typed entries remain available while voice transcription is disabled.

## Checks

- `npm test` from `frontend/` or `backend/` runs that app's tests.
- `npm run check` from `backend/` checks API syntax.
