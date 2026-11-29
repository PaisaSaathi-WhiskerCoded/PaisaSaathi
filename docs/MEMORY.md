# Project memory

Context for anyone, or any AI tool, working on PaisaSaathi. Read this before changing code.

## Constraints (hackathon Round 2, due 30 Nov 2026, 11:59 pm)

- `docker compose up` must start the app on port 3000 and show the main screen **with no `.env` and no keys**. A feature that needs a key shows "key not set".
- `.env.example` must list every environment variable. Never commit real keys (`.env` and `.env.*` are ignored by git and Docker).
- Voice-first: users give input by voice; the type box is only a fallback.
- Round 3 (finale, 13 Dec) continues this same idea.

## Decisions and why

| Decision | Why |
|---|---|
| Rules first, Gemini only as fallback | Works with no keys, costs nothing, and the demo gives the same result every time |
| All money maths in code, never in an AI model | An AI-generated number must never reach an older user |
| Read back every write before saving | Speech-to-text misheard *saath* (60) as 7 in testing; no competitor confirms |
| `CONFUSABLE` pairs (7↔60, 17↔70) trigger "7 ya 60?" | Only pairs actually seen misheard; add more as testing finds them |
| Scam guard runs first, every turn | A warning must override anything pending |
| Single user, one JSON file (`data/ledger.json`), atomic write | No native build step that could fail `docker compose up`; a damaged file is kept, not overwritten |
| Never ask for PIN/OTP, never move money | UPI payment links hand off to the user's own UPI app |
| Helpers are fixed roles (milkman, maid, newspaper, dhobi, cook), each with an optional name | A name ("Kamla") is matched by `skeleton()`, so कमला / Kamala / Kamla compare equal |
| A complete new request replaces an open question | Found in browser testing: an amount in a new sentence was taken as a correction to a pending pension |
| Pension-scam warning needs a contact sign ("call aaya", "link bheja", "bola") | So "Jeevan Pramaan kaise update karein?" is answered, not flagged |
| WhatsApp summary is a `wa.me` share link with plain text | No API or account needed; the user chooses who gets it |
| `gemini-flash-lite-latest`, 4 s timeout | `gemini-flash-latest` was overloaded (503) on 29 Nov; lite understood both test sentences in 1.2–2.1 s |
| Gnani `prisma-v3.0` with `hi-IN,en-IN` | Handles Hinglish; Gnani does **not** support Odia |
| Browser records WAV itself | Gnani doesn't accept WebM (Chrome's default) |

## Measured (29 Nov 2026)

- Gnani speech-to-text ~0.3 s (1.5 s on a cold connection, hence the early connection at startup)
- Gnani voice reply: short ~0.65 s, long ~1.4 s; replies are spoken one sentence at a time
- Code steps under 10 ms; rule-handled turn ~0.4 s end to end on the server; Gemini fallback ~2 s

## Layout

- `server.js`: Express server; voice proxy (`/api/stt`, `/api/tts`), `/api/turn`, `/api/summary`, `/api/helpers/:role`
- `src/hinglish.js`: Devanagari → Latin, Indian numbers, intents, scam guard (pure functions)
- `src/ledger.js`: JSON store and all maths (dues, balance, safe-to-spend, undo)
- `src/turn.js`: the conversation (pending questions, confirm, replies, UPI QR, Gemini fallback)
- `public/`: browser screen, mic recorder, voice with fallback
- `test/`: `npm test` (node:test, no dependencies)

## Known limits

- Several-items sentences skip the "7 ya 60?" check for each item (still read back before saving); advances and days off go one at a time
- Jeevan Pramaan window is 1 Oct to 30 Nov for everyone; age (80+ starts 1 Oct) isn't asked
- Safe-to-spend treats today's helper dues as the month's remaining bills
- Browser speech recognition needs Chrome/Edge and an internet connection
- Not yet tested on a real phone microphone in a noisy home
