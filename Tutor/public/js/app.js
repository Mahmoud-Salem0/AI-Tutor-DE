/**
 * DeutschMeister AI — Upgraded Live Conversational SPA Controller
 * Features:
 * - Dedicated Live Voice Studio (One-button hands-free start, 60fps waveform visualizer,
 *   real-time VAD barge-in interruption, live transcription, Pause/Resume/End, WebRTC + SSE streaming)
 * - Targeted DOM updates inside Live Tutor (never destroys active AudioContext / WebRTC / visualizer)
 * - Zero fake/hardcoded AI conversation replies (transparently shows live AI status & deterministic grammar diagnostics)
 * - All 7 Live-Learning Modes (A-G), 10 Interactive Modules, Translator (DE <-> AR/EN with formal/informal),
 *   SM-2 SRS, CEFR Placement & Periodic Assessments, and Google Sites embed compatibility.
 */

import { LEARNING_MODULES } from './data/modules-data.js';
import { LIVE_LEARNING_MODES, CONVERSATION_SCENARIOS } from './data/scenarios-data.js';
import {
  ASSESSMENT_QUESTION_BANK,
  QUESTION_TYPE_META,
  buildVersatileExam,
  gradeQuestionAnswer,
  prepareQuestionInstance,
  calculateCefrFromScore
} from './data/assessment-data.js';
import { PHRASE_TRANSLATIONS } from './data/vocab-and-dictionary.js';
import { OFFICIAL_EXAM_BODIES } from './data/exam-governance.js';
import {
  loadState,
  savePhraseToSrs,
  saveState,
  resetState,
  setCurrentUserId,
  touchLastActivity,
  recordSkillProgress,
  logConversationSession,
  logWeakness,
  addToRevisionQueue,
  removeFromRevisionQueue,
  reviewSrsCard,
  getAllVocabCards,
  addCustomVocabCard,
  setWordStatus,
  getWordStatusCounts,
  getPersonalizedRecommendations
} from './engine/state.js';
import {
  GOOGLE_CLOUD_VOICE_ID,
  isEmbeddedIframe,
  getGermanVoices,
  speakGerman,
  stopSpeaking,
  createGermanRecognizer
} from './engine/speech.js';
import { LiveVoiceSession } from './engine/live-voice.js';
import { analyzeGermanText, translateWithAssistant } from './engine/linguistics.js';
import {
  initV2Client,
  getV2State,
  getAllowedTabs,
  isTabAllowed,
  saveUserPreferencesToServer,
  syncAccountUiChrome,
  getContinuityPromptBlock,
  getContinuityOpener,
  completeSessionAndShowReport,
  renderFeedbackStarsHtml,
  bindFeedbackStars,
  renderAnalyticsV2Html,
  bindAnalyticsV2Handlers,
  renderMemorySettingsHtml,
  bindMemorySettingsHandlers,
  renderAdminDashboard
} from './engine/v2-client.js';
import { initWordLookup, closeWordLookupPopup, lookupGermanWordLocal, fetchGermanWordDetails } from './engine/word-lookup.js';
import {
  READER_PASSAGES,
  WORD_STATUS_META,
  tokenizeGermanText,
  nextWordStatus,
  computePassageStats, parseImportedReaderText
} from './engine/reader.js';
import { CommuteSprintSession } from './engine/commute-sprint.js'; import { scoreGermanPronunciation, buildPronunciationRevisionItem } from './engine/pronunciation.js';

let appState = loadState();
let backendCaps = {
  liveAiConfigured: false,
  activeProvider: 'unconfigured',
  liveKitWebRtcConfigured: false,
  openaiRealtimeWebRtcConfigured: false,
  streamingAvailable: false
};

let currentView = 'dashboard';
let selectedModuleId = 'grammatik';
let selectedScenarioId = 'freies_gespraech';
let chatMessages = [];
let pendingEndCorrections = [];
let streamingAssistantText = '';
let listeningModeHidden = false;
let autoSpeakEnabled = true;
let selectedVoiceName = GOOGLE_CLOUD_VOICE_ID;
let srsIndex = 0;
let srsFlipped = false;
let srsLevelFilter = 'ALL';
let myUsageQuota = null;
let selectedExamBody = 'goethe';
let modulesSubView = 'modules'; // 'modules' | 'reader'
let selectedReaderPassageId = 'reader_b1_homeoffice';
let customReaderText = ''; let customReaderTitle = '';
let selectedReaderWord = null; let readerWordLookupCache = {}; // { text, key }
let sprintPauseMs = 4000;
let commuteSprint = null;
let sprintSnapshot = null;
let examState = {
  mode: 'placement',
  targetLevel: 'ALL',
  skillFocus: 'ALL',
  count: 8,
  showTrilingual: true,
  questions: [],
  answers: {},
  currentIndex: 0,
  graded: false,
  results: null,
  showTranscript: {},
  aiLoading: false,
  aiError: ''
};
let lastTranslationResult = null;
let liveSession = null;
let deferredInstallPrompt = null;
let liveElapsedSec = 0;
let liveTimerId = null;

function loadSeenExamIds() {
  try {
    const raw = localStorage.getItem('deutschmeister_seen_exam_ids_v1');
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function markSeenExamIds(ids) {
  try {
    const existing = new Set(loadSeenExamIds());
    (ids || []).forEach((id) => {
      if (id && !String(id).startsWith('ai_')) existing.add(id);
    });
    const arr = Array.from(existing);
    if (arr.length >= ASSESSMENT_QUESTION_BANK.length) {
      localStorage.setItem('deutschmeister_seen_exam_ids_v1', JSON.stringify(arr.slice(-10)));
    } else {
      localStorage.setItem('deutschmeister_seen_exam_ids_v1', JSON.stringify(arr));
    }
  } catch {
    /* ignore */
  }
}

function startFreshExam() {
  const seenIds = loadSeenExamIds();
  examState.questions = buildVersatileExam({
    mode: examState.mode === 'placement' ? 'placement' : 'practice',
    targetLevel: examState.targetLevel,
    count: examState.mode === 'placement' ? 12 : examState.count,
    skillFocus: examState.skillFocus,
    seenIds
  });
  examState.answers = {};
  examState.currentIndex = 0;
  examState.graded = false;
  examState.results = null;
  examState.showTranscript = {};
  examState.aiError = '';
}

async function generateAiFreshExam() {
  examState.aiLoading = true;
  examState.aiError = '';
  examState.graded = false;
  examState.results = null;
  renderView();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);
  try {
    const lv = examState.targetLevel === 'ALL' ? appState.level || 'B1' : examState.targetLevel;
    const focus =
      examState.skillFocus === 'ALL'
        ? 'gemischte Aufgabentypen (choice, cloze, reorder, error_fix, reading, listening)'
        : examState.skillFocus;
    const qCount = Math.min(examState.count || 4, 4);
    const res = await fetch('/api/tutor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal: controller.signal,
      body: JSON.stringify({
        mode: 'exam-generate',
        level: lv,
        message: `Erstelle genau ${qCount} kompakte, authentische Deutsch-Prüfungsaufgaben auf Niveau ${lv} (Fokus: ${focus}) mit kurzen englischen und arabischen Übersetzungen/Erklärungen als reines JSON-Objekt { "questions": [...] }.`
      })
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload.error || `HTTP ${res.status}`);
    }
    let parsed = null;
    if (payload.data && typeof payload.data === 'object') {
      parsed = payload.data;
    } else {
      const rawText = String(payload.reply || payload.text || payload.data || '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(rawText);
    }
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : Array.isArray(parsed?.items)
          ? parsed.items
          : [];
    if (!list.length) throw new Error('Keine gültigen Aufgaben erhalten.');
    examState.questions = list.map((item, idx) =>
      prepareQuestionInstance({
        id: item.id || `ai_${Date.now()}_${idx}`,
        type: QUESTION_TYPE_META[item.type] ? item.type : 'choice',
        level: item.level || lv,
        skill: item.skill || 'Grammatik',
        promptDe: item.promptDe || '',
        promptEn: item.promptEn || '',
        promptAr: item.promptAr || '',
        passageDe: item.passageDe || '',
        faultySentenceDe: item.faultySentenceDe || '',
        audioTextDe: item.audioTextDe || '',
        hintDe: item.hintDe || '',
        options: Array.isArray(item.options) ? item.options : undefined,
        correctIndex: typeof item.correctIndex === 'number' ? item.correctIndex : 0,
        acceptedAnswers: Array.isArray(item.acceptedAnswers) ? item.acceptedAnswers : undefined,
        tokens: Array.isArray(item.tokens) ? item.tokens : undefined,
        acceptedSentences: Array.isArray(item.acceptedSentences) ? item.acceptedSentences : undefined,
        displayAnswer: item.displayAnswer || '',
        explanationDe: item.explanationDe || '',
        explanationEn: item.explanationEn || '',
        explanationAr: item.explanationAr || '',
        source: item.source || 'KI-Prüfungsgenerator (Goethe/telc/Duden)'
      })
    );
    examState.answers = {};
    examState.currentIndex = 0;
    examState.showTranscript = {};
    fetchMyUsageQuota();
    showToast(`${examState.questions.length} brandneue KI-Aufgaben erstellt!`);
  } catch (err) {
    const msg = err?.name === 'AbortError' ? 'Zeitüberschreitung (22s)' : err.message;
    examState.mode = 'practice';
    startFreshExam();
    examState.aiError = `KI-Test konnte nicht erstellt werden (${msg}). Kuratierter Pool wird als Fallback geladen.`;
  } finally {
    clearTimeout(timer);
    examState.aiLoading = false;
    renderView();
  }
}

async function fetchMyUsageQuota() {
  if (!getV2State()?.authenticated) return;
  try {
    const res = await fetch('/api/usage/me', { credentials: 'include' });
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.usage) {
      myUsageQuota = data.usage;
      const el = document.getElementById('dash-quota-line');
      if (el) {
        el.textContent =
          myUsageQuota.aiEnabled === false
            ? '⏸ KI pausiert (Admin)'
            : myUsageQuota.dailyAiCallsLimit > 0
              ? `⚡ KI heute: ${myUsageQuota.todayCalls} / ${myUsageQuota.dailyAiCallsLimit}`
              : `⚡ KI heute: ${myUsageQuota.todayCalls} (Unbegrenzt)`;
      }
    }
  } catch {
    /* ignore */
  }
}

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function updateLiveTimerBadge() {
  const el = document.getElementById('live-timer-badge');
  if (el) el.textContent = `⏱ ${formatTimer(liveElapsedSec)}`;
}

function syncLiveTimer(active, paused) {
  if (!active) {
    clearInterval(liveTimerId);
    liveTimerId = null;
    liveElapsedSec = 0;
    updateLiveTimerBadge();
    return;
  }
  if (paused) {
    clearInterval(liveTimerId);
    liveTimerId = null;
    return;
  }
  if (!liveTimerId) {
    liveTimerId = setInterval(() => {
      liveElapsedSec += 1;
      updateLiveTimerBadge();
    }, 1000);
  }
}

function applyAccessibilityPrefs() {
  const scale = appState.fontScale || 'normal';
  document.documentElement.setAttribute('data-font-scale', scale);
  if (appState.reducedMotion) {
    document.documentElement.setAttribute('data-reduced-motion', 'true');
  } else {
    document.documentElement.removeAttribute('data-reduced-motion');
  }
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3800);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('btn-theme');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}

function genderClass(article) {
  if (article === 'der') return 'gender-der';
  if (article === 'die') return 'gender-die';
  if (article === 'das') return 'gender-das';
  return '';
}

function helpBlock(enText, arText) {
  if (appState.helpLang === 'en' && enText) {
    return `<div class="muted" style="margin-top:6px;"><strong>EN:</strong> ${esc(enText)}</div>`;
  }
  if (appState.helpLang === 'ar' && arText) {
    return `<div class="muted rtl" style="margin-top:6px;"><strong>AR:</strong> ${esc(arText)}</div>`;
  }
  return '';
}

async function detectBackendStatus() {
  const badge = document.getElementById('ai-mode-badge');
  const text = document.getElementById('ai-mode-text');
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
  try {
    const resp = await fetch('/api/tutor', { method: 'GET', signal: ctrl?.signal });
    if (resp.ok) {
      const json = await resp.json();
      backendCaps = { ...backendCaps, ...json };
    }
  } catch {
    // Static / unreachable backend
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (backendCaps.liveAiConfigured || backendCaps.liveKitWebRtcConfigured) {
    document.getElementById('unconfigured-ai-banner')?.remove();
  }
  if (!badge || !text) return;
  if (backendCaps.openaiRealtimeWebRtcConfigured) {
    badge.className = 'status-pill live';
    text.textContent = 'WebRTC Live-KI aktiv';
  } else if (backendCaps.liveKitWebRtcConfigured) {
    badge.className = 'status-pill live';
    text.textContent = 'LiveKit WebRTC bereit';
  } else if (backendCaps.liveAiConfigured) {
    badge.className = 'status-pill live';
    text.textContent = `Live-KI (${backendCaps.activeProvider}) aktiv`;
  } else {
    badge.className = 'status-pill offline';
    text.textContent = 'KI-Key fehlt (Grammatik lokal)';
  }
}

function getDirectTutorUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('embed');
    url.searchParams.set('view', 'tutor');
    return url.toString();
  } catch {
    return '?view=tutor';
  }
}

function initEmbedMode() {
  if (isEmbeddedIframe()) {
    document.body.classList.add('embed-mode');
    const popWrap = document.getElementById('embed-popout-wrap');
    const popBtn = document.getElementById('btn-popout-voice');
    if (popWrap && popBtn) {
      popBtn.href = getDirectTutorUrl();
      popWrap.classList.remove('hidden');
    }
  }
}

function closeMobileDrawer() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
  document.getElementById('btn-mobile-menu')?.setAttribute('aria-expanded', 'false');
}

let lastNonSettingsView = 'dashboard';
let prefSyncTimer = null;

function syncPreferencesToServer(immediate = false) {
  const payload = {
    cefrLevel: appState.level,
    helpLang: appState.helpLang,
    learningGoal: appState.learningGoal,
    preferences: {
      theme: appState.theme,
      fontScale: appState.fontScale || 'normal',
      reducedMotion: Boolean(appState.reducedMotion),
      speechRate: appState.speechRate,
      dailyGoalMinutes: appState.dailyGoalMinutes,
      correctionMode: appState.correctionMode
    }
  };
  if (prefSyncTimer) clearTimeout(prefSyncTimer);
  if (immediate) return saveUserPreferencesToServer(payload);
  prefSyncTimer = setTimeout(() => {
    saveUserPreferencesToServer(payload).catch(() => {});
  }, 350);
  return Promise.resolve({ ok: true, queued: true });
}

