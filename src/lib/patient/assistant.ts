/**
 * Golden Hour emergency intake assistant.
 *
 * Deterministic, rule-based intake engine. It is deliberately not a generic
 * chatbot and not a diagnostic model: it classifies the reported emergency,
 * asks one short question at a time, escalates on red-flag symptoms, and
 * builds a structured summary for dispatch. All texts are available in
 * English, Hindi and Marathi through the `L` dictionary; a server-side LLM
 * adapter can replace `respond()` later and return the same `AssistantState`.
 *
 * Pure module: safe on client and server, safe to unit test.
 */

import type {
  AssistantState,
  ChatMessage,
  ConversationLanguage,
  IntakeFacts,
  IntakeSummary,
  PatientEmergencyCategory,
  RedFlagKey,
  TriState,
  UrgencyBasisKey,
  UrgencyLevel,
} from "./types";

export type Lang = ConversationLanguage;

export const LANGUAGES: Array<{ code: Lang; label: string }> = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
  { code: "mr", label: "मराठी" },
];

type L3 = Record<Lang, string>;
const t3 = (en: string, hi: string, mr: string): L3 => ({ en, hi, mr });

/* ------------------------------- strings -------------------------------- */

export const CATEGORY_LABEL: Record<PatientEmergencyCategory, L3> = {
  cardiac: t3("Cardiac emergency", "हृदय आपातकाल", "हृदयाची आपत्कालीन स्थिती"),
  stroke: t3("Stroke symptoms", "स्ट्रोक के लक्षण", "स्ट्रोकची लक्षणे"),
  accident_trauma: t3("Accident / trauma", "दुर्घटना / चोट", "अपघात / दुखापत"),
  respiratory: t3("Breathing difficulty", "साँस लेने में कठिनाई", "श्वास घेण्यास त्रास"),
  obstetric: t3("Pregnancy emergency", "गर्भावस्था आपातकाल", "गर्भधारणा आपत्काल"),
  general: t3("General emergency", "सामान्य आपातकाल", "सामान्य आपत्काल"),
};

export const URGENCY_LABEL: Record<UrgencyLevel, L3> = {
  critical: t3("Critical", "गंभीर", "अत्यवस्थ"),
  high: t3("High", "उच्च", "उच्च"),
  moderate: t3("Moderate", "मध्यम", "मध्यम"),
  low: t3("Low", "कम", "कमी"),
};

export const RED_FLAG_LABEL: Record<RedFlagKey, L3> = {
  unconscious: t3("Not conscious or not responding", "बेहोश या जवाब नहीं दे रहा", "बेशुद्ध किंवा प्रतिसाद नाही"),
  not_breathing: t3("Not breathing or stopped breathing", "साँस नहीं ले रहा", "श्वास घेत नाही"),
  severe_bleeding: t3("Heavy bleeding", "ज़्यादा खून बह रहा है", "जास्त रक्तस्त्राव"),
  seizure: t3("Seizure or fits", "दौरे या झटके", "फिट किंवा आकडी"),
  choking: t3("Choking", "दम घुट रहा है", "घुसमट"),
  blue_lips: t3("Blue lips or face", "होंठ या चेहरा नीला", "ओठ किंवा चेहरा निळा"),
  poisoning: t3("Poisoning or overdose", "ज़हर या ओवरडोज़", "विष किंवा ओव्हरडोस"),
  drowning: t3("Drowning", "डूबना", "बुडणे"),
};

export const BASIS_LABEL: Record<UrgencyBasisKey, L3> = {
  red_flag: t3("A reported symptom needs immediate emergency attention", "बताए गए लक्षण को तुरंत आपातकालीन मदद चाहिए", "सांगितलेल्या लक्षणाला तातडीने आपत्कालीन मदत हवी"),
  chest_pain_breathing: t3("Chest pain with difficulty breathing", "सीने में दर्द के साथ साँस लेने में कठिनाई", "छातीत दुखणे आणि श्वास घेण्यास त्रास"),
  stroke_signs: t3("Multiple sudden stroke signs reported", "स्ट्रोक के कई अचानक लक्षण बताए गए", "स्ट्रोकची अनेक अचानक लक्षणे सांगितली"),
  heavy_bleeding: t3("Significant bleeding reported", "ज़्यादा खून बहने की सूचना", "जास्त रक्तस्त्रावाची माहिती"),
  breathing_difficulty: t3("Difficulty breathing reported", "साँस लेने में कठिनाई बताई गई", "श्वास घेण्यास त्रास सांगितला"),
  unconscious: t3("Patient reported unconscious or not responding", "मरीज़ बेहोश या जवाब देने में अक्षम बताया गया", "रुग्ण बेशुद्ध किंवा प्रतिसाद देत नाही असे सांगितले"),
  pregnancy_emergency: t3("Pregnancy-related emergency reported", "गर्भावस्था से जुड़ी आपात स्थिति बताई गई", "गर्भधारणेशी संबंधित आपत्काल सांगितला"),
  trapped: t3("Patient reported trapped or unable to move", "मरीज़ फंसा हुआ या हिल न पाने की सूचना", "रुग्ण अडकलेला किंवा हलू शकत नाही असे सांगितले"),
  chest_pain: t3("Chest pain reported", "सीने में दर्द बताया गया", "छातीत दुखणे सांगितले"),
  recent_onset: t3("Symptoms started recently", "लक्षण हाल ही में शुरू हुए", "लक्षणे नुकतीच सुरू झाली"),
  category_reported: t3("Emergency type identified from the description", "विवरण से आपातकाल का प्रकार पहचाना गया", "वर्णनावरून आपत्कालाचा प्रकार ओळखला"),
  stable_symptoms: t3("No life-threatening sign reported so far", "अभी तक जानलेवा लक्षण नहीं बताया गया", "आतापर्यंत जीवघेणे लक्षण सांगितलेले नाही"),
  insufficient_info: t3("Limited information available", "सीमित जानकारी उपलब्ध है", "मर्यादित माहिती उपलब्ध आहे"),
};

