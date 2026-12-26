/**
 * Persistent Learner Profile, SM-2 Spaced Repetition, Weakness Tracking & Server Sync
 * Persists locally in localStorage and optionally syncs with /api/profile when running on a backend.
 */

import { SRS_DECK } from '../data/vocab-and-dictionary.js';

const BASE_STORAGE_KEY = 'deutschmeister_ai_state_v2';
let currentUserId = 'guest';

function getStorageKey() {
  return `${BASE_STORAGE_KEY}_${currentUserId || 'guest'}`;
}

export function getCurrentUserId() {
  return currentUserId;
}

export function setCurrentUserId(userId) {
  const next = String(userId || 'guest').trim() || 'guest';
  if (next !== currentUserId) {
    currentUserId = next;
    memoryState = null;
  }
  return loadState();
}

const DEFAULT_STATE = {
  level: 'B1',
  cefrSkills: { speaking: 'B1', listening: 'B1', reading: 'B1', writing: 'B1', interaction: 'B1', grammar: 'B1', vocabulary: 'B1' },
  desiredRetention: 0.9,
  examTargetDate: '',
  learningGoal: 'Flüssig im Alltag und Beruf auf Deutsch kommunizieren',
  helpLang: 'de', // 'de' | 'en' | 'ar'
  theme: 'light', // 'light' | 'dark'
  fontScale: 'normal', // 'normal' | 'large' | 'xlarge'
  reducedMotion: false,
  speechRate: 0.95,
  responseTiming: 'normal', // 'relaxed' | 'normal' | 'fast'
  correctionMode: 'immediate', // 'immediate' | 'end'
  xp: 0,
  streakDays: 0,
  lastActiveDate: new Date().toISOString().slice(0, 10),
  dailyGoalMinutes: 15,
  todayMinutes: 0,
  placementDone: false,
  lastActivity: null, // { view, label, detail, timestamp }
  skills: {
    Grammatik: 0,
    Wortschatz: 0,
    Sprechen: 0,
    Hören: 0,
    Lesen: 0,
    Schreiben: 0,
    Aussprache: 0,
    Prüfung: 0
  },
  weaknesses: {},
  revisionQueue: [],
  completedExercises: {},
  examHistory: [],
  srs: {},
  customVocab: [],
  wordStatus: {}, // { [normalizedGermanWord]: 'new' | 'learning' | 'known' }
  conversationHistory: [] // { date, scenario, turns, correctionsCount }
};

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Sandboxed iframe without storage access
  }
  return null;
}

let memoryState = null;

export function loadState() {
  if (memoryState) return memoryState;
  const storage = getSafeStorage();
  let parsed = null;
  if (storage) {
    try {
      const raw = storage.getItem(getStorageKey());
      if (raw) parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  memoryState = {
    ...DEFAULT_STATE,
    ...(parsed || {}),
    skills: { ...DEFAULT_STATE.skills, ...(parsed?.skills || {}) },
    cefrSkills: { ...DEFAULT_STATE.cefrSkills, ...(parsed?.cefrSkills || {}) },
    weaknesses: { ...(parsed?.weaknesses || {}) },
    revisionQueue: Array.isArray(parsed?.revisionQueue) ? parsed.revisionQueue : [],
    completedExercises: { ...(parsed?.completedExercises || {}) },
    examHistory: Array.isArray(parsed?.examHistory) ? parsed.examHistory : [],
    srs: { ...(parsed?.srs || {}) },
    customVocab: Array.isArray(parsed?.customVocab) ? parsed.customVocab : [],
    wordStatus: { ...(parsed?.wordStatus || {}) },
    conversationHistory: Array.isArray(parsed?.conversationHistory) ? parsed.conversationHistory : []
  };

  const today = new Date().toISOString().slice(0, 10);
  if (memoryState.lastActiveDate !== today) {
    const prev = new Date(memoryState.lastActiveDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr - prev) / 86_400_000);
    if (diffDays > 1 && memoryState.todayMinutes === 0) memoryState.streakDays = 0;
    memoryState.todayMinutes = 0;
    memoryState.lastActiveDate = today;
    saveState();
  }

  return memoryState;
}

export function saveState() {
  if (!memoryState) return;
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(getStorageKey(), JSON.stringify(memoryState));
    } catch {
      // Ignore quota errors
    }
  }
}

