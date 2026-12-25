/**
 * Intelligent German Linguistic Analyzer, Content-Validation Mechanism & Translation Engine
 * Grounded in: Goethe-Institut, DW Learn German / Nicos Weg, Duden, IDS grammis,
 * Council of Europe CEFR Companion Volume, telc, and ÖSD.
 *
 * IMPORTANT (Rule 12): No simulated/hardcoded AI conversation replies!
 * Live conversation is handled strictly by real AI models (/api/tutor-stream, LiveKit, or WebRTC).
 * This module provides deterministic Duden/IDS grammar validation, content verification,
 * and structured translation assistance.
 */

import { SRS_DECK, TOKEN_DICTIONARY, PHRASE_TRANSLATIONS } from '../data/vocab-and-dictionary.js';

export const TRUSTED_SOURCES = [
  'Goethe-Institut',
  'Goethe-Zertifikat',
  'DW Learn German',
  'Nicos Weg',
  'Duden',
  'IDS',
  'grammis',
  'CEFR',
  'GER',
  'telc',
  'ÖSD',
  'Amtliche Rechtschreibregeln'
];

/**
 * Content-Validation Mechanism (Requirement 6):
 * Verifies that every linguistic rule or educational item cites an authoritative source,
 * distinguishes fixed rules from stylistic recommendations, and flags uncertainty explicitly.
 */
export function validateLinguisticClaim(item = {}) {
  const sourceStr = String(item.source || '');
  const hasTrustedSource = TRUSTED_SOURCES.some((s) => sourceStr.toLowerCase().includes(s.toLowerCase()));
  const ruleType = item.ruleType === 'Regel' || item.ruleType === 'Stil' ? item.ruleType : 'Ungeprüft';
  const verified = hasTrustedSource && Boolean(item.explanationDe);

  return {
    verified,
    ruleType,
    source: hasTrustedSource ? sourceStr : 'Nicht verifiziert',
    uncertaintyNotice: verified
      ? ''
      : 'Hinweis (Qualitätsprüfung): Diese Angabe konnte nicht gegen eine hinterlegte Standardquelle (Duden/IDS/Goethe-Institut) verifiziert werden.'
  };
}

/**
 * Curated Deterministic German Error-Detection Rules (Duden / IDS grammis / Goethe-Institut)
 * Each rule returns all 5 required correction elements + extra example:
 *  1. original  2. corrected  3. explanationDe  4. nativeAlternative  5. explanationEn / explanationAr
 */