export const DISCLAIMER: L3 = t3(
  "This assistant does not diagnose conditions, give treatment advice or recommend medicine. A human dispatcher and medical team make all care decisions.",
  "यह सहायक बीमारी का निदान, इलाज की सलाह या दवा की सिफारिश नहीं करता। सभी इलाज के फैसले मानव डिस्पैचर और चिकित्सा टीम लेती है।",
  "हा सहाय्यक आजाराचे निदान, उपचार सल्ला किंवा औषध सुचवत नाही. सर्व उपचाराचे निर्णय मानवी डिस्पॅचर आणि वैद्यकीय पथक घेतात.",
);

const S = {
  greeting: t3(
    "Hello. I'm Golden Hour's emergency assistant. Please describe what is happening. I'll help collect the information needed to arrange emergency assistance.",
    "नमस्ते। मैं गोल्डन आवर का आपातकालीन सहायक हूँ। कृपया बताइए क्या हो रहा है। मैं आपातकालीन मदद की व्यवस्था के लिए ज़रूरी जानकारी इकट्ठा करने में मदद करूँगा।",
    "नमस्कार. मी गोल्डन अवरचा आपत्कालीन सहाय्यक आहे. कृपया काय होत आहे ते सांगा. आपत्कालीन मदतीसाठी आवश्यक माहिती गोळा करण्यास मी मदत करेन.",
  ),
  greetingHint: t3(
    "You can type in your own words, or use a quick reply.",
    "आप अपने शब्दों में लिख सकते हैं, या क्विक रिप्लाई चुन सकते हैं।",
    "तुम्ही तुमच्या शब्दांत लिहू शकता किंवा क्विक रिप्लाय निवडू शकता.",
  ),
  escalate: t3(
    "This may be life-threatening. I am escalating this as an emergency now. Please call 112 or 108 for an ambulance immediately if you can.",
    "यह जानलेवा हो सकता है। मैं इसे अभी आपातकाल के रूप में दर्ज कर रहा हूँ। यदि संभव हो तो तुरंत 112 या 108 पर एम्बुलेंस के लिए कॉल करें।",
    "ही जीवघेणी स्थिती असू शकते. मी हे आत्ता आपत्काल म्हणून नोंदवत आहे. शक्य असल्यास त्वरित 112 किंवा 108 वर एम्ब्युलन्ससाठी कॉल करा.",
  ),
  seriousCardiac: t3(
    "That could be a serious emergency. I will help arrange emergency assistance.",
    "यह गंभीर आपात स्थिति हो सकती है। मैं आपातकालीन मदद की व्यवस्था में मदद करूँगा।",
    "ही गंभीर आपत्कालीन स्थिती असू शकते. मी आपत्कालीन मदतीची व्यवस्था करण्यास मदत करेन.",
  ),
  seriousStroke: t3(
    "Those signs could be a serious emergency. I will help arrange emergency assistance.",
    "ये लक्षण गंभीर आपात स्थिति के हो सकते हैं। मैं आपातकालीन मदद की व्यवस्था में मदत करूँगा।",
    "ही लक्षणे गंभीर आपत्कालीन स्थितीची असू शकतात. मी आपत्कालीन मदतीची व्यवस्था करण्यास मदत करेन.",
  ),
  ack: t3(
    "Thank you. I will ask a few short questions to tell the dispatch team what is happening.",
    "धन्यवाद। मैं कुछ छोटे सवाल पूछूँगा ताकि डिस्पैच टीम को पता चले क्या हो रहा है।",
    "धन्यवाद. डिस्पॅच पथकाला काय होत आहे ते कळावे म्हणून मी काही छोटे प्रश्न विचारेन.",
  ),
  summaryReady: t3(
    "I have prepared an emergency summary below. You can request an ambulance now. Sharing your location will help the dispatch team reach you.",
    "मैंने नीचे आपातकालीन सारांश तैयार किया है। आप अभी एम्बुलेंस का अनुरोध कर सकते हैं। अपनी लोकेशन साझा करने से डिस्पैच टीम आप तक पहुँचने में मदद पाएगी।",
    "मी खाली आपत्कालीन सारांश तयार केला आहे. तुम्ही आता एम्ब्युलन्सची विनंती करू शकता. तुमचे स्थान सांगितल्यास डिस्पॅच पथकाला तुमच्यापर्यंत पोहोचण्यास मदत होईल.",
  ),
  unanswered: t3(
    "No problem. We can continue with what we know.",
    "कोई बात नहीं। हम जो जानते हैं उसी से आगे बढ़ सकते हैं।",
    "हरकत नाही. आपल्याला माहीत असलेल्या माहितीवरून आपण पुढे जाऊ शकतो.",
  ),
  fallback: t3(
    "Thank you. Please tell me briefly what is happening, for example chest pain, trouble breathing, an accident or bleeding.",
    "धन्यवाद। कृपया संक्षेप में बताइए क्या हो रहा है, जैसे सीने में दर्द, साँस की तकलीफ़, दुर्घटना या खून बहना।",
    "धन्यवाद. कृपया थोडक्यात सांगा काय होत आहे, उदा. छातीत दुखणे, श्वास घेण्यास त्रास, अपघात किंवा रक्तस्त्राव.",
  ),
};

