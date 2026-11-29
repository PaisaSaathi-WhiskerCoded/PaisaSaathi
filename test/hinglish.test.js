import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAmounts, parseDays, detectIntent, scamCheck, is, canon } from "../src/hinglish.js";

test("amounts: digits, Indian number words and fractions", () => {
  const cases = {
    "Doodhwale ko 60 diye": [60],
    "doodhwale ko saath rupaye diye": [60],
    "saat rupaye": [7],
    "sattar diye": [70],
    "dedh sau": [150],
    "dhai hazaar": [2500],
    "sawa sau": [125],
    "sawa do sau": [225],
    "paune do sau": [175],
    "do hazaar paanch sau": [2500],
    "2 hazaar": [2000],
    "2.5 lakh": [250000],
    "Dawai 1,850 ki li": [1850],
    "₹1,740 bhej do": [1740],
    "kaamwali ko dedh hazaar, sabzi pe sawa sau": [1500, 125],
    "doodhwale ka hisaab karke bhej do": [],
  };
  for (const [text, want] of Object.entries(cases)) assert.deepEqual(parseAmounts(text), want, text);
});

test("amounts: real Gnani transcripts in Devanagari", () => {
  assert.deepEqual(parseAmounts("आज दूध वाले को 7 रुपये दिए।"), [7]);
  assert.deepEqual(parseAmounts("आज कामाली बाई को 2,000 रुपये दिए।"), [2000]);
  assert.deepEqual(parseAmounts("दूध वाले को साठ रुपये दिए"), [60]);
  assert.deepEqual(parseAmounts("डेढ़ हज़ार"), [1500]);
  assert.deepEqual(parseAmounts("१८६० रुपये"), [1860]);
});

test("days are not money", () => {
  assert.deepEqual(parseAmounts("bai ne do din chhutti li"), []);
  assert.equal(parseDays("bai ne do din chhutti li"), 2);
  assert.equal(parseDays("बाई ने 3 दिन छुट्टी ली"), 3);
});

