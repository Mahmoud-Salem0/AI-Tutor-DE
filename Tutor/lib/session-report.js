/**
 * DeutschMeister AI 2.0 — Evidence-Based Session Evaluation, Performance Reporting
 * & Learning-From-Mistakes Engine
 *
 * Strictly grounded in actual conversation transcripts:
 * - Clearly distinguishes MEASURED metrics from AI/heuristic ESTIMATES
 * - Never invents mistakes not present in the user's transcript
 * - Tracks recurring mistakes across sessions and adapts future coaching
 * - Persists isolated per-user Conversation, Session Report, Mistakes, Vocabulary,
 *   Recommendations, and Performance logs in Tutor/Logs/Users/<User_ID>/
 */
import crypto from 'node:crypto';
import {
  listUserRecords,
  logPerformanceEvent,
  readUserRecord,
  recordImprovement,
  writeUserRecord
} from './storage.js';
import { extractSignalsFromTurns, getUserMemory, saveUserMemory } from './memory-engine.js';

const GERMAN_CONNECTORS = [
  'weil', 'obwohl', 'deshalb', 'deswegen', 'trotzdem', 'außerdem', 'jedoch', 'während',
  'damit', 'sodass', 'falls', 'sobald', 'bevor', 'nachdem', 'allerdings', 'einerseits',
  'andererseits', 'dennoch', 'indem', 'obgleich', 'infolgedessen', 'hingegen'
];