const QUICK: Record<Lang, { yes: string; no: string; unknown: string }> = {
  en: { yes: "Yes", no: "No", unknown: "Not sure" },
  hi: { yes: "हाँ", no: "नहीं", unknown: "पता नहीं" },
  mr: { yes: "होय", no: "नाही", unknown: "माहीत नाही" },
};

const CATEGORY_QUICK: Record<Lang, string[]> = {
  en: ["Chest pain", "Breathing trouble", "Accident or injury", "Stroke signs", "Pregnancy", "Other"],
  hi: ["सीने में दर्द", "साँस की तकलीफ़", "दुर्घटना या चोट", "स्ट्रोक के लक्षण", "गर्भावस्था", "अन्य"],
  mr: ["छातीत दुखणे", "श्वास घेण्यास त्रास", "अपघात किंवा दुखापत", "स्ट्रोकची लक्षणे", "गर्भधारणा", "इतर"],
};

export type QuestionKey =
  | "category"
  | "conscious"
  | "breathing"
  | "chest_pain"
  | "onset"
  | "weakness"
  | "speech"
  | "face_droop"
  | "what_happened"
  | "bleeding"
  | "trapped"
  | "severe_pain"
  | "obstetric_bleeding"
  | "pregnancy_emergency"
  | "can_speak";

export const QUESTION_TEXT: Record<QuestionKey, L3> = {
  category: t3("What is the main problem?", "मुख्य समस्या क्या है?", "मुख्य समस्या काय आहे?"),
  conscious: t3("Is the patient conscious and responding?", "क्या मरीज़ होश में है और जवाब दे रहा है?", "रुग्ण शुद्धीत आहे आणि प्रतिसाद देत आहे का?"),
  breathing: t3("Is the patient having difficulty breathing?", "क्या मरीज़ को साँस लेने में कठिनाई हो रही है?", "रुग्णाला श्वास घेण्यास त्रास होत आहे का?"),
  chest_pain: t3("Is the patient experiencing chest pain?", "क्या मरीज़ को सीने में दर्द हो रहा है?", "रुग्णाला छातीत दुखत आहे का?"),
  onset: t3("When did the symptoms begin?", "लक्षण कब शुरू हुए?", "लक्षणे कधी सुरू झाली?"),
  weakness: t3("Is the patient experiencing sudden weakness on one side?", "क्या मरीज़ के एक तरफ़ अचानक कमज़ोरी आई है?", "रुग्णाच्या एका बाजूला अचानक अशक्तपणा आला आहे का?"),
  speech: t3("Is there difficulty speaking?", "क्या बोलने में कठिनाई हो रही है?", "बोलण्यास त्रास होत आहे का?"),
  face_droop: t3("Is one side of the face drooping?", "क्या चेहरे का एक हिस्सा लटक रहा है?", "चेहऱ्याची एक बाजू झुकली आहे का?"),
  what_happened: t3("What happened?", "क्या हुआ है?", "काय झाले?"),
  bleeding: t3("Is there significant bleeding?", "क्या ज़्यादा खून बह रहा है?", "जास्त रक्तस्त्राव होत आहे का?"),
  trapped: t3("Is the patient trapped or unable to move?", "क्या मरीज़ फंसा हुआ है या हिल नहीं पा रहा?", "रुग्ण अडकलेला आहे का किंवा हलू शकत नाही का?"),
  severe_pain: t3("Is there severe pain?", "क्या तेज़ दर्द है?", "तीव्र वेदना आहे का?"),
  obstetric_bleeding: t3("Is the patient experiencing severe bleeding?", "क्या ज़्यादा खून बह रहा है?", "जास्त रक्तस्त्राव होत आहे का?"),
  pregnancy_emergency: t3("Is this an immediate pregnancy-related emergency?", "क्या यह गर्भावस्था से जुड़ी तत्काल आपात स्थिति है?", "ही गर्भधारणेशी संबंधित तातडीची आपत्कालीन स्थिती आहे का?"),
  can_speak: t3("Can the patient speak normally?", "क्या मरीज़ सामान्य रूप से बोल पा रहा है?", "रुग्ण सामान्यपणे बोलू शकतो का?"),
};

const YESNO_QUESTIONS: QuestionKey[] = [
  "conscious",
  "breathing",
  "chest_pain",
  "weakness",
  "speech",
  "face_droop",
  "bleeding",
  "trapped",
  "severe_pain",
  "obstetric_bleeding",
  "pregnancy_emergency",
  "can_speak",
];

export function quickRepliesFor(key: string | null, lang: Lang): string[] {
  if (!key) return [];
  if (key === "category") return CATEGORY_QUICK[lang];
  if (key === "onset") {
    return lang === "en"
      ? ["Just now", "5 minutes ago", "30 minutes ago", "1 hour ago"]
      : lang === "hi"
        ? ["अभी", "5 मिनट पहले", "30 मिनट पहले", "1 घंटे पहले"]
        : ["आत्ता", "5 मिनिटांपूर्वी", "30 मिनिटांपूर्वी", "1 तासापूर्वी"];
  }
  if (key === "what_happened") return [];
  if ((YESNO_QUESTIONS as string[]).includes(key)) {
    const q = QUICK[lang];
    return [q.yes, q.no, q.unknown];
  }
  return [];
}

