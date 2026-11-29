# PaisaSaathi: every feature worth considering (research, 29 Nov 2026)

Four parallel research passes: competitor apps, pensioner needs and government systems, scams and UPI safety, and voice UX for older users plus Indian voice tech. Vendor claims are marked as such. **[V]** = verify before you say it in the demo or deck.

**Tiers**
- **P0**: build for the 30 Nov submission. This is the core flow and the demo.
- **P1**: stand-out features. Build if time allows; each is small.
- **P2**: finale roadmap. Put it in the deck, don't build it now.
- **AVOID**: regulated advice or impossible without a licence.

Effort (rough): S = under 1 hour, M = 1–3 hours, L = more than 3 hours.

---

## 1. Talking to it (voice core)

| Tier | Feature | What the user says / sees | Why | Effort |
|---|---|---|---|---|
| ✅ Done | Speech-to-text and text-to-speech via Gnani, with browser fallback | Tap, speak, hear the reply | Brief requires voice as the main input | – |
| P0 | **Indian number parser** | "saath" 60, "sattar" 70, "dedh sau" 150, "dhai hazaar" 2,500, "sawa sau" 125, "paune do sau" 175, "2 hazaar", "1,860", Devanagari digits ०–९, "lakh" | Speech-to-text writes Hindi numbers as words, digits, or Devanagari; fraction words are fixed values, so a mistake changes the money | M |
| P0 | **Read back before saving** | "₹60 doodhwale ko, likh doon?" → "haan" / "nahi, sattar" | Google's conversation guidelines say to confirm actions that are hard to undo and to allow correction in one turn. **No competitor documents a read-back step.** | M |
| P0 | **Clarify when unsure** | "7 ya 60?" when an amount is ambiguous or unusual for that payee | We saw Gnani turn *saath* into **7** in testing; studies say the assistant should start the recovery itself | S |
| P0 | **Undo / correct** | "galat hai", "pichla hatao" (delete the last entry) | Older users make frequent intent errors | S |
| P0 | **Tap-to-talk, tap-to-stop, never cut them off** | Big pulsing "Sun raha hoon…" | Older adults speak slowly; fixed listening windows interrupt them; they distrust wake words | ✅ partly |
| P0 | **Slower speech and replay** | Reply at 0.85–0.9× speed; "phir se bolo" (say it again), "dheere bolo" (say it slower) | Fast voices are the top complaint from older users | S |
| P1 | **Several entries in one sentence** | "Kaamwali ko dedh hazaar, sabzi pe sawa sau" → 2 entries | Only one competitor (WalletGPT) does this | M |
| P1 | **Start with an example prompt; at most 3 options** | "Boliye, jaise 'sabziwale ko 40 diye'" | Amazon's Alexa guide caps choices at 3 | S |
| P1 | **Everything shown on screen too** | Big transcript, ₹ in large digits, buttons ≥ 48 px, high contrast, vibration on start and on save | Covers hearing loss and noisy homes; WCAG 2.2 / GIGW 3.0 | S |
| P1 | **Replies in the user's own language mix** | Reply in Hinglish when they speak Hinglish | Code-mixing is the core difficulty in Indian voice AI | S |
| P2 | Live speech-to-text over a stream (Gnani WebSocket) for lower delay | – | Cuts waiting time | L |
| P2 | Other channels: WhatsApp voice notes, phone line / missed call | – | NPCI already does phone-line and missed-call payments (UPI 123PAY, Hello! UPI) | L |

## 2. Pension and monthly budget (the core money logic)