function setActiveNav(view, { silent = false } = {}) {
  closeWordLookupPopup();
  const requested = String(view || 'dashboard');
  let targetView = requested;

  if (!isTabAllowed(targetView)) {
    const allowed = getAllowedTabs();
    if (!silent) {
      showToast('Dieser Bereich wurde vom Administrator für dein Konto deaktiviert.');
    }
    targetView = allowed.length > 0 ? allowed[0] : '__restricted__';
  }

  if (currentView === 'tutor' && targetView !== 'tutor' && liveSession?.active) {
    liveSession.stop();
    syncLiveTimer(false, false);
  }
  if (targetView !== 'settings' && targetView !== '__restricted__') {
    lastNonSettingsView = targetView;
  }
  currentView = targetView;

  document.querySelectorAll('.nav-item, .mnav-item').forEach((btn) => {
    const isAct = btn.dataset.view === targetView;
    btn.classList.toggle('active', isAct);
    if (isAct) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  const topSettingsBtn = document.getElementById('btn-topbar-settings');
  if (topSettingsBtn) {
    topSettingsBtn.classList.toggle('active', targetView === 'settings');
    topSettingsBtn.setAttribute('aria-pressed', targetView === 'settings' ? 'true' : 'false');
  }

  const titles = {
    dashboard: 'Lern-Dashboard',
    tutor: 'Live-Sprachtutor (Clara)',
    translator: 'Übersetzer & Sprachhilfe',
    modules: '10 Interaktive Lernmodule',
    srs: 'Wortschatz-Trainer (SRS)',
    assessment: 'Prüfung & Statistik',
    settings: 'Profil & Einstellungen',
    admin: 'Administrator-Dashboard',
    __restricted__: 'Eingeschränkter Zugriff'
  };
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = titles[targetView] || 'DeutschMeister AI';

  if (['tutor', 'modules', 'srs', 'translator', 'assessment'].includes(targetView)) {
    touchLastActivity(targetView, titles[targetView]);
  }

  closeMobileDrawer();
  renderView();
}

function initScenarioChat(scenarioId) {
  selectedScenarioId = scenarioId;
  const sc = CONVERSATION_SCENARIOS.find((s) => s.id === scenarioId) || CONVERSATION_SCENARIOS[0];
  const continuityOpener = scenarioId === 'freies_gespraech' ? getContinuityOpener() : '';
  const opener = continuityOpener || sc.openers[appState.level] || sc.openers.B1;
  pendingEndCorrections = [];
  streamingAssistantText = '';
  chatMessages = [
    {
      role: 'assistant',
      textDe: opener,
      support: appState.helpLang === 'en' ? sc.descriptionEn : appState.helpLang === 'ar' ? sc.descriptionAr : '',
      corrections: []
    }
  ];
}

function renderView() {
  const container = document.getElementById('view-container');
  if (!container) return;
  stopSpeaking();

  if (currentView === '__restricted__' || !isTabAllowed(currentView)) {
    container.innerHTML = `
      <section class="card" style="max-width:600px; margin:24px auto; text-align:center; padding:28px;">
        <h2 class="card-title" style="justify-content:center;">🔐 Bereich nicht freigegeben</h2>
        <p class="muted">Der Administrator hat den Zugriff auf diesen Bereich für dein Benutzerkonto eingeschränkt. Bitte wende dich an deinen Administrator.</p>
      </section>`;
    return;
  }

  if (currentView === 'dashboard') renderDashboard(container);
  else if (currentView === 'tutor') renderTutor(container);
  else if (currentView === 'translator') renderTranslator(container);
  else if (currentView === 'modules') renderModules(container);
  else if (currentView === 'srs') renderSrs(container);
  else if (currentView === 'assessment') renderAssessment(container);
  else if (currentView === 'settings') renderSettings(container);
  else if (currentView === 'admin') renderAdminDashboard(container);
}

/* ==========================================================================
   1. DASHBOARD VIEW (AUDITED & REORGANIZED — HONEST REAL METRICS ONLY)
   ========================================================================== */
function renderDashboard(container) {
  const v2 = getV2State();
  const userName = v2.user?.preferredName || v2.user?.username || '';
  const recs = getPersonalizedRecommendations().filter((r) => isTabAllowed(r.actionView));
  const weakList = Object.entries(appState.weaknesses).sort((a, b) => b[1].count - a[1].count);
  const completedCount = Object.keys(appState.completedExercises).length;
  const skillEntries = Object.entries(appState.skills || {});
  const measuredSkills = skillEntries.filter(([, v]) => Number(v) > 0);
  const avgSkill = measuredSkills.length > 0
    ? Math.round(measuredSkills.reduce((acc, [, v]) => acc + Number(v), 0) / measuredSkills.length)
    : null;

  const allVocab = getAllVocabCards();
  const customVocabCount = (appState.customVocab || []).length;
  const nowTs = Date.now();
  const dueSrsCount = allVocab.filter((c) => {
    const meta = appState.srs[c.id];
    return !meta || (meta.nextReview && meta.nextReview <= nowTs);
  }).length;
  const masteredSrsCount = Object.values(appState.srs || {}).filter((m) => (m?.repetitions || 0) >= 2).length;
  const reportsCount = Array.isArray(v2.reports) ? v2.reports.length : 0;
  const latestReport = reportsCount > 0 ? v2.reports[0] : null;

  const goalPct = Math.min(100, Math.round((appState.todayMinutes / Math.max(1, appState.dailyGoalMinutes || 15)) * 100));
  const canResume = appState.lastActivity && isTabAllowed(appState.lastActivity.view);
  const canTutor = isTabAllowed('tutor');
  const canAssessment = isTabAllowed('assessment');
  const canSrs = isTabAllowed('srs');
  const canModules = isTabAllowed('modules');

  container.innerHTML = `
    <div class="card card-hero" style="margin-bottom:16px; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap;">
      <div style="flex:1 1 320px;">
        <div class="badge badge-accent" style="margin-bottom:6px;">🎓 ${userName ? `Willkommen zurück, ${esc(userName)}` : 'Lernübersicht'} · CEFR ${esc(appState.level)}</div>
        <h2 class="card-title" style="font-size:1.15rem;">${
          canResume
            ? `Weiterlernen: ${esc(appState.lastActivity.label)}`
            : canTutor
              ? 'Bereit für deine nächste Deutsch-Einheit?'
              : 'Dein persönlicher Deutsch-Lernplan'
        }</h2>
        <div class="muted">Markiere oder tippe ein beliebiges deutsches Wort in der App an, um das Kontext-Wörterbuch (DE · AR · EN) zu öffnen.</div>
        <div class="goal-progress-wrap">
          <div class="goal-progress-meta">
            <span>Tagesziel: <strong>${appState.todayMinutes} / ${appState.dailyGoalMinutes} Min.</strong></span>
            <span><strong>${goalPct}%</strong> erreicht</span>
          </div>
          <div class="goal-progress-track" role="progressbar" aria-valuenow="${goalPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Tagesziel Fortschritt">
            <div class="goal-progress-fill" style="width:${goalPct}%;"></div>
          </div>
        </div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${canResume ? `<button type="button" class="btn btn-primary rec-go-btn" data-view="${esc(appState.lastActivity.view)}" data-mod="">▶ Fortsetzen</button>` : ''}
        ${canTutor ? `<button type="button" class="btn ${canResume ? 'btn-outline' : 'btn-primary'}" id="dash-hero-live">🎙️ Live-Gespräch</button>` : ''}
        ${canAssessment ? `<button type="button" class="btn btn-outline rec-go-btn" data-view="assessment" data-mod="">🎯 Prüfungsstudio</button>` : ''}
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:16px;">
      <div class="card">
        <div class="muted">CEFR-Niveau</div>
        <div class="kpi-value" style="color:var(--primary);">${esc(appState.level)}</div>
        <div class="muted">${appState.placementDone ? 'Per Einstufungstest bestätigt' : 'Manuell gewählt (Test offen)'}</div>
      </div>
      <div class="card">
        <div class="muted">Lernserie &amp; XP</div>
        <div class="kpi-value">${appState.streakDays} ${appState.streakDays === 1 ? 'Tag' : 'Tage'} · ${appState.xp} XP</div>
        <div class="muted">Heute: ${appState.todayMinutes} / ${appState.dailyGoalMinutes} Min.</div>
      </div>
      <div class="card">
        <div class="muted">Gemessene Beherrschung</div>
        <div class="kpi-value" style="color:var(--accent);">${avgSkill !== null ? `${avgSkill}%` : 'Noch offen'}</div>
        <div class="muted">${completedCount} Übungen · ${appState.conversationHistory.length} Gespräche</div>
      </div>
      <div class="card">
        <div class="muted">Wortschatz &amp; KI-Kontingent</div>
        <div class="kpi-value">${dueSrsCount} fällig</div>
        <div class="muted" id="dash-quota-line">${
          myUsageQuota
            ? myUsageQuota.aiEnabled === false
              ? '⏸ KI pausiert (Admin)'
              : myUsageQuota.dailyAiCallsLimit > 0
                ? `⚡ KI heute: ${myUsageQuota.todayCalls} / ${myUsageQuota.dailyAiCallsLimit}`
                : `⚡ KI heute: ${myUsageQuota.todayCalls} (Unbegrenzt)`
            : `${customVocabCount} eigene Wörter · ${appState.revisionQueue.length} Korrekturen`
        }</div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🧭 Empfohlene nächste Schritte &amp; Lernziel</h2>
          <span class="badge">Adaptiv · ${esc(appState.level)}</span>
        </div>
        <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap; align-items:center;">
          <input id="dash-goal-input" type="text" value="${esc(appState.learningGoal)}" style="flex:1 1 240px; min-width:0; width:100%;" aria-label="Persönliches Lernziel" />
          <button type="button" class="btn btn-sm btn-outline" id="dash-goal-save">Speichern</button>
        </div>
        ${helpBlock(
          'Recommendations adapt to your real completed exercises, detected weaknesses, and due SRS vocabulary.',
          'تتكيف التوصيات تلقائيًا مع تمارينك الفعلية ونقاط الضعف المرصودة والمفردات المستحقة.'
        )}
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:12px;">
          ${
            recs.length === 0
              ? `<p class="muted">Alle verfügbaren Lernbereiche sind aktuell auf dem neuesten Stand.</p>`
              : recs
                  .map(
                    (r) => `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:11px; border:1px solid var(--border); border-radius:10px;">
                  <div>
                    <div style="font-weight:700; font-size:0.93rem;">${esc(r.titleDe)}</div>
                    <div class="muted">${esc(r.reasonDe)}</div>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary rec-go-btn" data-view="${esc(r.actionView)}" data-mod="${esc(r.moduleId || '')}">
                    Starten →
                  </button>
                </div>`
                  )
                  .join('')
          }
        </div>
      </section>

      <section class="card" aria-label="CEFR Kompetenzprofil">
        <div class="card-header">
          <h2 class="card-title">📊 CEFR-Kompetenzprofil (${esc(appState.level)})</h2>
          ${canAssessment ? `<button type="button" class="btn btn-sm btn-outline" id="dash-go-assessment">Einstufungstest</button>` : `<span class="badge">${measuredSkills.length}/${skillEntries.length} gemessen</span>`}
        </div>
        <p class="muted" style="margin-top:0; font-size:0.84rem;">
          ${
            measuredSkills.length === 0
              ? 'Noch keine Fertigkeit gemessen — Werte erscheinen erst nach echten Übungen, Gesprächen oder Tests (keine Schätzwerte).'
              : `Durchschnitt aus ${measuredSkills.length} gemessenen Fertigkeiten: <strong>${avgSkill}%</strong>.`
          }
        </p>
        <div class="skill-bars-grid">
          ${skillEntries
            .map(([sk, val]) => {
              const num = Number(val) || 0;
              return `
            <div class="skill-bar-row">
              <div class="skill-bar-head"><span>${esc(sk)}</span><span class="${num === 0 ? 'muted' : ''}">${num > 0 ? `${Math.round(num)}%` : 'Offen'}</span></div>
              <div class="goal-progress-track" role="progressbar" aria-valuenow="${Math.round(num)}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(sk)}">
                <div class="goal-progress-fill" style="width:${Math.min(100, Math.round(num))}%; background:${num >= 75 ? 'var(--success)' : num >= 45 ? 'var(--primary)' : 'var(--cta)'};"></div>
              </div>
            </div>`;
            })
            .join('')}
        </div>
      </section>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📚 Wortschatz &amp; Prüfungsvorbereitung</h2>
          <span class="badge">${allVocab.length} Karten</span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; margin-bottom:12px;">
          <div style="padding:10px; border:1px solid var(--border); border-radius:10px;">
            <div class="muted" style="font-size:0.78rem;">Eigene Wörter</div>
            <div style="font-weight:800; font-size:1.15rem;">${customVocabCount}</div>
          </div>
          <div style="padding:10px; border:1px solid var(--border); border-radius:10px;">
            <div class="muted" style="font-size:0.78rem;">SRS gefestigt</div>
            <div style="font-weight:800; font-size:1.15rem;">${masteredSrsCount}</div>
          </div>
          <div style="padding:10px; border:1px solid var(--border); border-radius:10px;">
            <div class="muted" style="font-size:0.78rem;">Berichte</div>
            <div style="font-weight:800; font-size:1.15rem;">${reportsCount}</div>
          </div>
        </div>
        <div class="muted" style="font-size:0.85rem; margin-bottom:10px;">
          ${
            latestReport
              ? `Letzte Sitzungsauswertung: <strong>${esc(latestReport.scenario || 'Gespräch')}</strong> (${latestReport.overallScore ?? '—'}/100).`
              : 'Schließe Prüfungsaufgaben oder ein Live-Gespräch ab, um deinen Prüfungsfortschritt hier zu verfolgen.'
          }
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${canSrs ? `<button type="button" class="btn btn-sm btn-outline rec-go-btn" data-view="srs" data-mod="">🧠 Wortschatz üben</button>` : ''}
          ${canModules ? `<button type="button" class="btn btn-sm btn-outline rec-go-btn" data-view="modules" data-mod="">📚 Zu den Modulen</button>` : ''}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🛠️ Offene Korrekturen &amp; Grammatik-Fokus</h2>
          <span class="badge badge-warn">${weakList.length} Muster · ${appState.revisionQueue.length} offen</span>
        </div>
        ${
          weakList.length === 0
            ? `<p class="muted">Noch keine wiederkehrenden Fehler protokolliert. Sobald du sprichst oder schreibst, erscheinen erkannte Muster hier automatisch.</p>`
            : weakList
                .slice(0, 4)
                .map(
                  ([cat, info]) => `
              <div class="correction-card">
                <div style="display:flex; justify-content:space-between; gap:8px;">
                  <strong>${esc(cat)}</strong>
                  <span class="badge badge-danger">${info.count}× erkannt</span>
                </div>
                <div class="muted" style="margin-top:4px;">${esc(info.tipDe || '')}</div>
              </div>`
                )
                .join('')
        }
      </section>
    </div>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">🕒 Letzte Live-Gespräche &amp; Sitzungen</h2>
        <span class="badge">${appState.conversationHistory.length} gespeichert</span>
      </div>
      ${
        appState.conversationHistory.length === 0
          ? `<p class="muted">Noch keine abgeschlossenen Live-Gespräche. Nach dem Beenden einer Sitzung erscheint dein echter Verlauf hier.</p>`
          : `<div style="display:flex; flex-direction:column; gap:8px;">
              ${appState.conversationHistory
                .slice(0, 5)
                .map((h) => {
                  const corrCnt = Number(h.correctionsCount ?? h.corrections ?? 0);
                  const dateLabel = h.date ? new Date(h.date).toLocaleDateString('de-DE') : '';
                  return `
                <div class="history-row">
                  <div>
                    <strong>${esc(h.scenario)}</strong>
                    <div class="muted">${esc(dateLabel)} · ${h.turns} Beiträge</div>
                  </div>
                  <span class="badge ${corrCnt > 0 ? 'badge-warn' : 'badge-success'}">${corrCnt} Korrekturen</span>
                </div>`;
                })
                .join('')}
            </div>`
      }
    </section>
  `;

  container.querySelector('#dash-hero-live')?.addEventListener('click', () => setActiveNav('tutor'));
  fetchMyUsageQuota();
  container.querySelector('#dash-goal-save')?.addEventListener('click', () => {
    const val = container.querySelector('#dash-goal-input')?.value.trim();
    if (val) {
      appState.learningGoal = val;
      saveState();
      syncPreferencesToServer();
      showToast('✅ Lernziel gespeichert!');
    }
  });
  container.querySelectorAll('.rec-go-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.mod) selectedModuleId = btn.dataset.mod;
      setActiveNav(btn.dataset.view);
    });
  });
  container.querySelector('#dash-go-assessment')?.addEventListener('click', () => setActiveNav('assessment'));
}

/* ==========================================================================
   2. DEDICATED LIVE AI VOICE TUTOR VIEW (TARGETED DOM UPDATES — NO TEARDOWN)
   ========================================================================== */
function renderCorrectionCardHtml(c) {
  return `
    <div class="correction-card">
      <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
        <span class="badge ${c.ruleType === 'Regel' ? 'badge-danger' : 'badge-accent'}">${esc(c.ruleType || 'Hinweis')}: ${esc(c.category || 'Sprachhinweis')}</span>
        <span class="muted">${esc(c.source || 'Duden / Goethe-Institut')}</span>
      </div>
      <div><strong>Original:</strong> <span class="corr-orig">${esc(c.original)}</span></div>
      <div><strong>Korrigiert:</strong> <span class="corr-fix">${esc(c.corrected)}</span></div>
      <div style="margin-top:4px;"><strong>Erklärung:</strong> ${esc(c.explanationDe)}</div>
      ${helpBlock(c.explanationEn || c.explanationSupport, c.explanationAr || c.explanationSupport)}
      ${
        c.nativeAlternative && c.nativeAlternative !== c.corrected
          ? `<div style="margin-top:4px;"><strong>Natürlicher / Muttersprachlich:</strong> <em>${esc(c.nativeAlternative)}</em></div>`
          : ''
      }
      ${c.extraExampleDe ? `<div class="muted" style="margin-top:4px;">${esc(c.extraExampleDe)}</div>` : ''}
      ${c.validation?.uncertaintyNotice ? `<div class="muted" style="margin-top:4px; color:var(--warning);">${esc(c.validation.uncertaintyNotice)}</div>` : ''}
    </div>`;
}

function updateChatDomOnly() {
  const box = document.getElementById('chat-box');
  if (!box) return;

  const msgsHtml = chatMessages
    .map(
      (m, idx) => `
      <div class="msg ${m.role === 'user' ? 'msg-user' : 'msg-tutor'}">
        <div class="${m.role === 'assistant' && listeningModeHidden ? 'hidden' : ''}" id="msg-text-${idx}">
          ${esc(m.textDe)}
        </div>
        ${
          m.role === 'assistant' && listeningModeHidden
            ? `<div class="muted"><em>Hör-Modus aktiv — klicke auf „Anhören“ oder „Text zeigen“.</em></div>`
            : ''
        }
        ${m.support ? `<div class="muted ${appState.helpLang === 'ar' ? 'rtl' : ''}" style="margin-top:6px;">${esc(m.support)}</div>` : ''}
        ${
          m.introducedVocab?.length
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">
                ${m.introducedVocab
                  .map((v) => `<span class="badge" title="${esc(v.meaning || '')}">💡 ${esc(v.de)}${v.meaning ? ` — ${esc(v.meaning)}` : ''}</span>`)
                  .join('')}
              </div>`
            : ''
        }
        ${
          m.role === 'assistant'
            ? `<div class="msg-actions">
                <button type="button" class="btn btn-sm btn-outline btn-speak-msg" data-text="${esc(m.textDe)}">🔊 Anhören</button> <button type="button" class="btn btn-sm btn-outline btn-save-phrase" data-text="${esc(m.textDe)}" title="Phrase in FSRS-Wortschatz speichern">📌 Merken (FSRS)</button>
                ${listeningModeHidden ? `<button type="button" class="btn btn-sm btn-outline btn-reveal-msg" data-idx="${idx}">👁️ Text zeigen</button>` : ''}
                ${renderFeedbackStarsHtml(idx, m.textDe)}
              </div>`
            : ''
        }
        ${m.corrections?.length ? m.corrections.map(renderCorrectionCardHtml).join('') : ''}
      </div>`
    )
    .join('');

  const streamHtml = streamingAssistantText
    ? `<div class="msg msg-tutor"><div>${esc(streamingAssistantText)} <span class="muted">▍</span></div></div>`
    : '';

  box.innerHTML = msgsHtml + streamHtml;
  box.scrollTop = box.scrollHeight;

  box.querySelectorAll('.btn-speak-msg').forEach((btn) => {
    btn.addEventListener('click', () => ensureLiveSession().speakReply(btn.dataset.text)); }); box.querySelectorAll('.btn-save-phrase').forEach((btn) => { btn.addEventListener('click', () => { const saved = savePhraseToSrs(btn.dataset.text, '', btn.dataset.text, appState.level); if (saved) { btn.textContent = '✅ Gespeichert'; btn.disabled = true; showToast('📌 Phrase in deinen FSRS-Wortschatz gespeichert!'); } });
  });
  box.querySelectorAll('.btn-reveal-msg').forEach((btn) => {
    btn.addEventListener('click', () => {
      box.querySelector(`#msg-text-${btn.dataset.idx}`)?.classList.remove('hidden');
      btn.remove();
    });
  });
  bindFeedbackStars(box);

  const sumBtn = document.getElementById('btn-show-summary');
  if (sumBtn) {
    sumBtn.classList.toggle('hidden', !(appState.correctionMode === 'end' && pendingEndCorrections.length > 0));
    sumBtn.textContent = `📋 Korrekturen anzeigen (${pendingEndCorrections.length})`;
  }
}