/* ------------------------------ classification -------------------------- */

const CATEGORY_KEYWORDS: Record<PatientEmergencyCategory, string[]> = {
  cardiac: [
    "chest pain", "chest tight", "chest heavy", "heart attack", "palpitation", "chest discomfort",
    "seene mein dard", "sine me dard", "chhati", "छातीत दुख", "सीने में दर्द", "दिल का दौरा", "हृदय",
  ],
  stroke: [
    "stroke", "face droop", "slurred", "slurring", "cannot speak", "can't speak", "unable to speak",
    "one side weakness", "weakness on one side", "paralysis", "paralysed", "paralyzed", "numbness on one side",
    "lakwa", "पक्षाघात", "लकवा", "स्ट्रोक", "बोलने में दिक्कत",
  ],
  accident_trauma: [
    "accident", "crash", "collision", "fell", "fallen", "fall", "fracture", "broken bone", "injury",
    "trauma", "assault", "hit by", "struck", "burn", "wound", "bleeding", "road accident",
    "apghat", "दुर्घटना", "चोट", "अपघात", "दुखापत", "फ्रॅक्चर", "रक्तस्त्राव",
  ],
  respiratory: [
    "breathing", "breathless", "shortness of breath", "cannot breathe", "can't breathe", "difficulty breathing",
    "asthma", "suffocat", "choking", "wheeze", "saans", "shwas", "साँस", "श्वास", "दम घुट",
  ],
  obstetric: [
    "pregnant", "pregnancy", "labour", "labor", "delivery", "contraction", "water broke", "miscarriage",
    "garbh", "गर्भावस्था", "गर्भ", "प्रसूती", "बाळंत",
  ],
  general: [
    "fever", "seizure", "fits", "unconscious", "poison", "overdose", "snake", "drowning", "vomit",
    "allergic", "diabetic", "sugar", "collapsed", "fainted", "बेहोश", "बेशुद्ध", "दौरा", "फिट",
  ],
};

const SYMPTOM_KEYWORDS: Array<{ label: string; words: string[] }> = [
  { label: "Chest pain", words: ["chest pain", "chest tight", "chest heavy", "seene mein dard", "सीने में दर्द", "छातीत दुख"] },
  { label: "Breathing difficulty", words: ["breathing", "breathless", "shortness of breath", "cannot breathe", "can't breathe", "saans", "साँस", "श्वास"] },
  { label: "Bleeding", words: ["bleeding", "blood", "खून", "रक्त"] },
  { label: "Unconscious / not responding", words: ["unconscious", "unresponsive", "not responding", "fainted", "collapsed", "बेहोश", "बेशुद्ध"] },
  { label: "Vomiting", words: ["vomit", "उल्टी", "उलटी"] },
  { label: "Sweating", words: ["sweat", "diaphor", "पसीना", "घाम"] },
  { label: "Weakness / numbness", words: ["weakness", "numb", "paralys", "कमज़ोरी", "अशक्तपणा"] },
  { label: "Slurred speech", words: ["slurred", "slurring", "cannot speak", "can't speak", "बोलने में दिक्कत"] },
  { label: "Convulsions / seizure", words: ["seizure", "fits", "convulsion", "दौरा", "फिट"] },
  { label: "Severe pain", words: ["severe pain", "very painful", "तेज़ दर्द", "तीव्र वेदना"] },
];