| Tier | Feature | What the user says / sees | Why | Effort |
|---|---|---|---|---|
| P0 | **Pension sets the budget** | "Pension aayi, 28 hazaar" | No other app found builds the budget around the pension cycle | S |
| P0 | **Voice ledger for cash and UPI** | "Dawai 1,850 ki li", "Bijli ka bill 900 bhara" | Other apps that read bank SMS miss cash; voice apps ignore UPI | M |
| P0 | **"Kitna bacha?" plus safe-to-spend** | "₹14,200 bacha, 1 tareekh tak ₹1,100 roz" (₹1,100 a day until the 1st) | Copilot and PocketGuard do "safe to spend" only for US salaries | S |
| P0 | **Spending questions** | "Is mahine doodh pe kitna gaya?", "Dawai pe kitna?" | Memory support; Ask Google Pay does this but only from Google Pay history | M |
| P1 | **"Should I buy this?" check** | "₹8,000 ka mixer le loon?" → shows what's left after fixed dues; the user decides | Like Cleo's "Can I afford it?"; explains, never decides | S |
| P1 | **Overspend warning** | "Is hafte kharcha 30% zyada hai" (this week's spending is 30% higher) | Voicash and Copilot have pace alerts | S |
| P1 | **Recurring dues list** | "Kisko dena baaki hai?" → at most 3 items | Forgetting payments is a documented pain point | S |
| P1 | **Cash wallet** | "ATM se 5,000 nikale", then "ghar mein cash kitna?" | Older people still handle a lot of cash | S |
| P1 | **Pension check** | "Pension 27,400 aayi" → "pichle mahine se 600 kam hai" (₹600 less than last month) | Banks must send pension slips; differences go unnoticed | S |
| P1 | **Lending between people** | "Sharma ji ko 2,000 udhaar diye" (lent 2,000 to Sharma ji) → reminder | Shop ledger apps exist; personal ones don't | S |
| P2 | Arrears added as "expected income" when the pensioners' dearness relief (DR) rises | "DR kitna badha?" | DR 60% from Jan 2026; 63% from Jul 2026 **[V]** | M |
| P2 | Read the bank's SMS (pasted) for pension credit / UPI debits | – | – | M |

## 3. Household helpers (the gap no competitor fills)

| Tier | Feature | What the user says / sees | Why | Effort |
|---|---|---|---|---|
| P0 | **Helper profiles** | Doodhwala ₹60/day, bai ₹4,000/month, akhbaar ₹350/month | Helper apps are tap-only; voice apps don't know about helpers | M |
| P0 | **Days off by voice** | "Bai ne do din chhutti li", "aaj doodhwala nahi aaya" | **Gap #1** in the competitor scan | M |
| P0 | **Month-end amount due** | "Doodhwale ka kitna bana?" → "₹1,740: 31 din − 2 chhutti × ₹60" | ApnaStaff does the maths but only by tapping | S |
| P1 | **Advances** | "Kamla ko 500 advance diya" → deducted at month end | ApnaStaff, AttendAssist, NoBrokerHood have it | S |
| P1 | **Check the helper's bill** | "Doodhwala 1,860 maang raha hai" → "Hisaab 1,740 hai, 120 zyada" (120 more than our count) | Nobody does this | S |
| P1 | **Payment slip on WhatsApp** | Share text to the helper | ApnaStaff shares slips on WhatsApp | S |
| P2 | Extra quantity ("aaj 2 litre"), monthly holidays, staff ratings | – | Milk diary apps | M |

## 4. Paying (UPI) without touching money or PINs

| Tier | Feature | What the user says / sees | Why | Effort |
|---|---|---|---|---|
| P1 | **Pay by voice with a UPI link / QR code** | "Doodhwale ka hisaab karke bhej do" → amount worked out → spoken confirm → QR code (laptop) or opens the UPI app (phone) → PIN typed in their own UPI app | Standard UPI payment link format, no licence. Links to personal UPI IDs are sometimes declined **[V]: test it**, so always show the QR code too | M |
| P1 | **Read the payee's name aloud** | "Ramesh Kumar ko ₹1,740. Yahi insaan hai?" | UPI apps reportedly must show the bank-registered name **[V]** | S |
| P1 | **Payee nicknames** | "doodhwala" = "Ramesh", UPI ID saved once | Natural speech | S |
| P2 | Coaching on UPI Circle, which lets family pay on the elder's behalf | "Beta aapke liye ₹15,000 tak bhej sakta hai" | NPCI: full mode ₹5k per payment / ₹15k a month; partial mode needs the elder's approval each time | S |
| P2 | UPI Lite guidance for small payments | Up to ₹1,000 per payment with no PIN | – | S |
| AVOID | Reading UPI history directly, running payments ourselves, holding money | – | Needs NPCI approval or an Account Aggregator licence (Account Aggregator access isn't feasible for a hackathon) | – |
| AVOID | Ever asking for the PIN or OTP by voice | – | Basic safety rule; also a selling point | – |

## 5. Scam protection (the most memorable part of the pitch)

Stats: in 2025, **1,03,488 senior citizens** reported cyber fraud with **₹4,005 crore lost**, about 4% of complaints but about 18% of the money (Home Ministry reply to the Rajya Sabha) **[V: the 18% share was an outlet's own calculation]**. Across all ages, investment scams are 77% of the money lost and digital arrest 8%.

| Tier | Scam | Words that trigger it | What PaisaSaathi says |
|---|---|---|---|
| P1 | Digital arrest | CBI / police / ED / customs + video call / parcel / "kisi ko mat batana" (don't tell anyone) | Hard stop: "Police video call pe arrest nahi karti. Call kaatiye, bete ko phone kijiye." + 1930 |
| P1 | Fake KYC / account block | "account block", "KYC update", "link", "OTP" | "Bank SMS link se KYC nahi karata. OTP kisi ko nahi." |
| P1 | "Enter your PIN to receive money" / QR trick | "paise lene ke liye PIN", "QR scan karo paise milenge" | "PIN sirf paise **bhejne** ke liye lagta hai, lene ke liye kabhi nahi." (UPI stopped person-to-person payment requests on 1 Oct 2025) |
| P1 | Electricity cut-off | "bijli kat jayegi", "officer ka number" | "Bijli company aise SMS nahi bhejti." |
| P1 | Pension / life certificate | "pension band ho jayegi", "life certificate link" | "Sirf jeevanpramaan.gov.in, bank ya CSC." (peaks in November) |
| P1 | Relative in an emergency / AI voice clone | "accident", "bail", "naya number" (new number) | "Pehle purane number pe call karein", plus a family code word |
| P1 | Investment / stock tips | "guaranteed return", "WhatsApp group", "nikalne ke liye fee" (fee to withdraw) | "Pakka munafa = dhokha." (guaranteed profit means fraud) |
| P1 | Fake customer care / screen sharing | "AnyDesk", "screen share", "Google se number" | "Koi app download mat kijiye." |
| P1 | "Sent by mistake, please refund" | "galti se paise aaye" | "Wapas mat bhejiye; bank se reversal." |
| P1 | Sextortion | "video viral kar denge" | Calm, no shame: "Paise mat dijiye, 1930 pe report." |
| P1 | Autopay trap | "₹2 trial", unknown monthly debit | Explains how to cancel a UPI autopay mandate |

**How it decides:**
- Score **combinations** of words (authority + urgency + secrecy + payment), not single words. "police" or "parcel" alone is normal talk.
- **Escalate step by step:** a soft warning, then pause and suggest calling family, then a hard stop. Allow "main jaanta hoon, aage badho" (I know, go ahead) after a pause, and log it. Never shame the user.
- **Amount checks:** confirm by voice above ₹10,000. Suggest asking a family member above ₹50,000. Flag a first-time payee, several payments in one day, round lakh amounts, and "abhi" (right now). These copy thresholds from RBI's April 2026 discussion paper. **They are proposals, not final rules.**
- **Golden hour:** if money has already gone, call 1930 or file at cybercrime.gov.in within about 60 minutes. Report suspicious calls and SMS on Sanchar Saathi's Chakshu.

| Tier | Extra safety features | Effort |
|---|---|---|
| P1 | Scam check on a message: read out or paste an SMS → risk explanation (like Carefull's ScamCheck) | M |
| P2 | Family code word set-up | S |
| P2 | "Bank app mein UPI band karein" guidance for bank self-service blocks | S |

## 6. Family (trust without giving up control)

| Tier | Feature | Why | Effort |
|---|---|---|---|
| P1 | **Weekly or monthly summary to a son or daughter on WhatsApp**, only with the user's consent | Older Indians' trust in UPI runs through family; EverSafe/Carefull "view-only trusted contact" model; nothing like it exists in India | S |
| P1 | **"Beta se karwana hai" (get my son to do this) to-do list** | Makes clear which tasks need family help | S |
| P2 | Alert family on a scam trigger or large payment | EverSafe-style | M |
| P2 | Family dashboard, view only | – | L |

## 7. Reminders and calendar (useful, cheap, very "pocket CA")

| Tier | Reminder | Rule it depends on | Effort |
|---|---|---|---|
| P1 | **Jeevan Pramaan (life certificate)** due: "Jama kiya?" (submitted?) | Age 80+ from 1 Oct, everyone else in November; Campaign 5.0 runs 1–30 Nov 2026; face authentication app | S |
| P1 | Recurring bills: electricity, phone, gas, maintenance | User-defined dates; pay through Bharat Connect (formerly BBPS) **[V name]** | S |
| P1 | Medicine refill and spending | User-defined | S |
| P2 | Savings scheme interest days | Senior Citizens' Savings Scheme 8.2%, paid quarterly on the 1st working day of Apr/Jul/Oct/Jan **[V]**; Post Office monthly income scheme 7.4% monthly; RBI floating-rate bond 8.05%, half-yearly | S |
| P2 | FD / scheme maturity 30 and 7 days before | User-defined | S |
| P2 | April: Form 121 (replaced 15H from 1 Apr 2026) to each bank | Only if tax is nil; user or CA decides **[V]** | S |
| P2 | Explain no-ITR rule for 75+ (old 194P → Form 125) | Pension + interest from the same bank only **[V]** | S |
| P2 | ITR due date 31 Jul | – | S |
| P2 | Gas cylinder Aadhaar e-KYC (biometric needed for subsidised refills since 1 Oct 2026) and refill prediction | **[V]** | S |
| P2 | Ayushman Vay Vandana prompt (70+, ₹5 lakh free health cover) | 1.14 crore cards by Feb 2026 | S |
| P2 | Re-KYC, nominee check (up to 4 nominees), RBI UDGAM search for forgotten bank deposits | **[V dates]** | S |
| P2 | "Document almari": voice-tagged pointers to pension order (PPO), CGHS card, policies (DigiLocker / UMANG) | – | M |
| P2 | Family pension document checklist | – | S |
| P2 | Daily voice check-in that reads out today's dues (also eases loneliness) | – | M |

## 8. Trust, privacy, reliability

| Tier | Feature | Why | Effort |
|---|---|---|---|
| ✅ Done | Works with no keys; label shows the voice engine (Gnani / Browser) | Judges run it with no keys | – |
| P0 | Money maths only in code, never in the AI model | Accuracy; say it in the deck | built-in |
| P0 | Parser tests (a test file of real phrases) | Shows engineering quality | S |
| P1 | Hindi consent line: "Aapki awaaz save nahi hoti" (your voice isn't saved); raw audio not stored | India's data protection rules (DPDP Rules 2025) require a plain-language notice | S |
| P1 | "Meri saari entries mita do" (delete all my entries) by voice | Control and trust | S |
| P2 | Works offline: entries queued in the browser, synced later | Poor internet; note the browser's own speech recognition needs internet anyway **[V]** | M |
| P2 | Streamed text-to-speech to avoid silence while waiting | – | M |

## 9. Avoid entirely

- Investment advice, ranking schemes, recommending insurance, choosing between the old and new tax regimes. This is regulated advice (SEBI / tax); refer to a CA.
- Asking for the PIN or OTP, holding money, moving money ourselves.
- Location tracking of older people (privacy risk, no data).
- Children's mode in this build (dilutes the story).
- Odia via Gnani (not supported; browser support is patchy).

---

## Recommended build order (to 30 Nov)

1. **P0 core:** number parser + tests, read-back / clarify / undo, pension budget, voice ledger, "kitna bacha?", helper days-off and amount due.
2. **P1 stand-outs (pick in this order):** scam guard (top 4 scams) → UPI QR pay with name read-back → family WhatsApp summary → Jeevan Pramaan banner → several entries in one sentence.
3. **Ship:** git + GitHub, fresh-clone Docker test with no keys, 3-minute video, deck as a text PDF.

## Five demo moments that land

1. "Doodhwale ko saath rupaye diye" → heard as 7 → "7 ya 60?" → "saath" → saved ₹60.
2. "Kaamwali ko dedh hazaar diye, sabzi pe sawa sau" → 2 entries: ₹1,500 and ₹125.
3. "Bai ne do din chhutti li" … "Bai ka kitna bana?" → amount due with the working shown.
4. "Doodhwale ka hisaab karke bhej do" → payee name read aloud → QR code → PIN in their own UPI app.
5. "Police wale ne bola 50,000 bhejo warna arrest" → calm hard stop, 1930, "bete ko phone karein".

## Key sources

- Competitors:
  - ApnaStaff https://mwm.ai/apps/apnastaff/6761162442
  - AttendAssist https://devravik.github.io/attendassist/household-payroll/
  - MyGate https://mygate.com/daily-help-management/
  - AiXpense https://aixpense.in
  - Ask Google Pay https://www.businesstoday.in/technology/news/story/google-pay-introduces-ai-powered-ask-google-pay-track-spending-understand-sips-and-access-more-credit-546164-2026-07-30
  - Copilot https://help.copilot.money/en/articles/6045480-dashboard-tab
  - Carefull https://www.getcarefull.com/
  - EverSafe https://eversafe.com/index7.html
  - GenWise UPI https://business-standard.com/amp/finance/news/genwise-launches-upi-payments-for-senior-citizens-with-secure-interface-124110801553_1.html
- UPI:
  - UPI Circle https://www.npci.org.in/PDF/npci/press-releases/2024/NPCI-Press-Release-RBI-Governor-Launches-Key-Digital-Payment-Initiatives-at-Global-Fintech-Festival-2024.pdf
  - Collect requests ended https://www.angelone.in/news/personal-finance/upi-collect-requests-to-end-from-october-1-what-phonepe-google-pay-paytm-users-must-know
  - Hello! UPI https://npci.org.in/what-we-do/hello-upi/product-overview
  - UPI 123PAY https://www.npci.org.in/what-we-do/upi-123pay/faqs
  - PhonePe Protect https://www.cashify.in/news/phonepe-protect-rollout-a-game-changer-in-battling-upi-scams-in-india
- Fraud:
  - Seniors 2025 https://thecsrjournal.in/over-1-lakh-senior-citizens-4-63-lakh-women-reported-financial-cyber-fraud-complaints-2025/
  - 2025 totals https://theprint.in/india/cybercrime-saw-24-spike-in-2025-indians-lost-rs-22495-crore-mainly-in-investment-scams/2859930
  - Digital arrest https://theprint.in/india/cbi-ed-police-dont-arrest-people-through-video-calls-indian-cyber-crime-coordination-centre/2299608
  - RBI April 2026 proposals https://visionias.in/current-affairs/news-today/2026-04-11/economy/rbi-proposes-new-safeguards-to-curb-rising-digital-payment-frauds
  - Chakshu https://sancharsaathi.gov.in/sfc/
- Pension and tax:
  - Life certificate campaign 5.0 https://ddindia.co.in/2026/10/nationwide-digital-life-certificate-campaign-5-to-be-held-across-2000-cities-and-districts-from-november-1/
  - Small savings rates https://stableinvestor.com/2026/09/small-savings-scheme-rates-oct-dec-2026.html/amp
  - Form 121 https://www.businesstoday.in/personal-finance/retirement-planning/story/form-15h-replaced-by-form-121-what-changes-for-senior-citizens-from-april-1-2026-523411-2026-04-01
  - Form 125 FAQ https://www.incometaxindia.gov.in/documents/d/guest/form-125-faqs
  - Vay Vandana https://www.pib.gov.in/PressReleasePage.aspx?PRID=2241085
  - LPG e-KYC https://businesstoday.in/india/story/aadhaar-authentication-mandatory-for-subsidised-lpg-refills-from-october-1-check-rules-556646-2026-09-19
- Voice UX:
  - Confirmations https://developers.google.com/assistant/conversation-design/confirmations
  - Older adults and voice assistants https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10132265/ and https://arxiv.org/html/2403.02421v3
  - Alexa design https://developer.amazon.com/fr/designing-for-voice/design-process/
  - Hindi numbers https://dev.to/tushar9802/whisper-transcribes-spoken-hindi-numbers-as-words-not-digits-so-i-made-a-library-to-convert-them-3m95
  - DPDP Rules https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
