const devanagariDigit = char => String.fromCharCode(char.charCodeAt(0) - 0x0966 + 48);
const normalizeDigits = text => text.replace(/[०-९]/g, devanagariDigit);

const fillers = new Set(`rupee rupees rs inr add added record write note for from to customer udhaar udhar khata credit payment paid receive received return returned jama diye diya de dijiye likho likh karo kar mein me ko ke ka ki ne se only cash got back pay plus minus and okay ok please can you rupaye rupya rupayein rupiyon rupaiye रुपये रुपया रुपए रुपयों रुपयों में उधार जमा लिखो लिखिए लिख दो जोड़ो जोड़ दीजिए भुगतान मिला मिले दिए दिया दें वापस बाकी खाते में को के का की ने से`.split(/\s+/u));

const numberWords = new Map();
const addNumberWords = (value, words) => words.split(/\s+/u).forEach(word => numberWords.set(word, value));

[
  [0, 'zero'], [1, 'one एक इक'], [2, 'two दो'], [3, 'three तीन'], [4, 'four चार'], [5, 'five पाँच पांच'],
  [6, 'six छह छे'], [7, 'seven सात'], [8, 'eight आठ'], [9, 'nine नौ'], [10, 'ten दस'],
  [11, 'eleven ग्यारह'], [12, 'twelve बारह'], [13, 'thirteen तेरह'], [14, 'fourteen चौदह'],
  [15, 'fifteen पंद्रह पन्द्रह'], [16, 'sixteen सोलह'], [17, 'seventeen सत्रह'], [18, 'eighteen अठारह'],
  [19, 'nineteen उन्नीस'], [20, 'twenty बीस'], [21, 'इक्कीस'], [22, 'बाईस'], [23, 'तेईस'], [24, 'चौबीस'],
  [25, 'पच्चीस'], [26, 'छब्बीस'], [27, 'सत्ताईस'], [28, 'अट्ठाईस'], [29, 'उनतीस'], [30, 'thirty तीस'],
  [31, 'इकतीस'], [32, 'बत्तीस'], [33, 'तैंतीस'], [34, 'चौंतीस'], [35, 'पैंतीस'], [36, 'छत्तीस'],
  [37, 'सैंतीस'], [38, 'अड़तीस'], [39, 'उनतालीस'], [40, 'forty चालीस'], [41, 'इकतालीस'],
  [42, 'बयालीस'], [43, 'तैंतालीस'], [44, 'चवालीस'], [45, 'पैंतालीस'], [46, 'छियालीस'], [47, 'सैंतालीस'],
  [48, 'अड़तालीस'], [49, 'उनचास'], [50, 'fifty पचास'], [51, 'इक्यावन'], [52, 'बावन'], [53, 'तिरपन'],
  [54, 'चौवन'], [55, 'पचपन'], [56, 'छप्पन'], [57, 'सत्तावन'], [58, 'अट्ठावन'], [59, 'उनसठ'],
  [60, 'sixty साठ'], [61, 'इकसठ'], [62, 'बासठ'], [63, 'तिरसठ'], [64, 'चौंसठ'], [65, 'पैंसठ'],
  [66, 'छियासठ'], [67, 'सड़सठ'], [68, 'अड़सठ'], [69, 'उनहत्तर'], [70, 'seventy सत्तर'], [71, 'इकहत्तर'],
  [72, 'बहत्तर'], [73, 'तिहत्तर'], [74, 'चौहत्तर'], [75, 'पचहत्तर'], [76, 'छिहत्तर'], [77, 'सतहत्तर'],
  [78, 'अठहत्तर'], [79, 'उन्नासी'], [80, 'eighty अस्सी'], [81, 'इक्यासी'], [82, 'बयासी'], [83, 'तिरासी'],
  [84, 'चौरासी'], [85, 'पचासी'], [86, 'छियासी'], [87, 'सत्तासी'], [88, 'अट्ठासी'], [89, 'नवासी'],
  [90, 'ninety नब्बे'], [91, 'इक्यानवे'], [92, 'बानवे'], [93, 'तिरानवे'], [94, 'चौरानवे'],
  [95, 'पचानवे'], [96, 'छियानवे'], [97, 'सत्तानवे'], [98, 'अट्ठानवे'], [99, 'निन्यानवे'],
].forEach(([value, words]) => addNumberWords(value, words));