type FlagRule = { key: RedFlagKey; patterns: RegExp[] };
const RED_FLAG_RULES: FlagRule[] = [
  { key: "not_breathing", patterns: [/\bnot breathing\b/, /\bstopped breathing\b/, /\bno breath/, /\bcan(?:'|no)t breathe\b/, /\bcannot breathe\b/, /\bsuffocat/, /\bsaans nahi/, /\bश्वास नाही/, /\bसाँस नहीं/] },
  { key: "unconscious", patterns: [/\bunconscious\b/, /\bunresponsive\b/, /\bnot responding\b/, /\bnot conscious\b/, /\bno response\b/, /\bfainted\b/, /\bpassed out\b/, /\bबेहोश\b/, /\bबेशुद्ध\b/] },
  { key: "severe_bleeding", patterns: [/\bheavy bleeding\b/, /\bbleeding heavily\b/, /\bsevere bleeding\b/, /\bblood (?:is )?pouring\b/, /\bprofuse bleeding\b/, /\bbleeding a lot\b/, /\bखून बह/, /\bरक्तस्त्राव/] },
  { key: "seizure", patterns: [/\bseizure\b/, /\bconvulsion/, /\bfits\b/, /\bदौरा\b/, /\bफिट\b/] },
  { key: "choking", patterns: [/\bchoking\b/, /\bdm ghut/, /\bदम घुट/] },
  { key: "blue_lips", patterns: [/\bblue lips\b/, /\bblue face\b/, /\bturning blue\b/, /\bहोंठ नीले/, /\bओठ निळे/] },
  { key: "poisoning", patterns: [/\bpoison/, /\boverdose\b/, /\bज़हर\b/, /\bविष\b/] },
  { key: "drowning", patterns: [/\bdrown/, /\bडूब/, /\bबुड/] },
];

/** Drops intensifier words so "सीने में तेज़ दर्द" still matches "सीने में दर्द". */
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b(?:severe|heavy|very|extreme|terrible|sudden)\b/g, " ")
    .replace(/तेज़|तेज|बहुत|ज़्यादा|ज्यादा|अचानक|खूप|तीव्र/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectCategory(text: string): PatientEmergencyCategory | null {
  const lower = ` ${normalizeForMatch(text)} `;
  let best: { key: PatientEmergencyCategory; score: number } | null = null;
  for (const key of Object.keys(CATEGORY_KEYWORDS) as PatientEmergencyCategory[]) {
    // Skip a matched keyword when it is part of a longer matched phrase
    // ("breathing" inside "difficulty breathing") so scores stay distinct.
    const matched = CATEGORY_KEYWORDS[key].filter((word) => lower.includes(word));
    const distinct = matched.filter((word) => !matched.some((other) => other !== word && other.includes(word)));
    const score = distinct.length;
    if (score > 0 && (!best || score > best.score)) best = { key, score };
  }
  return best?.key ?? null;
}

export function detectRedFlags(text: string): RedFlagKey[] {
  const lower = text.toLowerCase();
  const hits: RedFlagKey[] = [];
  for (const rule of RED_FLAG_RULES) {
    if (rule.patterns.some((p) => p.test(lower))) hits.push(rule.key);
  }
  return hits;
}

export function detectSymptoms(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const s of SYMPTOM_KEYWORDS) {
    if (s.words.some((w) => lower.includes(w))) hits.push(s.label);
  }
  return hits;
}

export function parseTriState(text: string): TriState | null {
  const lower = text.toLowerCase().trim();
  if (!lower) return null;
  const unknown = [
    "not sure", "unsure", "don't know", "dont know", "do not know", "unknown", "maybe", "idk",
    "can't tell", "cannot tell", "hard to tell", "pata nahi", "माहित नाही", "पता नहीं", "माहीत नाही",
  ];
  if (unknown.some((w) => lower.includes(w))) return "unknown";
  const no = [
    "not conscious", "unconscious", "unresponsive", "not responding", "no response", "not breathing",
    "cannot", "can't", "cant ", "unable", "no", "nahi", "nahin", "नहीं", "नाही", "नको",
  ];
  if (
    /\bno\b/.test(lower) ||
    /\bnahi\b|\bnahin\b/.test(lower) ||
    /नहीं|नाही/.test(lower) ||
    no.some((w) => w !== "no" && lower.includes(w))
  ) {
    return "no";
  }
  const yes = [
    "yes", "yeah", "yep", "yup", "correct", "right", "haan", "han", "ho", "हाँ", "होय", "हो",
    "responding", "conscious", "he is", "she is", "they are", "breathing", "speaking", "bleeding",
  ];
  if (yes.some((w) => lower === w || lower.includes(w))) return "yes";
  return null;
}

/** Parses "5 minutes ago", "half an hour", "just now", "सुबह से" etc. */
export function parseOnset(text: string): { label: string; minutes: number | null } {
  const lower = text.toLowerCase().trim();
  if (!lower) return { label: "Not known", minutes: null };
  if (/just now|right now|abhi|अभी|आत्ता|आता/.test(lower)) return { label: "Just now", minutes: 0 };
  if (/half an hour|aadha ghanta|आधा घंटा|अर्धा तास/.test(lower)) return { label: "About 30 minutes ago", minutes: 30 };
  const m = lower.match(/(\d+(?:\.\d+)?)\s*(min|mins|minute|minutes|hr|hrs|hour|hours|h)\b/);
  if (m) {
    const value = Number(m[1]);
    const unit = m[2];
    const minutes = unit.startsWith("h") ? Math.round(value * 60) : Math.round(value);
    if (minutes === 0) return { label: "Just now", minutes: 0 };
    if (minutes < 60) return { label: `${minutes} minute${minutes === 1 ? "" : "s"} ago`, minutes };
    const hours = Math.round((minutes / 60) * 10) / 10;
    return { label: `${hours} hour${hours === 1 ? "" : "s"} ago`, minutes };
  }
  const raw = lower.slice(0, 60);
  return { label: raw.charAt(0).toUpperCase() + raw.slice(1), minutes: null };
}

/* -------------------------------- urgency ------------------------------- */

export function assessUrgency(facts: IntakeFacts): { urgency: UrgencyLevel; basis: UrgencyBasisKey[] } {
  const basis: UrgencyBasisKey[] = [];
  const signs = facts.strokeSigns;
  const strokeYesCount = [signs.weakness, signs.speech, signs.faceDroop].filter((v) => v === "yes").length;

  const critical =
    facts.redFlags.length > 0 ||
    (facts.category === "cardiac" && facts.chestPain === "yes" && facts.breathingDifficulty === "yes") ||
    (facts.category === "stroke" && strokeYesCount >= 2) ||
    (facts.breathingDifficulty === "yes" && facts.conscious === "no") ||
    (facts.severeBleeding === "yes" && facts.conscious === "no") ||
    (facts.category === "obstetric" && facts.pregnancyEmergency === "yes" && facts.severeBleeding === "yes");

  if (critical) {
    if (facts.redFlags.length > 0) basis.push("red_flag");
    if (facts.category === "cardiac" && facts.chestPain === "yes" && facts.breathingDifficulty === "yes")
      basis.push("chest_pain_breathing");
    if (facts.category === "stroke" && strokeYesCount >= 2) basis.push("stroke_signs");
    if (facts.severeBleeding === "yes") basis.push("heavy_bleeding");
    if (facts.breathingDifficulty === "yes") basis.push("breathing_difficulty");
    if (facts.conscious === "no") basis.push("unconscious");
    if (facts.category === "obstetric" && facts.pregnancyEmergency === "yes") basis.push("pregnancy_emergency");
    return { urgency: "critical", basis: Array.from(new Set(basis)) };
  }

  const obstetricHigh =
    facts.category === "obstetric" &&
    (facts.pregnancyEmergency === "yes" || facts.severePain === "yes" || facts.severeBleeding === "yes");
  const high =
    facts.chestPain === "yes" ||
    facts.breathingDifficulty === "yes" ||
    facts.severeBleeding === "yes" ||
    strokeYesCount >= 1 ||
    facts.trapped === "yes" ||
    obstetricHigh;

  if (high) {
    if (facts.chestPain === "yes") basis.push("chest_pain");
    if (facts.breathingDifficulty === "yes") basis.push("breathing_difficulty");
    if (facts.severeBleeding === "yes") basis.push("heavy_bleeding");
    if (strokeYesCount >= 1) basis.push("stroke_signs");
    if (facts.trapped === "yes") basis.push("trapped");
    if (facts.category === "obstetric" && facts.pregnancyEmergency === "yes") basis.push("pregnancy_emergency");
    if (facts.onsetMinutes !== null && facts.onsetMinutes <= 60) basis.push("recent_onset");
    return { urgency: "high", basis: Array.from(new Set(basis)) };
  }

  const answeredAny =
    facts.conscious !== null || facts.breathingDifficulty !== null || facts.severeBleeding !== null;
  if (facts.category && answeredAny) {
    basis.push("category_reported");
    if (facts.onsetMinutes !== null && facts.onsetMinutes <= 60) basis.push("recent_onset");
    basis.push("stable_symptoms");
    return { urgency: "moderate", basis };
  }
  if (facts.category) {
    basis.push("category_reported", "insufficient_info");
    return { urgency: "moderate", basis };
  }
  basis.push("insufficient_info");
  return { urgency: "low", basis };
}

/* --------------------------------- engine ------------------------------- */

export function emptyFacts(): IntakeFacts {
  return {
    category: null,
    description: "",
    symptoms: [],
    conscious: null,
    breathingDifficulty: null,
    severeBleeding: null,
    chestPain: null,
    strokeSigns: { weakness: null, speech: null, faceDroop: null },
    trapped: null,
    severePain: null,
    pregnancyEmergency: null,
    onsetLabel: null,
    onsetMinutes: null,
    redFlags: [],
  };
}

let messageSeq = 0;
function msg(role: ChatMessage["role"], text: string, kind?: ChatMessage["kind"]): ChatMessage {
  messageSeq += 1;
  return { id: `m-${Date.now().toString(36)}-${messageSeq}`, role, text, at: Date.now(), kind };
}

export function greet(lang: Lang = "en"): AssistantState {
  return {
    stage: "greeting",
    lang,
    facts: emptyFacts(),
    asked: [],
    pending: null,
    messages: [msg("assistant", S.greeting[lang])],
    summary: null,
    escalation: false,
  };
}

export function setLanguage(state: AssistantState, lang: Lang): AssistantState {
  if (state.stage === "greeting") return greet(lang);
  const next: AssistantState = { ...state, lang };
  if (next.pending) {
    const key = next.pending as QuestionKey;
    if (QUESTION_TEXT[key]) {
      next.messages = [...next.messages, msg("assistant", QUESTION_TEXT[key][lang])];
    }
  }
  return next;
}

const PLANS: Record<PatientEmergencyCategory, QuestionKey[]> = {
  cardiac: ["chest_pain", "conscious", "breathing", "onset"],
  stroke: ["weakness", "speech", "face_droop", "onset"],
  accident_trauma: ["what_happened", "conscious", "bleeding", "trapped"],
  respiratory: ["breathing", "can_speak", "conscious"],
  obstetric: ["obstetric_bleeding", "severe_pain", "pregnancy_emergency"],
  general: ["conscious", "breathing", "bleeding", "onset"],
};

function factKnown(facts: IntakeFacts, key: QuestionKey): boolean {
  switch (key) {
    case "category":
      return facts.category !== null;
    case "conscious":
      return facts.conscious !== null;
    case "breathing":
      return facts.breathingDifficulty !== null;
    case "chest_pain":
      return facts.chestPain !== null;
    case "onset":
      return facts.onsetLabel !== null;
    case "weakness":
      return facts.strokeSigns.weakness !== null;
    case "speech":
      return facts.strokeSigns.speech !== null;
    case "face_droop":
      return facts.strokeSigns.faceDroop !== null;
    case "what_happened":
      return facts.description.trim().length >= 12;
    case "bleeding":
    case "obstetric_bleeding":
      return facts.severeBleeding !== null;
    case "trapped":
      return facts.trapped !== null;
    case "severe_pain":
      return facts.severePain !== null;
    case "pregnancy_emergency":
      return facts.pregnancyEmergency !== null;
    case "can_speak":
      return facts.strokeSigns.speech !== null;
  }
}

function applyAnswer(facts: IntakeFacts, key: QuestionKey, raw: string): void {
  const tri = parseTriState(raw) ?? "unknown";
  switch (key) {
    case "conscious":
      facts.conscious = tri;
      if (tri === "no" && !facts.redFlags.includes("unconscious")) facts.redFlags.push("unconscious");
      return;
    case "breathing":
      facts.breathingDifficulty = tri;
      if (tri === "yes") facts.symptoms.push("Breathing difficulty");
      return;
    case "chest_pain":
      facts.chestPain = tri;
      if (tri === "yes") facts.symptoms.push("Chest pain");
      return;
    case "weakness":
      facts.strokeSigns.weakness = tri;
      if (tri === "yes") facts.symptoms.push("Sudden weakness on one side");
      return;
    case "speech":
    case "can_speak": {
      // "Can the patient speak normally?" is inverted relative to "difficulty speaking?".
      const value: TriState = key === "can_speak" ? (tri === "yes" ? "no" : tri === "no" ? "yes" : "unknown") : tri;
      facts.strokeSigns.speech = value;
      if (value === "yes") facts.symptoms.push("Difficulty speaking");
      return;
    }
    case "face_droop":
      facts.strokeSigns.faceDroop = tri;
      if (tri === "yes") facts.symptoms.push("Face drooping on one side");
      return;
    case "bleeding":
    case "obstetric_bleeding":
      facts.severeBleeding = tri;
      if (tri === "yes") facts.symptoms.push("Significant bleeding");
      return;
    case "trapped":
      facts.trapped = tri;
      return;
    case "severe_pain":
      facts.severePain = tri;
      if (tri === "yes") facts.symptoms.push("Severe pain");
      return;
    case "pregnancy_emergency":
      facts.pregnancyEmergency = tri;
      return;
    case "what_happened":
      facts.description = facts.description ? `${facts.description} ${raw.trim()}` : raw.trim();
      return;
    case "onset": {
      const parsed = parseOnset(raw);
      facts.onsetLabel = raw.trim().length <= 60 ? parsed.label : parsed.label.slice(0, 60);
      facts.onsetMinutes = parsed.minutes;
      return;
    }
    case "category":
      // Handled through category detection before applyAnswer is called.
      return;
  }
}

export function buildSummary(facts: IntakeFacts, lang: Lang = "en"): IntakeSummary {
  const urgency = assessUrgency(facts).urgency;
  const basis = assessUrgency(facts).basis;
  const category = facts.category ?? "general";
  return {
    category,
    urgentHelp: urgency === "critical" || urgency === "high",
    urgency,
    urgencyBasis: basis,
    description: facts.description.slice(0, 500),
    symptoms: Array.from(new Set(facts.symptoms)).slice(0, 10),
    conscious: facts.conscious,
    breathingDifficulty: facts.breathingDifficulty,
    severeBleeding: facts.severeBleeding,
    onsetLabel: facts.onsetLabel,
    redFlags: facts.redFlags,
    disclaimer: DISCLAIMER[lang],
    generatedAt: Date.now(),
  };
}

function mergeSymptoms(facts: IntakeFacts, text: string): void {
  for (const s of detectSymptoms(text)) {
    if (!facts.symptoms.includes(s)) facts.symptoms.push(s);
  }
}

function absorbSignals(facts: IntakeFacts, text: string): void {
  const lower = text.toLowerCase();
  const flags = detectRedFlags(text);
  for (const f of flags) {
    if (!facts.redFlags.includes(f)) facts.redFlags.push(f);
  }
  // A red flag in the latest message overrides earlier answers.
  if (flags.includes("unconscious") || /\bnot conscious\b|\bunresponsive\b/.test(lower)) facts.conscious = "no";
  if (flags.includes("not_breathing")) facts.breathingDifficulty = "yes";
  if (flags.includes("severe_bleeding")) facts.severeBleeding = "yes";
  if (/\bcan(?:'|no)t breathe\b|\bshortness of breath\b|\bbreathless\b|difficulty breathing|trouble breathing/.test(lower) && facts.breathingDifficulty === null) {
    facts.breathingDifficulty = "yes";
  }
  // Learn yes-answers already stated in free text so the assistant does not ask them again.
  if (facts.chestPain === null && /\bchest (?:pain|tight|heavy|discomfort|pressure)\b|\bseene mein dard\b|सीने में दर्द|छातीत दुख/.test(lower)) {
    facts.chestPain = "yes";
    if (!facts.symptoms.includes("Chest pain")) facts.symptoms.push("Chest pain");
  }
  if (facts.breathingDifficulty === "yes" && !facts.symptoms.includes("Breathing difficulty")) {
    facts.symptoms.push("Breathing difficulty");
  }
  if (facts.severeBleeding === null && /bleeding heavily|heavy bleeding|severe bleeding|bleeding a lot/.test(lower)) {
    facts.severeBleeding = "yes";
  }
  if (facts.strokeSigns.weakness === null && /weakness on one side|one side weakness|numbness on one side|\bparalys|lakwa|लकवा|पक्षाघात/.test(lower)) {
    facts.strokeSigns.weakness = "yes";
    if (!facts.symptoms.includes("Weakness / numbness")) facts.symptoms.push("Weakness / numbness");
  }
  if (facts.strokeSigns.speech === null && /slurred|slurring|cannot speak|can't speak|unable to speak|difficulty speaking/.test(lower)) {
    facts.strokeSigns.speech = "yes";
    if (!facts.symptoms.includes("Slurred speech")) facts.symptoms.push("Slurred speech");
  }
  if (facts.strokeSigns.faceDroop === null && /face droop|facial droop|one side of the face|face is drooping|चेहरा लटक|चेहऱ्याची एक बाजू झुक/.test(lower)) {
    facts.strokeSigns.faceDroop = "yes";
  }
  if (facts.severePain === null && /severe pain|very painful|तेज़ दर्द|तेज दर्द|तीव्र वेदना/.test(lower)) {
    facts.severePain = "yes";
  }
  if (facts.trapped === null && /\btrapped\b|unable to move|cannot move/.test(lower)) facts.trapped = "yes";
  if (facts.pregnancyEmergency === null && /\bpregnant\b|\bpregnancy\b/.test(lower)) facts.pregnancyEmergency = "yes";
}

/**
 * Questions the assistant may ask next: the deterministic next question first,
 * followed by the remaining useful plan questions. Used by the AI layer so it
 * can pick the most relevant one while staying inside the safe question set.
 */
export function upcomingQuestions(state: AssistantState): QuestionKey[] {
  const out: QuestionKey[] = [];
  if (state.pending && state.pending in QUESTION_TEXT) out.push(state.pending as QuestionKey);
  if (state.escalation || state.stage === "summary") return out;
  const plan = state.facts.category ? PLANS[state.facts.category] : [];
  for (const key of plan) {
    if (out.includes(key)) continue;
    if (state.asked.includes(key)) continue;
    if (factKnown(state.facts, key)) continue;
    out.push(key);
  }
  return out;
}

function nextQuestion(state: AssistantState): QuestionKey | null {
  const { facts, asked } = state;
  const plan = facts.category ? PLANS[facts.category] : [];

  if (state.escalation) {
    // Immediate escalation: at most one critical question (consciousness), then summary.
    if (facts.conscious === null && !asked.includes("conscious")) return "conscious";
    return null;
  }
  if (!facts.category) {
    return asked.includes("category") ? null : "category";
  }
  for (const key of plan) {
    if (asked.includes(key)) continue;
    if (factKnown(facts, key)) continue;
    return key;
  }
  return null;
}

/**
 * Processes one patient message and returns the next assistant state.
 * Never throws; incomplete or unclear answers are handled as "unknown".
 */
export function respond(state: AssistantState, rawText: string): AssistantState {
  const text = rawText.trim();
  if (!text) return state;
  const lang = state.lang;
  const next: AssistantState = {
    ...state,
    facts: {
      ...state.facts,
      symptoms: [...state.facts.symptoms],
      strokeSigns: { ...state.facts.strokeSigns },
      redFlags: [...state.facts.redFlags],
    },
    asked: [...state.asked],
    messages: [...state.messages, msg("patient", text)],
  };
  const facts = next.facts;
  const wasFirst = next.stage === "greeting";
  let newlyDetected: PatientEmergencyCategory | null = null;

  if (wasFirst) {
    next.stage = "intake";
    facts.description = text.slice(0, 300);
  }

  // Category detection (description, free text, or category quick reply).
  const detected = detectCategory(text);
  if (detected && !facts.category) {
    facts.category = detected;
    newlyDetected = detected;
  } else if (next.pending === "category" && !facts.category) {
    facts.category = "general";
    newlyDetected = "general";
  }

  // Red flags take priority over routine questioning.
  const flagsBefore = facts.redFlags.length;
  absorbSignals(facts, text);
  if (facts.redFlags.length > flagsBefore) next.escalation = true;

  // Apply the pending answer (if any) before deciding what to ask next.
  if (state.pending) {
    const key = state.pending as QuestionKey;
    if (key === "category") {
      // A free-text description was already classified above.
      if (!facts.category) facts.category = "general";
    } else {
      const tri = parseTriState(text);
      // Free-text answers with no clear yes/no still pass through for text questions.
      if (key === "what_happened" || key === "onset" || tri !== null) {
        applyAnswer(facts, key, text);
      } else {
        // Try to learn something from a descriptive answer.
        applyAnswer(facts, key, "unknown");
        absorbSignals(facts, text);
      }
    }
    next.asked.push(key);
    next.pending = null;
  }

  mergeSymptoms(facts, text);

  // Re-check category now that answers may mention e.g. "he is pregnant".
  if (!facts.category) {
    const late = detectCategory(text);
    if (late) {
      facts.category = late;
      newlyDetected = late;
    }
  }

  if (next.escalation && !state.escalation) {
    next.messages.push(msg("assistant", S.escalate[lang]));
  } else if (wasFirst) {
    if (newlyDetected === "cardiac") next.messages.push(msg("assistant", S.seriousCardiac[lang]));
    else if (newlyDetected === "stroke") next.messages.push(msg("assistant", S.seriousStroke[lang]));
    else next.messages.push(msg("assistant", S.ack[lang]));
  }

  const question = nextQuestion(next);
  if (question) {
    if (question === "conscious" && next.escalation) {
      // keep the escalation lead, question follows in its own bubble
    }
    const key = question as QuestionKey;
    next.messages.push(msg("assistant", QUESTION_TEXT[key][lang]));
    next.pending = key;
    return next;
  }

  // No more questions: produce the structured summary.
  if (facts.conscious === null) facts.conscious = "unknown";
  const summary = buildSummary(facts, lang);
  next.summary = summary;
  next.stage = "summary";
  next.pending = null;
  if (!next.asked.includes("category") && state.pending === "category") next.asked.push("category");
  next.messages.push(msg("assistant", S.summaryReady[lang]));
  return next;
}

/* ---------------------------- display helpers --------------------------- */

export function triStateLabel(value: TriState | null, lang: Lang): string {
  if (value === "yes") return lang === "en" ? "Yes" : lang === "hi" ? "हाँ" : "होय";
  if (value === "no") return lang === "en" ? "No" : lang === "hi" ? "नहीं" : "नाही";
  return lang === "en" ? "Not known" : lang === "hi" ? "पता नहीं" : "माहीत नाही";
}

export function localized(l3: L3, lang: Lang): string {
  return l3[lang];
}

/** Language detection helper for the "future multilingual" architecture. */
export function scriptLanguage(text: string): Lang | null {
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return null;
}
