# PaisaSaathi

A voice-first money companion for older people in India, built around their monthly pension. Instead of writing household payments in a diary, they just say them, in any of **10 languages**: Hindi (Devanagari, or Hinglish in Roman letters), English, Bengali, Marathi, Tamil, Telugu, Kannada, Malayalam, Gujarati and Punjabi. A language picker opens on first visit (🌐 button to change it). Examples in Hinglish:

- "Pension aayi 28 hazaar": sets this month's budget
- "Doodhwale ko 60 diye": logs a payment, after reading it back ("₹60 doodhwale ko diye. Likh doon?")
- "Bai ne do din chhutti li": tracks helpers' days off and works out what they're owed
- "Kitna bacha?": balance, plus how much they can spend per day until the next pension
- "Doodhwale ka hisaab karke bhej do": works out the amount and shows a UPI QR code; the PIN is entered only in their own UPI app
- Scam warnings: "Police ne kaha paise bhejo warna arrest" → stop, call family, helpline 1930

Theme: **Everyday access for all**.

## Run

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Chrome or Edge**, tap the mic and speak. You can also type in the box below the mic.

**No API keys are needed.** Without keys, the app uses the browser's built-in speech recognition and voice, plus built-in rules for understanding and all money maths. The status line at the bottom says which mode is active.

## Optional keys

Copy `.env.example` to `.env` and fill in any of these:

| Variable | What it does | Default |
|---|---|---|
| `PORT` | Server port | `3000` |
| `GNANI_API_KEY` | Gnani (Vachana) speech-to-text and text-to-speech for Indian languages | empty: browser voice |
| `GNANI_BASE_URL` | Gnani API address | `https://api.vachana.ai` |
| `GNANI_STT_MODEL` | Speech-to-text model (language comes from the user's choice, mixed with English) | `prisma-v3.0` |
| `GNANI_TTS_MODEL` / `GNANI_TTS_VOICE` | Spoken reply model and voice; `timbre-v3.0` voices speak all 10 languages | `timbre-v3.0` / `Shivani` |
| `GEMINI_API_KEY` | Fallback understanding for sentences the rules don't catch | empty: rules only |
| `GEMINI_MODEL` | Gemini model name | `gemini-flash-lite-latest` |

Gemini only interprets the sentence. All money maths is done in code, and every entry is read back for confirmation before it is saved.

## Run without Docker

```bash
npm install
npm start
npm test
```

Data is saved in `data/ledger.json` (a Docker volume when running in Docker). How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
