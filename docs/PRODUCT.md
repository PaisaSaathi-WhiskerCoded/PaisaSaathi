# PaisaSaathi: product brief

**A pocket CA for your parents. They just speak, and it keeps the accounts.**

Theme: Everyday access for all · Scaler × Wispr Flow "India Runs on Voice", Round 2

## The problem

Older Indians run the household on their monthly pension. They pay the milkman, the maid, the newspaper and the chemist, mostly in cash. They keep track in a paper diary and with tick marks on a calendar, then argue over the total at the end of the month. Expense apps expect them to type into forms. Their children live in other cities and can't help every day.

Two more things make it worse:
- **Scams target exactly these people.** In 2025, 1,03,488 senior citizens reported cyber fraud with ₹4,005 crore lost (MHA reply in the Rajya Sabha).
- **The pension has to last the month, and nobody tells them whether it will.**

## Who it is for

- **Primary:** people aged 60+ who manage a pension and pay household helpers. About one in five older Indians lives alone or only with a spouse and manages money on their own (UNFPA India Ageing Report 2023).
- **Secondary:** their adult children, who set the app up and want peace of mind.

## What it does (built and working)

| They say | PaisaSaathi |
|---|---|
| "Pension aayi 28 hazaar" | Sets the month's budget and says how much they can spend per day until the next pension |
| "Doodhwale ko 60 diye", "Dawai 1,850 ki li" | Reads it back ("₹60 doodhwale ko diye. Likh doon?") and saves it on "haan" |
| "nahi, sattar" | Corrects the amount in one step |
| (speech heard as "7") | Asks "7 ya 60?" before saving |
| "Bai ne do din chhutti li" | Records the days off and works out what is owed ("₹2,800 banta hai") |
| "Doodhwale ka kitna bana?" | Amount due with the working shown: days × rate, minus days off, advances and payments |
| "Doodhwale ka hisaab karke bhej do" | Works out the amount, asks before paying, shows a UPI QR code. The PIN is entered only in their own UPI app. |
| "Kitna bacha?" | Balance, spend per day until the next pension, helpers' dues |
| "Police ne kaha paise bhejo warna arrest" | Stops everything: "Police video call par arrest nahi karti", call family, helpline 1930 |
| "Kaamwali ko dedh hazaar diye, sabzi pe sawa sau" | Several items in one sentence: one read-back with the total, one "haan" |
| "Bai ka naam Kamla hai" | Remembers helpers' names: "Kamla ko 500 advance diya" then just works |
| (October–November) | Jeevan Pramaan banner and voice help: deadline, where to do it safely, "Ho gaya" to mark it done |
| "Bete ko hisaab bhej do" | The month's summary as plain text, with a WhatsApp share button for family |
| "pichla hatao", "phir se bolo", "dheere bolo" | Undo, repeat, say it slower |

Works in Hindi, English and Hinglish, including Devanagari transcripts and Indian number words (saath, sattar, dedh sau, dhai hazaar, sawa, paune, lakh).

## Why it is different

- **It reads back every money entry before saving it.** No voice expense app we found does this, and our own test showed why it matters: speech-to-text heard *saath* (60) as **7**.
- **It knows household helpers.** Helper apps (ApnaStaff, MyGate) are tap-only; voice expense apps have no idea what a helper is. "Do din chhutti" → amount due, by voice, is new.
- **It budgets around the pension.** "Safe to spend per day" exists only in US salary apps.
- **It has a scam guard built in.** It checks combinations of words (authority + urgency + secrecy + money), and steps up from a warning to a pause to a hard stop.
- **It works without any keys or paid services.** The browser's built-in voice and built-in rules cover everything; Gnani and Gemini are optional upgrades.

## What it depends on, and what happens if it breaks

| Dependency | Used for | If it gets costly or goes down |
|---|---|---|
| Gnani (Vachana) `prisma-v3.0` / `timbre-v2.5` | Speech-to-text and voice replies in Indian languages | Switches automatically to the browser's built-in voice. Bhashini (free, government) or Whisper on the device are drop-in options. |
| Gemini `gemini-flash-lite-latest` | Understanding sentences the rules miss | Built-in rules handle the common sentences. Gemini gives up after 4 s, and anything it understands is still confirmed before saving. |
| Browser Web Speech API | Free voice input and output | Chrome/Edge only; there's a type-instead box |
| UPI payment link / QR | Handing off payments | No licence needed; we never touch money or PINs |

All money maths runs in our own code. An AI model never calculates a rupee.

## Launch plan

1. **Through the children:** "Set this up for your parents in 2 minutes", shared on family WhatsApp groups.
2. **Through communities older people already belong to:** residents' welfare associations, pensioner associations, senior citizen clubs, HelpAge India.
3. **Timing hooks:** November life-certificate (Jeevan Pramaan) season, and scam-awareness drives.
4. **Free for older people.** Later, a family plan paid by the children, or a bank or pension provider offering it to its pensioners.

## Next (finale roadmap)

- Reminders for bills and medicine refills
- Family view-only alerts, including on scam warnings
- "7 ya 60?" check for each item in a several-items sentence
- A WhatsApp voice-note or phone-call channel
- Offline queueing
- More languages, including Odia through a provider that supports it