function drawWaveform(canvas, dataArray, state) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.lineWidth = 2.4;
  ctx.strokeStyle =
    state === 'speaking' ? '#7c3aed' : state === 'listening' ? '#16a34a' : state === 'paused' ? '#d97706' : '#1d4ed8';
  ctx.beginPath();

  const sliceWidth = w / dataArray.length;
  let x = 0;
  for (let i = 0; i < dataArray.length; i += 1) {
    const v = dataArray[i] / 128.0;
    const y = (v * h) / 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    x += sliceWidth;
  }
  ctx.lineTo(w, h / 2);
  ctx.stroke();
}

function ensureLiveSession() {
  if (liveSession) return liveSession;
  liveSession = new LiveVoiceSession({
    onStateChange: (state, detail, transport) => {
      const orb = document.getElementById('btn-live-orb');
      const statePill = document.getElementById('live-state-pill');
      const statusText = document.getElementById('live-status-text');
      const transportBadge = document.getElementById('live-transport-badge');
      const pauseBtn = document.getElementById('btn-live-pause');
      const endBtn = document.getElementById('btn-live-end');
      const interruptBtn = document.getElementById('btn-live-interrupt');

      const stateMeta = {
        idle: { cls: 'state-idle', label: '🟢 Bereit', orb: '', icon: '🎙️' },
        connecting: { cls: 'state-thinking', label: '⏳ Verbindet…', orb: 'live-thinking', icon: '⏳' },
        listening: { cls: 'state-listening', label: '🎙️ Hört zu', orb: 'live-listening', icon: '🎙️' },
        thinking: { cls: 'state-thinking', label: '⏳ Verarbeitet…', orb: 'live-thinking', icon: '⏳' },
        speaking: { cls: 'state-speaking', label: '🔊 Spricht', orb: 'live-speaking', icon: '🔊' },
        waiting: { cls: 'state-waiting', label: '💬 Wartet', orb: 'live-waiting', icon: '⏳' },
        paused: { cls: 'state-paused', label: '⏸ Pausiert', orb: 'live-paused', icon: '⏸' },
        interrupted: { cls: 'state-interrupted', label: '✋ Unterbrochen', orb: 'live-interrupted', icon: '✋' },
        error: { cls: 'state-error', label: '⚠️ Verbindungsfehler', orb: 'live-error', icon: '⚠️' }
      };
      const meta = stateMeta[state] || stateMeta.idle;

      if (statePill) {
        statePill.className = `voice-state-pill ${meta.cls}`;
        statePill.textContent = meta.label;
      }
      if (statusText) statusText.textContent = detail || meta.label;
      if (transportBadge) {
        transportBadge.textContent =
          transport === 'openai-realtime-webrtc'
            ? 'WebRTC Realtime Audio'
            : transport === 'livekit-webrtc'
              ? 'LiveKit WebRTC'
              : 'Hands-Free VAD + SSE Stream';
      }
      syncLiveTimer(liveSession.active, liveSession.paused);
      if (orb) {
        orb.className = meta.orb ? `voice-orb-btn ${meta.orb}` : 'voice-orb-btn';
        orb.textContent = meta.icon;
      }
      if (pauseBtn) {
        pauseBtn.disabled = !liveSession.active;
        pauseBtn.textContent = liveSession.paused ? '▶ Fortsetzen' : '⏸ Pause';
      }
      if (endBtn) endBtn.disabled = !liveSession.active;
      if (interruptBtn) {
        const canInterrupt = state === 'speaking' || state === 'thinking';
        interruptBtn.disabled = !canInterrupt;
        interruptBtn.classList.toggle('btn-interrupt-active', canInterrupt);
      }
    },
    onAudioLevel: (_rms, dataArray) => {
      drawWaveform(document.getElementById('voice-waveform'), dataArray, liveSession.state);
    },
    onMetrics: (m) => {
      const el = document.getElementById('live-latency-badge');
      if (el && m) {
        const sec = (m.totalTimeToFirstAudioMs / 1000).toFixed(2);
        el.textContent = `⚡ ${sec}s`;
        el.title = `EOT: ${m.eotDelayMs}ms | TTFS: ${m.ttfsMs}ms | TTS: ${m.ttsFirstAudioMs}ms (${m.audioMode})`;
        el.classList.remove('hidden');
      }
    },
    onInterimTranscript: (txt) => {
      const strip = document.getElementById('live-transcript-text');
      if (strip) {
        strip.textContent = txt ? `„${txt}“` : 'Sprich einfach auf Deutsch — Clara wartet geduldig auf deinen vollständigen Satz.';
      }
    },
    onAssistantInterrupted: ({ partialText }) => {
      if (partialText) {
        chatMessages.push({
          role: 'assistant',
          textDe: `${partialText} … (unterbrochen)`,
          support: '',
          introducedVocab: [],
          corrections: []
        });
      }
      streamingAssistantText = '';
      updateChatDomOnly();
    },
    onBargeIn: (stopMs) => {
      streamingAssistantText = '';
      updateChatDomOnly();
      showToast(`⚡ Sofort unterbrochen (${stopMs ?? 0}ms) — du hast das Wort!`);
    },
    onUserTurn: (userText) => {
      // Run deterministic German grammar validator immediately on every spoken/typed turn
      const localCheck = analyzeGermanText(userText, appState.level);
      chatMessages.push({ role: 'user', textDe: userText, localCorrections: localCheck.corrections });
      streamingAssistantText = '';
      updateChatDomOnly();
    },
    onAssistantDelta: (delta) => {
      streamingAssistantText += delta;
      updateChatDomOnly();
    },
    onAssistantComplete: (payload) => {
      streamingAssistantText = '';
      const lastUser = [...chatMessages].reverse().find((m) => m.role === 'user');
      const mergedCorrections = payload.corrections?.length > 0 ? payload.corrections : (lastUser?.localCorrections || []);
      // Deduplicate by original+corrected
      const seen = new Set();
      const uniqueCorrs = mergedCorrections.filter((c) => {
        const key = `${c.original}::${c.corrected}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      uniqueCorrs.forEach((c) => {
        if (c.ruleType === 'Regel') logWeakness(c.category, c.original, c.explanationDe);
      });

      let attachCorrs = [];
      if (appState.correctionMode === 'immediate') attachCorrs = uniqueCorrs;
      else if (uniqueCorrs.length > 0) pendingEndCorrections.push(...uniqueCorrs);

      chatMessages.push({
        role: 'assistant',
        textDe: payload.replyDe,
        support: payload.replySupport || '',
        introducedVocab: Array.isArray(payload.introducedVocab) ? payload.introducedVocab : [],
        corrections: attachCorrs
      });
      recordSkillProgress('Sprechen', uniqueCorrs.length === 0 ? 3 : 1, 12);
      updateChatDomOnly();
    },
    onUnconfiguredOrError: (payload) => {
      streamingAssistantText = '';
      const lastUser = [...chatMessages].reverse().find((m) => m.role === 'user');
      const localCorrs = lastUser?.localCorrections || [];
      localCorrs.forEach((c) => {
        if (c.ruleType === 'Regel') logWeakness(c.category, c.original, c.explanationDe);
      });

      // Strictly NO fake AI conversation — disclose server key requirement transparently + show deterministic grammar check
      chatMessages.push({
        role: 'assistant',
        textDe:
          payload?.mode === 'unconfigured'
            ? '⚠️ Live-KI-Gespräch erfordert einen serverseitigen GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, OPENROUTER_API_KEY oder COHERE_API_KEY (oder LiveKit Agents). Deine Äußerung wurde jedoch sofort mit der lokalen Duden/IDS-Grammatikprüfung analysiert:'
            : `⚠️ ${payload?.error || 'KI-Verbindung unterbrochen.'}`,
        support:
          localCorrs.length === 0
            ? 'Lokale Regelprüfung: Keine der geprüften Standardfehler (V2, Nebensatz, Reflexivverben, Kasus, Hilfsverb) erkannt.'
            : '',
        corrections: localCorrs
      });
      updateChatDomOnly();
    },
    onError: (msg) => {
      showToast(msg);
      const banner = document.getElementById('global-banner');
      if (banner && msg.includes('Google-Sites')) {
        banner.textContent = msg;
        banner.classList.remove('hidden');
      }
    }
  });
  return liveSession;
}

function renderTutor(container) {
  if (chatMessages.length === 0) initScenarioChat(selectedScenarioId);
  const sc = CONVERSATION_SCENARIOS.find((s) => s.id === selectedScenarioId) || CONVERSATION_SCENARIOS[0];
  const voices = getGermanVoices();
  if (!selectedVoiceName) {
    selectedVoiceName = GOOGLE_CLOUD_VOICE_ID;
  }

  container.innerHTML = `
    ${
      !backendCaps.liveAiConfigured && !backendCaps.liveKitWebRtcConfigured
        ? `<div id="unconfigured-ai-banner" class="correction-card" style="margin-top:0; margin-bottom:14px; border-left-color:var(--primary);">
            <strong>Hinweis zur Live-KI-Konfiguration:</strong> Aktuell ist kein serverseitiger API-Schlüssel (<code>GEMINI_API_KEY</code>, <code>GROQ_API_KEY</code>, <code>NVIDIA_API_KEY</code>, <code>OPENROUTER_API_KEY</code> oder <code>COHERE_API_KEY</code>) gesetzt. Es werden <strong>keine gefälschten Chatbot-Antworten</strong> simuliert. Mikrofon, Live-Transkription, Audio-Visualizer und die lokale Duden/IDS-Grammatikprüfung sind aktiv; für unbegrenzte Live-KI-Gespräche setze den Schlüssel auf dem Server (siehe <code>DEPLOYMENT_AND_GOOGLE_SITES.md</code>).
          </div>`
        : ''
    }

    <div class="tutor-layout">
      <!-- Primary Stage: Immersive Live Voice Studio + Conversation (First on Mobile & Desktop) -->
      <section class="card tutor-main-stage" aria-label="Live-Gespräch mit Clara">
        <div class="voice-studio">
          ${
            isEmbeddedIframe()
              ? `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:var(--primary-soft); border:1px solid var(--border); padding:10px 12px; border-radius:10px;">
                  <div style="font-size:0.85rem;"><strong>🎙️ Mikrofon im Google-Sites-Embed:</strong> Google Sites blockiert Mikrofone im eingebetteten Frame. Text-Chat &amp; Audio laufen direkt hier — für freies Sprechen öffne den Vollbild-Tab:</div>
                  <a href="${esc(getDirectTutorUrl())}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">🎙️ Mit Mikrofon öffnen ↗</a>
                </div>`
              : ''
          }
          <div class="voice-studio-top">
            <div style="display:flex; align-items:center; gap:14px;">
              <button type="button" id="btn-live-orb" class="voice-orb-btn" aria-label="Live-Gespräch starten oder pausieren" title="Live-Gespräch mit einem Klick starten">🎙️</button>
              <div>
                <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                  <strong style="font-size:1.04rem; font-family:var(--font-display);">Live-Gespräch (Clara)</strong>
                  <span id="live-state-pill" class="voice-state-pill state-idle" role="status" aria-live="polite">🟢 Bereit</span>
                  <span id="live-transport-badge" class="badge badge-accent">Hands-Free VAD + SSE</span>
                  <span id="live-timer-badge" class="badge timer-pill" aria-label="Gesprächsdauer">⏱ ${formatTimer(liveElapsedSec)}</span>
                  <span id="live-latency-badge" class="badge hidden">⚡ --s</span>
                </div>
                <div id="live-status-text" class="muted" role="status" aria-live="polite">Drücke den Mikrofon-Button einmal, um ein freies Gespräch auf Deutsch zu starten.</div>
              </div>
            </div>

            <div class="voice-controls-row">
              <button type="button" id="btn-live-autospeak" class="btn btn-sm btn-outline">${autoSpeakEnabled ? '🔊 Audio: An' : '🔇 Audio: Aus'}</button>
              <button type="button" id="btn-live-pause" class="btn btn-sm btn-outline" disabled>⏸ Pause</button>
              <button type="button" id="btn-live-interrupt" class="btn btn-sm btn-outline" aria-label="Tutor sofort stoppen oder unterbrechen" disabled>✋ Stopp / Unterbrechen</button>
              <button type="button" id="btn-live-end" class="btn btn-sm btn-danger" disabled>⏹ Beenden</button>
            </div>
          </div>

          <canvas id="voice-waveform" class="waveform-canvas" width="680" height="52" aria-label="Live-Audio-Visualisierung"></canvas>

          <div class="live-transcript-strip">
            <span class="badge">Live-Transkript</span>
            <span id="live-transcript-text" class="muted" aria-live="polite">Bereit — sprich frei auf Deutsch oder tippe unten eine Nachricht.</span>
          </div>
        </div>

        <div class="card-header" style="margin-bottom:8px;">
          <h2 class="card-title">${esc(sc.title)} · CEFR ${esc(appState.level)}</h2>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-outline" id="btn-toggle-listen">
              ${listeningModeHidden ? '👁️ Text zeigen' : '🎧 Hör-Modus'}
            </button>
            <button type="button" class="btn btn-sm btn-accent" id="btn-complete-session">📊 Sitzung auswerten</button>
            <button type="button" class="btn btn-sm btn-primary hidden" id="btn-show-summary">📋 Korrekturen</button>
          </div>
        </div>

        <div id="chat-box" class="chat-box" aria-live="polite" aria-label="Gesprächsverlauf"></div>

        <div id="end-summary-box" class="hidden" style="margin-top:12px;"></div>

        <form id="chat-form" class="chat-composer">
          <input id="chat-input" type="text" aria-label="Nachricht auf Deutsch eingeben" placeholder="Optional tippen oder oben per Mikrofon frei sprechen …" autocomplete="off" />
          <button type="submit" id="btn-send" class="btn btn-primary">Senden</button>
        </form>
      </section>

      <!-- Coaching & Settings Rail (Right Column on Desktop, Collapsible Below on Mobile) -->
      <aside class="tutor-rail" aria-label="Gesprächs-Einstellungen und Coaching">
        <details class="card mobile-drawer-panel" open>
          <summary><span>🎛️ Modus &amp; Stimme</span><span class="muted">▾</span></summary>
          <div style="margin-top:12px;">
            <label class="muted" for="tutor-scenario" style="display:block; font-weight:600; margin-bottom:4px;">Gesprächsmodus</label>
            <select id="tutor-scenario" style="width:100%; margin-bottom:8px;">
              ${CONVERSATION_SCENARIOS.map(
                (s) => `<option value="${esc(s.id)}" ${s.id === selectedScenarioId ? 'selected' : ''}>${esc(s.title)}</option>`
              ).join('')}
            </select>
            <div class="muted"><strong>Rolle:</strong> ${esc(sc.roleDe)}</div>
            <div class="muted" style="margin-top:4px;">${esc(sc.descriptionDe)}</div>
            ${helpBlock(sc.descriptionEn, sc.descriptionAr)}

            <div style="margin-top:12px;">
              <label class="muted" for="tutor-corr-mode" style="display:block; font-weight:600; margin-bottom:4px;">Korrektur-Modus</label>
              <select id="tutor-corr-mode" style="width:100%;">
                <option value="immediate" ${appState.correctionMode === 'immediate' ? 'selected' : ''}>Sofortige Korrektur</option>
                <option value="end" ${appState.correctionMode === 'end' ? 'selected' : ''}>Zusammenfassung am Ende</option>
              </select>
            </div>

            <div style="margin-top:12px;">
              <label class="muted" for="tutor-response-timing" style="display:block; font-weight:600; margin-bottom:4px;">Antwort-Timing (Bedenkzeit)</label>
              <select id="tutor-response-timing" style="width:100%;">
                <option value="relaxed" ${appState.responseTiming === 'relaxed' ? 'selected' : ''}>Entspannt (5,2 s — viel Bedenkzeit)</option>
                <option value="normal" ${!appState.responseTiming || appState.responseTiming === 'normal' ? 'selected' : ''}>Normal (4,2 s — empfohlen)</option>
                <option value="fast" ${appState.responseTiming === 'fast' ? 'selected' : ''}>Schnell (2,0 s — zügig)</option>
              </select>
            </div>
            <div style="margin-top:12px;">
              <label class="muted" for="tutor-speed" style="display:flex; justify-content:space-between; font-weight:600; margin-bottom:4px;">
                <span>Sprechtempo</span>
                <span id="speed-val">${appState.speechRate}×</span>
              </label>
              <input type="range" id="tutor-speed" min="0.7" max="1.25" step="0.05" value="${appState.speechRate}" style="width:100%;" />
            </div>

            <div style="margin-top:10px;">
              <label class="muted" for="tutor-voice" style="display:block; font-weight:600; margin-bottom:4px;">Deutsche Stimme</label>
              <select id="tutor-voice" style="width:100%;">
                <option value="${GOOGLE_CLOUD_VOICE_ID}" ${selectedVoiceName === GOOGLE_CLOUD_VOICE_ID ? 'selected' : ''}>Google Deutsch — Neural Cloud (de-DE)</option>
                ${voices.map((v) => `<option value="${esc(v.name)}" ${v.name === selectedVoiceName ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}
              </select>
            </div>

            <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm btn-outline" id="btn-reset-chat" style="width:100%;">🔄 Gespräch neu starten</button>
            </div>
          </div>
        </details>

        <details class="card mobile-drawer-panel">
          <summary><span>💬 Nützliche Redemittel</span><span class="muted">▾</span></summary>
          <div style="display:flex; flex-direction:column; gap:8px; margin-top:10px;">
            ${sc.usefulPhrases
              .map(
                (p) => `
              <div style="padding:8px; background:var(--surface-2); border-radius:8px; font-size:0.84rem;">
                <div style="font-weight:600; cursor:pointer;" class="phrase-insert" data-phrase="${esc(p.de)}">➕ ${esc(p.de)}</div>
                ${helpBlock(p.en, p.ar)}
              </div>`
              )
              .join('')}
          </div>
        </details>

        <details class="card mobile-drawer-panel">
          <summary><span>🎧 Hörverständnis-Kurztest</span><span class="muted">▾</span></summary>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-sm btn-accent" id="btn-play-sc-listen">▶ Hörtext abspielen</button>
            <div style="margin-top:10px; font-weight:600; font-size:0.88rem;">${esc(sc.listeningPrompt.questionDe)}</div>
            <div id="sc-listen-options">
              ${sc.listeningPrompt.options.map((opt, idx) => `<button type="button" class="quiz-option sc-listen-opt" data-idx="${idx}">${esc(opt)}</button>`).join('')}
            </div>
            <div id="sc-listen-feedback" class="muted" style="margin-top:8px;"></div>
          </div>
        </details>

        <details class="card mobile-drawer-panel">
          <summary><span>🕒 Gespeicherter Verlauf (${appState.conversationHistory.length})</span><span class="muted">▾</span></summary>
          <div style="display:flex; flex-direction:column; gap:8px; margin-top:10px;">
            ${
              appState.conversationHistory.length === 0
                ? `<div class="muted">Beende ein Gespräch über „⏹ Beenden“, um es hier zu speichern.</div>`
                : appState.conversationHistory
                    .slice(0, 6)
                    .map(
                      (h) => `
                  <div class="history-row">
                    <div><strong>${esc(h.scenario)}</strong><div class="muted">${esc(h.date || '')} · ${h.turns} Beiträge</div></div>
                    <span class="badge">${h.corrections} Korr.</span>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </details>
      </aside>
    </div>
  `;

  updateChatDomOnly();
  drawWaveform(document.getElementById('voice-waveform'), new Uint8Array(128).fill(128), 'idle');
  const session = ensureLiveSession();

  const syncSessionConfig = () => {
    const activeSc = CONVERSATION_SCENARIOS.find((s) => s.id === selectedScenarioId) || CONVERSATION_SCENARIOS[0];
    session.updateConfig({
      level: appState.level,
      scenario: `${activeSc.title} (${activeSc.roleDe})`,
      helpLang: appState.helpLang,
      correctionMode: appState.correctionMode,
      speechRate: appState.speechRate,
      responseTiming: appState.responseTiming || 'normal',
      voiceName: selectedVoiceName,
      autoSpeak: autoSpeakEnabled,
      learnerWeaknesses: Object.keys(appState.weaknesses).slice(0, 5),
      continuityContext: getContinuityPromptBlock(),
      isAuthenticated: Boolean(getV2State()?.authenticated)
    });
  };
  syncSessionConfig();

  container.querySelector('#btn-live-autospeak')?.addEventListener('click', (e) => {
    autoSpeakEnabled = !autoSpeakEnabled;
    syncSessionConfig();
    e.currentTarget.textContent = autoSpeakEnabled ? '🔊 KI spricht: An' : '🔇 KI spricht: Aus';
    if (!autoSpeakEnabled) session.interruptAiSpeech();
  });

  // One-button Start / Pause / Interrupt / End controls
  container.querySelector('#btn-live-orb')?.addEventListener('click', async () => {
    syncSessionConfig();
    session.primeAudio();
    if (!session.active) {
      await session.start({ preferWebRtc: Boolean(backendCaps.openaiRealtimeWebRtcConfigured) });
      if (session.active && chatMessages.length === 1 && chatMessages[0]?.role === 'assistant') {
        session.speakGreeting(chatMessages[0].textDe);
      }
    } else if (session.paused) {
      session.resume();
    } else if (session.state === 'speaking' || session.state === 'thinking') {
      session.interruptAiSpeech(true);
    } else {
      session.pause();
    }
  });

  container.querySelector('#btn-live-pause')?.addEventListener('click', () => {
    if (session.paused) session.resume();
    else session.pause();
  });

  container.querySelector('#btn-live-interrupt')?.addEventListener('click', () => {
    session.interruptAiSpeech(true);
  });

  const triggerEndReport = async () => {
    const turns = chatMessages.filter((m) => m.role === 'user').length;
    if (turns > 0) logConversationSession(sc.title, turns, pendingEndCorrections.length);
    if (session.active) session.stop();
    if (turns > 0 && getV2State().authenticated) {
      await completeSessionAndShowReport({
        scenario: sc.title,
        cefrLevel: appState.level,
        durationSec: liveElapsedSec,
        messages: chatMessages,
        corrections: pendingEndCorrections
      });
    } else if (pendingEndCorrections.length > 0) {
      document.getElementById('btn-show-summary')?.click();
    } else {
      showToast('Führe mindestens einen Beitrag aus, um einen Leistungsbericht zu erstellen.');
    }
  };

  container.querySelector('#btn-live-end')?.addEventListener('click', triggerEndReport);
  container.querySelector('#btn-complete-session')?.addEventListener('click', triggerEndReport);

  // Scenario & settings bindings
  container.querySelector('#tutor-scenario')?.addEventListener('change', (e) => {
    if (session.active) session.stop();
    initScenarioChat(e.target.value);
    renderView();
  });
  container.querySelector('#tutor-corr-mode')?.addEventListener('change', (e) => {
    appState.correctionMode = e.target.value;
    saveState();
    syncSessionConfig();
  });
  container.querySelector('#tutor-response-timing')?.addEventListener('change', (e) => {
    appState.responseTiming = e.target.value;
    saveState();
    syncSessionConfig();
    const labels = { relaxed: 'Entspannt (5,2 s)', normal: 'Normal (4,2 s)', fast: 'Schnell (2,0 s)' };
    showToast(`⏱ Antwort-Timing: ${labels[appState.responseTiming] || 'Normal'}`);
  });
  container.querySelector('#tutor-speed')?.addEventListener('input', (e) => {
    appState.speechRate = Number(e.target.value);
    saveState();
    syncSessionConfig();
    const sv = container.querySelector('#speed-val');
    if (sv) sv.textContent = `${appState.speechRate}×`;
  });
  container.querySelector('#tutor-voice')?.addEventListener('change', (e) => {
    selectedVoiceName = e.target.value;
    syncSessionConfig();
  });
  container.querySelector('#btn-toggle-listen')?.addEventListener('click', () => {
    listeningModeHidden = !listeningModeHidden;
    updateChatDomOnly();
  });
  container.querySelector('#btn-reset-chat')?.addEventListener('click', () => {
    if (session.active) session.stop();
    initScenarioChat(selectedScenarioId);
    renderView();
  });

  container.querySelectorAll('.phrase-insert').forEach((el) => {
    el.addEventListener('click', () => {
      const inp = container.querySelector('#chat-input');
      if (inp) {
        inp.value = el.dataset.phrase.replace(/…/g, '').trim() + ' ';
        inp.focus();
      }
    });
  });

  container.querySelector('#btn-play-sc-listen')?.addEventListener('click', () => {
    speakGerman(sc.listeningPrompt.textDe, appState.speechRate, selectedVoiceName, null, null, (err) => showToast(err));
  });

  container.querySelectorAll('.sc-listen-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const correct = idx === sc.listeningPrompt.correctIndex;
      container.querySelectorAll('.sc-listen-opt').forEach((b, i) => {
        b.disabled = true;
        if (i === sc.listeningPrompt.correctIndex) b.classList.add('correct');
        else if (i === idx && !correct) b.classList.add('wrong');
      });
      const fb = container.querySelector('#sc-listen-feedback');
      if (fb) fb.innerHTML = `${correct ? '✅ Richtig!' : '❌ Nicht ganz.'} ${esc(sc.listeningPrompt.explanationDe)}`;
      recordSkillProgress('Hören', correct ? 3 : 0, correct ? 10 : 3);
    });
  });

  container.querySelector('#btn-show-summary')?.addEventListener('click', () => {
    const sumBox = container.querySelector('#end-summary-box');
    if (!sumBox) return;
    sumBox.classList.remove('hidden');
    sumBox.innerHTML = `
      <div class="card" style="background:var(--surface-2);">
        <h3 class="card-title">📋 Zusammenfassung deiner Korrekturen</h3>
        ${pendingEndCorrections.map(renderCorrectionCardHtml).join('')}
      </div>`;
  });

  container.querySelector('#chat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = container.querySelector('#chat-input');
    const text = inp?.value.trim();
    if (!text) return;
    inp.value = '';
    syncSessionConfig();
    await session.submitTextTurn(text);
  });
}

/* ==========================================================================
   3. INTEGRATED TRANSLATION & LANGUAGE ASSISTANCE VIEW
   ========================================================================== */
function renderTranslator(container) {
  container.innerHTML = `
    <div class="grid-2" style="margin-bottom:16px;">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Übersetzer &amp; Sprachanalyse</h2>
          <span class="badge">DE ↔ AR · DE ↔ EN</span>
        </div>
        <p class="muted" style="margin-top:0;">
          Separat vom deutschen Live-Gespräch: Nutze dieses Werkzeug für kontextsensible Übersetzungen, Wort-für-Wort-Analysen, formelle vs. informelle Alternativen, Synonyme und Kollokationen.
        </p>

        <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
          <select id="tr-direction">
            <option value="de-both">Deutsch → العربية + English</option>
            <option value="de-ar">Deutsch → العربية</option>
            <option value="de-en">Deutsch → English</option>
            <option value="ar-de">العربية → Deutsch</option>
            <option value="en-de">English → Deutsch</option>
          </select>
          <button type="button" class="btn btn-primary" id="btn-translate">Analysieren &amp; Übersetzen</button>
        </div>

        <textarea id="tr-input" rows="4" style="width:100%;" placeholder="Gib ein Wort oder einen Satz ein (DE, AR oder EN) …"></textarea>

        <div style="margin-top:10px;">
          <div class="muted" style="margin-bottom:6px;">Schnellbeispiele:</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${PHRASE_TRANSLATIONS.map(
              (p) => `<button type="button" class="btn btn-sm btn-outline tr-sample" data-text="${esc(p.de)}">${esc(p.de.slice(0, 38))}…</button>`
            ).join('')}
            <button type="button" class="btn btn-sm btn-outline tr-sample" data-text="die Herausforderung">die Herausforderung</button>
            <button type="button" class="btn btn-sm btn-outline tr-sample" data-text="nachhaltig">nachhaltig</button>
          </div>
        </div>
      </section>

      <section class="card" id="tr-result-card">
        ${
          lastTranslationResult
            ? renderTranslationResultHtml(lastTranslationResult)
            : `<div class="muted" style="padding:24px 0; text-align:center;">
                Gib links ein Wort oder einen Satz ein, um Übersetzung, Wort-für-Wort-Analyse, formelle/informelle Alternativen, Synonyme und Kollokationen anzuzeigen.
              </div>`
        }
      </section>
    </div>
  `;

  container.querySelectorAll('.tr-sample').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = container.querySelector('#tr-input');
      if (inp) inp.value = btn.dataset.text;
      container.querySelector('#btn-translate')?.click();
    });
  });

  container.querySelector('#btn-translate')?.addEventListener('click', async () => {
    const inp = container.querySelector('#tr-input');
    const dir = container.querySelector('#tr-direction')?.value || 'de-both';
    const text = inp?.value.trim();
    if (!text) {
      showToast('Bitte gib zuerst ein Wort oder einen Satz ein.');
      return;
    }
    const card = container.querySelector('#tr-result-card');
    if (card) card.innerHTML = `<div class="muted" style="padding:24px; text-align:center;">⏳ Analysiere sprachliche Struktur …</div>`;
    lastTranslationResult = await translateWithAssistant(text, dir, appState.level);
    renderView();
  });

  container.querySelector('#btn-tr-speak')?.addEventListener('click', () => {
    if (lastTranslationResult?.german) speakGerman(lastTranslationResult.german, appState.speechRate, selectedVoiceName);
  });

  container.querySelector('#btn-tr-add-srs')?.addEventListener('click', () => {
    if (!lastTranslationResult) return;
    addCustomVocabCard({
      german: lastTranslationResult.german,
      en: lastTranslationResult.translationEn,
      ar: lastTranslationResult.translationAr,
      exampleDe: lastTranslationResult.examples?.[0]?.de || lastTranslationResult.german
    });
    showToast('✅ Zum Wortschatz-Trainer (SRS) hinzugefügt!');
  });
}

function renderTranslationResultHtml(r) {
  return `
    <div class="card-header">
      <h3 class="card-title">Ergebnis &amp; Sprachanalyse</h3>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn btn-sm btn-outline" id="btn-tr-speak">🔊 Vorlesen</button>
        <button type="button" class="btn btn-sm btn-accent" id="btn-tr-add-srs">＋ Zu SRS</button>
      </div>
    </div>
    <div style="font-size:1.05rem; font-weight:700; margin-bottom:8px;">${esc(r.german)}</div>
    ${r.translationEn ? `<div style="margin-bottom:6px;"><strong>English:</strong> ${esc(r.translationEn)}</div>` : ''}
    ${r.translationAr ? `<div class="rtl" style="margin-bottom:10px;"><strong>العربية:</strong> ${esc(r.translationAr)}</div>` : ''}
    ${r.uncertaintyNote ? `<div class="correction-card" style="border-left-color:var(--warning);"><strong>Transparenz-Hinweis:</strong> ${esc(r.uncertaintyNote)}</div>` : ''}
    ${r.grammarNotes ? `<div class="correction-card" style="border-left-color:var(--primary);"><strong>Grammatik &amp; Kontext:</strong> ${esc(r.grammarNotes)}</div>` : ''}
    ${
      r.formalAlternative || r.informalAlternative
        ? `<div style="margin-top:10px; display:grid; gap:4px; font-size:0.86rem;">
            ${r.formalAlternative ? `<div><strong>Formell:</strong> ${esc(r.formalAlternative)}</div>` : ''}
            ${r.informalAlternative ? `<div><strong>Informell:</strong> ${esc(r.informalAlternative)}</div>` : ''}
          </div>`
        : ''
    }
    ${
      r.wordByWord?.length
        ? `<div style="margin-top:12px;">
            <strong>Wort-für-Wort-Analyse:</strong>
            <div class="token-grid">
              ${r.wordByWord
                .map(
                  (w) => `
                <div class="token-chip">
                  <strong>${esc(w.token)}</strong>
                  <div class="muted">${esc(w.pos)}</div>
                  <div>${esc(w.genderOrBase || '')}</div>
                  <div>EN: ${esc(w.en)}</div>
                  <div class="rtl">AR: ${esc(w.ar)}</div>
                </div>`
                )
                .join('')}
            </div>
          </div>`
        : ''
    }
    ${
      r.collocations?.length || r.idioms?.length || r.synonyms?.length || r.antonyms?.length
        ? `<div style="margin-top:12px; display:grid; gap:6px; font-size:0.86rem;">
            ${r.synonyms?.length ? `<div><strong>Synonyme:</strong> ${esc(r.synonyms.join(', '))}</div>` : ''}
            ${r.antonyms?.length ? `<div><strong>Antonyme:</strong> ${esc(r.antonyms.join(', '))}</div>` : ''}
            ${r.collocations?.length ? `<div><strong>Kollokationen:</strong> ${esc(r.collocations.join(' · '))}</div>` : ''}
            ${r.idioms?.length ? `<div><strong>Redewendungen:</strong> ${esc(r.idioms.join(' · '))}</div>` : ''}
          </div>`
        : ''
    }
    <div class="muted" style="margin-top:10px; font-size:0.76rem;">Quelle: ${esc(r.sourceNote || 'Duden / Goethe-Institut')}</div>
  `;
}

/* ==========================================================================
   4. ALL 10 DEDICATED LEARNING MODULES VIEW
   ========================================================================== */
function renderInteractiveReader(container) {
  const passage = READER_PASSAGES.find((p) => p.id === selectedReaderPassageId) || READER_PASSAGES[0];
  const isCustom = selectedReaderPassageId === 'custom';
  const activeText = isCustom
    ? customReaderText.trim() || 'Füge oben einen beliebigen deutschen Text ein (z. B. einen Artikel, eine E-Mail oder einen Prüfungstext) und klicke auf „Text laden“.'
    : passage.textDe;
  const tokens = tokenizeGermanText(activeText);
  const wordStatusMap = appState.wordStatus || {};
  const stats = computePassageStats(activeText, wordStatusMap);
  const globalCounts = getWordStatusCounts();
  const activeWordStatus = selectedReaderWord ? wordStatusMap[selectedReaderWord.key] || 'new' : null; const activeLookup = selectedReaderWord ? (readerWordLookupCache[selectedReaderWord.key] && readerWordLookupCache[selectedReaderWord.key] !== 'loading' ? readerWordLookupCache[selectedReaderWord.key] : lookupGermanWordLocal(selectedReaderWord.text, activeText)) : null; const activeLookupLoading = selectedReaderWord && readerWordLookupCache[selectedReaderWord.key] === 'loading';

  container.innerHTML = `
    <div class="subview-switcher" role="tablist" aria-label="Lernmodule oder Lesemodus">
      <button type="button" class="btn btn-sm btn-outline" id="btn-sub-modules">📚 10 Lernmodule</button>
      <button type="button" class="btn btn-sm btn-primary" id="btn-sub-reader" aria-selected="true">📖 Interaktiver Lesemodus (LingQ-Stil)</button>
    </div>

    <section class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">📖 Interaktiver Deutsch-Lesemodus (A1–C2)</h2>
          <div class="muted">Klicke auf jedes Wort, um Status (Neu → Lerne ich → Bekannt) zu wechseln, es anzuhören oder in FSRS zu speichern.</div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <span class="badge reader-badge-new">Neu: ${stats.newCount}</span>
          <span class="badge reader-badge-learning">Lerne ich: ${stats.learningCount}</span>
          <span class="badge reader-badge-known">Bekannt: ${stats.knownCount} (${stats.knownPct}%)</span>
        </div>
      </div>

      <div class="exam-config-row">
        <label style="display:flex; align-items:center; gap:6px;">
          <strong>Text:</strong>
          <select id="reader-passage-select">
            ${READER_PASSAGES.map(
              (p) => `<option value="${esc(p.id)}" ${selectedReaderPassageId === p.id ? 'selected' : ''}>${esc(p.level)} · ${esc(p.titleDe)}</option>`
            ).join('')}
            <option value="custom" ${isCustom ? 'selected' : ''}>✏️ Eigenen deutschen Text einfügen</option>
          </select>
        </label>
        <button type="button" class="btn btn-sm btn-accent" id="btn-reader-speak-all">🔊 Text vorlesen</button>
        <button type="button" class="btn btn-sm btn-outline" id="btn-reader-stop-speak">⏹️ Stopp</button> <label class="btn btn-sm btn-outline" style="cursor:pointer; display:inline-flex; align-items:center; gap:4px;">.txt / .md importieren <input type="file" id="reader-file-input" accept=".txt,.md,text/plain,text/markdown" style="display:none;" /></label>
        <span class="muted" style="font-size:0.8rem; margin-left:auto;">Gesamt gespeichert: ${globalCounts.known} bekannt · ${globalCounts.learning} im Training</span>
      </div>

      ${
        isCustom
          ? `<div style="margin-bottom:12px;">
              <textarea id="reader-custom-input" rows="4" placeholder="Deutschen Artikel, Nachricht oder Prüfungstext hier einfügen …" style="width:100%;">${esc(customReaderText)}</textarea>
              <div style="margin-top:8px;">
                <button type="button" class="btn btn-sm btn-primary" id="btn-reader-load-custom">📄 Text analysieren &amp; laden</button>
              </div>
            </div>`
          : `<div class="muted" style="font-size:0.82rem; margin-bottom:10px;">${esc(passage.topic)} · ${esc(passage.source)} · ${stats.totalWords} Wörter</div>`
      }

      <div class="reader-passage-box" id="reader-passage-box" lang="de">${tokens
        .map((tok) => {
          if (tok.type !== 'word') return esc(tok.text);
          const st = wordStatusMap[tok.key] || 'new';
          const isSel = selectedReaderWord && selectedReaderWord.key === tok.key;
          return `<button type="button" class="reader-token reader-token-${st}${isSel ? ' selected' : ''}" data-word="${esc(tok.text)}" data-key="${esc(tok.key)}" title="${esc(WORD_STATUS_META[st].labelDe)}">${esc(tok.text)}</button>`;
        })
        .join('')}</div>

      ${
        selectedReaderWord
          ? `<div class="reader-word-panel" id="reader-word-panel">
              <div>
                <strong style="font-size:1.05rem;">${esc(selectedReaderWord.text)}</strong>${activeLookup?.article ? ` <span class="badge ${esc(activeLookup.genderClass || '')}" style="margin-left:6px;">${esc(activeLookup.article)}</span>` : ''}${activeLookup?.pos ? ` <span class="muted" style="font-size:0.8rem; margin-left:6px;">${esc(activeLookup.pos)}</span>` : ''}${activeLookup?.plural ? ` <span class="muted" style="font-size:0.8rem; margin-left:6px;">Pl.: ${esc(activeLookup.plural)}</span>` : ''}${activeLookupLoading ? `<div class="reader-dict-box muted" style="font-size:0.84rem; margin-top:6px;">Wörterbuch wird geladen …</div>` : activeLookup ? `<div class="reader-dict-box" style="font-size:0.84rem; margin-top:6px;">${activeLookup.meaningEn ? `<div><strong>EN:</strong> ${esc(activeLookup.meaningEn)}</div>` : ''}${activeLookup.meaningAr ? `<div dir="rtl"><strong>AR:</strong> ${esc(activeLookup.meaningAr)}</div>` : ''}${activeLookup.grammarSummary ? `<div class="muted">${esc(activeLookup.grammarSummary)}</div>` : ''}${activeLookup.conjugation ? `<div class="muted">${esc(activeLookup.conjugation)}</div>` : ''}</div>` : ''}
                <span class="badge ${WORD_STATUS_META[activeWordStatus].badgeClass}" style="margin-left:6px;">${esc(WORD_STATUS_META[activeWordStatus].labelDe)}</span>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-outline" id="btn-rw-speak">🔊 Aussprechen</button>
                <button type="button" class="btn btn-sm ${activeWordStatus === 'new' ? 'btn-primary' : 'btn-outline'} rw-status" data-status="new">Neu</button>
                <button type="button" class="btn btn-sm ${activeWordStatus === 'learning' ? 'btn-primary' : 'btn-outline'} rw-status" data-status="learning">Lerne ich</button>
                <button type="button" class="btn btn-sm ${activeWordStatus === 'known' ? 'btn-primary' : 'btn-outline'} rw-status" data-status="known">✓ Bekannt</button>
                <button type="button" class="btn btn-sm btn-accent" id="btn-rw-save-srs">📌 In FSRS speichern</button>
              </div>
            </div>`
          : `<div class="muted" style="font-size:0.84rem; margin-top:10px;">💡 Tipp: Klicke auf ein beliebiges Wort im Text, um es anzuhören, als „Bekannt“ zu markieren oder direkt als FSRS-Karteikarte zu speichern.</div>`
      }
    </section>
  `;

  container.querySelector('#btn-sub-modules')?.addEventListener('click', () => {
    modulesSubView = 'modules';
    renderView();
  });
  container.querySelector('#reader-passage-select')?.addEventListener('change', (e) => {
    selectedReaderPassageId = e.target.value;
    selectedReaderWord = null;
    renderView();
  });
  container.querySelector('#reader-file-input')?.addEventListener('change', async (e) => { const file = e.target.files?.[0]; if (!file) return; const raw = await file.text(); const parsed = parseImportedReaderText(raw, file.name); customReaderTitle = parsed.title || file.name; customReaderText = parsed.text || raw; selectedReaderPassageId = 'custom'; selectedReaderWord = null; renderView(); }); container.querySelector('#btn-reader-load-custom')?.addEventListener('click', () => {
    customReaderText = container.querySelector('#reader-custom-input')?.value || '';
    selectedReaderWord = null;
    renderView();
  });
  container.querySelector('#btn-reader-speak-all')?.addEventListener('click', () => {
    speakGerman(activeText, appState.speechRate, selectedVoiceName);
    recordSkillProgress('Lesen', 2, 8);
  });
  container.querySelector('#btn-reader-stop-speak')?.addEventListener('click', () => {
    stopSpeaking();
  });
  container.querySelectorAll('.reader-token').forEach((btn) => {
    btn.addEventListener('click', () => {
      const word = btn.dataset.word || '';
      const key = btn.dataset.key || '';
      if (selectedReaderWord && selectedReaderWord.key === key) {
        const next = nextWordStatus((appState.wordStatus || {})[key] || 'new');
        setWordStatus(key, next);
        appState = loadState();
      } else {
        selectedReaderWord = { text: word, key }; if (!lookupGermanWordLocal(word, activeText) && !readerWordLookupCache[key]) { readerWordLookupCache[key] = 'loading'; fetchGermanWordDetails(word, activeText, isCustom ? appState.level : passage.level).then((res) => { readerWordLookupCache[key] = res || null; renderView(); }).catch(() => { readerWordLookupCache[key] = null; renderView(); }); }
      }
      renderView();
    });
  });
  container.querySelector('#btn-rw-speak')?.addEventListener('click', () => {
    if (selectedReaderWord) speakGerman(selectedReaderWord.text, appState.speechRate, selectedVoiceName);
  });
  container.querySelectorAll('.rw-status').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!selectedReaderWord) return;
      setWordStatus(selectedReaderWord.key, btn.dataset.status);
      appState = loadState();
      recordSkillProgress('Lesen', 1, 3);
      renderView();
    });
  });
  container.querySelector('#btn-rw-save-srs')?.addEventListener('click', () => {
    if (!selectedReaderWord) return;
    const word = selectedReaderWord.text;
    savePhraseToSrs({
      german: word, article: activeLookup?.article || '', plural: activeLookup?.plural || '', en: activeLookup?.meaningEn || '', ar: activeLookup?.meaningAr || '',
      level: isCustom ? appState.level : passage.level,
      exampleDe: activeText.slice(0, 180),
      source: isCustom ? 'Interaktiver Lesemodus (Eigener Text)' : passage.source
    });
    setWordStatus(selectedReaderWord.key, 'learning');
    appState = loadState();
    showToast(`„${word}“ als FSRS-Karte gespeichert!`);
    renderView();
  });
}

function renderModules(container) {
  if (modulesSubView === 'reader') {
    renderInteractiveReader(container);
    return;
  }
  const mod = LEARNING_MODULES.find((m) => m.id === selectedModuleId) || LEARNING_MODULES[0];

  container.innerHTML = `
    <div class="subview-switcher" role="tablist" aria-label="Lernmodule oder Lesemodus">
      <button type="button" class="btn btn-sm btn-primary" id="btn-sub-modules" aria-selected="true">📚 10 Lernmodule</button>
      <button type="button" class="btn btn-sm btn-outline" id="btn-sub-reader">📖 Interaktiver Lesemodus (LingQ-Stil)</button>
    </div>
    <div class="module-grid">
      ${LEARNING_MODULES.map(
        (m) => `
        <button type="button" class="module-tile ${m.id === mod.id ? 'active' : ''}" data-mod="${esc(m.id)}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:1.3rem;">${m.icon}</span>
            <span class="badge">Modul ${m.number}</span>
          </div>
          <div style="font-weight:700; margin-top:6px;">${esc(m.titleDe)}</div>
          <div class="muted" style="font-size:0.78rem;">${esc(m.titleEn)} · <span lang="ar" dir="rtl" style="font-family:'Noto Sans Arabic', var(--font-sans);">${esc(m.titleAr)}</span></div>
        </button>`
      ).join('')}
    </div>

    <section class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">${mod.icon} Modul ${mod.number}: ${esc(mod.titleDe)}</h2>
          <div class="muted">${esc(mod.summaryDe)}</div>
        </div>
        <span class="badge badge-accent">${esc(mod.source)}</span>
      </div>

      ${mod.lessons
        .map(
          (l) => `
        <div style="padding:14px; background:var(--surface-2); border-radius:12px; margin-bottom:12px;">
          <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
            <strong>${esc(l.titleDe)}</strong>
            <span class="badge">${esc(l.level)} · ${esc(l.ruleType)}</span>
          </div>
          <p style="margin:6px 0; white-space:pre-line;">${esc(l.explanationDe)}</p>
          ${helpBlock(l.explanationEn, l.explanationAr)}
          <div style="margin-top:10px; display:flex; flex-direction:column; gap:8px;">
            ${l.examples
              .map(
                (ex) => `
              <div style="background:var(--surface); border:1px solid var(--border); padding:10px; border-radius:10px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
                <div>
                  <div style="font-weight:600; white-space:pre-line;">${esc(ex.de)}</div>
                  ${helpBlock(ex.en, ex.ar)}
                </div>
                <button type="button" class="btn btn-sm btn-outline mod-speak" data-text="${esc(ex.de)}">🔊</button>
              </div>`
              )
              .join('')}
          </div>
        </div>`
        )
        .join('')}

      ${
        mod.listeningAudio
          ? `<div class="card" style="background:var(--surface-2); margin-bottom:12px;">
              <h3 class="card-title">🎧 ${esc(mod.listeningAudio.titleDe)}</h3>
              <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-accent btn-sm" id="btn-mod-listen-play">▶ Hörtext abspielen (${appState.speechRate}×)</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-mod-listen-toggle">👁️ Transkript ein-/ausblenden</button>
              </div>
              <p id="mod-listen-transcript" class="hidden" style="margin-top:10px; background:var(--surface); padding:10px; border-radius:8px;">${esc(mod.listeningAudio.transcriptDe)}</p>
            </div>`
          : ''
      }

      ${
        mod.speakingPractice
          ? `<div class="card" style="background:var(--surface-2); margin-bottom:12px;">
              <h3 class="card-title">🎙️ Aktive Sprechübung</h3>
              <p style="margin:6px 0;">${esc(mod.speakingPractice.promptDe)}</p>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-mod-speak-mic">🎙️ Jetzt sprechen</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-mod-speak-model">🔊 Musterantwort anhören</button>
              </div>
              <div id="mod-speak-output" class="muted" style="margin-top:8px;"></div>
              <details style="margin-top:8px;">
                <summary style="cursor:pointer; font-weight:600;">Musterlösung anzeigen</summary>
                <p style="margin-top:6px;">${esc(mod.speakingPractice.modelAnswerDe)}</p>
              </details>
            </div>`
          : ''
      }

      ${
        mod.writingTask
          ? `<div class="card" style="background:var(--surface-2); margin-bottom:12px;">
              <h3 class="card-title">✍️ Interaktive Schreibaufgabe mit Korrektur</h3>
              <p style="margin:6px 0;">${esc(mod.writingTask.promptDe)}</p>
              <textarea id="mod-writing-input" rows="5" style="width:100%;" placeholder="Schreibe hier deinen deutschen Text …"></textarea>
              <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-mod-writing-check">✅ Text prüfen &amp; Feedback erhalten</button>
              </div>
              <div id="mod-writing-feedback" style="margin-top:10px;"></div>
              <details style="margin-top:8px;">
                <summary style="cursor:pointer; font-weight:600;">Musterlösung (Goethe/Duden-Standard)</summary>
                <pre style="white-space:pre-wrap; font-family:inherit; background:var(--surface); padding:10px; border-radius:8px;">${esc(mod.writingTask.modelSolutionDe)}</pre>
              </details>
            </div>`
          : ''
      }

      <h3 class="card-title" style="margin:14px 0 8px;">Interaktive Übungen &amp; Lösungsschlüssel</h3>
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${mod.exercises
          .map(
            (ex, idx) => `
          <div class="card" style="box-shadow:none;">
            <div style="display:flex; justify-content:space-between; gap:8px;">
              <strong>Aufgabe ${idx + 1}: ${esc(ex.promptDe)}</strong>
              <span class="badge">${esc(ex.level)}</span>
            </div>
            <div>
              ${ex.options
                .map(
                  (opt, oIdx) => `
                <button type="button" class="quiz-option mod-ex-opt" data-ex="${esc(ex.id)}" data-idx="${oIdx}" data-correct="${ex.correctIndex}" data-skill="${esc(mod.skill)}">
                  ${esc(opt)}
                </button>`
                )
                .join('')}
            </div>
            <div id="ex-fb-${esc(ex.id)}" class="muted" style="margin-top:8px;"></div>
          </div>`
          )
          .join('')}
      </div>
    </section>
  `;

  container.querySelectorAll('.module-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedModuleId = btn.dataset.mod;
      renderView();
    });
  });

  container.querySelectorAll('.mod-speak').forEach((btn) => {
    btn.addEventListener('click', () => speakGerman(btn.dataset.text, appState.speechRate, selectedVoiceName));
  });

  container.querySelector('#btn-mod-listen-play')?.addEventListener('click', () => {
    speakGerman(mod.listeningAudio.transcriptDe, appState.speechRate, selectedVoiceName);
  });
  container.querySelector('#btn-mod-listen-toggle')?.addEventListener('click', () => {
    container.querySelector('#mod-listen-transcript')?.classList.toggle('hidden');
  });

  container.querySelector('#btn-mod-speak-model')?.addEventListener('click', () => {
    speakGerman(mod.speakingPractice.modelAnswerDe, appState.speechRate, selectedVoiceName);
  });
  container.querySelector('#btn-mod-speak-mic')?.addEventListener('click', () => {
    const out = container.querySelector('#mod-speak-output');
    const rec = createGermanRecognizer({
      onStart: () => { if (out) out.textContent = '🎙️ Aufnahme läuft … sprich jetzt auf Deutsch.'; },
      onFinal: (txt) => {
        const analysis = analyzeGermanText(txt, appState.level);
        if (out) {
          out.innerHTML = `<strong>Erkannt:</strong> „${esc(txt)}“<br/>${
            analysis.corrections.length === 0
              ? '✅ Sehr gut gesprochen! Keine Standardfehler erkannt.'
              : analysis.corrections.map(renderCorrectionCardHtml).join('')
          }`;
        }
        const targetSentence = mod.speakingPractice?.modelAnswerDe || ''; const pron = targetSentence ? scoreGermanPronunciation(targetSentence, txt) : null; if (out && pron) { const chips = (pron.words || []).map((w) => `<span class="pron-chip pron-chip-${esc(w.status)}">${esc(w.target || w.word || '')}</span>`).join(''); const tips = (pron.phonemeTips || []).map((p) => `<div class="pron-phoneme-tip"><strong>${esc(p.labelDe || '')}</strong><div>${esc(p.tipDe || '')}</div>${helpBlock(p.tipEn || '', p.tipAr || '')}</div>`).join(''); out.insertAdjacentHTML('beforeend', `<div class="pron-feedback-box"><div class="pron-score"><strong>${esc(String(pron.overallScore))}% Trefferquote</strong> — ${esc(pron.summaryDe || '')}</div><div class="pron-chip-row">${chips}</div>${tips}<button type="button" class="btn btn-sm btn-outline" id="btn-pron-save-rev" style="margin-top:8px;">In Wiederholung speichern</button></div>`); out.querySelector('#btn-pron-save-rev')?.addEventListener('click', () => { const item = buildPronunciationRevisionItem(targetSentence, pron); addToRevisionQueue(item); logWeakness('Aussprache', item.explanationDe); }); } if (pron) recordSkillProgress('Aussprache', pron.overallScore >= 80 ? 4 : 2, 10); recordSkillProgress('Sprechen', 3, 12);
      },
      onError: (msg) => showToast(msg)
    });
    rec?.start();
  });

  container.querySelector('#btn-mod-writing-check')?.addEventListener('click', () => {
    const txt = container.querySelector('#mod-writing-input')?.value.trim();
    const fb = container.querySelector('#mod-writing-feedback');
    if (!txt || !fb) return;
    const analysis = analyzeGermanText(txt, appState.level);
    const hasGreeting = /sehr geehrte|guten tag|hallo/i.test(txt);
    const hasClosing = /mit freundlichen grüßen|viele grüße|beste grüße/i.test(txt);
    const commaAfterClosing = /mit freundlichen grüßen,/i.test(txt);
    const notes = [];
    if (!hasGreeting) notes.push('Füge eine passende formelle Anrede hinzu (z. B. „Sehr geehrte Damen und Herren,“).');
    if (!hasClosing) notes.push('Beende die E-Mail mit einer passenden Grußformel („Mit freundlichen Grüßen“).');
    if (commaAfterClosing) notes.push('Duden-Regel: Nach „Mit freundlichen Grüßen“ steht im Deutschen KEIN Komma.');

    fb.innerHTML = `
      <div class="correction-card" style="border-left-color:${analysis.corrections.length === 0 && notes.length === 0 ? 'var(--success)' : 'var(--warning)'};">
        <div><strong>Textumfang:</strong> ${txt.split(/\s+/).length} Wörter</div>
        ${analysis.corrections.length === 0 && notes.length === 0 ? '<div style="color:var(--success); font-weight:700; margin-top:4px;">✅ Sehr starker Entwurf!</div>' : ''}
        ${notes.map((n) => `<div style="margin-top:4px;">• ${esc(n)}</div>`).join('')}
        ${analysis.corrections.map(renderCorrectionCardHtml).join('')}
      </div>`;
    recordSkillProgress('Schreiben', 3, 15);
  });

  container.querySelectorAll('.mod-ex-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exId = btn.dataset.ex;
      const chosen = Number(btn.dataset.idx);
      const correct = Number(btn.dataset.correct);
      const ex = mod.exercises.find((e) => e.id === exId);
      const group = container.querySelectorAll(`.mod-ex-opt[data-ex="${exId}"]`);
      group.forEach((b, i) => {
        b.disabled = true;
        if (i === correct) b.classList.add('correct');
        else if (i === chosen && chosen !== correct) b.classList.add('wrong');
      });
      const fb = container.querySelector(`#ex-fb-${exId}`);
      if (fb && ex) {
        fb.innerHTML = `${chosen === correct ? '✅ Richtig!' : '❌ Nicht ganz.'} <strong>Erklärung:</strong> ${esc(ex.explanationDe)}`;
      }
      if (chosen === correct) {
        appState.completedExercises[exId] = true;
        recordSkillProgress(mod.skill, 4, 15);
      } else if (ex) {
        addToRevisionQueue({
          id: ex.id,
          promptDe: ex.promptDe,
          correctAnswer: ex.options[correct],
          explanationDe: ex.explanationDe,
          skill: mod.skill
        });
        recordSkillProgress(mod.skill, 0, 5);
    }
  });
});

  container.querySelector('#btn-sub-reader')?.addEventListener('click', () => {
    modulesSubView = 'reader';
    renderView();
  });
}

/* ==========================================================================
   5. SPACED-REPETITION VOCABULARY TRAINER (SM-2) VIEW
   ========================================================================== */
function renderSrs(container) {
  const allCards = getAllVocabCards();
  const filtered = srsLevelFilter === 'ALL' ? allCards : allCards.filter((c) => c.level === srsLevelFilter);
  if (srsIndex >= filtered.length) srsIndex = 0;
  const card = filtered[srsIndex];
  const srsMeta = card ? appState.srs[card.id] : null;
  const sprintState = sprintSnapshot || { state: 'idle', index: 0, total: filtered.length, completedCount: 0, pauseMs: sprintPauseMs, countdownRemainingMs: 0, card: filtered[0] || null };
  const sprintPhaseLabel =
    sprintState.state === 'prompt'
      ? '🎙️ Hinweis wird vorgelesen …'
      : sprintState.state === 'pause'
      ? `🗣️ Sprich jetzt auf Deutsch! (${(sprintState.countdownRemainingMs / 1000).toFixed(1)}s)`
      : sprintState.state === 'reveal'
      ? '✅ Deutsche Lösung & Beispiel'
      : sprintState.state === 'paused'
      ? '⏸️ Pausiert'
      : sprintState.state === 'done'
      ? `🏁 Sprint abgeschlossen (${sprintState.completedCount} Karten)`
      : 'Bereit für freihändiges Training (Media Session API aktiv)';

  container.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">Spaced-Repetition Wortschatz (FSRS-5 &amp; Audio-Sprint)</h2>
          <div class="muted">Farbcodierung: <span class="gender-der">der (maskulin)</span> · <span class="gender-die">die (feminin)</span> · <span class="gender-das">das (Neutrum)</span></div>
        </div>
        <select id="srs-filter">
          <option value="ALL" ${srsLevelFilter === 'ALL' ? 'selected' : ''}>Alle Niveaus (${allCards.length})</option>
          ${['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((lv) => `<option value="${lv}" ${srsLevelFilter === lv ? 'selected' : ''}>Niveau ${lv}</option>`).join('')}
        </select>
      </div>

      ${
        card
          ? `
        <div class="flashcard">
          <div>
            <span class="badge">${esc(card.level)} · ${esc(card.pos)}</span>
            ${srsMeta ? `<span class="badge badge-accent">Intervall: ${srsMeta.interval} Tag(e)</span>` : `<span class="badge badge-warn">Neue Karte</span>`}
          </div>
          <div class="flashcard-word ${genderClass(card.article)}">${esc(card.german)}</div>
          ${card.ipa ? `<div class="muted">${esc(card.ipa)}</div>` : ''}
          <div>
            <button type="button" class="btn btn-sm btn-outline" id="btn-srs-speak">🔊 Aussprechen</button>
            <button type="button" class="btn btn-sm btn-primary" id="btn-srs-flip">${srsFlipped ? 'Vorderseite' : 'Antwort &amp; Kontext zeigen'}</button>
          </div>

          ${
            srsFlipped
              ? `
            <div style="border-top:1px solid var(--border); padding-top:14px; text-align:left; max-width:640px; margin:8px auto 0; width:100%;">
              ${card.plural ? `<div><strong>Formen / Plural:</strong> ${esc(card.plural)}</div>` : ''}
              <div><strong>English:</strong> ${esc(card.en)}</div>
              <div class="rtl"><strong>العربية:</strong> ${esc(card.ar)}</div>
              <div style="margin-top:8px; padding:10px; background:var(--surface-2); border-radius:10px;">
                <strong>Beispiel:</strong> ${esc(card.exampleDe)}
                ${helpBlock(card.exampleEn, card.exampleAr)}
              </div>
              ${card.collocations?.length ? `<div class="muted" style="margin-top:6px;"><strong>Kollokationen:</strong> ${esc(card.collocations.join(' · '))}</div>` : ''}
              <div style="display:flex; gap:8px; justify-content:center; margin-top:14px; flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-danger srs-rate" data-q="1">1 · Nochmal (1 Tag)</button>
                <button type="button" class="btn btn-sm btn-outline srs-rate" data-q="3">2 · Schwer</button>
                <button type="button" class="btn btn-sm btn-accent srs-rate" data-q="4">3 · Gut</button>
                <button type="button" class="btn btn-sm btn-primary srs-rate" data-q="5">4 · Leicht</button>
              </div>
            </div>`
              : ''
          }
        </div>
        <div class="muted" style="text-align:center; margin-top:10px;">Karte ${srsIndex + 1} von ${filtered.length} · Quelle: ${esc(card.source)}</div>`
          : `<p class="muted">Keine Karten in diesem Filter.</p>`
      }
    </div>

    <section class="card sprint-card" aria-label="Pimsleur Audio-Sprint">
      <div class="card-header">
        <div>
          <h3 class="card-title">🎧 Pimsleur Audio-Sprint (Freihändig / Pendler-Modus)</h3>
          <div class="muted">Hinweis → Sprechpause → Deutsche Lösung &amp; Beispiel automatisch vorlesen.</div>
        </div>
        <label style="display:flex; align-items:center; gap:6px; font-size:0.85rem;">
          <strong>Pause:</strong>
          <select id="sprint-pause-select">
            <option value="3000" ${sprintPauseMs === 3000 ? 'selected' : ''}>3 s</option>
            <option value="4000" ${sprintPauseMs === 4000 ? 'selected' : ''}>4 s</option>
            <option value="5000" ${sprintPauseMs === 5000 ? 'selected' : ''}>5 s</option>
          </select>
        </label>
      </div>

      <div class="sprint-status-box" id="sprint-status-box">
        <div id="sprint-phase-label" style="font-weight:700; margin-bottom:4px;">${esc(sprintPhaseLabel)}</div>
        <div class="muted" style="font-size:0.86rem;">
          ${sprintState.card ? `Aktuelle Karte (${sprintState.index + 1}/${sprintState.total || filtered.length}): <strong>${esc(sprintState.state === 'reveal' || sprintState.state === 'done' ? sprintState.card.german : (sprintState.card.en || sprintState.card.ar || sprintState.card.german))}</strong>` : 'Keine Karten im aktuellen Filter.'}
        </div>
      </div>

      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
        <button type="button" class="btn btn-sm btn-primary" id="btn-sprint-start">▶️ Sprint starten</button>
        <button type="button" class="btn btn-sm btn-outline" id="btn-sprint-pause">⏸️ Pause</button>
        <button type="button" class="btn btn-sm btn-outline" id="btn-sprint-resume">⏯️ Fortsetzen</button>
        <button type="button" class="btn btn-sm btn-accent" id="btn-sprint-next">⏭️ Nächste Karte</button>
        <button type="button" class="btn btn-sm btn-danger" id="btn-sprint-stop">⏹️ Stopp</button>
      </div>
    </section>
  `;

  container.querySelector('#srs-filter')?.addEventListener('change', (e) => {
    srsLevelFilter = e.target.value;
    srsIndex = 0;
    srsFlipped = false;
    renderView();
  });
  container.querySelector('#btn-srs-speak')?.addEventListener('click', () => {
    if (card) speakGerman(`${card.german}. ${card.exampleDe}`, appState.speechRate, selectedVoiceName);
  });
  container.querySelector('#btn-srs-flip')?.addEventListener('click', () => {
    srsFlipped = !srsFlipped;
    renderView();
  });
  container.querySelectorAll('.srs-rate').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = reviewSrsCard(card.id, Number(btn.dataset.q));
      showToast(`Gespeichert! Nächste Wiederholung in ${updated.interval} Tag(en).`);
      srsIndex = (srsIndex + 1) % filtered.length;
      srsFlipped = false;
      renderView();
    });
  });

  container.querySelector('#sprint-pause-select')?.addEventListener('change', (e) => {
    sprintPauseMs = Number(e.target.value) || 4000;
    if (commuteSprint) commuteSprint.setPauseMs(sprintPauseMs);
  });
  container.querySelector('#btn-sprint-start')?.addEventListener('click', () => {
    if (commuteSprint) commuteSprint.stop();
    if (!filtered.length) return;
    commuteSprint = new CommuteSprintSession({
      cards: filtered,
      pauseMs: sprintPauseMs,
      onUpdate: (snap) => {
        sprintSnapshot = snap;
        const lbl = document.querySelector('#sprint-phase-label');
        if (lbl) {
          lbl.textContent =
            snap.state === 'prompt'
              ? '🎙️ Hinweis wird vorgelesen …'
              : snap.state === 'pause'
              ? `🗣️ Sprich jetzt auf Deutsch! (${(snap.countdownRemainingMs / 1000).toFixed(1)}s)`
              : snap.state === 'reveal'
              ? '✅ Deutsche Lösung & Beispiel'
              : snap.state === 'paused'
              ? '⏸️ Pausiert'
              : snap.state === 'done'
              ? `🏁 Sprint abgeschlossen (${snap.completedCount} Karten)`
              : 'Bereit für freihändiges Training';
        }
      },
      onSpeakPrompt: (c) => speakGerman(c.en || c.german, appState.speechRate, selectedVoiceName),
      onSpeakAnswer: (c) => speakGerman(`${c.german}. ${c.exampleDe || ''}`, appState.speechRate, selectedVoiceName),
      onCancelSpeech: () => stopSpeaking()
    });
    commuteSprint.start(srsIndex);
    recordSkillProgress('Sprechen', 2, 10);
  });
  container.querySelector('#btn-sprint-pause')?.addEventListener('click', () => {
    commuteSprint?.pause();
  });
  container.querySelector('#btn-sprint-resume')?.addEventListener('click', () => {
    commuteSprint?.resume();
  });
  container.querySelector('#btn-sprint-next')?.addEventListener('click', () => {
    commuteSprint?.next();
  });
  container.querySelector('#btn-sprint-stop')?.addEventListener('click', () => {
    commuteSprint?.stop();
    sprintSnapshot = null;
    renderView();
  });
}

/* ==========================================================================
   6. CEFR PLACEMENT TEST, PERIODIC ASSESSMENT & REVISION QUEUE VIEW
   ========================================================================== */
function renderAssessment(container) {
  if (!examState.questions.length && !examState.aiLoading) {
    startFreshExam();
  }

  const seenCount = loadSeenExamIds().length;
  const totalBank = ASSESSMENT_QUESTION_BANK.length;
  const q = examState.questions[examState.currentIndex];
  const totalQ = examState.questions.length;
  const answeredCount = examState.questions.filter((item) => {
    const ans = examState.answers[item.id];
    if (item.type === 'reorder') return Array.isArray(ans) && ans.length > 0;
    if (item.type === 'cloze') return typeof ans === 'string' && ans.trim().length > 0;
    return typeof ans === 'number' && ans >= 0;
  }).length;

  const modeTabsHtml = `
    <div class="exam-toolbar" style="margin-bottom:12px;">
      <button type="button" class="btn btn-sm ${examState.mode === 'placement' ? 'btn-primary' : 'btn-outline'} exam-mode-btn" data-mode="placement">
        🎯 CEFR Einstufung (A1–C2)
      </button>
      <button type="button" class="btn btn-sm ${examState.mode === 'practice' ? 'btn-primary' : 'btn-outline'} exam-mode-btn" data-mode="practice">
        🧩 Vielseitiges Training
      </button>
      <button type="button" class="btn btn-sm ${examState.mode === 'ai_fresh' ? 'btn-accent' : 'btn-outline'} exam-mode-btn" data-mode="ai_fresh">
        ✨ KI-Frischtest (Unbegrenzt)
      </button>
      <button type="button" class="btn btn-sm ${examState.showTrilingual ? 'btn-primary' : 'btn-outline'}" id="btn-toggle-trilingual" style="margin-left:auto;">
        🌐 EN / AR Hilfe: ${examState.showTrilingual ? 'An' : 'Aus'}
      </button>
    </div>
  `;

  const configBarHtml = `
    <div class="exam-config-row" style="margin-bottom:14px;">
      ${
        examState.mode !== 'placement'
          ? `
        <label style="display:flex; align-items:center; gap:6px; font-size:0.86rem;">
          <span>Niveau:</span>
          <select id="exam-level-select" style="width:auto; padding:5px 8px;">
            <option value="ALL" ${examState.targetLevel === 'ALL' ? 'selected' : ''}>Alle (A1–C2)</option>
            ${['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
              .map((lv) => `<option value="${lv}" ${examState.targetLevel === lv ? 'selected' : ''}>${lv}</option>`)
              .join('')}
          </select>
        </label>
        <label style="display:flex; align-items:center; gap:6px; font-size:0.86rem;">
          <span>Fokus:</span>
          <select id="exam-skill-select" style="width:auto; padding:5px 8px;">
            <option value="ALL" ${examState.skillFocus === 'ALL' ? 'selected' : ''}>Alle 6 Aufgabentypen</option>
            <option value="Grammatik" ${examState.skillFocus === 'Grammatik' ? 'selected' : ''}>Grammatik</option>
            <option value="Wortschatz" ${examState.skillFocus === 'Wortschatz' ? 'selected' : ''}>Wortschatz</option>
            <option value="Satzbau" ${examState.skillFocus === 'Satzbau' ? 'selected' : ''}>Satzbau &amp; Lückentext</option>
            <option value="LesenHören" ${examState.skillFocus === 'LesenHören' ? 'selected' : ''}>Lesen &amp; Hören</option>
            <option value="Pragmatik" ${examState.skillFocus === 'Pragmatik' ? 'selected' : ''}>Pragmatik &amp; Stil</option>
          </select>
        </label>
        <label style="display:flex; align-items:center; gap:6px; font-size:0.86rem;">
          <span>Fragen:</span>
          <select id="exam-count-select" style="width:auto; padding:5px 8px;">
            ${[6, 8, 10, 12]
              .map((n) => `<option value="${n}" ${examState.count === n ? 'selected' : ''}>${n}</option>`)
              .join('')}
          </select>
        </label>`
          : `<span class="muted" style="font-size:0.85rem;">Adaptive Mischung über A1–C2 (2 ungesehene Aufgaben pro Niveau, gemischte Aufgabentypen).</span>`
      }
      <button type="button" class="btn btn-sm btn-outline" id="btn-new-exam-round">
        ${examState.mode === 'ai_fresh' ? '✨ Neuen KI-Test generieren' : '🔀 Neue Fragenrunde'}
      </button>
      <span class="badge" title="Bereits gesehene Fragen werden zuletzt wiederholt">
        Pool: ${Math.min(seenCount, totalBank)}/${totalBank} gesehen
      </span>
    </div>
  `;

  let bodyHtml = '';
  if (examState.aiLoading) {
    bodyHtml = `
      <div style="padding:36px 16px; text-align:center;">
        <div style="font-size:1.8rem; margin-bottom:8px;">✨</div>
        <strong>Erstelle brandneuen Goethe/telc/Duden-Test mit DE / EN / العربية-Lösungen…</strong>
        <p class="muted" style="margin-top:6px;">Frische Aufgaben werden live von der KI generiert (kein Recycling).</p>
      </div>
    `;
  } else if (examState.graded && examState.results) {
    const { score, total, pct, newLevel, bySkill, rows } = examState.results;
    const wrongRows = rows.filter((r) => !r.ok);
    bodyHtml = `
      <div class="correction-card" style="border-left-color:${pct >= 70 ? 'var(--success)' : 'var(--accent)'}; margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <div style="font-size:1.1rem; font-weight:700;">
              Ergebnis: ${score} / ${total} richtig (${pct}%)
              ${examState.mode === 'placement' ? ` → CEFR-Niveau: <span style="color:var(--primary);">${esc(newLevel)}</span>` : ''}
            </div>
            <div class="muted" style="margin-top:4px;">
              ${pct >= 85 ? 'Hervorragende Leistung! Bereit für die nächste Schwierigkeitsstufe.' : pct >= 60 ? 'Solide Basis — wiederhole die markierten Fehler für nachhaltigen Fortschritt.' : 'Gute Standortbestimmung — nutze die DE/EN/AR-Erklärungen und starte eine neue Runde.'}
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${wrongRows.length > 0 ? `<button type="button" class="btn btn-sm btn-accent" id="btn-retry-wrong">🔁 Nur ${wrongRows.length} Fehler wiederholen</button>` : ''}
            <button type="button" class="btn btn-sm btn-primary" id="btn-next-fresh-round">🔀 Nächste frische Runde</button>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:12px;">
          ${Object.entries(bySkill)
            .map(
              ([sk, st]) => `
            <span class="badge ${st.ok === st.total ? 'badge-success' : ''}">
              ${esc(sk)}: ${st.ok}/${st.total}
            </span>`
            )
            .join('')}
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px; max-height:520px; overflow-y:auto; padding-right:4px;">
        ${rows
          .map(({ q: item, ok, correctDisplay, userDisplay }, idx) => {
            const meta = QUESTION_TYPE_META[item.type] || { icon: '📝', labelDe: item.type };
            return `
            <div style="padding:12px; border:1px solid ${ok ? 'var(--success)' : 'var(--danger, #e11d48)'}; border-radius:10px; background:var(--surface);">
              <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                <strong>${ok ? '✅' : '❌'} ${idx + 1}. ${esc(item.promptDe)}</strong>
                <span class="badge">${meta.icon} ${esc(meta.labelDe)} · ${esc(item.level)} · ${esc(item.skill)}</span>
              </div>
              <div style="font-size:0.88rem; margin-bottom:4px;">
                <strong>Deine Antwort:</strong> <span class="${ok ? 'corr-fix' : ''}">${esc(userDisplay)}</span>
                ${!ok ? ` · <strong>Richtig:</strong> <span class="corr-fix">${esc(correctDisplay)}</span>` : ''}
              </div>
              <div class="muted" style="font-size:0.86rem;">${esc(item.explanationDe)}</div>
              ${
                item.explanationEn || item.explanationAr
                  ? `
                <div class="exam-trilingual-box" style="margin-top:6px;">
                  ${item.explanationEn ? `<div><strong>EN:</strong> ${esc(item.explanationEn)}</div>` : ''}
                  ${item.explanationAr ? `<div class="exam-trilingual-ar" dir="rtl" lang="ar"><strong>العربية:</strong> ${esc(item.explanationAr)}</div>` : ''}
                </div>`
                  : ''
              }
              <div class="muted" style="font-size:0.76rem; margin-top:4px;">📚 Quelle: ${esc(item.source || 'Goethe-Institut / Duden')}</div>
            </div>`;
          })
          .join('')}
      </div>
    `;
  } else if (q) {
    const meta = QUESTION_TYPE_META[q.type] || { icon: '📝', labelDe: q.type };
    const userAns = examState.answers[q.id];
    const progressPct = totalQ > 0 ? Math.round(((examState.currentIndex + 1) / totalQ) * 100) : 0;

    let interactiveHtml = '';
    if (q.type === 'cloze') {
      const val = typeof userAns === 'string' ? userAns : '';
      interactiveHtml = `
        <div style="margin-top:10px;">
          ${q.hintDe ? `<div class="muted" style="font-size:0.84rem; margin-bottom:6px;">💡 Hinweis: ${esc(q.hintDe)}</div>` : ''}
          <input type="text" id="exam-cloze-input" value="${esc(val)}" placeholder="Deutsche Antwort eingeben…" autocomplete="off" style="width:100%; font-size:1rem; padding:10px 12px;" />
          <div class="umlaut-bar">
            ${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü']
              .map((ch) => `<button type="button" class="btn btn-sm btn-outline exam-umlaut-btn" data-char="${ch}">${ch}</button>`)
              .join('')}
          </div>
        </div>
      `;
    } else if (q.type === 'reorder') {
      const chosen = Array.isArray(userAns) ? userAns : [];
      const sourceTokens = Array.isArray(q.scrambledTokens) ? q.scrambledTokens : q.tokens || [];
      const chosenCountMap = {};
      chosen.forEach((tok) => {
        chosenCountMap[tok] = (chosenCountMap[tok] || 0) + 1;
      });
      const usedTracker = {};
      const remaining = [];
      sourceTokens.forEach((tok, idx) => {
        usedTracker[tok] = (usedTracker[tok] || 0) + 1;
        if (usedTracker[tok] > (chosenCountMap[tok] || 0)) {
          remaining.push({ tok, idx });
        }
      });

      interactiveHtml = `
        <div style="margin-top:10px;">
          <div class="muted" style="font-size:0.82rem; margin-bottom:4px;">Dein Satz (antippen zum Entfernen):</div>
          <div class="reorder-tray" id="exam-reorder-selected">
            ${
              chosen.length === 0
                ? `<span class="muted" style="font-size:0.85rem;">Tippe unten die Wörter in der richtigen Reihenfolge an…</span>`
                : chosen
                    .map(
                      (tok, idx) =>
                        `<button type="button" class="word-chip selected exam-chip-remove" data-idx="${idx}">${esc(tok)}</button>`
                    )
                    .join('')
            }
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:10px;">
            ${remaining
              .map(
                ({ tok }) =>
                  `<button type="button" class="word-chip exam-chip-add" data-tok="${esc(tok)}">${esc(tok)}</button>`
              )
              .join('')}
          </div>
          ${chosen.length > 0 ? `<button type="button" class="btn btn-sm btn-outline" id="exam-reorder-clear" style="margin-top:8px;">↺ Satz zurücksetzen</button>` : ''}
        </div>
      `;
    } else {
      interactiveHtml = `
        <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px;">
          ${(q.options || [])
            .map(
              (opt, oIdx) => `
            <button type="button" class="quiz-option exam-opt-btn"
                    style="${userAns === oIdx ? 'border-color:var(--primary); background:var(--primary-soft); font-weight:600;' : ''}"
                    data-idx="${oIdx}">
              ${esc(opt)}
            </button>`
            )
            .join('')}
        </div>
      `;
    }

    bodyHtml = `
      <div class="exam-progress-track" style="margin-bottom:10px;">
        <div class="exam-progress-fill" style="width:${progressPct}%;"></div>
      </div>

      <div class="exam-step-dots" style="margin-bottom:14px;">
        ${examState.questions
          .map((item, idx) => {
            const ans = examState.answers[item.id];
            const done =
              item.type === 'reorder'
                ? Array.isArray(ans) && ans.length > 0
                : item.type === 'cloze'
                  ? typeof ans === 'string' && ans.trim().length > 0
                  : typeof ans === 'number' && ans >= 0;
            return `<button type="button" class="exam-step-dot ${idx === examState.currentIndex ? 'current' : ''} ${done ? 'answered' : ''}" data-step="${idx}">${idx + 1}</button>`;
          })
          .join('')}
      </div>

      <div style="padding:16px; border:1px solid var(--border); border-radius:12px; background:var(--surface);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="badge badge-accent">${meta.icon} ${esc(meta.labelDe)}</span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <span class="badge">${esc(q.level)}</span>
            <span class="badge">${esc(q.skill)}</span>
            <span class="muted" style="font-size:0.78rem; align-self:center;">📚 ${esc(q.source || 'Goethe-Institut / Duden')}</span>
          </div>
        </div>

        ${q.passageDe ? `<div class="exam-passage">${esc(q.passageDe).replace(/\n/g, '<br>')}</div>` : ''}
        ${q.faultySentenceDe ? `<div class="exam-faulty">⚠️ Fehlerhafter Satz: „${esc(q.faultySentenceDe)}“</div>` : ''}
        ${
          q.audioTextDe
            ? `
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
            <button type="button" class="btn btn-sm btn-accent" id="exam-play-normal">▶ Anhören (Normal)</button>
            <button type="button" class="btn btn-sm btn-outline" id="exam-play-slow">🐢 Langsam (0.75×)</button>
            <button type="button" class="btn btn-sm btn-outline" id="exam-toggle-transcript">
              ${examState.showTranscript[q.id] ? '🙈 Transkript ausblenden' : '📄 Transkript anzeigen'}
            </button>
          </div>
          ${examState.showTranscript[q.id] ? `<div class="exam-passage" style="font-size:0.88rem;">${esc(q.audioTextDe)}</div>` : ''}`
            : ''
        }

        <div style="font-weight:700; font-size:1.02rem; line-height:1.45;">
          ${examState.currentIndex + 1}. ${esc(q.promptDe)}
        </div>

        ${
          examState.showTrilingual && (q.promptEn || q.promptAr)
            ? `
          <div class="exam-trilingual-box">
            ${q.promptEn ? `<div><strong>EN:</strong> ${esc(q.promptEn)}</div>` : ''}
            ${q.promptAr ? `<div class="exam-trilingual-ar" dir="rtl" lang="ar"><strong>العربية:</strong> ${esc(q.promptAr)}</div>` : ''}
          </div>`
            : ''
        }

        ${interactiveHtml}
      </div>

      <div style="margin-top:14px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        <button type="button" class="btn btn-outline" id="btn-exam-prev" ${examState.currentIndex === 0 ? 'disabled' : ''}>← Zurück</button>
        <span class="muted" style="font-size:0.86rem;">${answeredCount} / ${totalQ} beantwortet</span>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${
            examState.currentIndex < totalQ - 1
              ? `<button type="button" class="btn btn-primary" id="btn-exam-next">Weiter →</button>`
              : ''
          }
          <button type="button" class="btn ${examState.currentIndex === totalQ - 1 ? 'btn-primary' : 'btn-accent'}" id="btn-exam-grade">
            ✅ Prüfung auswerten (${answeredCount}/${totalQ})
          </button>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    ${renderAnalyticsV2Html()}
    <div class="grid-2" style="margin-bottom:16px; grid-template-columns: minmax(0, 1.55fr) minmax(280px, 0.85fr);">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🎓 Vielseitiges Prüfungsstudio (Goethe · telc · ÖSD · Duden)</h2>
          <span class="badge">${totalBank} kuratierte Aufgaben + ∞ KI</span>
        </div>
        ${modeTabsHtml}
        ${configBarHtml}
        ${examState.aiError ? `<div class="correction-card" style="margin-bottom:12px;">⚠️ ${esc(examState.aiError)}</div>` : ''}
        ${bodyHtml}
      </section>

      <div style="display:flex; flex-direction:column; gap:16px;">
        ${(() => { const activeBody = OFFICIAL_EXAM_BODIES[selectedExamBody] || OFFICIAL_EXAM_BODIES.goethe; const sampleEntries = Object.entries(activeBody.officialSampleUrls || {}).slice(0, 4); return `<section class="card"><div class="card-header"><h2 class="card-title">🏛️ Offizielle Prüfungsformate</h2><span class="badge">${esc(activeBody.name)}</span></div><div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">${Object.values(OFFICIAL_EXAM_BODIES).map((b) => `<button type="button" class="btn btn-sm ${b.id === activeBody.id ? 'btn-primary' : 'btn-outline'} exam-body-tab" data-body="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div><div style="font-size:0.88rem; display:flex; flex-direction:column; gap:6px;"><div><strong>${esc(activeBody.fullName)}</strong></div>${activeBody.regionalFocus ? `<div class="muted">${esc(activeBody.regionalFocus)}</div>` : ''}<div><strong>Module:</strong> ${esc(activeBody.modules.join(' · '))}</div><div><strong>Bestehensregel:</strong> ${esc(activeBody.passingRule)}</div><div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">${sampleEntries.map(([label, url]) => `<a class="btn btn-sm btn-outline" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} Modellsatz ↗</a>`).join('')}</div><div class="muted" style="font-size:0.78rem; margin-top:4px;">${esc(activeBody.practiceDisclaimerDe)}</div></div></section>`; })()}

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">🔁 Wiederholung (Frühere Fehler)</h2>
            <button type="button" class="btn btn-sm btn-outline" id="btn-reset-progress">Fortschritt zurücksetzen</button>
          </div>
          ${
            appState.revisionQueue.length === 0
              ? `<p class="muted">Aktuell stehen keine offenen Wiederholungsaufgaben an.</p>`
              : appState.revisionQueue
                  .map(
                    (item) => `
                <div class="correction-card">
                  <div><strong>${esc(item.promptDe)}</strong></div>
                  <div><strong>Richtige Lösung:</strong> <span class="corr-fix">${esc(item.correctAnswer)}</span></div>
                  <div class="muted">${esc(item.explanationDe)}</div>
                  ${
                    item.explanationAr
                      ? `<div class="exam-trilingual-ar" dir="rtl" lang="ar" style="font-size:0.82rem; margin-top:4px;">${esc(item.explanationAr)}</div>`
                      : ''
                  }
                  <button type="button" class="btn btn-sm btn-outline rev-done" data-id="${esc(item.id)}" style="margin-top:6px;">✅ Verstanden &amp; abhaken</button>
                </div>`
                  )
                  .join('')
          }
        </section>
      </div>
    </div>
  `;

  container.querySelectorAll('.exam-body-tab').forEach((btn) => { btn.addEventListener('click', () => { selectedExamBody = btn.dataset.body || 'goethe'; renderView(); }); }); // Mode switching
  container.querySelectorAll('.exam-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode;
      examState.mode = nextMode;
      examState.aiError = '';
      if (nextMode === 'ai_fresh') {
        generateAiFreshExam();
      } else {
        startFreshExam();
        renderView();
      }
    });
  });

  container.querySelector('#btn-toggle-trilingual')?.addEventListener('click', () => {
    examState.showTrilingual = !examState.showTrilingual;
    renderView();
  });

  container.querySelector('#exam-level-select')?.addEventListener('change', (e) => {
    examState.targetLevel = e.target.value;
    if (examState.mode !== 'ai_fresh') {
      startFreshExam();
      renderView();
    }
  });

  container.querySelector('#exam-skill-select')?.addEventListener('change', (e) => {
    examState.skillFocus = e.target.value;
    if (examState.mode !== 'ai_fresh') {
      startFreshExam();
      renderView();
    }
  });

  container.querySelector('#exam-count-select')?.addEventListener('change', (e) => {
    examState.count = Number(e.target.value) || 8;
    if (examState.mode !== 'ai_fresh') {
      startFreshExam();
      renderView();
    }
  });

  container.querySelector('#btn-new-exam-round')?.addEventListener('click', () => {
    if (examState.mode === 'ai_fresh') {
      generateAiFreshExam();
    } else {
      startFreshExam();
      showToast('Neue, nicht wiederholte Fragenrunde geladen!');
      renderView();
    }
  });

  // Step dots
  container.querySelectorAll('.exam-step-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      examState.currentIndex = Number(btn.dataset.step) || 0;
      renderView();
    });
  });

  // Multiple-choice / reading / listening / error_fix options
  container.querySelectorAll('.exam-opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!q) return;
      examState.answers[q.id] = Number(btn.dataset.idx);
      renderView();
    });
  });

  // Cloze input & umlaut buttons
  const clozeInput = container.querySelector('#exam-cloze-input');
  if (clozeInput && q) {
    const syncClozeCount = () => {
      const doneCount = examState.questions.filter((item) => {
        const ans = examState.answers[item.id];
        if (item.type === 'reorder') return Array.isArray(ans) && ans.length > 0;
        if (item.type === 'cloze') return typeof ans === 'string' && ans.trim().length > 0;
        return typeof ans === 'number' && ans >= 0;
      }).length;
      const gradeBtn = container.querySelector('#btn-exam-grade');
      if (gradeBtn) gradeBtn.textContent = `✅ Prüfung auswerten (${doneCount}/${examState.questions.length})`;
      const stepDot = container.querySelector(`.exam-step-dot[data-step="${examState.currentIndex}"]`);
      if (stepDot) stepDot.classList.toggle('answered', Boolean(String(examState.answers[q.id] || '').trim()));
    };
    clozeInput.addEventListener('input', (e) => {
      examState.answers[q.id] = e.target.value;
      syncClozeCount();
    });
    container.querySelectorAll('.exam-umlaut-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = btn.dataset.char || '';
        const start = clozeInput.selectionStart ?? clozeInput.value.length;
        const end = clozeInput.selectionEnd ?? clozeInput.value.length;
        clozeInput.value = clozeInput.value.slice(0, start) + ch + clozeInput.value.slice(end);
        examState.answers[q.id] = clozeInput.value;
        syncClozeCount();
        clozeInput.focus();
        clozeInput.setSelectionRange(start + ch.length, start + ch.length);
      });
    });
  }

  // Reorder chips
  container.querySelectorAll('.exam-chip-add').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!q) return;
      const cur = Array.isArray(examState.answers[q.id]) ? [...examState.answers[q.id]] : [];
      cur.push(btn.dataset.tok);
      examState.answers[q.id] = cur;
      renderView();
    });
  });
  container.querySelectorAll('.exam-chip-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!q) return;
      const idx = Number(btn.dataset.idx);
      const cur = Array.isArray(examState.answers[q.id]) ? [...examState.answers[q.id]] : [];
      cur.splice(idx, 1);
      examState.answers[q.id] = cur;
      renderView();
    });
  });
  container.querySelector('#exam-reorder-clear')?.addEventListener('click', () => {
    if (!q) return;
    examState.answers[q.id] = [];
    renderView();
  });

  // Listening audio controls
  container.querySelector('#exam-play-normal')?.addEventListener('click', () => {
    if (q?.audioTextDe) speakGerman(q.audioTextDe, appState.speechRate || 1.0, selectedVoiceName);
  });
  container.querySelector('#exam-play-slow')?.addEventListener('click', () => {
    if (q?.audioTextDe) speakGerman(q.audioTextDe, 0.75, selectedVoiceName);
  });
  container.querySelector('#exam-toggle-transcript')?.addEventListener('click', () => {
    if (!q) return;
    examState.showTranscript[q.id] = !examState.showTranscript[q.id];
    renderView();
  });

  // Navigation
  container.querySelector('#btn-exam-prev')?.addEventListener('click', () => {
    if (examState.currentIndex > 0) {
      examState.currentIndex -= 1;
      renderView();
    }
  });
  container.querySelector('#btn-exam-next')?.addEventListener('click', () => {
    if (examState.currentIndex < examState.questions.length - 1) {
      examState.currentIndex += 1;
      renderView();
    }
  });

  // Grading
  container.querySelector('#btn-exam-grade')?.addEventListener('click', () => {
    let score = 0;
    const bySkill = {};
    const rows = examState.questions.map((item) => {
      const graded = gradeQuestionAnswer(item, examState.answers[item.id]);
      if (!bySkill[item.skill]) bySkill[item.skill] = { ok: 0, total: 0 };
      bySkill[item.skill].total += 1;
      if (graded.ok) {
        score += 1;
        bySkill[item.skill].ok += 1;
      } else {
        addToRevisionQueue({
          id: item.id,
          promptDe: item.promptDe,
          correctAnswer: graded.correctDisplay,
          explanationDe: item.explanationDe,
          explanationAr: item.explanationAr || '',
          skill: item.skill
        });
      }
      return { q: item, ...graded };
    });

    const total = examState.questions.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const newLevel = calculateCefrFromScore(score, total);

    markSeenExamIds(examState.questions.map((item) => item.id));

    if (examState.mode === 'placement') {
      appState.level = newLevel;
      appState.placementDone = true;
      saveState();
      const levelSelect = document.getElementById('select-level');
      if (levelSelect) levelSelect.value = newLevel;
      showToast(`Einstufung abgeschlossen: Niveau ${newLevel} (${pct}%)!`);
    } else {
      showToast(`Prüfung ausgewertet: ${score}/${total} richtig (${pct}%)!`);
    }
    recordSkillProgress('Prüfung', pct >= 70 ? 6 : 3, 25);

    examState.graded = true;
    examState.results = { score, total, pct, newLevel, bySkill, rows };
    renderView();
  });

  container.querySelector('#btn-retry-wrong')?.addEventListener('click', () => {
    const wrongQs = (examState.results?.rows || [])
      .filter((r) => !r.ok)
      .map((r) => prepareQuestionInstance(r.q));
    if (wrongQs.length === 0) return;
    examState.questions = wrongQs;
    examState.answers = {};
    examState.currentIndex = 0;
    examState.graded = false;
    examState.results = null;
    examState.showTranscript = {};
    renderView();
  });

  container.querySelector('#btn-next-fresh-round')?.addEventListener('click', () => {
    if (examState.mode === 'ai_fresh') {
      generateAiFreshExam();
    } else {
      startFreshExam();
      renderView();
    }
  });

  container.querySelectorAll('.rev-done').forEach((btn) => {
    btn.addEventListener('click', () => {
      removeFromRevisionQueue(btn.dataset.id);
      renderView();
    });
  });

  bindAnalyticsV2Handlers(container);

  container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
    resetState();
    Object.assign(appState, loadState());
    try {
      localStorage.removeItem('deutschmeister_seen_exam_ids_v1');
    } catch {
      /* ignore */
    }
    startFreshExam();
    showToast('Lernfortschritt zurückgesetzt.');
    renderView();
  });
}

