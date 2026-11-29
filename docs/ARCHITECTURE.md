# PaisaSaathi architecture

A voice-first money companion for older people in India. One user (prototype), Hindi/Hinglish voice, built around the monthly pension.

## Where things run

| Part | Runs in | Job |
|---|---|---|
| Mic recorder | Browser | Records 16 kHz mono WAV (Gnani doesn't accept WebM) |
| Big-text screen | Browser | Transcript, reply, amount cards, summary, UPI QR |
| Browser voice | Browser | Free fallback for speech-to-text and text-to-speech |
| Voice proxy | Server (`/api/stt`, `/api/tts`) | Forwards audio/text to Gnani; the key never reaches the browser |
| Turn brain | Server (`/api/turn`) | Understands, checks safety, confirms, calculates, replies |
| Ledger store | Server (`data/ledger.json`, a Docker volume) | Pension, helpers, entries, helper events |
| Gnani (Vachana) | Outside, optional | Speech-to-text `prisma-v3.0`, text-to-speech `timbre-v2.5` |
| Gemini | Outside, optional | Fallback understanding when the rules aren't confident |

## One voice turn

1. **Listen**: tap to start and stop; stops itself at 25 s.
2. **Transcribe**: Gnani, or the browser if there's no key or Gnani fails. Output may be in Devanagari.
3. **Understand**:
   - **Normalize**: Devanagari digits and words → rough Latin; Indian number words (saath 60, sattar 70, dedh sau 150, dhai hazaar 2,500, sawa / paune, lakh).
   - **Rules**: work out what the user wants (intent).
   - **Gemini**: only if the rules fail and a key is set. Its output must follow a fixed format that the code checks.
4. **Safety check**: scam guard on every turn, before anything else. It scores word combinations and steps up from a soft warning to a pause to a hard stop.
5. **Confirm**: every write is read back ("₹60 doodhwale ko, likh doon?"). "Haan" saves; "nahi, sattar" corrects in one step; a confusable amount gets "7 ya 60?".
6. **Calculate and save**: all maths in code (balance, safe-to-spend per day, helper dues).
7. **Reply**: Hinglish templates filled with the real numbers.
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
| `pay_helper` | "Doodhwale ka hisaab karke bhej do" → UPI QR |
| `confirm` / `deny` / correction | "haan", "nahi", "nahi, sattar" |
| `undo`, `repeat`, `slower` | "pichla hatao", "phir se bolo", "dheere bolo" |

## Data (`data/ledger.json`)

- `profile`: `pension`, `pensionDay`, `pensionReceivedAt`
- `helpers[]`: `id`, `name`, `role`, `rateType` (`daily` or `monthly`), `rate`, `upiId`
- `helperEvents[]`: `helperId`, `type` (`absent` or `advance`), `date`, `days`, `amount`
- `entries[]`: `id`, `ts`, `amount`, `payee`, `helperId`, `category`, `method`, `text`

## Principles

1. **Code calculates, the AI model only understands.** No AI-generated number ever reaches the user.
2. **Rules first, AI as fallback.** Works with no keys, costs nothing, and the demo behaves the same every time.
3. **Read back every write.** No competitor does this. Gnani once heard *saath* (60) as 7.
4. **The safety check runs before everything else, every turn.**
5. **Every outside service has a fallback:** Gnani → browser voice, Gemini → rules.
6. **No audio is stored.** Only the text of what was said is kept with each entry.
7. **Never ask for a PIN or OTP, and never move money.** UPI payment links hand off to the user's own UPI app.
