/**
 * DeutschMeister AI v3.1.0 — Interactive Contextual Word Lookup
 * Select, highlight, or tap any German word in learning content to view a rich
 * context-aware German–Arabic–English dictionary popup with grammar, examples,
 * audio pronunciation, and one-click Save to Personal Vocabulary (SM-2 SRS).
 */

import { SRS_DECK } from '../data/vocab-and-dictionary.js';
import { addCustomVocabCard, getAllVocabCards, loadState } from './state.js';

const CACHE_KEY = 'deutschmeister_word_lookup_cache_v1';
const MAX_CACHE_ITEMS = 250;

let popupEl = null;
let lastLookupKey = '';
let lastLookupData = null;
let initialized = false;
let toastFn = () => {};
let speakFn = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCacheEntry(key, data) {
  try {
    const cache = loadCache();
    cache[key] = { data, ts: Date.now() };
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ITEMS) {
      keys
        .sort((a, b) => (cache[a]?.ts || 0) - (cache[b]?.ts || 0))
        .slice(0, keys.length - MAX_CACHE_ITEMS)
        .forEach((k) => delete cache[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function cleanSelectedWord(raw) {
  const s = String(raw || '')
    .trim()
    .replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g, '');
  if (!s || s.length < 2 || s.length > 42) return '';
  if (/\s{2,}/.test(s)) return '';
  // Allow single words or short two-word expressions (e.g., "der Termin", "auf jeden")
  const words = s.split(/\s+/);
  if (words.length > 2) return '';
  return s;
}

function extractSurroundingSentence(node, selectedWord) {
  let el = node?.nodeType === 3 ? node.parentElement : node;
  while (el && el !== document.body && !['P', 'DIV', 'LI', 'TD', 'BLOCKQUOTE', 'ARTICLE', 'SECTION'].includes(el.tagName)) {
    el = el.parentElement;
  }
  const fullText = String(el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  if (!fullText) return selectedWord;
  const sentences = fullText.split(/(?<=[.!?])\s+/);
  const lower = selectedWord.toLowerCase();
  const match = sentences.find((s) => s.toLowerCase().includes(lower));
  return (match || fullText).slice(0, 320);
}

function findLocalEntry(word, sentence) {
  const lower = word.toLowerCase();
  const allCards = getAllVocabCards();
  const card = allCards.find((c) => {
    const g = String(c.german || '').toLowerCase();
    const stripped = g.replace(/^(der|die|das)\s+/i, '');
    return g === lower || stripped === lower || g.split(/\s+/).includes(lower);
  });
  if (!card) return null;
  return {
    word: card.german,
    lemma: card.german,
    pos: card.pos || (card.article ? 'Nomen' : 'Ausdruck'),
    article: card.article || '',
    plural: card.plural || '',
    caseInfo: card.caseInfo || '',
    meaningAr: card.ar || '',
    meaningEn: card.en || '',
    contextNoteDe: card.grammarSummary || 'Aus dem kuratierten DeutschMeister-Wortschatz.',
    contextNoteEn: '',
    contextNoteAr: '',
    grammarSummary: card.grammarSummary || (card.article ? `Artikel: ${card.article}${card.plural ? ` · Plural: ${card.plural}` : ''}` : ''),
    conjugation: card.conjugation || '',
    prepositions: card.prepositions || [],
    comparative: card.comparative || '',
    superlative: card.superlative || '',
    collocations: card.collocations || [],
    idiomExpression: Array.isArray(card.idioms) && card.idioms[0] ? card.idioms[0] : '',
    idiomMeaningEn: '',
    idiomMeaningAr: '',
    examples: card.exampleDe
      ? [{ de: card.exampleDe, en: card.exampleEn || '', ar: card.exampleAr || '' }]
      : [],
    additionalMeanings: [],
    cefr: card.level || 'B1',
    sourceContext: sentence || '',
    source: 'Lokal'
  };
}

export function lookupGermanWordLocal(word, sentence = '') {
  const clean = cleanSelectedWord(word);
  if (!clean) return null;
  const local = findLocalEntry(clean, sentence);
  if (local) return local;
  const cache = loadCache();
  const cached = cache[clean.toLowerCase()];
  return cached?.data || null;
}

export async function fetchGermanWordDetails(word, sentence = '', level = 'B1') {
  const clean = cleanSelectedWord(word);
  if (!clean) return null;
  const local = lookupGermanWordLocal(clean, sentence);
  if (local) return local;
  if (typeof fetch !== 'function') return null;
  try {
    const resp = await fetch('/api/word-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: clean, sentence: String(sentence || '').slice(0, 300), level })
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (data && (data.meaningEn || data.meaningAr || data.word)) {
      saveCacheEntry(clean.toLowerCase(), data);
      return data;
    }
  } catch {
    // Offline or unauthenticated
  }
  return null;
}

function isInteractiveOrExcludedTarget(target) {
  if (!target || !(target instanceof Element)) return true;
  if (target.closest('#word-lookup-popup')) return true;
  if (target.closest('#auth-gate, #report-modal, .sidebar, .topbar, .mobile-bottom-nav')) return true;
  if (target.closest('input, textarea, select, button, a, label, [contenteditable="true"]')) return true;
  if (!target.closest('#view-container')) return true;
  return false;
}

function ensurePopupElement() {
  if (popupEl && document.body.contains(popupEl)) return popupEl;
  popupEl = document.createElement('aside');
  popupEl.id = 'word-lookup-popup';
  popupEl.className = 'word-lookup-popup hidden';
  popupEl.setAttribute('role', 'dialog');
  popupEl.setAttribute('aria-label', 'Kontext-Wörterbuch');
  document.body.appendChild(popupEl);
  return popupEl;
}

export function closeWordLookupPopup() {
  if (popupEl) {
    popupEl.classList.add('hidden');
    popupEl.innerHTML = '';
  }
  lastLookupKey = '';
}

function positionPopup(rect) {
  const el = ensurePopupElement();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isMobile = vw <= 640;

  if (isMobile) {
    el.classList.add('mobile-sheet');
    el.style.left = '10px';
    el.style.right = '10px';
    el.style.top = 'auto';
    el.style.bottom = '72px';
    return;
  }

  el.classList.remove('mobile-sheet');
  el.style.right = 'auto';
  el.style.bottom = 'auto';

  const popW = Math.min(390, vw - 24);
  el.style.width = `${popW}px`;
  const popH = el.offsetHeight || 280;

  let left = rect.left + rect.width / 2 - popW / 2;
  left = Math.max(12, Math.min(vw - popW - 12, left));

  let top = rect.bottom + 10;
  if (top + popH > vh - 14) {
    top = Math.max(12, rect.top - popH - 10);
  }

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function isAlreadySaved(word) {
  const clean = String(word || '').trim().toLowerCase();
  return loadState().customVocab.some((c) => String(c.german || '').trim().toLowerCase() === clean);
}

function renderPopupContent(word, sentence, data, { loading = false, error = '' } = {}) {
  const el = ensurePopupElement();
  if (loading) {
    el.innerHTML = `
      <div class="wlp-head">
        <div>
          <strong class="wlp-word">${esc(word)}</strong>
          <div class="muted" style="font-size:0.78rem;">Analysiere Bedeutung im Satzkontext …</div>
        </div>
        <button type="button" class="wlp-close" aria-label="Schließen">✕</button>
      </div>
      <div class="wlp-loading">⏳ Kontext-Wörterbuch (DE · AR · EN) lädt …</div>
    `;
    el.querySelector('.wlp-close')?.addEventListener('click', closeWordLookupPopup);
    return;
  }

  if (error || !data) {
    el.innerHTML = `
      <div class="wlp-head">
        <strong class="wlp-word">${esc(word)}</strong>
        <button type="button" class="wlp-close" aria-label="Schließen">✕</button>
      </div>
      <p class="muted" style="margin:6px 0 0;">${esc(error || 'Kein Eintrag gefunden. Nutze den Übersetzer für ausführliche Satzanalyse.')}</p>
    `;
    el.querySelector('.wlp-close')?.addEventListener('click', closeWordLookupPopup);
    return;
  }

  lastLookupData = { ...data, sourceContext: sentence || data.sourceContext || '' };
  const displayWord = data.article && !String(data.word || '').toLowerCase().startsWith(data.article.toLowerCase())
    ? `${data.article} ${data.word}`
    : data.word || word;
  const saved = isAlreadySaved(displayWord);
  const articleCls = data.article === 'der' ? 'gender-der' : data.article === 'die' ? 'gender-die' : data.article === 'das' ? 'gender-das' : '';

  const grammarBits = [];
  if (data.article) grammarBits.push(`Artikel: <strong class="${articleCls}">${esc(data.article)}</strong>`);
  if (data.plural) grammarBits.push(`Plural: <strong>${esc(data.plural)}</strong>`);
  if (data.caseInfo) grammarBits.push(`Kasus: ${esc(data.caseInfo)}`);
  if (data.conjugation) grammarBits.push(`Konjugation: ${esc(data.conjugation)}`);
  if (Array.isArray(data.prepositions) && data.prepositions.length) grammarBits.push(`Präpositionen: ${esc(data.prepositions.join(', '))}`);
  if (data.comparative || data.superlative) {
    grammarBits.push(`Steigerung: ${esc([data.comparative, data.superlative].filter(Boolean).join(' / '))}`);
  }
  if (Array.isArray(data.collocations) && data.collocations.length) {
    grammarBits.push(`Kollokationen: ${esc(data.collocations.slice(0, 4).join(', '))}`);
  }

  const examples = Array.isArray(data.examples) ? data.examples.slice(0, 2) : [];
  const extraMeanings = Array.isArray(data.additionalMeanings) ? data.additionalMeanings.slice(0, 3) : [];

  el.innerHTML = `
    <div class="wlp-head">
      <div style="min-width:0;">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <strong class="wlp-word ${articleCls}">${esc(displayWord)}</strong>
          ${data.pos ? `<span class="badge">${esc(data.pos)}</span>` : ''}
          ${data.cefr ? `<span class="badge badge-accent">${esc(data.cefr)}</span>` : ''}
        </div>
        ${data.lemma && data.lemma.toLowerCase() !== String(data.word || '').toLowerCase() ? `<div class="muted" style="font-size:0.76rem;">Grundform: <strong>${esc(data.lemma)}</strong></div>` : ''}
      </div>
      <div style="display:flex; gap:4px; align-items:center;">
        <button type="button" class="wlp-icon-btn" id="wlp-speak" title="Aussprache anhören" aria-label="Aussprache anhören">🔊</button>
        <button type="button" class="wlp-close" aria-label="Schließen">✕</button>
      </div>
    </div>

    <div class="wlp-meanings">
      ${data.meaningAr ? `<div class="wlp-meaning-ar rtl"><span class="wlp-lang-tag">AR</span> ${esc(data.meaningAr)}</div>` : ''}
      ${data.meaningEn ? `<div class="wlp-meaning-en"><span class="wlp-lang-tag">EN</span> ${esc(data.meaningEn)}</div>` : ''}
    </div>

    ${grammarBits.length || data.grammarSummary ? `
      <div class="wlp-section">
        <div class="wlp-section-title">Grammatik</div>
        ${grammarBits.length ? `<div class="wlp-grammar-grid">${grammarBits.map((b) => `<span>${b}</span>`).join('')}</div>` : ''}
        ${data.grammarSummary ? `<div class="muted" style="font-size:0.8rem; margin-top:4px;">${esc(data.grammarSummary)}</div>` : ''}
      </div>` : ''}

    ${data.contextNoteDe || data.idiomExpression ? `
      <div class="wlp-section wlp-context-box">
        <div class="wlp-section-title">Kontext &amp; Wendung</div>
        ${data.contextNoteDe ? `<div style="font-size:0.82rem;">${esc(data.contextNoteDe)}</div>` : ''}
        ${data.idiomExpression ? `<div style="font-size:0.82rem; margin-top:4px;"><strong>${esc(data.idiomExpression)}</strong>${data.idiomMeaningEn ? ` — ${esc(data.idiomMeaningEn)}` : ''}${data.idiomMeaningAr ? ` · <span class="rtl">${esc(data.idiomMeaningAr)}</span>` : ''}</div>` : ''}
      </div>` : ''}

    ${examples.length ? `
      <div class="wlp-section">
        <div class="wlp-section-title">Beispiele</div>
        ${examples
          .map(
            (ex) => `
          <div class="wlp-example">
            <div style="font-weight:600;">${esc(ex.de)}</div>
            ${ex.en ? `<div class="muted" style="font-size:0.78rem;">EN: ${esc(ex.en)}</div>` : ''}
            ${ex.ar ? `<div class="muted rtl" style="font-size:0.8rem;">AR: ${esc(ex.ar)}</div>` : ''}
          </div>`
          )
          .join('')}
      </div>` : ''}

    ${extraMeanings.length ? `
      <div class="wlp-section">
        <div class="wlp-section-title">Weitere Bedeutungen</div>
        ${extraMeanings
          .map((m) => `<div style="font-size:0.78rem;"><strong>${esc(m.context)}:</strong> ${esc(m.en || '')}${m.ar ? ` · <span class="rtl">${esc(m.ar)}</span>` : ''}</div>`)
          .join('')}
      </div>` : ''}

    <div class="wlp-actions">
      <button type="button" class="btn btn-sm ${saved ? 'btn-accent' : 'btn-primary'}" id="wlp-save-vocab" style="flex:1;">
        ${saved ? '✅ Im persönlichen Wortschatz (SRS)' : '+ Zum Wortschatz (SRS) speichern'}
      </button>
    </div>
  `;

  el.querySelector('.wlp-close')?.addEventListener('click', closeWordLookupPopup);
  el.querySelector('#wlp-speak')?.addEventListener('click', () => {
    if (typeof speakFn === 'function') speakFn(displayWord);
  });
  el.querySelector('#wlp-save-vocab')?.addEventListener('click', (e) => {
    const firstEx = examples[0] || {};
    addCustomVocabCard({
      german: displayWord,
      article: data.article || '',
      plural: data.plural || '',
      caseInfo: data.caseInfo || '',
      pos: data.pos || 'Ausdruck',
      en: data.meaningEn || '',
      ar: data.meaningAr || '',
      exampleDe: firstEx.de || sentence || displayWord,
      exampleEn: firstEx.en || '',
      exampleAr: firstEx.ar || '',
      grammarSummary: data.grammarSummary || '',
      conjugation: data.conjugation || '',
      prepositions: data.prepositions || [],
      comparative: data.comparative || '',
      superlative: data.superlative || '',
      collocations: data.collocations || [],
      idioms: data.idiomExpression ? [data.idiomExpression] : [],
      sourceContext: sentence || '',
      level: data.cefr || loadState().level,
      source: 'Kontext-Wörterbuch'
    });
    e.currentTarget.textContent = '✅ Im persönlichen Wortschatz (SRS)';
    e.currentTarget.classList.remove('btn-primary');
    e.currentTarget.classList.add('btn-accent');
    toastFn(`„${displayWord}“ im persönlichen Wortschatz (SRS) gespeichert.`);
  });
}

export async function lookupGermanWord(rawWord, sentence, anchorRect) {
  const word = cleanSelectedWord(rawWord);
  if (!word) return;

  const level = loadState().level || 'B1';
  const cacheKey = `${word.toLowerCase()}|${String(sentence || '').toLowerCase().slice(0, 120)}|${level}`;
  if (cacheKey === lastLookupKey && popupEl && !popupEl.classList.contains('hidden')) return;
  lastLookupKey = cacheKey;

  const el = ensurePopupElement();
  el.classList.remove('hidden');

  // 1. Instant local cache check
  const cache = loadCache();
  if (cache[cacheKey]?.data) {
    renderPopupContent(word, sentence, cache[cacheKey].data);
    if (anchorRect) positionPopup(anchorRect);
    return;
  }

  // 2. Show instant local dictionary preview if available while fetching contextual AI enrichment
  const localHit = findLocalEntry(word, sentence);
  if (localHit) {
    renderPopupContent(word, sentence, localHit);
    if (anchorRect) positionPopup(anchorRect);
  } else {
    renderPopupContent(word, sentence, null, { loading: true });
    if (anchorRect) positionPopup(anchorRect);
  }

  // 3. Contextual AI lookup via /api/word-lookup
  try {
    const resp = await fetch('/api/word-lookup', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word, sentence, level })
    });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok && json?.data && (json.data.meaningEn || json.data.meaningAr)) {
      saveCacheEntry(cacheKey, json.data);
      if (lastLookupKey === cacheKey) {
        renderPopupContent(word, sentence, json.data);
        if (anchorRect) positionPopup(anchorRect);
      }
      return;
    }
    if (!localHit && lastLookupKey === cacheKey) {
      const msg = json?.error || 'Live-KI-Wörterbuch derzeit nicht konfiguriert. Im Tab „Übersetzer“ kannst du lokale Regeln prüfen.';
      renderPopupContent(word, sentence, null, { error: msg });
      if (anchorRect) positionPopup(anchorRect);
    }
  } catch {
    if (!localHit && lastLookupKey === cacheKey) {
      renderPopupContent(word, sentence, null, { error: 'Offline: Wort nicht im lokalen Grundwortschatz gefunden.' });
      if (anchorRect) positionPopup(anchorRect);
    }
  }
}

function handleSelectionTrigger(event) {
  if (isInteractiveOrExcludedTarget(event.target)) return;
  const sel = window.getSelection?.();
  if (!sel || sel.isCollapsed) return;
  const raw = sel.toString();
  const word = cleanSelectedWord(raw);
  if (!word) return;
  try {
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return;
    const sentence = extractSurroundingSentence(range.startContainer, word);
    lookupGermanWord(word, sentence, rect);
  } catch {
    // Ignore selection edge cases
  }
}

export function initWordLookup({ showToast, speakText } = {}) {
  if (showToast) toastFn = showToast;
  if (speakText) speakFn = speakText;
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  // Desktop text selection / double-click
  document.addEventListener('mouseup', (e) => {
    setTimeout(() => handleSelectionTrigger(e), 30);
  });

  // Mobile/Tablet touch selection
  document.addEventListener('touchend', (e) => {
    setTimeout(() => handleSelectionTrigger(e), 120);
  });

  // Close on click outside
  document.addEventListener('mousedown', (e) => {
    if (popupEl && !popupEl.classList.contains('hidden') && !popupEl.contains(e.target)) {
      closeWordLookupPopup();
    }
  });

  // Close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeWordLookupPopup();
  });
}
