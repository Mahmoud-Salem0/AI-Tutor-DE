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
  learningGoal: 'Flüssig im Alltag und Beruf auf Deutsch kommunizieren',
  helpLang: 'de', // 'de' | 'en' | 'ar'
  theme: 'light', // 'light' | 'dark'
  speechRate: 0.95,
  correctionMode: 'immediate', // 'immediate' | 'end'
  xp: 0,
  streakDays: 1,
  lastActiveDate: new Date().toISOString().slice(0, 10),
  dailyGoalMinutes: 15,
  todayMinutes: 0,
  placementDone: false,
  skills: {
    Grammatik: 50,
    Wortschatz: 50,
    Sprechen: 45,
    Hören: 50,
    Lesen: 55,
    Schreiben: 45,
    Aussprache: 50,
    Prüfung: 40
  },
  weaknesses: {},
  revisionQueue: [],
  completedExercises: {},
  srs: {},
  customVocab: [],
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
    weaknesses: { ...(parsed?.weaknesses || {}) },
    revisionQueue: Array.isArray(parsed?.revisionQueue) ? parsed.revisionQueue : [],
    completedExercises: { ...(parsed?.completedExercises || {}) },
    srs: { ...(parsed?.srs || {}) },
    customVocab: Array.isArray(parsed?.customVocab) ? parsed.customVocab : [],
    conversationHistory: Array.isArray(parsed?.conversationHistory) ? parsed.conversationHistory : []
  };

  const today = new Date().toISOString().slice(0, 10);
  if (memoryState.lastActiveDate !== today) {
    const prev = new Date(memoryState.lastActiveDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr - prev) / 86_400_000);
    if (diffDays === 1) memoryState.streakDays += 1;
    else if (diffDays > 1) memoryState.streakDays = 1;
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
  // Fire-and-forget sync to optional backend /api/profile
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(memoryState)
    }).catch(() => {});
  }
}

export function resetState() {
  memoryState = JSON.parse(JSON.stringify(DEFAULT_STATE));
  saveState();
  return memoryState;
}

export function recordSkillProgress(skill, delta, xpGain = 10) {
  const st = loadState();
  if (skill && typeof st.skills[skill] === 'number') {
    st.skills[skill] = Math.max(10, Math.min(100, Math.round(st.skills[skill] + delta)));
  }
  st.xp += Math.max(0, xpGain);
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
  const id = 'custom_' + Date.now();
  const newCard = {
    id,
    level: st.level,
    german: card.german,
    article: card.article || '',
    plural: card.plural || '',
    pos: card.pos || 'Ausdruck',
    ipa: card.ipa || '',
    en: card.en || '',
    ar: card.ar || '',
    exampleDe: card.exampleDe || card.german,
    exampleEn: card.exampleEn || '',
    exampleAr: card.exampleAr || '',
    synonyms: card.synonyms || [],
    antonyms: card.antonyms || [],
    collocations: card.collocations || [],
    idioms: card.idioms || [],
    source: 'Eigene Vokabelliste'
  };
  st.customVocab.unshift(newCard);
  saveState();
  return newCard;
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

  const sortedSkills = Object.entries(st.skills).sort((a, b) => a[1] - b[1]);
  if (sortedSkills.length > 0) {
    const [lowestSkill, score] = sortedSkills[0];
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
    recs.push({
      titleDe: `Fokus-Modul: ${lowestSkill} stärken (${score}%)`,
      reasonDe: `Dein aktuelles Potenzial liegt besonders im Bereich ${lowestSkill}.`,
      actionView: 'modules',
      moduleId: skillToModule[lowestSkill] || 'grammatik',
      priority: 'Empfohlen'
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