/* ==========================================================================
   INITIALIZATION
   ========================================================================== */
function renderSettings(container) {
  const fontScale = appState.fontScale || 'normal';
  const reducedMotion = Boolean(appState.reducedMotion);
  const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  container.innerHTML = `
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Lernprofil &amp; Spracheinstellungen</h2>
          <span class="badge">CEFR ${esc(appState.level)}</span>
        </div>
        <div class="settings-row">
          <div><strong>Tagesziel (Minuten)</strong><div class="muted">Aktuell: <span id="set-goal-val">${appState.dailyGoalMinutes}</span> Min. pro Tag</div></div>
          <input type="range" id="set-daily-goal" min="10" max="60" step="5" value="${appState.dailyGoalMinutes}" aria-label="Tagesziel in Minuten" />
        </div>
        <div class="settings-row">
          <div><strong>Standard-Korrekturmodus</strong><div class="muted">Wann Grammatik- &amp; Stil-Feedback angezeigt wird</div></div>
          <select id="set-corr-mode" aria-label="Standard-Korrekturmodus">
            <option value="immediate" ${appState.correctionMode === 'immediate' ? 'selected' : ''}>Sofort im Gespräch</option>
            <option value="end" ${appState.correctionMode === 'end' ? 'selected' : ''}>Am Ende zusammenfassen</option>
          </select>
        </div>
        <div class="settings-row">
          <div><strong>Sprechtempo (Audio)</strong><div class="muted"><span id="set-rate-val">${appState.speechRate}×</span> Wiedergabegeschwindigkeit</div></div>
          <input type="range" id="set-speech-rate" min="0.7" max="1.25" step="0.05" value="${appState.speechRate}" aria-label="Sprechtempo" />
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Barrierefreiheit (WCAG 2.2 AA) &amp; App</h2>
          <span class="badge badge-accent">PWA bereit</span>
        </div>
        <div class="settings-row">
          <div><strong>Textgröße</strong><div class="muted">Skaliert die gesamte Oberfläche lesefreundlich</div></div>
          <select id="set-font-scale" aria-label="Textgröße wählen">
            <option value="normal" ${fontScale === 'normal' ? 'selected' : ''}>Normal (100%)</option>
            <option value="large" ${fontScale === 'large' ? 'selected' : ''}>Groß (112,5%)</option>
            <option value="xlarge" ${fontScale === 'xlarge' ? 'selected' : ''}>Sehr groß (125%)</option>
          </select>
        </div>
        <div class="settings-row">
          <div><strong>Bewegungen reduzieren</strong><div class="muted">Deaktiviert Puls- &amp; Übergangsanimationen</div></div>
          <button type="button" id="set-toggle-motion" class="btn btn-sm btn-outline">${reducedMotion ? '✅ Aktiviert' : 'Aus'}</button>
        </div>
        <div class="settings-row">
          <div><strong>Erscheinungsbild</strong><div class="muted">Helles oder dunkles Farbschema</div></div>
          <button type="button" id="set-toggle-theme" class="btn btn-sm btn-outline">${appState.theme === 'dark' ? '☀️ Hellmodus' : '🌙 Dunkelmodus'}</button>
        </div>
        <div class="settings-row">
          <div><strong>Offline-Cache &amp; Installation</strong><div class="muted">${swSupported ? 'Offline-App-Shell aktiv (Android, iOS, Windows, macOS)' : 'Service Worker wird vom Browser nicht unterstützt'}</div></div>
          <button type="button" id="set-install-pwa" class="btn btn-sm btn-accent" ${deferredInstallPrompt ? '' : 'disabled'}>${deferredInstallPrompt ? '📲 Installieren' : 'Über Browser-Menü installierbar'}</button>
        </div>
        <div class="settings-row">
          <div><strong>Lernstand sichern</strong><div class="muted">Exportiere deinen Fortschritt als JSON-Datei</div></div>
          <button type="button" id="set-export-json" class="btn btn-sm btn-outline">💾 Exportieren</button>
        </div>
      </section>
    </div>
    ${renderMemorySettingsHtml()}
  `;

  container.querySelector('#set-daily-goal')?.addEventListener('input', (e) => {
    appState.dailyGoalMinutes = Number(e.target.value);
    saveState();
    syncPreferencesToServer();
    const v = container.querySelector('#set-goal-val');
    if (v) v.textContent = String(appState.dailyGoalMinutes);
  });
  container.querySelector('#set-corr-mode')?.addEventListener('change', (e) => {
    appState.correctionMode = e.target.value;
    saveState();
    syncPreferencesToServer(true);
    showToast('✅ Korrekturmodus gespeichert.');
  });
  container.querySelector('#set-speech-rate')?.addEventListener('input', (e) => {
    appState.speechRate = Number(e.target.value);
    saveState();
    syncPreferencesToServer();
    const v = container.querySelector('#set-rate-val');
    if (v) v.textContent = `${appState.speechRate}×`;
  });
  container.querySelector('#set-font-scale')?.addEventListener('change', (e) => {
    appState.fontScale = e.target.value;
    saveState();
    applyAccessibilityPrefs();
    syncPreferencesToServer(true);
    showToast('✅ Textgröße gespeichert.');
  });
  container.querySelector('#set-toggle-motion')?.addEventListener('click', () => {
    appState.reducedMotion = !appState.reducedMotion;
    saveState();
    applyAccessibilityPrefs();
    syncPreferencesToServer(true);
    renderView();
  });
  container.querySelector('#set-toggle-theme')?.addEventListener('click', () => {
    appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme(appState.theme);
    syncPreferencesToServer(true);
    renderView();
  });
  container.querySelector('#set-install-pwa')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('btn-install-pwa')?.classList.add('hidden');
    renderView();
  });
  container.querySelector('#set-export-json')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deutschmeister-progress-${appState.level}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Lernstand exportiert.');
  });
  bindMemorySettingsHandlers(container, renderView);
}

