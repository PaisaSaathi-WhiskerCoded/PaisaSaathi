<p align="center">
  <img src="docs/assets/banner.svg" alt="PaisaSaathi: a voice-first pension money companion. Say it, hear it back, then it's saved." width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/run-docker%20compose%20up-17140F?style=flat-square&labelColor=E8620F" alt="Run with docker compose up" />
  <img src="https://img.shields.io/badge/API%20keys-not%20needed-0F6B4C?style=flat-square&labelColor=17140F" alt="No API keys needed" />
  <img src="https://img.shields.io/badge/languages-10-D8F26B?style=flat-square&labelColor=17140F" alt="10 languages" />
  <img src="https://img.shields.io/badge/tests-42%20passing-0F6B4C?style=flat-square&labelColor=17140F" alt="42 tests passing" />
  <img src="https://img.shields.io/badge/node-20%2B-5E574B?style=flat-square&labelColor=17140F" alt="Node 20 or newer" />
</p>

<p align="center">
  <a href="https://paisasaathi.onrender.com"><img src="https://img.shields.io/badge/try%20it%20live-paisasaathi.onrender.com-E8620F?style=for-the-badge&labelColor=17140F" alt="Try it live at paisasaathi.onrender.com" /></a>
  <a href="https://youtu.be/-JMhquI5ypU"><img src="https://img.shields.io/badge/watch%20the%20demo-3%20min%20video-0F6B4C?style=for-the-badge&labelColor=17140F" alt="Watch the 3-minute demo video on YouTube" /></a>
</p>

<p align="center">
  <a href="https://paisasaathi.onrender.com"><b>Live demo</b></a> ·
  <a href="https://youtu.be/-JMhquI5ypU"><b>Demo video</b></a> ·
  <a href="#-quick-start"><b>Quick start</b></a> ·
  <a href="#-what-they-say"><b>What they say</b></a> ·
  <a href="#-how-one-turn-works"><b>How it works</b></a> ·
  <a href="#-paying-a-helper"><b>Payments</b></a> ·
  <a href="#-scam-guard"><b>Scam guard</b></a> ·
  <a href="#-docs"><b>Docs</b></a> ·
  <a href="#-team"><b>Team</b></a>
</p>

---

