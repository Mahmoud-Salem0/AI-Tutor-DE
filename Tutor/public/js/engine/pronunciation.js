export const GERMAN_PHONEME_RULES = [
  {
    id: 'umlaut_front_rounded',
    labelDe: 'Umlaute (ä / ö / ü)',
    pattern: /[äöüÄÖÜ]/,
    tipDe: 'Runde die Lippen deutlich bei „ö“ (wie o, aber Zunge wie e) und „ü“ (wie u, aber Zunge wie i).',
    tipEn: 'Round your lips firmly for ö (say "e" with rounded "o" lips) and ü (say "ee" with rounded "oo" lips).',
    tipAr: 'ضم الشفتين بوضوح عند نطق ö و ü مع بقاء اللسان للأمام مثل نطق e و i.'
  },
  {
    id: 'ich_ach_laut',
    labelDe: 'Ich-Laut & Ach-Laut (ch)',
    pattern: /ch/i,
    tipDe: 'Nach i/e/ä/ö/ü weiches „ch“ (Ich-Laut /ç/ wie in „ich“); nach a/o/u/au raues „ch“ (Ach-Laut /x/ wie in „Buch“).',
    tipEn: 'Use soft palatal /ç/ after i/e/ä/ö/ü (ich, möchte) and guttural /x/ after a/o/u/au (Buch, machen).',
    tipAr: 'ينطق ch ناعمًا بعد i/e/ä/ö/ü (مثل ich) وحلقيًا مثل حرف الخاء بعد a/o/u/au (مثل Buch).'
  },
  {
    id: 'sch_st_sp',
    labelDe: 'Zischlaute (sch / st- / sp-)',
    pattern: /(?:sch|\bst|\bsp)/i,
    tipDe: '„sch“ sowie „st-“ und „sp-“ am Wortanfang werden immer wie deutsches „sch“ (/ʃ/) gesprochen (z. B. Straße, sprechen).',
    tipEn: 'Pronounce "sch" and word-initial "st-" / "sp-" with a clear "sh" (/ʃ/) sound (Straße, sprechen).',
    tipAr: 'ينطق المقطع sch وكذلك st و sp في بداية الكلمة بصوت الشين الواضح (ش).'
  },
  {
    id: 'ei_ie_diphthong',
    labelDe: 'Diphthong „ei“ vs. langes „ie“',
    pattern: /(?:ei|ie)/i,
    tipDe: '„ei“ klingt wie /aɪ̯/ (mein, Zeit); „ie“ ist immer ein langes, klares /iː/ (wie, spielen).',
    tipEn: '"ei" sounds like English "eye" (/aɪ̯/), while "ie" is always a long "ee" (/iː/).',
    tipAr: 'المقطع ei يُنطق «آي» (مثل Zeit)، بينما ie يُنطق ياءً ممدودة طويلة (مثل wie).'
  },
  {
    id: 'z_tz_affricate',
    labelDe: 'Affrikate „z / tz“ (/t͡s/)',
    pattern: /(?:tz|z)/i,
    tipDe: 'Deutsches „z“ und „tz“ klingen immer scharf wie „ts“ (/t͡s/ in Zeit, Platz) — nie stimmhaft wie englisches z.',
    tipEn: 'German "z" and "tz" are always a sharp "ts" (/t͡s/, as in "cats"), never a buzzing English "z".',
    tipAr: 'حرف z و tz في الألمانية يُنطق دائمًا «تس» حادًا (مثل Zeit) وليس زايًا.'
  },
  {
    id: 'pf_cluster',
    labelDe: 'Konsonantenverbindung „pf“',
    pattern: /pf/i,
    tipDe: 'Sprich beide Laute eng verbunden: erst kurzes „p“, sofort gefolgt von „f“ (Apfel, Pflicht).',
    tipEn: 'Articulate both consonants smoothly together: quick "p" immediately releasing into "f" (Apfel, Pferd).',
    tipAr: 'انطق الحرفين معًا بسرعة دون فصل: p خفيفة يتبعها فورًا f (مثل Apfel).'
  },
  {
    id: 'eszett_sharp_s',
    labelDe: 'Scharfes „ß“ & „ss“',
    pattern: /(?:ß|ss)/i,
    tipDe: '„ß“ steht nach langem Vokal (Straße) und klingt immer stimmlos scharf /s/; „ss“ folgt auf kurzen Vokal (Wasser).',
    tipEn: '"ß" follows a long vowel and is always a crisp voiceless /s/ (Straße); "ss" follows a short vowel (Wasser).',
    tipAr: 'حرف ß يأتي بعد حركة طويلة ويُنطق سينًا حادة غير مجهورة، بينما ss يأتي بعد حركة قصيرة.'
  }
];

export function normalizeWord(word) {
  return String(word || '').trim().replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g, '').toLowerCase();
}