const SERVER_GRAMMAR_RULES = [
  {
    id: 'ich_bin_interesse',
    re: /\bich bin interesse(?:rt)?\s+(?:in|für|über)\b/i,
    category: 'Reflexivverben & Präpositionen',
    ruleType: 'Regel',
    priority: 'Hoch',
    fixFn: (m) => m.replace(/ich bin interesse(?:rt)?\s+(?:in|für|über)/i, 'ich interessiere mich für'),
    explanationDe: 'Das reflexive Verb „sich interessieren“ verlangt die Präposition „für“ + Akkusativ (oder „interessiert sein an“ + Dativ).',
    nativeAlternative: 'Ich interessiere mich sehr für dieses Thema.',
    extraExampleDe: 'Beispiel: Ich interessiere mich für künstliche Intelligenz.',
    source: 'Duden / IDS grammis'
  },
  {
    id: 'weil_v2_order',
    re: /\bweil\s+(ich|du|er|sie|es|wir|ihr|man)\s+(habe|bin|ist|sind|kann|muss|will|möchte|gehe|arbeite|lerne|brauche|finde|glaube)\b/i,
    category: 'Nebensatz-Wortstellung (Verb am Ende)',
    ruleType: 'Regel',
    priority: 'Hoch',
    fixFn: (m) => `${m} … [Verb ans Satzende]`,
    explanationDe: 'Nach der subordinierenden Konjunktion „weil“ steht das konjugierte Verb im Standardsprachgebrauch am Ende des Nebensatzes.',
    nativeAlternative: '…, weil ich heute länger arbeiten muss.',
    extraExampleDe: 'Beispiel: Ich lerne Deutsch, weil ich in Deutschland arbeiten möchte.',
    source: 'Goethe-Institut / Duden'
  },
  {
    id: 'ich_habe_gegangen',
    re: /\bich habe\s+(?:[\wäöüß]+\s+){0,3}(gegangen|gekommen|gefahren|geflogen|geblieben|gewesen)\b/i,
    category: 'Perfekt-Hilfsverb (sein statt haben)',
    ruleType: 'Regel',
    priority: 'Hoch',
    fixFn: (m) => m.replace(/\bich habe\b/i, 'ich bin'),
    explanationDe: 'Verben der Fortbewegung und Zustandsänderung (gehen, kommen, fahren, fliegen, bleiben, sein) bilden das Perfekt mit „sein“.',
    nativeAlternative: 'Ich bin gestern ins Büro gegangen.',
    extraExampleDe: 'Beispiel: Wir sind pünktlich in Berlin angekommen.',
    source: 'Duden / DW Learn German'
  },
  {
    id: 'ich_will_fragen',
    re: /\bich will\s+(?:dich|Sie|etwas)\s+fragen\b/i,
    category: 'Höflichkeit & Register (Stil)',
    ruleType: 'Stil',
    priority: 'Mittel',
    fixFn: (m) => m.replace(/\bich will\b/i, 'ich möchte'),
    explanationDe: '„Ich will“ wirkt im Gespräch oft zu direkt; „ich möchte“ oder „ich würde gern“ klingt deutlich natürlicher und höflicher.',
    nativeAlternative: 'Ich würde dich gern etwas fragen.',
    extraExampleDe: 'Beispiel: Ich möchte Sie gern nach dem Termin fragen.',
    source: 'Goethe-Institut / Stilberatung'
  },
  {
    id: 'mit_der_freund',
    re: /\bmit\s+der\s+(Freund|Kollege|Chef|Lehrer|Zug|Bus|Mann)\b/i,
    category: 'Kasus nach Präposition (Dativ)',
    ruleType: 'Regel',
    priority: 'Hoch',
    fixFn: (m) => m.replace(/\bmit\s+der\b/i, 'mit dem'),
    explanationDe: 'Die Präposition „mit“ verlangt immer den Dativ. Maskuline Nomen erhalten im Dativ „dem“ (nicht „der“).',
    nativeAlternative: 'Ich fahre mit dem Zug zur Arbeit.',
    extraExampleDe: 'Beispiel: Ich habe mit dem Kollegen über das Projekt gesprochen.',
    source: 'Duden / IDS grammis'
  },
  {
    id: 'v2_inversion',
    re: /\b(?:Gestern|Heute|Morgen|Danach|Deshalb|Trotzdem|Leider|Normalerweise)\s+(ich|du|er|sie|wir)\s+(habe|bin|gehe|arbeite|lerne|war|mache|möchte|kann|will|spreche)\b/i,
    category: 'Verb-Zweit-Stellung (Inversion)',
    ruleType: 'Regel',
    priority: 'Hoch',
    fixFn: (m) => m.replace(/^(Gestern|Heute|Morgen|Danach|Deshalb|Trotzdem|Leider|Normalerweise)\s+(\w+)\s+(\w+)/i, '$1 $3 $2'),
    explanationDe: 'Steht eine Zeit- oder Satzangabe auf Position 1, bleibt das konjugierte Verb auf Position 2 und das Subjekt folgt danach (Inversion).',
    nativeAlternative: 'Gestern habe ich lange Deutsch geübt.',
    extraExampleDe: 'Beispiel: Morgen gehe ich ins Büro.',
    source: 'Duden / Goethe-Institut'
  },
  {
    id: 'danke_fuer_hilfen',
    re: /\b(?:warten auf|denken an|sprechen über)\s+(?:dem|der)\s+(?:Antwort|Termin|Problem|Projekt)\b/i,
    category: 'Präpositionen & Kasus',
    ruleType: 'Regel',
    priority: 'Mittel',
    fixFn: (m) => m.replace(/\bdem\b/i, 'das').replace(/\bder\b/i, 'die'),
    explanationDe: 'Verben wie „warten auf“, „denken an“ und „sprechen über“ verlangen den Akkusativ.',
    nativeAlternative: 'Wir sprechen über das neue Projekt.',
    extraExampleDe: 'Beispiel: Ich warte auf die Antwort.',
    source: 'Duden / IDS grammis'
  }
];