function bootstrap() {
  applyTheme(appState.theme);
  applyAccessibilityPrefs();
  initEmbedMode();
  initWordLookup({
    showToast,
    speakText: (txt) => speakGerman(txt, appState.speechRate)
  });

  const levelEl = document.getElementById('select-level');
  if (levelEl) {
    levelEl.value = appState.level;
    levelEl.addEventListener('change', (e) => {
      appState.level = e.target.value;
      saveState();
      syncPreferencesToServer(true);
      if (currentView === 'tutor') initScenarioChat(selectedScenarioId);
      renderView();
      showToast(`CEFR-Niveau auf ${appState.level} umgestellt.`);
    });
  }

  const langEl = document.getElementById('select-help-lang');
  if (langEl) {
    langEl.value = appState.helpLang;
    langEl.addEventListener('change', (e) => {
      appState.helpLang = e.target.value;
      saveState();
      syncPreferencesToServer(true);
      renderView();
    });
  }

  document.getElementById('btn-theme')?.addEventListener('click', () => {
    appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme(appState.theme);
    syncPreferencesToServer(true);
    if (currentView === 'settings') renderView();
  });

  // Topbar Settings control beside Night/Day toggle: opens Settings cleanly or toggles back
  const topSettingsBtn = document.getElementById('btn-topbar-settings');
  if (topSettingsBtn) {
    topSettingsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (currentView === 'settings') {
        const backTarget = isTabAllowed(lastNonSettingsView) ? lastNonSettingsView : getAllowedTabs()[0] || 'dashboard';
        setActiveNav(backTarget);
      } else {
        setActiveNav('settings');
      }
      document.getElementById('view-container')?.scrollTo?.({ top: 0, behavior: 'smooth' });
    });
  }

  document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
    const sb = document.getElementById('sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    const isOpen = sb?.classList.toggle('open');
    bd?.classList.toggle('hidden', !isOpen);
    document.getElementById('btn-mobile-menu')?.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });

  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMobileDrawer();
  });

  document.querySelectorAll('.nav-item, .mnav-item').forEach((btn) => {
    btn.addEventListener('click', () => setActiveNav(btn.dataset.view));
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    document.getElementById('btn-install-pwa')?.classList.remove('hidden');
  });

  document.getElementById('btn-install-pwa')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('btn-install-pwa')?.classList.add('hidden');
  });

  if (!isEmbeddedIframe() && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
      if (currentView === 'tutor' && !liveSession?.active) renderView();
    };
  }

  // Real-time online/offline connectivity feedback
  const syncConnectivityBanner = () => {
    const banner = document.getElementById('global-banner');
    if (!banner) return;
    if (!navigator.onLine) {
      banner.classList.remove('hidden');
      banner.textContent = '⚠️ Offline-Modus aktiv: Kuratierte Lernmodule, SRS-Karten und der 42-Aufgaben-Prüfungspool bleiben nutzbar. Live-KI benötigt Internet.';
    } else if (banner.textContent.includes('Offline-Modus')) {
      banner.classList.add('hidden');
      banner.textContent = '';
    }
  };
  window.addEventListener('offline', syncConnectivityBanner);
  window.addEventListener('online', () => {
    syncConnectivityBanner();
    showToast('Internetverbindung wiederhergestellt.');
  });
  syncConnectivityBanner();

  // Render immediately without blocking on backend cold-start (supports ?view=tutor deep-link)
  const requestedView = new URLSearchParams(window.location.search).get('view');
  const validViews = new Set(['dashboard', 'tutor', 'translator', 'modules', 'srs', 'assessment', 'settings', 'admin']);
  setActiveNav(validViews.has(requestedView) ? requestedView : 'dashboard', { silent: true });
  detectBackendStatus().catch(() => {});
  initV2Client({
    showToast,
    onAuthChange: (sess) => {
      if (sess.authenticated && sess.user) {
        appState = setCurrentUserId(sess.user.id);
        const prefs = sess.user.preferences || {};
        if (sess.user.cefrLevel) appState.level = sess.user.cefrLevel;
        if (sess.user.helpLang) appState.helpLang = sess.user.helpLang;
        if (sess.user.learningGoal) appState.learningGoal = sess.user.learningGoal;
        if (prefs.theme) appState.theme = prefs.theme;
        if (prefs.fontScale) appState.fontScale = prefs.fontScale;
        if (typeof prefs.reducedMotion === 'boolean') appState.reducedMotion = prefs.reducedMotion;
        if (typeof prefs.speechRate === 'number') appState.speechRate = prefs.speechRate;
        if (typeof prefs.dailyGoalMinutes === 'number') appState.dailyGoalMinutes = prefs.dailyGoalMinutes;
        if (prefs.correctionMode) appState.correctionMode = prefs.correctionMode;
        saveState();

        applyTheme(appState.theme);
        applyAccessibilityPrefs();
        const lvlEl = document.getElementById('select-level');
        if (lvlEl) lvlEl.value = appState.level;
        const hEl = document.getElementById('select-help-lang');
        if (hEl) hEl.value = appState.helpLang;
        initScenarioChat(selectedScenarioId);
      } else {
        appState = setCurrentUserId('guest');
        if (currentView === 'admin') currentView = 'dashboard';
      }
      syncAccountUiChrome();
      if (!isTabAllowed(currentView)) {
        setActiveNav(getAllowedTabs()[0] || '__restricted__', { silent: true });
      } else {
        renderView();
      }
    }
  }).catch(() => {});
}

bootstrap();