test("intents", () => {
  const cases = [
    ["Pension aayi, 28 hazaar", { intent: "set_pension", amount: 28000 }],
    ["पेंशन आई 28,000", { intent: "set_pension", amount: 28000 }],
    ["Doodhwale ko 60 diye", { intent: "log_expense", role: "milkman", amount: 60 }],
    ["आज दूध वाले को 7 रुपये दिए।", { intent: "log_expense", role: "milkman", amount: 7 }],
    ["Dawai 1850 ki li", { intent: "log_expense", category: "medicine", amount: 1850 }],
    ["Bai ne do din chhutti li", { intent: "helper_absent", role: "maid", days: 2 }],
    ["Aaj doodhwala nahi aaya", { intent: "helper_absent", role: "milkman", days: 1 }],
    ["आज दूध वाला नहीं आया", { intent: "helper_absent", role: "milkman" }],
    ["Bai ko 500 advance diya", { intent: "helper_advance", role: "maid", amount: 500 }],
    ["Doodhwale ko 60 roz dete hain", { intent: "set_rate", role: "milkman", amount: 60, rateType: "daily" }],
    ["Bai ki salary 4000 mahina", { intent: "set_rate", role: "maid", amount: 4000, rateType: "monthly" }],
    ["Kitna bacha?", { intent: "query_balance" }],
    ["कितना बचा है", { intent: "query_balance" }],
    ["Doodhwale ka kitna bana?", { intent: "query_dues", role: "milkman" }],
    ["Doodh pe kitna gaya?", { intent: "query_spend", role: "milkman" }],
    ["Dawai pe kitna kharch hua", { intent: "query_spend", category: "medicine" }],
    ["Doodhwale ka hisaab karke bhej do", { intent: "pay_helper", role: "milkman" }],
    ["pichla hatao", { intent: "undo" }],
    ["phir se bolo", { intent: "repeat" }],
    ["dheere bolo", { intent: "slower" }],
  ];
  for (const [text, want] of cases) {
    const got = detectIntent(text);
    assert.ok(got, `no intent for: ${text}`);
    for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${text} -> ${k}`);
  }
  assert.equal(detectIntent("aaj mausam accha hai"), null);
});

test("yes / no are whole words", () => {
  assert.ok(is("yes", "haan"));
  assert.ok(is("yes", "हाँ"));
  assert.ok(is("yes", "theek hai"));
  assert.ok(!is("yes", "kitna bacha hai"));
  assert.ok(is("no", "nahi, sattar"));
  assert.ok(is("no", "नहीं"));
});

test("scam guard catches scams, ignores normal talk", () => {
  const scams = {
    "Police wale ne kaha 50,000 bhejo warna arrest": "digital_arrest",
    "CBI officer video call pe hai, parcel mein drugs mile": "digital_arrest",
    "paise lene ke liye PIN daalna hai": "pin_to_receive",
    "bank wale OTP maang rahe hain": "otp_share",
    "SMS aaya account block ho jayega, KYC update karo": "kyc",
    "aaj raat bijli kat jayegi, officer ka number diya hai": "electricity",
    "pension band ho jayegi, link pe update karo": "pension_scam",
    "AnyDesk download karne bola": "remote_app",
    "pota ka accident hua, turant paise bhejo": "relative_emergency",
  };
  for (const [text, id] of Object.entries(scams)) assert.equal(scamCheck(text)?.id, id, text);
  for (const ok of ["Pension aayi 28 hazaar", "Doodhwale ko 60 diye", "bijli ka bill 900 bhara", "parcel aaya courier se", "Bai ne do din chhutti li"]) {
    assert.equal(scamCheck(ok), null, ok);
  }
});

test("canon merges spellings", () => {
  assert.equal(canon("saath"), canon("साठ"));
  assert.notEqual(canon("saath"), canon("saat"));
  assert.equal(canon("hazaar"), canon("हज़ार"));
});

test("several items in one sentence", async () => {
  const { parseItems } = await import("../src/hinglish.js");
  const items = parseItems("Kaamwali ko dedh hazaar diye, sabzi pe sawa sau");
  assert.deepEqual(items.map((i) => [i.amount, i.role, i.category]), [[1500, "maid", "helper"], [125, null, "vegetables"]]);
  assert.equal(parseItems("doodhwale ko 60 aur dawai 1,850")?.length, 2);
  assert.equal(parseItems("Dawai 1,850 ki li"), null); // a thousands comma is not a separator
  assert.equal(parseItems("Bai ko 500 advance diya, doodhwale ko 60"), null); // advance goes on its own
  assert.equal(parseItems("Doodhwale ko 60 diye"), null);
});

test("helper names, Jeevan Pramaan and sharing", async () => {
  const { skeleton } = await import("../src/hinglish.js");
  const aliases = { [skeleton("Kamla")]: "maid" };
  assert.equal(detectIntent("Kamla ko 500 diye", aliases).role, "maid");
  assert.equal(detectIntent("कमला को 500 दिए", aliases).role, "maid");
  assert.deepEqual(detectIntent("Bai ka naam Kamla hai"), { intent: "set_name", role: "maid", name: "kamla" });
  assert.equal(detectIntent("Jeevan Pramaan kab tak jama karna hai").intent, "jeevan_info");
  assert.equal(detectIntent("Jeevan Pramaan jama kar diya").intent, "jeevan_done");
  assert.equal(detectIntent("Bete ko hisaab bhej do").intent, "share");
  assert.equal(scamCheck("Jeevan pramaan kaise update karein"), null); // a question, not a scam
  assert.equal(scamCheck("Pension office se call aaya, jeevan pramaan update karna hai")?.id, "pension_scam");
});

test("scam guard in other scripts and English, without flagging normal talk", () => {
  const scams = {
    "সিবিআই অফিসার ভিডিও কলে বলছে": "digital_arrest",
    "आपके नाम पर वॉरंट है": "digital_arrest",
    "உங்கள் பார்சல் போலீஸ் பிடித்தது": "digital_arrest",
    "কেওয়াইসি না করলে অ্যাকাউন্ট বন্ধ হবে": "kyc",
    "ఆజ్ రాత్రి కరెంట్ కట్ చేస్తాం అని మెసేజ్": "electricity",
    "ট্রেডিং গ্রুপে দ্বিগুণ লাভ": "investment",
    "ભૂલથી 5000 મોકલ્યા છે, પાછા મોકલો": "mistake_refund",
    "ਤੁਹਾਡੀ ਲਾਟਰੀ ਨਿਕਲੀ ਹੈ": "lottery",
    "സ്ക്രീൻ ഷെയർ ചെയ്യാൻ പറഞ്ഞു": "remote_app",
    "Someone sent money by mistake and wants it back": "mistake_refund",
    "You won a KBC lottery, pay the tax first": "lottery",
    "Electricity will be cut tonight, call this number": "electricity",
  };
  for (const [text, id] of Object.entries(scams)) assert.equal(scamCheck(text)?.id, id, text);
  for (const ok of ["কারেন্টের বিল 900 দিলাম", "পুলিশ ভাইকে চা খাওয়ালাম", "ভুল করে লিখেছি", "தபால்காரருக்கு பார்சல் வந்தது", "I paid 900 for electricity"]) {
    assert.equal(scamCheck(ok), null, ok);
  }
});