export function stripGermanUmlauts(word) {
  return String(word || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
}

export function tokenizeForPronunciation(text) {
  const matches = String(text || '').match(/[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*/g);
  return matches ? matches.map((surface) => ({ surface, norm: normalizeWord(surface) })).filter((w) => w.norm) : [];
}

export function levenshteinDistance(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const prev = new Array(t.length + 1);
  const curr = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) prev[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j += 1) prev[j] = curr[j];
  }
  return prev[t.length];
}

export function detectWordPhonemes(word) {
  const clean = String(word || '');
  return GERMAN_PHONEME_RULES.filter((rule) => rule.pattern.test(clean));
}

export function scoreGermanPronunciation(targetText, spokenText) {
  const targetWords = tokenizeForPronunciation(targetText);
  const spokenWords = tokenizeForPronunciation(spokenText);
  if (!targetWords.length) {
    return { overallScore: 0, matchedCount: 0, closeCount: 0, missedCount: 0, wordResults: [], phonemeFeedback: [], summaryDe: 'Kein Zieltext zum Vergleichen vorhanden.' };
  }
  const usedSpoken = new Set();
  const wordResults = [];
  const phonemeMap = new Map();
  let matchedCount = 0;
  let closeCount = 0;
  let missedCount = 0;

  for (let i = 0; i < targetWords.length; i += 1) {
    const tw = targetWords[i];
    let bestIdx = -1;
    let bestDist = Infinity;
    let umlautMismatch = false;
    for (let j = 0; j < spokenWords.length; j += 1) {
      if (usedSpoken.has(j)) continue;
      const sw = spokenWords[j];
      if (sw.norm === tw.norm) { bestIdx = j; bestDist = 0; break; }
      const dist = levenshteinDistance(tw.norm, sw.norm);
      const posPenalty = Math.abs(i - j) * 0.15;
      if (dist + posPenalty < bestDist) { bestDist = dist; bestIdx = j; }
    }
    const maxLen = Math.max(tw.norm.length, bestIdx >= 0 ? spokenWords[bestIdx].norm.length : 1);
    const similarity = bestIdx >= 0 ? 1 - bestDist / maxLen : 0;
    let status = 'missed';
    let spokenSurface = '';
    if (bestIdx >= 0 && bestDist === 0) {
      status = 'matched'; spokenSurface = spokenWords[bestIdx].surface; usedSpoken.add(bestIdx); matchedCount += 1;
    } else if (bestIdx >= 0 && (similarity >= 0.58 || stripGermanUmlauts(tw.norm) === stripGermanUmlauts(spokenWords[bestIdx].norm))) {
      status = 'close'; spokenSurface = spokenWords[bestIdx].surface; usedSpoken.add(bestIdx); closeCount += 1;
      if (/[äöü]/.test(tw.norm) && stripGermanUmlauts(tw.norm) === stripGermanUmlauts(spokenWords[bestIdx].norm)) umlautMismatch = true;
    } else {
      missedCount += 1;
    }
    const phonemes = status === 'matched' ? [] : detectWordPhonemes(tw.surface);
    if (umlautMismatch && !phonemes.some((p) => p.id === 'umlaut_front_rounded')) phonemes.unshift(GERMAN_PHONEME_RULES[0]);
    for (const rule of phonemes) {
      if (!phonemeMap.has(rule.id)) phonemeMap.set(rule.id, { ...rule, words: [tw.surface] });
      else if (!phonemeMap.get(rule.id).words.includes(tw.surface)) phonemeMap.get(rule.id).words.push(tw.surface);
    }
    wordResults.push({ target: tw.surface, spoken: spokenSurface, status, umlautMismatch, phonemeIds: phonemes.map((p) => p.id) });
  }

  const overallScore = Math.round(((matchedCount + closeCount * 0.6) / targetWords.length) * 100);
  const phonemeFeedback = Array.from(phonemeMap.values()).slice(0, 3);
  const summaryDe = overallScore >= 90 ? 'Ausgezeichnete Aussprache! Sehr klare Artikulation und Worttreue.' : overallScore >= 70 ? 'Gute Verständlichkeit — achte noch gezielt auf die markierten Wörter und Laute.' : 'Noch etwas üben: Sprich den Satz langsam nach und fokussiere dich auf die hervorgehobenen Laute.';
  return { overallScore, matchedCount, closeCount, missedCount, wordResults, phonemeFeedback, summaryDe };
}

export function buildPronunciationRevisionItem(targetText, result) {
  const focus = result?.phonemeFeedback?.map((p) => p.labelDe).join(', ') || 'Deutliche Artikulation';
  const weakWords = (result?.wordResults || []).filter((w) => w.status !== 'matched').map((w) => w.target).slice(0, 5);
  return {
    id: `pron_${Date.now()}`,
    promptDe: `Aussprache üben (${result?.overallScore ?? 0}%): ${String(targetText || '').slice(0, 140)}`,
    correctAnswer: weakWords.length ? `Fokuswörter: ${weakWords.join(', ')}` : String(targetText || '').slice(0, 140),
    explanationDe: `${focus} — ${result?.phonemeFeedback?.[0]?.tipDe || 'Langsam und deutlich laut nachsprechen.'}`,
    skill: 'Aussprache'
  };
}
