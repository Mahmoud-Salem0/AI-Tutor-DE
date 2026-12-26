export const GERMAN_PHONEME_RULES = [
  {
    id: 'umlaut_front_rounded',
    labelDe: 'Umlaute (ä / ö / ü)',
    pattern: /[äöüÄÖÜ]/,
    tipDe: 'Runde die Lippen deutlich bei „ö“ (wie o, aber Zunge wie e) und „ü“ (wie u, aber Zunge wie i).',
    tipEn: 'Round your lips firmly for ö (say "e" with rounded "o" lips) and ü (say "ee" with rounded "oo" lips).',
    tipAr: '\u0636\u0645 \u0627\u0644\u0634\u0641\u062a\u064a\u0646 \u0628\u0648\u0636\u0648\u062d \u0639\u0646\u062f \u0646\u0637\u0642 \u00f6 \u0648 \u00fc \u0645\u0639 \u0628\u0642\u0627\u0621 \u0627\u0644\u0644\u0633\u0627\u0646 \u0644\u0644\u0623\u0645\u0627\u0645 \u0645\u062b\u0644 \u0646\u0637\u0642 e \u0648 i.'
  },
  {
    id: 'ich_ach_laut',
    labelDe: 'Ich-Laut & Ach-Laut (ch)',
    pattern: /ch/i,
    tipDe: 'Nach i/e/ä/ö/ü weiches „ch“ (Ich-Laut /ç/ wie in „ich“); nach a/o/u/au raues „ch“ (Ach-Laut /x/ wie in „Buch“).',
    tipEn: 'Use soft palatal /ç/ after i/e/ä/ö/ü (ich, möchte) and guttural /x/ after a/o/u/au (Buch, machen).',
    tipAr: '\u064a\u0646\u0637\u0642 ch \u0646\u0627\u0639\u0645\u064b\u0627 \u0628\u0639\u062f i/e/\u00e4/\u00f6/\u00fc (\u0645\u062b\u0644 ich) \u0648\u062d\u0644\u0642\u064a\u064b\u0627 \u0645\u062b\u0644 \u062d\u0631\u0641 \u0627\u0644\u062e\u0627\u0621 \u0628\u0639\u062f a/o/u/au (\u0645\u062b\u0644 Buch).'
  },
  {
    id: 'sch_st_sp',
    labelDe: 'Zischlaute (sch / st- / sp-)',
    pattern: /(?:sch|\bst|\bsp)/i,
    tipDe: '„sch“ sowie „st-“ und „sp-“ am Wortanfang werden immer wie deutsches „sch“ (/ʃ/) gesprochen (z. B. Straße, sprechen).',
    tipEn: 'Pronounce "sch" and word-initial "st-" / "sp-" with a clear "sh" (/ʃ/) sound (Straße, sprechen).',
    tipAr: '\u064a\u0646\u0637\u0642 \u0627\u0644\u0645\u0642\u0637\u0639 sch \u0648\u0643\u0630\u0644\u0643 st \u0648 sp \u0641\u064a \u0628\u062f\u0627\u064a\u0629 \u0627\u0644\u0643\u0644\u0645\u0629 \u0628\u0635\u0648\u062a \u0627\u0644\u0634\u064a\u0646 \u0627\u0644\u0648\u0627\u0636\u062d (\u0634).'
  },
  {
    id: 'ei_ie_diphthong',
    labelDe: 'Diphthong „ei“ vs. langes „ie“',
    pattern: /(?:ei|ie)/i,
    tipDe: '„ei“ klingt wie /aɪ̯/ (mein, Zeit); „ie“ ist immer ein langes, klares /iː/ (wie, spielen).',
    tipEn: '"ei" sounds like English "eye" (/aɪ̯/), while "ie" is always a long "ee" (/iː/).',
    tipAr: '\u0627\u0644\u0645\u0642\u0637\u0639 ei \u064a\u064f\u0646\u0637\u0642 \u00ab\u0622\u064a\u00bb (\u0645\u062b\u0644 Zeit)\u060c \u0628\u064a\u0646\u0645\u0627 ie \u064a\u064f\u0646\u0637\u0642 \u064a\u0627\u0621\u064b \u0645\u0645\u062f\u0648\u062f\u0629 \u0637\u0648\u064a\u0644\u0629 (\u0645\u062b\u0644 wie).'
  },
  {
    id: 'z_tz_affricate',
    labelDe: 'Affrikate „z / tz“ (/t͡s/)',
    pattern: /(?:tz|z)/i,
    tipDe: 'Deutsches „z“ und „tz“ klingen immer scharf wie „ts“ (/t͡s/ in Zeit, Platz) — nie stimmhaft wie englisches z.',
    tipEn: 'German "z" and "tz" are always a sharp "ts" (/t͡s/, as in "cats"), never a buzzing English "z".',
    tipAr: '\u062d\u0631\u0641 z \u0648 tz \u0641\u064a \u0627\u0644\u0623\u0644\u0645\u0627\u0646\u064a\u0629 \u064a\u064f\u0646\u0637\u0642 \u062f\u0627\u0626\u0645\u064b\u0627 \u00ab\u062a\u0633\u00bb \u062d\u0627\u062f\u064b\u0627 (\u0645\u062b\u0644 Zeit) \u0648\u0644\u064a\u0633 \u0632\u0627\u064a\u064b\u0627.'
  },
  {
    id: 'pf_cluster',
    labelDe: 'Konsonantenverbindung „pf“',
    pattern: /pf/i,
    tipDe: 'Sprich beide Laute eng verbunden: erst kurzes „p“, sofort gefolgt von „f“ (Apfel, Pflicht).',
    tipEn: 'Articulate both consonants smoothly together: quick "p" immediately releasing into "f" (Apfel, Pferd).',
    tipAr: '\u0627\u0646\u0637\u0642 \u0627\u0644\u062d\u0631\u0641\u064a\u0646 \u0645\u0639\u064b\u0627 \u0628\u0633\u0631\u0639\u0629 \u062f\u0648\u0646 \u0641\u0635\u0644: p \u062e\u0641\u064a\u0641\u0629 \u064a\u062a\u0628\u0639\u0647\u0627 \u0641\u0648\u0631\u064b\u0627 f (\u0645\u062b\u0644 Apfel).'
  },
  {
    id: 'eszett_sharp_s',
    labelDe: 'Scharfes „ß“ & „ss“',
    pattern: /(?:ß|ss)/i,
    tipDe: '„ß“ steht nach langem Vokal (Straße) und klingt immer stimmlos scharf /s/; „ss“ folgt auf kurzen Vokal (Wasser).',
    tipEn: '"ß" follows a long vowel and is always a crisp voiceless /s/ (Straße); "ss" follows a short vowel (Wasser).',
    tipAr: '\u062d\u0631\u0641 \u00df \u064a\u0623\u062a\u064a \u0628\u0639\u062f \u062d\u0631\u0643\u0629 \u0637\u0648\u064a\u0644\u0629 \u0648\u064a\u064f\u0646\u0637\u0642 \u0633\u064a\u0646\u064b\u0627 \u062d\u0627\u062f\u0629 \u063a\u064a\u0631 \u0645\u062c\u0647\u0648\u0631\u0629\u060c \u0628\u064a\u0646\u0645\u0627 ss \u064a\u0623\u062a\u064a \u0628\u0639\u062f \u062d\u0631\u0643\u0629 \u0642\u0635\u064a\u0631\u0629.'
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
