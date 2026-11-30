# PaisaSaathi architecture

A voice-first money companion for older people in India. One user (prototype), voice in 10 Indian languages plus Hinglish, built around the monthly pension.

## Where things run

| Part | Runs in | Job |
|---|---|---|
| Mic recorder | Browser | Records 16 kHz mono WAV (Gnani doesn't accept WebM) |
| Big-text screen | Browser | Transcript, reply, amount cards, summary, UPI QR |
| Browser voice | Browser | Free fallback for speech-to-text and text-to-speech |
| Voice proxy | Server (`/api/stt`, `/api/tts`) | Forwards audio/text to Gnani; the key never reaches the browser |
| Turn brain | Server (`/api/turn`) | Understands, checks safety, confirms, calculates, replies |
| Ledger store | Server (`data/ledger.json`, a Docker volume) | Pension, helpers, entries, helper events |
| Gnani (Vachana) | Outside, optional | Speech-to-text `prisma-v3.0`, text-to-speech `timbre-v3.0` (voice Shivani speaks all 10 languages) |
| Gemini | Outside, optional | Fallback understanding when the rules aren't confident |

## One voice turn

1. **Listen**: tap to start and stop; stops itself at 25 s.
2. **Transcribe**: Gnani (in the chosen language mixed with English, `format=transcribe` so amounts come back as digits), or the browser if there's no key or Gnani fails.
3. **Understand**:
   - **Normalize**: Devanagari digits and words → rough Latin; Indian number words (saath 60, sattar 70, dedh sau 150, dhai hazaar 2,500, sawa / paune, lakh).
   - **Rules**: work out what the user wants (intent). Other scripts are matched with word lists in `src/i18n.js` (`NATIVE`).
   - **Gemini**: only if the rules fail and a key is set. Its output must follow a fixed format that the code checks.
4. **Safety check**: scam guard on every turn, before anything else. It looks for word combinations (authority + urgency/secrecy + money, PIN + receive, parcel + police…) in every script, for 12 scam types. The warning says what is true and what to do, then "this can happen to anyone", then a button to call family and the 1930 helpline.
5. **Confirm**: every write is read back ("₹60 doodhwale ko, likh doon?"). "Haan" saves; "nahi, sattar" corrects in one step; a confusable amount gets "7 ya 60?".
6. **Calculate and save**: all maths in code (balance, safe-to-spend per day, helper dues).
7. **Reply**: templates in the user's language (`src/i18n.js`) filled with the real numbers; screen labels come from `public/i18n.js`.
8. **Speak**: the first sentence is spoken first, common phrases are cached, and the card shows before the audio.

Measured latency (29 Nov 2026): speech-to-text ~0.3 s, short spoken reply ~0.65 s, long ~1.4 s, code steps under 10 ms. So a typical turn takes about 1–1.8 s.

## What the user can say

| Intent | Example |
|---|---|
| `set_pension` | "Pension aayi, 28 hazaar" |
| `set_rate` | "Doodhwale ko 60 roz dete hain", "Bai ki salary 4000 mahina" |
| `log_expense` | "Doodhwale ko 60 diye", "Dawai 1,850 ki li" |
| `helper_absent` | "Bai ne do din chhutti li", "Aaj doodhwala nahi aaya" |
| `helper_advance` | "Bai ko 500 advance diya" |
| `query_balance` | "Kitna bacha?" |
| `query_spend` | "Doodh pe kitna gaya?" |
| `query_dues` | "Doodhwale ka kitna bana?" |
| `pay_helper` | "Doodhwale ka hisaab karke bhej do" → UPI QR (scan from another phone), UPI ID / number to copy, bank-name check; "haan" or "cash diya" records it |
| `confirm` / `deny` / correction | "haan", "nahi", "nahi, sattar" |
| `undo`, `repeat`, `slower` | "pichla hatao", "phir se bolo", "dheere bolo" |

## Data (`data/ledger.json`)

- `profile`: `pension`, `pensionReceivedAt`, `jeevanPramaanYear`, `familyName`, `familyPhone`
- `helpers[]`: `role`, `name`, `nickname`, `rateType` (`daily` or `monthly`), `rate`, `upiId`, `upiPhone`, `bankName`
- `helperEvents[]`: `helperId` (the role), `type` (`absent` or `advance`), `date`, `days`, `amount`
- `entries[]`: `id`, `ts`, `amount`, `helperId` (the role), `category`, `method` (`upi` or `cash`), `text`

## Principles

1. **Code calculates, the AI model only understands.** No AI-generated number ever reaches the user.
2. **Rules first, AI as fallback.** Works with no keys, costs nothing, and the demo behaves the same every time.
3. **Read back every write.** No competitor does this. Gnani once heard *saath* (60) as 7.
4. **The safety check runs before everything else, every turn.**
5. **Every outside service has a fallback:** Gnani → browser voice, Gemini → rules.
6. **No audio is stored.** Only the text of what was said is kept with each entry.
7. **Never ask for a PIN or OTP, and never move money.** The user pays in their own UPI app.
8. **Payments follow today's UPI rules.** NPCI OC 76A blocks "open app" links for person-to-person payments, so the QR (from another phone) and the typed UPI ID come first; a QR shared from the gallery is capped at ₹2,000.

## Languages

- Replies: `src/i18n.js`, one block per language (`hi` Devanagari, `hn` Hinglish, `en`, `bn`, `mr`, `ta`, `te`, `kn`, `ml`, `gu`, `pa`). Missing keys fall back to English. The browser loads the same file for helper and category names.
- Screen labels: `public/i18n.js`. Helper setup labels are only in Hindi, Hinglish and English (set up by family).
- Speech: Hinglish uses the Hindi speech locale (`hi-IN`).
- Role names: `roles` is the standalone label; `rolesIn` (only Marathi so far) is the form used inside sentences before ला/चे.
- An AI reviewer checked the translations against the English source (meaning, आप-style respect, gender-neutral verbs, money words, natural speech, grammar around `{name}`); 79 fixes were applied, each checked to keep its placeholders. Native speakers have not reviewed them yet.

## WhatsApp channel (prototype)

Older people already send WhatsApp voice notes, so the same conversation runs there too. Today it is a **simulator only**: `/whatsapp` plays the part of WhatsApp and no WhatsApp account is used.

```text
voice note (OGG/Opus) ─► ffmpeg → 16 kHz WAV ─► Gnani speech-to-text ─┐
typed text / button tap ─────────────────────────────────────────────┼─► same turn brain (scam check, read-back, maths)
                                                                      │
replies ◄─ text · Haan/Nahi buttons · UPI QR image · voice note ◄─────┘ (Gnani WAV → ffmpeg → OGG/Opus)
```

- `src/whatsapp.js`: `handle(from, message)` → the messages to send back. Provider-neutral, so a Meta Cloud API webhook can call it later and map the shapes to Graph API calls.
- One ledger per phone number (`data/whatsapp/<number>.json`); language per number in `data/whatsapp/users.json`.
- First message: a language menu (11 options). "language" (or भाषा, மொழி…) opens it again.
- Read-backs come as reply buttons that send the same words as the web app's buttons (`haan`, `nahi`, `cash`).
- Old buttons stay tappable in WhatsApp, so each reply is numbered and its buttons carry the number (`haan@4`). A tap on an old question re-sends the current one instead of answering it.
- Paying a helper: the UPI ID and number come as separate messages (a long-press copies just that value), then the QR. In WhatsApp the person is on the same phone, and a QR opened from the gallery is capped at ₹2,000, so copying the UPI ID is the main path.
- Scam warnings give the family number and 1930 as tappable numbers.
- Voice in, voice out: a voice note gets a spoken reply; typed messages get text only. Voice needs a Gnani key and ffmpeg (installed in the Docker image); without them, typed messages still work.
- `src/gnani.js`: speech calls shared by the web app and WhatsApp. `src/audio.js`: ffmpeg conversions.

**Not built yet:** the real Meta Cloud API webhook (a verified business number, a public HTTPS URL), sending a scam alert to the family member's WhatsApp (needs an approved message template), and the 20-character limit on button titles (some languages' "Cash" label is longer).