const LINGUISTIC_RULES = [
  {
    id: 'interessiert_fuer',
    category: 'Reflexivverb + Präposition (sich interessieren für)',
    ruleType: 'Regel',
    source: 'Duden / IDS grammis / Goethe-Institut B1',
    pattern: /\b(ich|du|er|sie|wir|ihr)\s+(bin|bist|ist|sind|seid)\s+(?:sehr\s+)?interessiert\s+(?:für|fuer)\s+([^.,!?]+)/i,
    build(match, sentence) {
      const subj = match[1];
      const obj = match[3].trim();
      const subjLow = subj.toLowerCase();
      const conjMap = {
        ich: 'interessiere mich',
        du: 'interessierst dich',
        er: 'interessiert sich',
        sie: 'interessiert sich',
        wir: 'interessieren uns',
        ihr: 'interessiert euch'
      };
      const fixedVerb = conjMap[subjLow] || 'interessiere mich';
      const corrected = sentence.replace(match[0], `${subj} ${fixedVerb} für ${obj}`);
      const capObj = obj.charAt(0).toUpperCase() + obj.slice(1);
      return {
        original: sentence,
        corrected,
        explanationDe: `Im Deutschen verwendet man bei Interesse an etwas aktiv das reflexive Verb „sich interessieren für + Akkusativ“ („${subj} ${fixedVerb} für …“). „interessiert sein an + Dativ“ existiert zwar als Zustandspassiv, aber nicht mit „für“ (häufiger Einfluss aus dem Englischen „interested in/for“).`,
        explanationEn: `German uses the reflexive verb "sich interessieren für + accusative" ("${subj} ${fixedVerb} für…"). "interessiert sein" only pairs with "an + dative", never "für".`,
        explanationAr: `في الألمانية نستخدم الفعل الانعكاسي "sich interessieren für + Akkusativ" ("${subj} ${fixedVerb} für...")، ولا يُستخدم "interessiert sein" مع "für" بل مع "an + Dativ" فقط.`,
        nativeAlternative: `${capObj} interessiert mich besonders.`,
        extraExampleDe: 'Zusatzbeispiel: Ich interessiere mich sehr für eine langfristige Zusammenarbeit in Ihrem Team.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'weil_verb_second',
    category: 'Verbposition im Nebensatz (weil/dass/obwohl)',
    ruleType: 'Regel',
    source: 'Duden Grammatik / IDS grammis',
    pattern: /\b(weil|obwohl|dass)\s+(ich|du|er|sie|es|wir|ihr|man)\s+(bin|bist|ist|sind|habe|hast|hat|haben|kann|kannst|muss|musst|möchte|will|gehe|komme|lerne|arbeite|brauche)\b([^.,!?]+)/i,
    build(match, sentence) {
      const conj = match[1];
      const subj = match[2];
      const verb = match[3];
      const rest = match[4].trim();
      const correctedClause = `${conj} ${subj} ${rest} ${verb}`;
      const corrected = sentence.replace(match[0], correctedClause);
      return {
        original: sentence,
        corrected,
        explanationDe: `Nach der subordinierenden Konjunktion „${conj}“ steht das konjugierte Verb („${verb}“) im Standarddeutschen am Ende des Nebensatzes (Verb-Endstellung).`,
        explanationEn: `After the subordinating conjunction "${conj}", the conjugated verb ("${verb}") must move to the end of the clause.`,
        explanationAr: `بعد أداة الربط الثانوية "${conj}" يجب وضع الفعل المصرف ("${verb}") في نهاية الجملة الفرعية.`,
        nativeAlternative: `${corrected} (Alternativ im Hauptsatz mit „denn“: …, denn ${subj} ${verb} ${rest}.)`,
        extraExampleDe: 'Zusatzbeispiel: Ich lerne jeden Tag, weil ich sicherer sprechen möchte.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'v2_inversion',
    category: 'V2-Regel / Inversion im Hauptsatz',
    ruleType: 'Regel',
    source: 'IDS grammis / Duden',
    pattern: /\b(Heute|Gestern|Morgen|Jetzt|Danach|Deshalb|Trotzdem|Am Wochenende|Leider)\s+(ich|du|er|sie|es|wir|ihr)\s+(bin|habe|gehe|komme|lerne|arbeite|möchte|kann|muss|war|hatte|fahre|besuche)\b/i,
    build(match, sentence) {
      const adv = match[1];
      const subj = match[2];
      const verb = match[3];
      const corrected = sentence.replace(match[0], `${adv} ${verb} ${subj.toLowerCase()}`);
      return {
        original: sentence,
        corrected,
        explanationDe: `Wenn ein Aussagesatz mit einem Adverb wie „${adv}“ beginnt (Position 1), muss das konjugierte Verb („${verb}“) direkt auf Position 2 folgen — das Subjekt rückt dahinter (Inversion).`,
        explanationEn: `When a German sentence starts with an adverb like "${adv}" (Position 1), the conjugated verb ("${verb}") must stay in Position 2 before the subject.`,
        explanationAr: `عندما تبدأ الجملة الألمانية بظرف مثل "${adv}" في الموقع الأول، يجب أن يأتي الفعل المصرف ("${verb}") مباشرة في الموقع الثاني قبل الفاعل.`,
        nativeAlternative: corrected,
        extraExampleDe: 'Zusatzbeispiel: Gestern habe ich ein wichtiges Gespräch auf Deutsch geführt.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'perfekt_gehen_haben',
    category: 'Perfekt-Hilfsverb (haben vs. sein)',
    ruleType: 'Regel',
    source: 'Duden / Goethe-Institut A2',
    pattern: /\b(habe|hast|hat|haben)\b([^.,!?]*)\b(gegangen|gefahren|gekommen|geflogen|geblieben|gewesen)\b/i,
    build(match, sentence) {
      const auxMap = { habe: 'bin', hast: 'bist', hat: 'ist', haben: 'sind' };
      const oldAux = match[1].toLowerCase();
      const newAux = auxMap[oldAux] || 'bin';
      const part = match[3];
      const corrected = sentence.replace(new RegExp(`\\b${match[1]}\\b`, 'i'), newAux);
      return {
        original: sentence,
        corrected,
        explanationDe: `„${part}“ drückt eine Ortsveränderung bzw. einen Zustand aus und bildet das Perfekt zwingend mit „sein“ („${newAux} … ${part}“), nicht mit „haben“.`,
        explanationEn: `"${part}" expresses movement/change of location or state and requires the auxiliary "sein" ("${newAux}"), not "haben".`,
        explanationAr: `الفعل "${part}" يدل على حركة أو انتقال، لذا يُصاغ الماضي التام معه باستخدام "sein" ("${newAux}") وليس "haben".`,
        nativeAlternative: corrected,
        extraExampleDe: 'Zusatzbeispiel: Letztes Jahr bin ich zum ersten Mal nach Wien gereist.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'warten_fuer',
    category: 'Verb mit Präposition (warten auf + Akkusativ)',
    ruleType: 'Regel',
    source: 'Duden / DW Nicos Weg',
    pattern: /\b(warte|wartest|wartet|warten)\s+(?:für|fuer)\s+([^.,!?]+)/i,
    build(match, sentence) {
      const verb = match[1];
      const obj = match[2].trim();
      const corrected = sentence.replace(match[0], `${verb} auf ${obj}`);
      return {
        original: sentence,
        corrected,
        explanationDe: 'Im Deutschen heißt es fest „warten auf + Akkusativ“ (nicht „warten für“ — Interferenz aus dem Englischen „wait for“).',
        explanationEn: 'German requires "warten auf + accusative" (never "warten für").',
        explanationAr: 'في الألمانية يُستخدم الفعل "warten" دائمًا مع حرف الجر "auf + Akkusativ" وليس "für".',
        nativeAlternative: corrected,
        extraExampleDe: 'Zusatzbeispiel: Ich warte schon seit zehn Minuten auf den Bus.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'ich_will_polite',
    category: 'Höflichkeit & Register (will vs. möchte / hätte gern)',
    ruleType: 'Stil',
    source: 'Goethe-Institut Pragmatik',
    pattern: /\bich\s+will\s+(ein|eine|einen|kaffee|wasser|termin|informationen|hilfe)\b/i,
    build(match, sentence) {
      const corrected = sentence.replace(/\bich\s+will\b/i, 'Ich hätte gern');
      return {
        original: sentence,
        corrected,
        explanationDe: 'Grammatisch korrekt, aber „ich will“ klingt beim Bestellen oder Bitten im Deutschen sehr direkt. Stilempfehlung: Verwende „Ich hätte gern …“ oder „Könnte ich bitte … bekommen?“.',
        explanationEn: 'Grammatically valid, but "ich will" sounds overly blunt in German requests. Native-like alternative: "Ich hätte gern…".',
        explanationAr: 'الجملة صحيحة نحويًا، لكن "ich will" تبدو حادة وغير مهذبة عند الطلب. البديل الطبيعي المهذب هو "Ich hätte gern...".',
        nativeAlternative: sentence.replace(/\bich\s+will\b/i, 'Könnte ich bitte … bekommen / Ich hätte gern'),
        extraExampleDe: 'Zusatzbeispiel: Ich hätte gern einen Cappuccino mit Hafermilch, bitte.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'danke_fuer_ihr_hilfe',
    category: 'Genus & Artikel (feminin: die Hilfe / Entscheidung / Position)',
    ruleType: 'Regel',
    source: 'Duden',
    pattern: /\b(der|das|den|ein|mein|ihr)\s+(Hilfe|Entscheidung|Erfahrung|Frage|Wohnung|Arbeit|Zeit|Position)\b/i,
    build(match, sentence) {
      const noun = match[2];
      const art = match[1].toLowerCase();
      const map = { der: 'die', das: 'die', den: 'die', ein: 'eine', mein: 'meine', ihr: 'Ihre' };
      const fixedArt = map[art] || 'die';
      const corrected = sentence.replace(match[0], `${fixedArt} ${noun}`);
      return {
        original: sentence,
        corrected,
        explanationDe: `Das Nomen „${noun}“ ist feminin (die ${noun}). Deshalb lautet der Artikel bzw. das Possessivpronomen im Nominativ/Akkusativ „${fixedArt} ${noun}“.`,
        explanationEn: `"${noun}" is feminine (die ${noun}), so it requires "${fixedArt} ${noun}" in nominative/accusative.`,
        explanationAr: `الاسم "${noun}" مؤنث (die ${noun})، لذلك يحتاج إلى "${fixedArt} ${noun}".`,
        nativeAlternative: corrected,
        extraExampleDe: `Zusatzbeispiel: Vielen Dank für ${fixedArt === 'Ihre' ? 'Ihre' : 'die'} schnelle ${noun}!`,
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'mit_akkusativ',
    category: 'Kasus nach Präpositionen (mit + Dativ)',
    ruleType: 'Regel',
    source: 'Duden Grammatik',
    pattern: /\bmit\s+(den|einen|meinen)\s+([A-ZÄÖÜ][a-zäöüß]+)\b/,
    build(match, sentence) {
      const artMap = { den: 'dem', einen: 'einem', meinen: 'meinem' };
      const oldArt = match[1].toLowerCase();
      const noun = match[2];
      if (/n$|s$/i.test(noun) && /(Freunden|Kollegen|Eltern|Kindern|Leuten)$/i.test(noun)) {
        return null;
      }
      const fixedArt = artMap[oldArt] || 'dem';
      const corrected = sentence.replace(match[0], `mit ${fixedArt} ${noun}`);
      return {
        original: sentence,
        corrected,
        explanationDe: `Die Präposition „mit“ verlangt immer den Dativ. Im Singular (Maskulinum/Neutrum) lautet die Form „mit ${fixedArt} ${noun}“.`,
        explanationEn: 'The preposition "mit" always governs the dative case (Singular m./n.: dem/einem/meinem).',
        explanationAr: 'حرف الجر "mit" يأخذ دائمًا حالة المجرور (Dativ).',
        nativeAlternative: corrected,
        extraExampleDe: 'Zusatzbeispiel: Ich fahre jeden Morgen mit dem Zug zur Arbeit.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'trotz_dativ_style',
    category: 'Kasus (trotz + Genitiv im Standarddeutschen)',
    ruleType: 'Stil',
    source: 'Duden / IDS grammis',
    pattern: /\btrotz\s+dem\s+(Regen|Wetter|Stress|Problem)\b/i,
    build(match, sentence) {
      const noun = match[1];
      const genNoun = noun.endsWith('s') ? noun : `${noun}s`;
      const corrected = sentence.replace(match[0], `trotz des ${genNoun}`);
      return {
        original: sentence,
        corrected,
        explanationDe: `In der Umgangssprache hört man oft „trotz dem ${noun}“, aber im Standarddeutschen und in B2–C2-Prüfungen verlangt „trotz“ den Genitiv: „trotz des ${genNoun}“.`,
        explanationEn: 'Colloquially "trotz + dative" occurs, but standard written German and B2–C2 exams require the genitive.',
        explanationAr: 'في العامية يُستخدم Dativ أحيانًا بعد "trotz"، لكن في الألمانية الفصحى وامتحانات B2–C2 يجب استخدام Genitiv.',
        nativeAlternative: corrected,
        extraExampleDe: 'Zusatzbeispiel: Trotz des hohen Zeitdrucks haben wir das Projekt pünktlich abgeschlossen.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  },
  {
    id: 'ich_bin_kalt',
    category: 'Ausdruck (Mir ist kalt vs. Ich bin kalt)',
    ruleType: 'Regel',
    source: 'Goethe-Institut / Duden',
    pattern: /\bich\s+bin\s+(kalt|warm|heiß)\b/i,
    build(match, sentence) {
      const adj = match[1].toLowerCase();
      const corrected = sentence.replace(match[0], `Mir ist ${adj}`);
      return {
        original: sentence,
        corrected,
        explanationDe: `Für körperliches Temperaturempfinden verwendet man im Deutschen den Dativ: „Mir ist ${adj}“. „Ich bin kalt“ bedeutet hingegen „ich bin emotional gefühllos“.`,
        explanationEn: 'For physical temperature sensation, German uses dative "Mir ist kalt/warm". "Ich bin kalt" means emotionally cold.',
        explanationAr: 'للتعبير عن الشعور بالبرد أو الحر نستخدم Dativ: "Mir ist kalt/warm"، لأن "Ich bin kalt" تعني بارد المشاعر.',
        nativeAlternative: `Mir ist heute ziemlich ${adj}.`,
        extraExampleDe: 'Zusatzbeispiel: Kannst du bitte das Fenster schließen? Mir ist kalt.',
        category: this.category,
        ruleType: this.ruleType,
        source: this.source
      };
    }
  }
];

/**
 * Deterministic German Grammar & Style Analyzer
 */
export function analyzeGermanText(inputText, level = 'B1') {
  const text = String(inputText || '').trim();
  const corrections = [];

  for (const rule of LINGUISTIC_RULES) {
    const match = text.match(rule.pattern);
    if (match) {
      const built = rule.build(match, text);
      if (built) {
        built.validation = validateLinguisticClaim(built);
        corrections.push(built);
      }
    }
  }

  // Capitalization check for common German nouns
  const commonNouns = ['deutsch', 'arbeit', 'termin', 'zeit', 'wochenende', 'sprache', 'prüfung', 'erfahrung', 'entscheidung', 'position'];
  for (const n of commonNouns) {
    const rx = new RegExp(`\\b(der|die|das|ein|eine|einen|meine|mein|diese|gute|viel)\\s+(${n})\\b`);
    const m = text.match(rx);
    if (m) {
      const cap = n.charAt(0).toUpperCase() + n.slice(1);
      const corr = {
        original: m[0],
        corrected: `${m[1]} ${cap}`,
        explanationDe: `Im Deutschen werden alle Nomen großgeschrieben („${cap}“).`,
        explanationEn: `All German nouns must be capitalized ("${cap}").`,
        explanationAr: `في اللغة الألمانية تُكتب جميع الأسماء بحرف كبير ("${cap}").`,
        nativeAlternative: text.replace(m[0], `${m[1]} ${cap}`),
        extraExampleDe: `Zusatzbeispiel: Die ${cap} ist für mich sehr wichtig.`,
        category: 'Rechtschreibung (Großschreibung von Nomen)',
        ruleType: 'Regel',
        source: 'Amtliche Rechtschreibregeln / Duden'
      };
      corr.validation = validateLinguisticClaim(corr);
      corrections.push(corr);
      break;
    }
  }

  return { corrections, level };
}

/**
 * Integrated Translation & Linguistic Analysis (DE <-> AR / DE <-> EN)
 * Includes formal vs. informal alternatives and explicit uncertainty disclosure when offline.
 */
export function translateOffline(inputText, direction = 'de-both') {
  const raw = String(inputText || '').trim();
  const lower = raw.toLowerCase();

  const phraseMatch = PHRASE_TRANSLATIONS.find(
    (p) =>
      p.de.toLowerCase() === lower ||
      p.en.toLowerCase() === lower ||
      p.ar.toLowerCase() === lower ||
      (p.de.toLowerCase().includes(lower) && lower.length > 8)
  );

  const vocabMatch = SRS_DECK.find(
    (v) =>
      v.german.toLowerCase() === lower ||
      v.german.toLowerCase().replace(/^(der|die|das)\s+/, '') === lower ||
      (v.en.toLowerCase().includes(lower) && lower.length >= 3) ||
      (v.ar.includes(raw) && raw.length >= 2)
  );

  const germanSource = phraseMatch?.de || vocabMatch?.german || raw;
  const tokens = germanSource
    .replace(/[.,!?;:„“"()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const wordByWord = tokens.map((tok) => {
    const key = tok.toLowerCase();
    const dictHit = TOKEN_DICTIONARY[key];
    if (dictHit) {
      return { token: tok, pos: dictHit.pos, genderOrBase: dictHit.base, en: dictHit.en, ar: dictHit.ar };
    }
    const deckHit = SRS_DECK.find((v) => v.german.toLowerCase().endsWith(key));
    if (deckHit) {
      return {
        token: tok,
        pos: deckHit.pos,
        genderOrBase: deckHit.article ? `${deckHit.article} ${tok} (Pl.: ${deckHit.plural})` : deckHit.plural,
        en: deckHit.en,
        ar: deckHit.ar
      };
    }
    let posHint = /^[A-ZÄÖÜ]/.test(tok) ? 'Nomen (Großschreibung)' : 'Wort';
    let genderHint = '—';
    if (/(ung|heit|keit|schaft|tion|tät)$/.test(tok)) {
      posHint = 'Nomen';
      genderHint = `die ${tok} (feminin, Endungsregel)`;
    } else if (/(chen|lein)$/.test(tok)) {
      posHint = 'Nomen';
      genderHint = `das ${tok} (Neutrum, Endungsregel)`;
    }
    return { token: tok, pos: posHint, genderOrBase: genderHint, en: '—', ar: '—' };
  });

  if (phraseMatch) {
    const isFormal = /\bSie\b|\bIhnen\b/.test(phraseMatch.de);
    return {
      mode: 'verified-dictionary',
      original: raw,
      german: phraseMatch.de,
      translationEn: phraseMatch.en,
      translationAr: phraseMatch.ar,
      wordByWord,
      grammarNotes: phraseMatch.grammarNotes,
      formalAlternative: isFormal ? phraseMatch.de : `Formell (Sie): ${phraseMatch.de}`,
      informalAlternative: isFormal
        ? phraseMatch.de.replace(/Könnten Sie/g, 'Könntest du').replace(/Ihnen/g, 'dir')
        : phraseMatch.de,
      examples: [{ de: phraseMatch.de, en: phraseMatch.en, ar: phraseMatch.ar }],
      synonyms: [],
      antonyms: [],
      idioms: phraseMatch.idioms || [],
      collocations: phraseMatch.collocations || [],
      regionalNotes: 'Standarddeutsch (D-A-CH)',
      uncertaintyNote: '',
      sourceNote: 'Geprüfte Lernbank (Duden / Goethe-Institut)'
    };
  }

  if (vocabMatch) {
    return {
      mode: 'verified-dictionary',
      original: raw,
      german: vocabMatch.german,
      translationEn: vocabMatch.en,
      translationAr: vocabMatch.ar,
      wordByWord,
      grammarNotes: `${vocabMatch.pos}${vocabMatch.article ? ` · Artikel: ${vocabMatch.article}` : ''}${vocabMatch.plural ? ` · Formen: ${vocabMatch.plural}` : ''}${vocabMatch.ipa ? ` · Aussprache: ${vocabMatch.ipa}` : ''} (CEFR ${vocabMatch.level}).`,
      formalAlternative: `Formell: ${vocabMatch.exampleDe}`,
      informalAlternative: vocabMatch.collocations?.[0] ? `Alltag / Kollokation: ${vocabMatch.collocations[0]}` : '',
      examples: [{ de: vocabMatch.exampleDe, en: vocabMatch.exampleEn, ar: vocabMatch.exampleAr }],
      synonyms: vocabMatch.synonyms || [],
      antonyms: vocabMatch.antonyms || [],
      idioms: vocabMatch.idioms || [],
      collocations: vocabMatch.collocations || [],
      regionalNotes: 'Standarddeutsch (D-A-CH)',
      uncertaintyNote: '',
      sourceNote: vocabMatch.source
    };
  }

  const analysis = analyzeGermanText(raw);
  return {
    mode: 'local-morphological',
    original: raw,
    german: raw,
    translationEn: '',
    translationAr: '',
    wordByWord,
    grammarNotes:
      analysis.corrections.length > 0
        ? `Grammatik-Hinweis: ${analysis.corrections[0].explanationDe}`
        : 'Morphologische Wortanalyse abgeschlossen.',
    formalAlternative: '',
    informalAlternative: '',
    examples: [],
    synonyms: [],
    antonyms: [],
    idioms: [],
    collocations: [],
    regionalNotes: '',
    uncertaintyNote:
      'Nicht in der lokalen geprüften Wortdatenbank gefunden. Für kontextsensible Volltext-Übersetzungen (DE ↔ AR / EN) aktiviere bitte GEMINI_API_KEY oder OPENAI_API_KEY auf dem Server (/api/tutor).',
    sourceNote: 'Lokale morphologische Analyse (Duden-Endungsregeln)'
  };
}

export async function translateWithAssistant(inputText, direction = 'de-both', level = 'B1') {
  try {
    const resp = await fetch('/api/tutor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'translate',
        message: `Translation direction: ${direction}. Source text: ${inputText}`,
        level,
        helpLang: direction.includes('ar') ? 'ar' : 'en'
      })
    });
    if (resp.ok) {
      const json = await resp.json();
      if (json.mode === 'live-ai' && json.data) {
        return {
          mode: 'live-ai',
          original: inputText,
          german: json.data.german || inputText,
          translationEn: json.data.translationEn || '',
          translationAr: json.data.translationAr || '',
          wordByWord: json.data.wordByWord || [],
          grammarNotes: json.data.grammarNotes || '',
          formalAlternative: json.data.formalAlternative || '',
          informalAlternative: json.data.informalAlternative || '',
          examples: json.data.examples || [],
          synonyms: json.data.synonyms || [],
          antonyms: json.data.antonyms || [],
          idioms: json.data.idioms || [],
          collocations: json.data.collocations || [],
          regionalNotes: json.data.regionalNotes || '',
          uncertaintyNote: json.data.uncertaintyNote || '',
          sourceNote: json.data.sourceNote || 'Live KI-Sprachanalyse (Duden / IDS grammis orientiert)'
        };
      }
    }
  } catch {
    // Fall back cleanly to verified dictionary + explicit uncertainty disclosure
  }

  return translateOffline(inputText, direction);
}