export function resetState() {
  memoryState = JSON.parse(JSON.stringify(DEFAULT_STATE));
  saveState();
  return memoryState;
}

export function touchLastActivity(view, label, detail = '') {
  const st = loadState();
  st.lastActivity = {
    view,
    label,
    detail,
    timestamp: new Date().toISOString()
  };
  saveState();
}

export function recordSkillProgress(skill, delta, xpGain = 10) {
  const st = loadState();
  if (skill && typeof st.skills[skill] === 'number') {
    const nextVal = st.skills[skill] === 0 && delta > 0 ? Math.max(5, delta) : st.skills[skill] + delta;
    st.skills[skill] = Math.max(0, Math.min(100, Math.round(nextVal)));
  }
  st.xp += Math.max(0, xpGain);
  if (st.todayMinutes === 0 && st.streakDays === 0) st.streakDays = 1;
  st.todayMinutes = Math.min(120, st.todayMinutes + 1);
  saveState();
  return st;
}

export function logConversationSession(scenario, turns, correctionsCount) {
  const st = loadState();
  st.conversationHistory.unshift({
    date: new Date().toISOString(),
    scenario,
    turns,
    correctionsCount
  });
  if (st.conversationHistory.length > 20) st.conversationHistory.pop();
  saveState();
}

export function logWeakness(category, example, tipDe) {
  if (!category) return;
  const st = loadState();
  const prev = st.weaknesses[category] || { count: 0, lastExample: '', tipDe: '' };
  st.weaknesses[category] = {
    count: prev.count + 1,
    lastExample: example || prev.lastExample,
    tipDe: tipDe || prev.tipDe
  };
  saveState();
}

export function addToRevisionQueue(item) {
  const st = loadState();
  if (!st.revisionQueue.some((q) => q.id === item.id)) {
    st.revisionQueue.unshift({ ...item, addedAt: new Date().toISOString() });
    if (st.revisionQueue.length > 25) st.revisionQueue.pop();
    saveState();
  }
}

export function removeFromRevisionQueue(id) {
  const st = loadState();
  st.revisionQueue = st.revisionQueue.filter((q) => q.id !== id);
  saveState();
}