export function analyzeTranscriptDeterministic(userTurns = []) {
  const found = [];
  const seen = new Set();

  for (const turn of userTurns) {
    const text = String(turn || '').trim();
    if (!text) continue;
    for (const rule of SERVER_GRAMMAR_RULES) {
      const match = text.match(rule.re);
      if (match) {
        const orig = match[0];
        const corrected = rule.fixFn(orig);
        const key = `${rule.id}::${orig.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          found.push({
            original: text,
            corrected: text.replace(orig, corrected),
            explanationDe: rule.explanationDe,
            nativeAlternative: rule.nativeAlternative,
            extraExampleDe: rule.extraExampleDe,
            category: rule.category,
            ruleType: rule.ruleType,
            priority: rule.priority,
            source: rule.source
          });
        }
      }
    }
  }
  return found;
}

function estimateCefrFromEvidence({ avgWords, connectorCount, errorsPer100, uniqueRatio, currentLevel }) {
  const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  let idx = Math.max(0, levels.indexOf(currentLevel || 'B1'));
  if (avgWords >= 16 && connectorCount >= 3 && errorsPer100 <= 4 && uniqueRatio >= 0.65) idx = Math.min(5, Math.max(idx, 4));
  else if (avgWords >= 11 && connectorCount >= 2 && errorsPer100 <= 8) idx = Math.min(4, Math.max(idx, 3));
  else if (avgWords >= 7 && errorsPer100 <= 14) idx = Math.max(2, Math.min(3, idx));
  else if (avgWords < 5 && errorsPer100 > 18) idx = Math.min(1, idx);
  return levels[idx];
}

function mapCategoryToRecommendation(category) {
  const map = {
    'Nebensatz-Wortstellung (Verb am Ende)': {
      titleDe: 'Nebensätze mit weil, dass & obwohl festigen',
      moduleId: 'grammatik',
      exerciseDe: 'Bilde 5 Sätze mit „weil“ und „obwohl“ über deinen Arbeitsalltag — Verb immer ans Satzende.',
      whyItMattersDe: 'Korrekte Verbendstellung in Nebensätzen ist ein zentrales Bewertungskriterium ab CEFR B1/B2.'
    },
    'Verb-Zweit-Stellung (Inversion)': {
      titleDe: 'Verb-Zweit-Stellung (Inversion) nach Zeitangaben trainieren',
      moduleId: 'grammatik',
      exerciseDe: 'Starte im nächsten Gespräch 4 Sätze mit „Gestern…“, „Deshalb…“, „Trotzdem…“ + Verb auf Position 2.',
      whyItMattersDe: 'Die V2-Regel ist das wichtigste Strukturprinzip des deutschen Hauptsatzes.'
    },
    'Perfekt-Hilfsverb (sein statt haben)': {
      titleDe: 'Perfekt mit „sein“ vs. „haben“ sicher anwenden',
      moduleId: 'grammatik',
      exerciseDe: 'Erzähle kurz von deiner letzten Reise und achte bewusst auf gehen/fahren/kommen/bleiben mit „sein“.',
      whyItMattersDe: 'Hilfsverb-Verwechslungen fallen im gesprochenen Deutsch sofort auf.'
    },
    'Reflexivverben & Präpositionen': {
      titleDe: 'Verben mit festen Präpositionen (sich interessieren für, warten auf)',
      moduleId: 'wortschatz',
      exerciseDe: 'Wiederhole 5 Verb-Präposition-Paare im SRS-Trainer und nutze sie im nächsten Live-Gespräch.',
      whyItMattersDe: 'Feste Verb-Präposition-Verbindungen machen dein Deutsch sofort idiomatischer.'
    },
    'Kasus nach Präposition (Dativ)': {
      titleDe: 'Dativ- & Wechselpräpositionen im Gespräch trainieren',
      moduleId: 'grammatik',
      exerciseDe: 'Übe im Modul Grammatik die Dativ-Präpositionen (mit, nach, aus, zu, von, bei) mit Alltagsbeispielen.',
      whyItMattersDe: 'Sichere Kasusendungen erhöhen Verständlichkeit und Präzision deutlich.'
    }
  };
  return (
    map[category] || {
      titleDe: `Gezieltes Training: ${category}`,
      moduleId: 'grammatik',
      exerciseDe: `Übe ${category} gezielt im nächsten Live-Gespräch und im passenden Lernmodul.`,
      whyItMattersDe: 'Wiederkehrende Fehler in diesem Bereich lassen sich durch gezieltes Sprechtraining schnell abbauen.'
    }
  );
}

/**
 * Generates an evidence-based Session Performance Report, updates the user's 10-category memory,
 * detects recurring mistakes across sessions, and persists everything into Tutor/Logs/Users/<User_ID>/.
 */
export async function completeAndEvaluateSession({
  userId,
  user = {},
  scenario = 'Freies Gespräch',
  cefrLevel = 'B1',
  durationSec = 0,
  providerUsed = 'gemini',
  modelUsed = 'gemini-3.5-flash-lite',
  transcript = [], // [{ role: 'user'|'assistant', textDe, corrections?, introducedVocab? }]
  clientCorrections = []
}) {
  const sessionId = `sess_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const endedAt = new Date().toISOString();
  const startedAt = new Date(Date.now() - Math.max(0, Number(durationSec) || 0) * 1000).toISOString();

  const userTurns = transcript.filter((m) => m.role === 'user').map((m) => String(m.textDe || '').trim()).filter(Boolean);
  const assistantTurns = transcript.filter((m) => m.role === 'assistant');

  // 1. Measured objective metrics (never fabricated)
  const words = userTurns.join(' ').split(/\s+/).filter(Boolean);
  const totalWords = words.length;
  const uniqueWords = new Set(words.map((w) => w.toLowerCase().replace(/[.,!?;:„“"()]/g, '')).filter(Boolean));
  const uniqueWordRatio = totalWords > 0 ? Number((uniqueWords.size / totalWords).toFixed(2)) : 0;
  const avgWordsPerTurn = userTurns.length > 0 ? Number((totalWords / userTurns.length).toFixed(1)) : 0;

  const lowerJoined = userTurns.join(' ').toLowerCase();
  const usedConnectors = GERMAN_CONNECTORS.filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(lowerJoined));
  const subordinateClauseCount = (lowerJoined.match(/\b(weil|obwohl|dass|wenn|während|damit|bevor|nachdem)\b/gi) || []).length;

  // 2. Collect ONLY actual evidence-backed mistakes (deterministic + LLM corrections present in this session)
  const detErrors = analyzeTranscriptDeterministic(userTurns);
  const transcriptCorrections = [
    ...clientCorrections,
    ...assistantTurns.flatMap((m) => (Array.isArray(m.corrections) ? m.corrections : []))
  ].filter((c) => c && c.original && c.corrected);

  const mergedMistakes = [];
  const seenKeys = new Set();
  for (const c of [...transcriptCorrections, ...detErrors]) {
    const key = `${String(c.category || 'Sprachhinweis').toLowerCase()}::${String(c.original).toLowerCase().slice(0, 60)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    mergedMistakes.push({
      category: c.category || 'Grammatik & Ausdruck',
      ruleType: c.ruleType || 'Regel',
      original: String(c.original),
      correction: String(c.corrected || c.correction),
      explanation: String(c.explanationDe || c.explanation || ''),
      nativeAlternative: String(c.nativeAlternative || c.corrected || ''),
      example: String(c.extraExampleDe || c.example || ''),
      priority: c.priority || (c.ruleType === 'Regel' ? 'Hoch' : 'Mittel'),
      source: c.source || 'Duden / Goethe-Institut'
    });
  }

  const errorsPer100Words = totalWords > 0 ? Number(((mergedMistakes.length / totalWords) * 100).toFixed(1)) : 0;

  // 3. Load existing memory & prior reports for cross-session comparison & recurring mistake detection
  const memory = await getUserMemory(userId, user);
  const priorReports = await listUserRecords(userId, 'sessionReports', 10);
  const prevReport = priorReports[0] || null;

  const existingMistakes = Array.isArray(memory.repeatedMistakes) ? [...memory.repeatedMistakes] : [];
  const recurringInThisSession = [];

  for (const m of mergedMistakes) {
    const existingIdx = existingMistakes.findIndex(
      (e) => e.category.toLowerCase() === m.category.toLowerCase()
    );
    if (existingIdx !== -1) {
      existingMistakes[existingIdx].occurrenceCount = (existingMistakes[existingIdx].occurrenceCount || 1) + 1;
      existingMistakes[existingIdx].lastSeenAt = endedAt;
      existingMistakes[existingIdx].lastOriginal = m.original;
      existingMistakes[existingIdx].lastCorrection = m.correction;
      m.isRecurring = true;
      m.totalOccurrences = existingMistakes[existingIdx].occurrenceCount;
      recurringInThisSession.push(m.category);
    } else {
      existingMistakes.unshift({
        category: m.category,
        ruleType: m.ruleType,
        original: m.original,
        corrected: m.correction,
        explanationDe: m.explanation,
        nativeAlternative: m.nativeAlternative,
        occurrenceCount: 1,
        firstSeenAt: endedAt,
        lastSeenAt: endedAt
      });
      m.isRecurring = false;
      m.totalOccurrences = 1;
    }

    const prevWeak = memory.grammarWeaknesses[m.category] || { count: 0, examples: [], tipDe: '' };
    memory.grammarWeaknesses[m.category] = {
      count: (prevWeak.count || 0) + 1,
      examples: [m.original, ...(prevWeak.examples || [])].slice(0, 4),
      tipDe: m.explanation || prevWeak.tipDe,
      status: (prevWeak.count || 0) + 1 >= 2 ? 'recurring' : 'active'
    };
  }

  // 4. Compute Estimated Scores (clearly labeled as estimates derived from measured evidence)
  const grammaticalAccuracy = Math.max(35, Math.min(98, Math.round(94 - errorsPer100Words * 3.2)));
  const fluency = Math.max(35, Math.min(96, Math.round(48 + Math.min(32, avgWordsPerTurn * 2.2) + Math.min(16, userTurns.length * 3))));
  const vocabularyRange = Math.max(35, Math.min(96, Math.round(45 + uniqueWordRatio * 45 + Math.min(10, usedConnectors.length * 3))));
  const sentenceComplexity = Math.max(35, Math.min(96, Math.round(46 + Math.min(30, avgWordsPerTurn * 1.8) + Math.min(20, subordinateClauseCount * 6))));
  const communicationEffectiveness = Math.round((fluency * 0.4 + grammaticalAccuracy * 0.35 + vocabularyRange * 0.25));
  const overallScore = Math.round((grammaticalAccuracy + fluency + vocabularyRange + sentenceComplexity) / 4);
  const estimatedCefr = estimateCefrFromEvidence({
    avgWords: avgWordsPerTurn,
    connectorCount: usedConnectors.length,
    errorsPer100: errorsPer100Words,
    uniqueRatio: uniqueWordRatio,
    currentLevel: cefrLevel
  });

  // 5. Section B: Evidence-backed Strengths (with actual quotes from userTurns)
  const strengths = [];
  if (usedConnectors.length > 0) {
    const quote = userTurns.find((t) => usedConnectors.some((c) => t.toLowerCase().includes(c))) || userTurns[0];
    strengths.push({
      area: 'Konnektoren & Satzverknüpfung',
      detailDe: `Du hast gezielt Konnektoren eingesetzt (${usedConnectors.slice(0, 4).join(', ')}).`,
      exampleQuote: quote
    });
  }
  const longestCleanTurn = [...userTurns]
    .sort((a, b) => b.length - a.length)
    .find((t) => !mergedMistakes.some((m) => m.original === t));
  if (longestCleanTurn) {
    strengths.push({
      area: 'Klare, fehlerfreie Satzkonstruktion',
      detailDe: 'Du hast einen vollständigen Gedanken klar und ohne erkannte Standardfehler ausgedrückt.',
      exampleQuote: longestCleanTurn
    });
  }
  if (avgWordsPerTurn >= 8) {
    strengths.push({
      area: 'Ausdrucksfähigkeit & Gesprächsfluss',
      detailDe: `Mit durchschnittlich ${avgWordsPerTurn} Wörtern pro Beitrag führst du aktive, zusammenhängende Gespräche.`,
      exampleQuote: userTurns[userTurns.length - 1] || ''
    });
  }
  if (strengths.length === 0 && userTurns.length > 0) {
    strengths.push({
      area: 'Aktive Teilnahme auf Deutsch',
      detailDe: `Du hast ${userTurns.length} eigene Beiträge auf Deutsch formuliert.`,
      exampleQuote: userTurns[0]
    });
  }

  // 6. Section D & E: Prioritized Improvement Areas & Specific Recommendations
  const uniqueCats = Array.from(new Set(mergedMistakes.map((m) => m.category)));
  const improvements = uniqueCats.map((cat, i) => {
    const mapped = mapCategoryToRecommendation(cat);
    const isRec = recurringInThisSession.includes(cat);
    return {
      rank: i + 1,
      area: cat,
      isRecurring: isRec,
      whyItMattersDe: isRec
        ? `Wiederkehrende Schwäche (${memory.grammarWeaknesses[cat]?.count || 2}× erkannt): ${mapped.whyItMattersDe}`
        : mapped.whyItMattersDe
    };
  });
  if (improvements.length === 0 && usedConnectors.length < 2) {
    improvements.push({
      rank: 1,
      area: 'Komplexere Satzverbindungen (Konnektoren)',
      isRecurring: false,
      whyItMattersDe: 'Verbinde Ideen häufiger mit „obwohl“, „deshalb“, „einerseits … andererseits“, um B2/C1-Niveau zu erreichen.'
    });
  }

  const recommendations = uniqueCats.slice(0, 3).map((cat) => {
    const mapped = mapCategoryToRecommendation(cat);
    return {
      titleDe: mapped.titleDe,
      actionView: mapped.moduleId === 'wortschatz' ? 'srs' : 'modules',
      moduleId: mapped.moduleId,
      exerciseDe: mapped.exerciseDe,
      targetLevel: estimatedCefr
    };
  });
  if (recommendations.length === 0) {
    recommendations.push({
      titleDe: 'Meinungsäußerung & Argumentation auf nächstem Niveau',
      actionView: 'tutor',
      moduleId: 'sprechen',
      exerciseDe: 'Führe im Modus „Diskussionen“ ein kurzes Streitgespräch mit Pro- und Kontra-Argumenten.',
      targetLevel: estimatedCefr
    });
  }

  // 7. Section F: Session-over-Session Comparison (grounded strictly in real prior report)
  const comparison = prevReport
    ? {
        hasPreviousSession: true,
        previousDate: prevReport.createdAt,
        previousScore: prevReport.overallScore,
        currentScore: overallScore,
        scoreDelta: overallScore - prevReport.overallScore,
        previousCefr: prevReport.estimatedCefr,
        currentCefr: estimatedCefr,
        recurringWeaknesses: Array.from(new Set(recurringInThisSession)),
        newlyIdentifiedWeaknesses: uniqueCats.filter((c) => !recurringInThisSession.includes(c))
      }
    : {
        hasPreviousSession: false,
        noteDe: 'Erste ausgewertete Sitzung — dient als Ausgangsbasis für zukünftige Vergleiche.'
      };

  // 8. Extract signals, vocabulary & build Next-Conversation Continuity Recommendation
  const signals = extractSignalsFromTurns(userTurns);
  if (signals.detectedName && !memory.identity.preferredName) {
    memory.identity.preferredName = signals.detectedName;
  }
  const mergedTopics = Array.from(new Set([...signals.topics, ...(memory.interestsAndTopics || [])])).slice(0, 15);
  memory.interestsAndTopics = mergedTopics;

  const primaryTopic = signals.topics[0] || scenario;
  const meaningfulTurn = [...userTurns]
    .reverse()
    .find((t) => {
      const cleaned = String(t || '').trim();
      return cleaned.length >= 15 && cleaned.split(/\s+/).length >= 3;
    });
  const lastUserSnippet = (meaningfulTurn || '').slice(0, 110);
  const summaryDe = `Gespräch (${scenario}, ${userTurns.length} Beiträge, ${totalWords} Wörter) über ${primaryTopic}. ${
    mergedMistakes.length > 0
      ? `Schwerpunkte zur Verbesserung: ${uniqueCats.slice(0, 2).join(', ')}.`
      : 'Sehr sicherer Ausdruck ohne erkannte Standardfehler.'
  }`;
  const openThreadDe = lastUserSnippet
    ? `Zuletzt hast du erwähnt: „${lastUserSnippet}“.`
    : '';

  const nextTopicRecommendation = {
    topicDe:
      recurringInThisSession.length > 0
        ? `${primaryTopic} vertiefen & gezielt ${recurringInThisSession[0]} anwenden`
        : `${primaryTopic} weiterführen — mit eigener Meinung und Gegenargumenten`,
    reasonDe:
      recurringInThisSession.length > 0
        ? `Diese Schwäche trat erneut auf und lässt sich direkt im Kontext von ${primaryTopic} festigen.`
        : `Knüpft direkt an dein letztes Gespräch über ${primaryTopic} an.`,
    suggestedLevel: estimatedCefr
  };

  // Extract introduced vocabulary from assistant turns
  const introduced = assistantTurns.flatMap((m) => (Array.isArray(m.introducedVocab) ? m.introducedVocab : []));
  for (const v of introduced) {
    const de = String(v.de || '').trim();
    if (!de) continue;
    if (!memory.vocabularyLearned.some((x) => x.german.toLowerCase() === de.toLowerCase())) {
      memory.vocabularyLearned.unshift({
        german: de,
        english: String(v.en || v.meaning || ''),
        arabic: String(v.ar || ''),
        exampleDe: String(v.exampleDe || ''),
        synonyms: Array.isArray(v.synonyms) ? v.synonyms : [],
        collocations: Array.isArray(v.collocations) ? v.collocations : [],
        grammarInfo: String(v.grammarInfo || ''),
        learnedAt: endedAt,
        revisionStatus: 'new'
      });
    }
  }
  memory.vocabularyLearned = memory.vocabularyLearned.slice(0, 200);
  memory.repeatedMistakes = existingMistakes.slice(0, 100);
  memory.conversationSummaries.unshift({
    sessionId,
    date: endedAt,
    scenario,
    topicLabel: primaryTopic,
    turns: userTurns.length,
    summaryDe,
    openThreadDe
  });
  memory.conversationSummaries = memory.conversationSummaries.slice(0, 40);
  memory.previousRecommendations = [nextTopicRecommendation, ...(memory.previousRecommendations || [])].slice(0, 15);
  memory.proficiency.cefrLevel = cefrLevel;
  memory.progressAndAchievements.sessionsCompleted = (memory.progressAndAchievements.sessionsCompleted || 0) + 1;
  memory.progressAndAchievements.totalTurns = (memory.progressAndAchievements.totalTurns || 0) + userTurns.length;
  memory.progressAndAchievements.lastEstimatedCefr = estimatedCefr;
  memory.progressAndAchievements.skillSnapshots = [
    ...(memory.progressAndAchievements.skillSnapshots || []),
    {
      date: endedAt.slice(0, 10),
      sessionId,
      overallScore,
      grammaticalAccuracy,
      fluency,
      vocabularyRange,
      sentenceComplexity,
      estimatedCefr
    }
  ].slice(-30);

  await saveUserMemory(userId, memory);

  const report = {
    id: `rep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    sessionId,
    userId,
    scenario,
    createdAt: endedAt,
    estimatedCefr,
    overallScore,
    measuredMetrics: {
      turnsCount: userTurns.length,
      totalWords,
      avgWordsPerTurn,
      uniqueWordRatio,
      connectorsUsed: usedConnectors,
      subordinateClauseCount,
      detectedMistakesCount: mergedMistakes.length,
      errorsPer100Words,
      durationSec: Number(durationSec) || 0,
      pronunciationNote: 'Browser-STT liefert keine phonetische Audio-Bewertung (nur Transkript-basiert gemessen).'
    },
    aiEstimates: {
      disclaimerDe: 'Hinweis: Die folgenden Teilwerte sind heuristische/KI-Schätzungen auf Basis deines tatsächlichen Gesprächstranskripts.',
      communicationEffectiveness,
      fluency,
      grammaticalAccuracy,
      vocabularyRange,
      sentenceComplexity,
      estimatedCefr
    },
    strengths,
    mistakes: mergedMistakes,
    improvements,
    recommendations,
    comparison,
    nextTopicRecommendation,
    providerUsed,
    modelUsed
  };

  // Persist isolated Conversation + Session Report + System Performance Log
  const tsPrefix = endedAt.replace(/[:.]/g, '-');
  await Promise.all([
    writeUserRecord(userId, 'conversations', `${tsPrefix}_${sessionId}.json`, {
      sessionId,
      userId,
      scenario,
      cefrLevel,
      providerUsed,
      modelUsed,
      startedAt,
      endedAt,
      durationSec: Number(durationSec) || 0,
      summaryDe,
      openThreadDe,
      transcript
    }),
    writeUserRecord(userId, 'sessionReports', `${tsPrefix}_${report.id}.json`, report),
    logPerformanceEvent({
      userId,
      sessionId,
      reportId: report.id,
      overallScore,
      estimatedCefr,
      turnsCount: userTurns.length,
      mistakesCount: mergedMistakes.length,
      recurringCount: recurringInThisSession.length
    })
  ]);

  // If recurring mistakes detected, log a versioned learning-from-mistakes adaptation record
  if (recurringInThisSession.length > 0) {
    await recordImprovement({
      scope: 'user_preference',
      userId,
      issueSummary: `Wiederkehrende Schwäche in Sitzung ${sessionId}: ${recurringInThisSession.join(', ')}`,
      rootCause: 'Fehlerkategorie trat in mindestens zwei unabhängigen Sitzungen desselben Lernenden auf.',
      proposedChange: `Nächstes Gespräch automatisch auf „${nextTopicRecommendation.topicDe}“ fokussieren und gezielte Coaching-Hinweise aktivieren.`,
      validationStatus: 'applied'
    });
  }

  return { report, memory };
}

/**
 * Records explicit user feedback ratings (1-5) on tutor replies, corrections, translations,
 * naturalness, or recommendations, and queues low ratings for controlled admin review.
 */
export async function recordUserFeedback({ userId, sessionId = null, targetType = 'tutor_reply', rating, comment = '', contextSnippet = '' }) {
  const numericRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 3)));
  const entry = {
    id: `fb_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    userId,
    sessionId,
    targetType,
    rating: numericRating,
    comment: String(comment || '').slice(0, 500),
    contextSnippet: String(contextSnippet || '').slice(0, 300),
    createdAt: new Date().toISOString()
  };

  const existing = await readUserRecord(userId, 'learningHistory', 'feedback.json', []);
  existing.unshift(entry);
  await writeUserRecord(userId, 'learningHistory', 'feedback.json', existing.slice(0, 200));

  if (numericRating <= 2) {
    await recordImprovement({
      scope: 'pedagogy_rule',
      userId,
      issueSummary: `Niedrige Nutzerbewertung (${numericRating}/5) für ${targetType}`,
      rootCause: entry.comment || 'Benutzer meldete unzureichende Qualität oder Natürlichkeit.',
      proposedChange: `Admin-Prüfung der Coaching- oder Korrekturregel anhand Kontext: „${entry.contextSnippet.slice(0, 120)}“`,
      validationStatus: 'pending_review'
    });
  }
  return entry;
}