India has 14.9 crore people aged 60 or older ([UNFPA, 2023](docs/PRODUCT.md#the-evidence)). Many run the house on a monthly pension and a paper diary: the milkman, the maid, the medicines, the electricity bill. **PaisaSaathi lets them just say it**, in their own language, and keeps the accounts for them.

> 🗣️ *"Doodhwale ko 60 diye"* → 🟢 *"₹60 doodhwale ko diye. Likh doon?"* → *"Haan"* → **saved**.

Nothing is saved until they hear it back and say yes. All the money maths is done in code, not by an AI model. Before anything else, every sentence is checked for scams.

**Theme:** Everyday access for all.

## 📱 The screens

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/assets/screen-home.png" alt="Home screen: ₹25,000 left, ₹833 a day until the next pension, Jeevan Pramaan reminder" width="200" /></td>
    <td align="center" width="25%"><img src="docs/assets/screen-readback.png" alt="Read-back in Hindi: लिख दूँ? ₹60 दूधवाले को दिए, with yes and no buttons" width="200" /></td>
    <td align="center" width="25%"><img src="docs/assets/screen-pay.png" alt="Payment card: ₹3,000 to Kamla, a UPI QR, UPI ID and number to copy, bank-name check" width="200" /></td>
    <td align="center" width="25%"><img src="docs/assets/screen-scam.png" alt="Scam warning for a fake police arrest call, with buttons to call family and the 1930 helpline" width="200" /></td>
  </tr>
  <tr>
    <td align="center"><b>Home</b><br /><sub>What's left, and how much a day</sub></td>
    <td align="center"><b>Read back</b><br /><sub>Nothing saved without a yes</sub></td>
    <td align="center"><b>Pay a helper</b><br /><sub>QR, UPI ID and a name check</sub></td>
    <td align="center"><b>Scam guard</b><br /><sub>Stop, call family, call 1930</sub></td>
  </tr>
</table>

## 🚀 Quick start

### Watch the demo

**https://youtu.be/-JMhquI5ypU** (under 3 minutes)

### Try it live

**https://paisasaathi.onrender.com** · WhatsApp simulator: **https://paisasaathi.onrender.com/whatsapp**

> [!IMPORTANT]
> - Use **Chrome or Edge** for the mic; typing works in any browser.
> - It runs on Render's free plan, so **the first visit after a quiet spell can take up to a minute** to wake up.
> - The live demo runs **without API keys** (browser voice and built-in rules), so WhatsApp voice notes need a local run with a Gnani key.
> - It's a single-user prototype: **everyone on the live demo shares one ledger**, and it resets when the service redeploys.

### Run it yourself

```bash
docker compose up --build
```

Then open **http://localhost:3000** in **Chrome or Edge**, tap the orange mic and speak. You can also tap *Likh kar bhejiye* to type instead.

> [!TIP]
> **No `.env` file and no API keys are needed.** Without keys, the app uses the browser's own speech recognition and voice, plus built-in rules for understanding. The status line at the bottom of the Hisaab tab says which mode is on.

<details>
<summary><b>Run without Docker</b></summary>

```bash
npm install
npm start      # http://localhost:3000
npm test       # 42 tests, node:test
```

Data is saved in `data/ledger.json` (a Docker volume when running in Docker).
</details>

> [!NOTE]
> **WhatsApp (prototype):** open **http://localhost:3000/whatsapp** for a simulator of PaisaSaathi on WhatsApp: voice notes in and out, Haan/Nahi buttons, the UPI QR and scam warnings. No WhatsApp account is used yet. Voice notes need a Gnani key and ffmpeg (included in the Docker image). How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#whatsapp-channel-prototype).

## 💬 What they say

A language picker opens on the first visit; the 🌐 button changes it later. Examples in Hinglish:

| They say | PaisaSaathi does |
|---|---|
| *"Pension aayi 28 hazaar"* | Sets this month's budget |
| *"Doodhwale ko 60 diye"* | Reads it back (*"₹60 doodhwale ko diye. Likh doon?"*) and saves it on *"haan"* |
| *"Nahi, sattar"* | Corrects the amount to ₹70 in one step |
| *"Bai ne do din chhutti li"* | Records the helper's days off, then works out what they're owed |
| *"Kitna bacha?"* | Gives the balance and how much they can spend each day until the next pension |
| *"Bai ka hisaab karke bhej do"* | Works out the amount and shows a UPI QR. The PIN is entered only in their own UPI app |
| *"Cash diya"* | Records the payment as cash |
| *"Police ne kaha paise bhejo warna arrest"* | **Stops them**: explains the scam, offers a button to call family, and gives the 1930 helpline |
| *"Pichla hatao"* · *"Phir se bolo"* · *"Dheere bolo"* | Undoes the last entry · repeats the reply · speaks slower |

### 🌐 10 languages

| हिंदी | Hinglish | English | বাংলা | मराठी | தமிழ் | తెలుగు | ಕನ್ನಡ | മലയാളം | ગુજરાતી | ਪੰਜਾਬੀ |
|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Hindi | Hindi in Roman letters | English | Bengali | Marathi | Tamil | Telugu | Kannada | Malayalam | Gujarati | Punjabi |

Replies, screen labels, helper names and scam warnings are all in the chosen language.

## 🔁 How one turn works

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Mukta, Segoe UI, sans-serif','primaryColor':'#FBF5EA','primaryTextColor':'#17140F','primaryBorderColor':'#17140F','lineColor':'#E8620F','edgeLabelBackground':'#FBF5EA'}}}%%
flowchart TB
  A(["🎙️ Tap and speak"]):::mic --> B["Speech to text<br/><sub>Gnani · browser fallback</sub>"]
  B --> C{"Scam check<br/>runs first"}:::scam
  C -->|danger| W[["🛑 Stop · call family · 1930"]]:::scam
  C -->|safe| D["Understand<br/><sub>rules, then Gemini only if they miss</sub>"]
  D --> E{{"🟢 Likh doon?<br/>read back"}}:::read
  E -->|"nahi, sattar"| D
  E -->|haan| F[("Save<br/><sub>maths in code</sub>")]:::save
  F --> G(["🔊 Spoken reply"]):::ink

  classDef mic fill:#E8620F,stroke:#E8620F,color:#FFFFFF
  classDef scam fill:#FBD9D2,stroke:#8A2A17,color:#8A2A17
  classDef read fill:#DDF0E6,stroke:#0F6B4C,color:#0F6B4C
  classDef save fill:#D8F26B,stroke:#17140F,color:#17140F
  classDef ink fill:#17140F,stroke:#E8620F,stroke-width:2px,color:#FBF5EA
```

A turn takes about **1 to 1.8 seconds** (measured 29 Nov 2026): speech-to-text about 0.3 s, a spoken reply 0.65 to 1.4 s, and the code steps under 10 ms. The first sentence is spoken first, and the card appears before the audio.

## 💸 Paying a helper

NPCI circular **OC 76A** blocks "open UPI app" links for person-to-person payments, so a simple pay button usually fails for a maid or a milkman. PaisaSaathi is built around how UPI works today:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Mukta, Segoe UI, sans-serif','actorBkg':'#FBF5EA','actorBorder':'#E8620F','actorTextColor':'#17140F','actorLineColor':'#E8620F','signalColor':'#E8620F','signalTextColor':'#17140F','noteBkgColor':'#D8F26B','noteBorderColor':'#17140F','noteTextColor':'#17140F','sequenceNumberColor':'#FFFFFF'}}}%%
sequenceDiagram
  autonumber
  participant U as 👵 Older user
  participant P as 🟠 PaisaSaathi
  participant A as 📱 Their UPI app
  participant H as 🧹 Kamla (helper)
  rect rgb(251, 245, 234)
  U->>P: "Bai ko 3000 bhej do"
  P-->>U: "Kamla ko ₹3,000 bhejun?"
  U->>P: "Haan"
  P-->>U: QR · UPI ID and number · "app should show KAMLA DEVI"
  U->>A: Scan from another phone, check the name, enter PIN
  A->>H: ₹3,000
  U->>P: "Haan, bhej diya" (or "cash diya")
  P->>P: Saved as paid, by UPI or cash
  Note over P,A: Never touches money, PINs or OTPs
  end
```

- **QR first:** scan it from another phone, or copy the UPI ID or number.
- **Name check:** UPI apps show the bank-registered name (OC 101A). PaisaSaathi says which name to expect, and to stop if it's different.
- **Limit warning:** a QR opened from the same phone's gallery is capped at ₹2,000 for person-to-person payments.
- **Cash counts:** *"cash diya"* records it, because most household helpers are still paid in cash.

## 🚨 Scam guard

Every sentence is checked **before** anything else, in every language and script. The check looks for combinations of words (authority plus urgency or secrecy plus money, PIN plus receive, parcel plus police), not single words, which keeps false alarms down.

| 🛑 Stop now | ⚠️ Warn and explain |
|---|---|
| Fake police or CBI "digital arrest" | KYC update calls |
| Someone asks for an OTP | "Your electricity will be cut tonight" |
| "Enter your PIN to receive money" | Trading or money-doubling offers |
| Screen-sharing or remote-access apps | "I sent money by mistake, send it back" |
| "Don't tell anyone" plus authority or money | Lottery and prize messages |
| | Pension or Jeevan Pramaan "update" calls |
| | "Your relative is in trouble, send money" |

The warning is always in the same order: **what's true** → **what to do** → *"this can happen to anyone"* → a **call family** button (once a family number is saved) and the **1930** cyber-crime helpline.

## 🧱 Architecture

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Mukta, Segoe UI, sans-serif','primaryColor':'#FFFFFF','primaryTextColor':'#17140F','primaryBorderColor':'#17140F','lineColor':'#E8620F','edgeLabelBackground':'#FBF5EA'}}}%%
flowchart LR
  MIC["📱 Mic recorder<br/><sub>browser · 16 kHz WAV</sub>"] --> V["🐳 /api/stt · /api/tts<br/><sub>voice proxy, keys stay on the server</sub>"]
  V <--> G["Gnani Vachana<br/><sub>optional</sub>"]:::ext
  V -.->|no key or outage| BV["Browser voice<br/><sub>free fallback</sub>"]:::soft
  UI["📱 Big-text screen<br/><sub>browser · public/app.js</sub>"] <--> T["🐳 /api/turn<br/><sub>scam check → rules → read back → maths</sub>"]:::brain
  T <--> L[("data/ledger.json")]:::save
  T -.->|only if the rules miss| M["Gemini<br/><sub>optional</sub>"]:::ext

  classDef brain fill:#17140F,stroke:#E8620F,stroke-width:2px,color:#FBF5EA
  classDef save fill:#D8F26B,stroke:#17140F,color:#17140F
  classDef ext fill:#FBF5EA,stroke:#E8620F,color:#17140F,stroke-dasharray:4 3
  classDef soft fill:#DDF0E6,stroke:#0F6B4C,color:#0F6B4C
```

**Principles**

1. **Code calculates; the AI model only understands.** No AI-generated number ever reaches the user.
2. **Rules first, AI as a fallback.** It works with no keys, costs nothing, and behaves the same every time.
3. **Read back every write.** Speech-to-text once heard *saath* (60) as 7.
4. **The scam check runs first, every turn.**
5. **Every outside service has a fallback:** Gnani → browser voice, Gemini → rules.
6. **No audio is stored.** Only the text of what was said is kept with each entry.
7. **Never ask for a PIN or OTP, and never move money.**

<details>
<summary><b>Project layout</b></summary>

```text
PaisaSaathi/
├── server.js            Express server: /api/turn, /api/stt, /api/tts, /api/summary
├── src/
│   ├── turn.js          One conversation turn: scam check, intent, read-back, replies
│   ├── hinglish.js      Rules: numbers ("dedh sau" = 150), intents, scam patterns
│   ├── ledger.js        Pension, helpers, entries; balance and dues maths
│   └── i18n.js          Reply templates and word lists for 10 languages
├── public/
│   ├── index.html       Big-text screen and styles
│   ├── app.js           Screen logic, cards, payments UI
│   ├── voice.js         Gnani or browser voice
│   ├── recorder.js      16 kHz WAV mic recorder
│   └── i18n.js          Screen labels for 10 languages
├── test/                42 tests (node --test)
├── docs/                Product, architecture, features, user test
├── Dockerfile
├── docker-compose.yml
└── .env.example         Every variable, all optional
```
</details>

## 🔑 Optional keys

Copy `.env.example` to `.env` and fill in any of these. All are optional.

| Variable | What it does | Default |
|---|---|---|
| `PORT` | Server port | `3000` |
| `GNANI_API_KEY` | Gnani (Vachana) speech-to-text and text-to-speech for Indian languages | empty: browser voice |
| `GNANI_BASE_URL` | Gnani API address | `https://api.vachana.ai` |
| `GNANI_STT_MODEL` | Speech-to-text model (the chosen language, mixed with English) | `prisma-v3.0` |
| `GNANI_TTS_MODEL` / `GNANI_TTS_VOICE` | Spoken reply model and voice; `timbre-v3.0` voices speak all 10 languages | `timbre-v3.0` / `Shivani` |
| `GEMINI_API_KEY` | Fallback understanding for sentences the rules don't catch | empty: rules only |
| `GEMINI_MODEL` | Gemini model name | `gemini-flash-lite-latest` |

> [!NOTE]
> Gemini only interprets the sentence. The money maths is always done in code, and every entry is read back before it is saved.

## 📚 Docs

| Doc | What's in it |
|---|---|
| [Product brief](docs/PRODUCT.md) | The problem, the evidence, users, risks, launch plan |
| [Architecture](docs/ARCHITECTURE.md) | Every part, one voice turn step by step, the data model |
| [Features](docs/FEATURES.md) | Researched feature list with tiers and sources |
| [User test kit](docs/USER-TEST.md) | Testing with 5 people aged 60+: four tasks and a pass bar |
| [Project memory](docs/MEMORY.md) | Decisions made and known limits |

## 👥 Team

**Team Whisker Coded**

- **Roushan Sharma**
- **Sanskriti Singh**

---

<p align="center">
  <sub>Built by <b>Team Whisker Coded</b> for <b>India Runs on Voice</b> · Everyday access for all</sub><br />
  <sub>A pension diary they can simply talk to.</sub>
</p>