export function reviewSrsCard(wordId, quality) {
  const st = loadState();
  const prev = st.srs[wordId] || { interval: 0, easeFactor: 2.5, repetitions: 0, nextReview: 0 };
  let { interval, easeFactor, repetitions } = prev;
  const desiredRetention = Math.min(0.97, Math.max(0.7, Number(st.desiredRetention || 0.9)));
  let stability = Number(prev.stability || 0);
  let difficulty = Number(prev.difficulty || 5);
  let lapses = Number(prev.lapses || 0);
  const lastReview = Number(prev.lastReview || 0);
  const elapsedDays = lastReview ? Math.max(0, (Date.now() - lastReview) / 86_400_000) : 0;
  const retrievability = stability > 0 ? Math.pow(1 + (19 / 81) * (elapsedDays / stability), -0.5) : 1;

  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(1.3, Number((easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)));
  const nextReview = Date.now() + interval * 86_400_000;

  st.srs[wordId] = { interval, easeFactor, repetitions, nextReview };
  const fsrsGrade = quality >= 5 ? 4 : quality >= 4 ? 3 : quality >= 3 ? 2 : 1;
  difficulty = Number(Math.min(10, Math.max(1, difficulty - 0.65 * (fsrsGrade - 3))).toFixed(2));
  if (quality < 3) {
    lapses += 1;
    stability = Number(Math.max(1, stability * 0.35).toFixed(2));
  } else if (repetitions === 1) {
    stability = Number(Math.max(1, interval).toFixed(2));
  } else if (repetitions === 2) {
    stability = Number(Math.max(6, interval).toFixed(2));
  } else {
    const mult = fsrsGrade === 4 ? 1.3 : fsrsGrade === 2 ? 0.85 : 1.0;
    const growth = Math.exp(0.12 * (11 - difficulty)) * Math.max(1, (1 - retrievability) * 0.8 + 1) * mult;
    stability = Number(Math.max(interval, (stability || interval) * Math.min(3.5, growth)).toFixed(2));
    const fsrsInterval = Math.max(1, Math.round(stability * (9 * (1 / desiredRetention - 1))));
    interval = Math.max(interval, fsrsInterval);
  }
  if (st.examTargetDate) {
    const targetMs = Date.parse(st.examTargetDate);
    if (Number.isFinite(targetMs)) {
      const daysUntilExam = Math.max(1, Math.floor((targetMs - Date.now()) / 86_400_000));
      interval = Math.min(interval, daysUntilExam);
    }
  }
  const adjustedNextReview = Date.now() + interval * 86_400_000;
  st.srs[wordId] = {
    interval,
    easeFactor,
    repetitions,
    nextReview: adjustedNextReview,
    scheduler: 'fsrs-5',
    stability,
    difficulty,
    retrievability: Number(retrievability.toFixed(3)),
    lapses,
    lastReview: Date.now(),
  };
  st.xp += quality >= 4 ? 8 : 4;
  st.skills.Wortschatz = Math.min(100, st.skills.Wortschatz + (quality >= 4 ? 1 : 0));
  saveState();
  return st.srs[wordId];
}

export function getAllVocabCards() {
  const st = loadState();
  return [...SRS_DECK, ...st.customVocab];
}

export function addCustomVocabCard(card) {
  const st = loadState();
  const cleanDe = String(card.german || '').trim();
  const existingIdx = st.customVocab.findIndex((c) => String(c.german || '').toLowerCase() === cleanDe.toLowerCase());
  const nowIso = new Date().toISOString();
  const newCard = {
    id: existingIdx >= 0 ? st.customVocab[existingIdx].id : 'custom_' + Date.now(),
    level: card.level || st.level,
    german: cleanDe,
    article: card.article || '',
    plural: card.plural || '',
    caseInfo: card.caseInfo || '',
    pos: card.pos || 'Ausdruck',
    ipa: card.ipa || '',
    en: card.en || '',
    ar: card.ar || '',
    exampleDe: card.exampleDe || cleanDe,
    exampleEn: card.exampleEn || '',
    exampleAr: card.exampleAr || '',
    grammarSummary: card.grammarSummary || '',
    conjugation: card.conjugation || '',
    prepositions: card.prepositions || [],
    comparative: card.comparative || '',
    superlative: card.superlative || '',
    synonyms: card.synonyms || [],
    antonyms: card.antonyms || [],
    collocations: card.collocations || [],
    idioms: card.idioms || [],
    sourceContext: card.sourceContext || '',
    dateSaved: existingIdx >= 0 ? st.customVocab[existingIdx].dateSaved || nowIso : nowIso,
    revisionStatus: existingIdx >= 0 ? st.customVocab[existingIdx].revisionStatus || 'neu' : 'neu',
    source: card.source || 'Eigene Vokabelliste'
  };
  if (existingIdx >= 0) st.customVocab[existingIdx] = newCard;
  else st.customVocab.unshift(newCard);
  saveState();
  return newCard;
}

