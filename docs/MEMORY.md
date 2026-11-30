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
| Gnani `prisma-v3.0` with `<lang>-IN,en-IN`, `format=transcribe` | Real speech mixes English in; transcribe mode returns amounts as digits in every language. Gnani does **not** support Odia |
| Gnani `timbre-v3.0`, voice Shivani | One voice speaks all 10 languages (v2.5 voices are Hindi/English only) |
| Hindi defaults to Devanagari; Hinglish is a separate choice (`hn`) | Payment apps do the same; older Hindi readers read Devanagari, Hinglish suits people who type in Roman letters |
| Pay card: QR from another phone + UPI ID/number to copy first, "open UPI app" demoted | NPCI OC 76A blocks P2P intent links; gallery QR capped at ₹2,000 for P2P |
| Bank-registered name check on the pay card | From mid-2025 UPI apps show the bank name; a mismatch is the moment to stop |
| "cash" closes a payment as paid in cash | 98.5% of domestic workers are paid in cash (YUVA survey) |
| Scam warning order: fact and action, "not your fault", call family, 1930 | Fraud-awareness research: shame stops people reporting |
| Scam detection in other scripts uses combinations (police + amount, parcel + police, trading + profit) | Single words like "police" or "electricity" appear in normal expense talk |
| Family contact (name, phone) stored in the profile; undo leaves it alone | Undo restores pension fields only |
| Browser records WAV itself | Gnani doesn't accept WebM (Chrome's default) |
| WhatsApp channel built as a simulator first (30 Nov), then merged into `main` for Round 2 | No Meta account needed to build and test it; with no keys, typed WhatsApp messages still work and the main screen is unchanged |
| WhatsApp buttons carry the reply number (`haan@4`) | WhatsApp keeps old buttons tappable; a stale "Haan" must not confirm a newer question |
| WhatsApp pay: UPI ID first as its own message, then the QR | Same phone, so no second phone to scan with, and a gallery QR is capped at ₹2,000 |
| ffmpeg converts voice notes (OGG/Opus ↔ WAV) | Gnani takes WAV; WhatsApp only shows a voice-note bubble for OGG/Opus |

## Measured (29 Nov 2026)

- Gnani speech-to-text ~0.3 s (1.5 s on a cold connection, hence the early connection at startup)
- Gnani voice reply: short ~0.65 s, long ~1.4 s; replies are spoken one sentence at a time
- Code steps under 10 ms; rule-handled turn ~0.4 s end to end on the server; Gemini fallback ~2 s

## Layout

- `server.js`: Express server; voice proxy (`/api/stt`, `/api/tts`), `/api/turn`, `/api/summary`, `/api/helpers/:role`, `/api/family`, `/shared-i18n.js`
- `src/hinglish.js`: Devanagari → Latin, Indian numbers, intents, scam guard (pure functions)
- `src/i18n.js`: replies in each language, word lists for other scripts (`NATIVE`), scam message groups
- `src/ledger.js`: JSON store and all maths (dues, balance, safe-to-spend, undo)
- `src/turn.js`: the conversation (pending questions, confirm, replies, UPI QR, Gemini fallback)
- `src/gnani.js`, `src/audio.js`, `src/whatsapp.js`: speech calls, ffmpeg conversions, the WhatsApp channel (prototype)
- `public/`: browser screen, mic recorder, voice with fallback; `whatsapp.html` is the WhatsApp simulator (`/whatsapp`)
- `test/`: `npm test` (node:test, no dependencies)

## Known limits

- Several-items sentences skip the "7 ya 60?" check for each item (still read back before saving); advances and days off go one at a time
- Jeevan Pramaan window is 1 Oct to 30 Nov for everyone; age (80+ starts 1 Oct) isn't asked
- Safe-to-spend treats today's helper dues as the month's remaining bills
- Browser speech recognition needs Chrome/Edge and an internet connection
- Not yet tested on a real phone microphone in a noisy home, or with older users ([USER-TEST.md](USER-TEST.md) is the plan)
- Translations checked by an AI reviewer, not yet by native speakers. Not covered by that review: `jeevanInfo`, `noUpi`, `needPension`, `help` (all languages) and the Hindi `sc_*` warnings
- Tamil and other languages join case endings to role names (`பால்காரர்க்கு`), which is understandable but not textbook (`பால்காரருக்கு`); a `rolesIn` form per language would fix it
- Scam phrases in other scripts are partly from bank awareness pages, partly our own; expect misses
- Gnani text-to-speech failed on some short Devanagari replies on 30 Nov ("लिख दिया।", "कितना बचा?": error 500 "No audio generated"); longer Devanagari and Roman Hinglish worked. The web app falls back to browser voice; WhatsApp sends text only for those
- WhatsApp: simulator only; no real webhook, no family alert on scam warnings, button titles over 20 characters not yet shortened