const numberScales = new Map([
  ['hundred', 100], ['सौ', 100], ['thousand', 1_000], ['thousands', 1_000], ['हजार', 1_000], ['हज़ार', 1_000],
  ['lakh', 100_000], ['lakhs', 100_000], ['lac', 100_000], ['लाख', 100_000],
  ['crore', 10_000_000], ['crores', 10_000_000], ['करोड़', 10_000_000],
]);

function parseSpokenAmount(words) {
  let total = 0;
  let group = 0;
  let found = false;
  for (const word of words) {
    if (/^\d+(?:\.\d{1,2})?$/u.test(word)) {
      group += Number(word);
      found = true;
      continue;
    }
    if (numberWords.has(word)) {
      group += numberWords.get(word);
      found = true;
      continue;
    }
    const scale = numberScales.get(word);
    if (!scale) continue;
    found = true;
    if (scale === 100) group = Math.max(1, group) * scale;
    else {
      total += Math.max(1, group) * scale;
      group = 0;
    }
  }
  const amount = total + group;
  return found && amount > 0 ? amount : null;
}

export function parseEntry(raw) {
  const text = normalizeDigits(String(raw || '').normalize('NFC').trim());
  const words = text.toLocaleLowerCase().split(/\s+/u)
    .map(word => word.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, ''))
    .filter(Boolean);
  const numeric = text.match(/(?:₹|rs\.?\s*|inr\s*)?([0-9][0-9,]*(?:\.\d{1,2})?)/iu);
  const numericAmount = numeric ? Number(numeric[1].replace(/,/gu, '')) : null;
  const amount = words.some(word => numberScales.has(word.toLocaleLowerCase()))
    ? parseSpokenAmount(words)
    : numericAmount || parseSpokenAmount(words);
  const isPayment = /\b(paid|payment|received|return(?:ed)?|jama|diya|diye|mila|mili|mile|wapas|pay(?:ment)? back|got|chukta|repaid)\b|जमा|भुगतान|वापस|मिले|मिला|मिली|दिए|दिया|चुकता/iu.test(text);
  const name = text
    .replace(/(?:₹|rs\.?\s*|inr\s*)?[0-9०-९][0-9०-९,]*(?:\.\d{1,2})?/giu, ' ')
    .split(/\s+/u)
    .map(word => word.replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, ''))
    .filter(word => word && !fillers.has(word.toLocaleLowerCase()) && !numberWords.has(word.toLocaleLowerCase()) && !numberScales.has(word.toLocaleLowerCase()))
    .join(' ')
    .trim();
  const entry = { name, amount: Number.isFinite(amount) && amount > 0 ? amount : '', type: isPayment ? 'payment' : 'credit', transcript: String(raw || '').trim() };
  if (!entry.amount) return { ...entry, error: 'amount' };
  if (!name) return { ...entry, error: 'name' };
  return entry;
}

export const languageCopy = {
  en: {
    recording: 'Listening… tap Done when you finish', processing: 'Transcribing your voice…',
    askCredit: (name, amount) => `Add ${amount} rupees to ${name}’s khata?`,
    askPayment: (name, amount) => `Record ${amount} rupees received from ${name}?`,
    saved: (name, balance) => `Done. ${name}’s balance is ${balance} rupees.`,
    missingAmount: 'I missed the amount. Please say the rupee amount again.',
    missingName: 'I missed the customer name. Please say it again.',
  },
  hi: {
    recording: 'सुन रहा हूँ… बोलने के बाद हो गया दबाएँ', processing: 'आपकी आवाज़ लिख रहा हूँ…',
    askCredit: (name, amount) => `${name} के खाते में ${amount} रुपये जोड़ दूँ?`,
    askPayment: (name, amount) => `${name} से ${amount} रुपये मिले, खाते में जमा कर दूँ?`,
    saved: (name, balance) => `हो गया। ${name} का बाकी ${balance} रुपये है।`,
    missingAmount: 'रुपयों की रकम समझ नहीं आई। कृपया रकम फिर से बोलें।',
    missingName: 'ग्राहक का नाम समझ नहीं आया। कृपया नाम फिर से बोलें।',
  },
};