export function savePhraseToSrs(phraseDe, translation = '', contextSentence = '', cefrLevel = '') {
  const cleanPhrase = String(phraseDe || '').trim();
  if (!cleanPhrase) return null;
  const st = loadState();
  return addCustomVocabCard({
    german: cleanPhrase,
    en: String(translation || '').trim(),
    exampleDe: String(contextSentence || cleanPhrase).trim(),
    level: cefrLevel || st.level,
    pos: 'Ausdruck',
    source: 'Live-Sprachtutor (FSRS)',
  });
}

export function setWordStatus(word, status = 'learning') {
  const st = loadState();
  const key = String(word || '')
    .trim()
    .replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g, '')
    .toLowerCase();
  if (!key) return null;
  const valid = status === 'known' || status === 'learning' ? status : 'new';
  if (!st.wordStatus || typeof st.wordStatus !== 'object') st.wordStatus = {};
  if (valid === 'new') {
    delete st.wordStatus[key];
  } else {
    st.wordStatus[key] = valid;
  }
  saveState();
  return { key, status: valid };
}

export function getWordStatusCounts() {
  const st = loadState();
  const entries = Object.values(st.wordStatus || {});
  return {
    learning: entries.filter((s) => s === 'learning').length,
    known: entries.filter((s) => s === 'known').length,
    trackedTotal: entries.length
  };
}

export function getPersonalizedRecommendations() {
  const st = loadState();
  const recs = [];

  if (!st.placementDone) {
    recs.push({
      titleDe: 'Einstufungstest starten (CEFR A1–C2)',
      reasonDe: 'Bestimme dein genaues Niveau für maßgeschneiderte Live-Gespräche.',
      actionView: 'assessment',
      priority: 'Hoch'
    });
  }

  const measuredSkills = Object.entries(st.skills).filter(([, v]) => v > 0).sort((a, b) => a[1] - b[1]);
  const skillToModule = {
    Grammatik: 'grammatik',
    Wortschatz: 'wortschatz',
    Sprechen: 'sprechen',
    Hören: 'hoeren',
    Lesen: 'lesen',
    Schreiben: 'schreiben',
    Aussprache: 'aussprache',
    Prüfung: 'pruefung'
  };
  if (measuredSkills.length > 0) {
    const [lowestSkill, score] = measuredSkills[0];
    recs.push({
      titleDe: `Fokus-Modul: ${lowestSkill} stärken (${score}%)`,
      reasonDe: `Basierend auf deinen bisherigen Übungen liegt hier das größte Wachstumspotenzial.`,
      actionView: 'modules',
      moduleId: skillToModule[lowestSkill] || 'grammatik',
      priority: 'Empfohlen'
    });
  } else {
    recs.push({
      titleDe: `Erstes Lernmodul starten (CEFR ${st.level})`,
      reasonDe: 'Absolviere eine erste Übung, damit dein persönliches Kompetenzprofil gemessen wird.',
      actionView: 'modules',
      moduleId: 'grammatik',
      priority: 'Start'
    });
  }

  const weakEntries = Object.entries(st.weaknesses).sort((a, b) => b[1].count - a[1].count);
  if (weakEntries.length > 0) {
    const [cat, info] = weakEntries[0];
    recs.push({
      titleDe: `Wiederkehrende Schwäche trainieren: ${cat}`,
      reasonDe: info.tipDe || `Zuletzt ${info.count}× erkannt — übe gezielt im Live-Sprachtutor.`,
      actionView: 'tutor',
      priority: 'Gezielt'
    });
  }

  const allCards = getAllVocabCards();
  const now = Date.now();
  const dueCount = allCards.filter((c) => !st.srs[c.id] || st.srs[c.id].nextReview <= now).length;
  recs.push({
    titleDe: `Wortschatz-Wiederholung (${dueCount} Karten fällig)`,
    reasonDe: 'Spaced-Repetition festigt Artikel, Plural und Kontext langfristig.',
    actionView: 'srs',
    priority: dueCount > 0 ? 'Fällig' : 'Aktiv'
  });

  return recs;
}
