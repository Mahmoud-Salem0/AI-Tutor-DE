/**
 * DeutschMeister AI 2.0 — Client Controller for:
 * 1. Individual User Accounts, Login, First-Run Admin Setup, Password Recovery & Controlled Registration
 * 2. 10-Category Long-Term Memory Review, Edit, Export & Deletion + Session Continuity Context
 * 3. Automatic Post-Session Performance Analysis & A–G Report Viewer (Measured vs. Estimated)
 * 4. 1–5 Star User Feedback Widget (feeds Controlled Improvement Queue)
 * 5. Personal Learning Analytics Trend Chart (SVG) & Historical Report Browser
 * 6. Dedicated Administrator Dashboard (Users, 12-Provider AI Routing, Errors/Improvements, Policies/Backups)
 */

let v2Session = {
  backendReachable: false,
  authenticated: false,
  needsAdminSetup: false,
  registrationMode: 'admin_only',
  user: null,
  memory: null,
  continuity: null,
  reports: []
};

let v2Callbacks = {
  onAuthChange: null,
  showToast: null
};

function escV2(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function apiJson(url, opts = {}) {
  const resp = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  let json = {};
  try {
    json = await resp.json();
  } catch {
    json = {};
  }
  return { ok: resp.ok, status: resp.status, json };
}

export const ALL_APP_TABS = ['dashboard', 'tutor', 'modules', 'srs', 'translator', 'assessment', 'settings'];

export const TAB_LABELS = {
  dashboard: 'Dashboard',
  tutor: 'Live-Sprachtutor',
  modules: 'Lernmodule',
  srs: 'Wortschatz (SRS)',
  translator: 'Übersetzer & Hilfe',
  assessment: 'Prüfung & Statistik',
  settings: 'Profil & Einstellungen'
};

export function getV2State() {
  return v2Session;
}

export function getAllowedTabs() {
  if (!v2Session.authenticated || !v2Session.user) return [...ALL_APP_TABS];
  if (v2Session.user.role === 'admin') return [...ALL_APP_TABS];
  return Array.isArray(v2Session.user.allowedTabs) ? v2Session.user.allowedTabs : [...ALL_APP_TABS];
}

export function isTabAllowed(tabId) {
  if (tabId === 'admin') return Boolean(v2Session.authenticated && v2Session.user?.role === 'admin');
  if (!v2Session.authenticated || !v2Session.user) return ALL_APP_TABS.includes(tabId);
  if (v2Session.user.role === 'admin') return true;
  return getAllowedTabs().includes(tabId);
}

export async function saveUserPreferencesToServer(patch) {
  if (!v2Session.authenticated || !v2Session.user) return { ok: false, offline: true };
  const res = await apiJson('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(patch)
  });
  if (res.ok && res.json?.user) {
    v2Session.user = res.json.user;
  }
  return res;
}

export function getContinuityPromptBlock() {
  return v2Session.continuity?.promptContextBlock || v2Session.continuity?.promptBlock || '';
}

export function getContinuityOpener() {
  return v2Session.continuity?.suggestedOpenerDe || '';
}

export async function initV2Client(callbacks = {}) {
  v2Callbacks = { ...v2Callbacks, ...callbacks };
  try {
    const { ok, json } = await apiJson('/api/auth/status', { method: 'GET' });
    if (!ok) {
      v2Session.backendReachable = false;
      return v2Session;
    }
    v2Session.backendReachable = true;
    v2Session.authenticated = Boolean(json.authenticated);
    v2Session.needsAdminSetup = Boolean(json.needsAdminSetup);
    v2Session.registrationMode = json.registrationMode || 'admin_only';
    v2Session.user = json.user || null;

    if (v2Session.authenticated && v2Session.user) {
      await refreshUserMemoryAndReports();
      hideAuthGate();
    } else {
      showAuthGate(v2Session.needsAdminSetup ? 'setup' : 'login');
    }
    syncAccountUiChrome();
    v2Callbacks.onAuthChange?.(v2Session);
  } catch {
    // Offline or static Google Sites standalone bundle — do not block offline mode
    v2Session.backendReachable = false;
  }
  return v2Session;
}

export async function refreshUserMemoryAndReports() {
  if (!v2Session.authenticated) return;
  try {
    const [memRes, repRes] = await Promise.all([
      apiJson('/api/memory', { method: 'GET' }),
      apiJson('/api/reports', { method: 'GET' })
    ]);
    if (memRes.ok) {
      v2Session.memory = memRes.json.memory || null;
      v2Session.continuity = memRes.json.continuity || null;
    }
    if (repRes.ok) {
      v2Session.reports = Array.isArray(repRes.json.reports) ? repRes.json.reports : [];
    }
  } catch {
    // Non-fatal
  }
}

export function syncAccountUiChrome() {
  const adminBtn = document.getElementById('nav-admin-btn');
  const userChip = document.getElementById('sidebar-user-chip');
  const logoutBtn = document.getElementById('btn-logout');
  const topbarSettingsBtn = document.getElementById('btn-topbar-settings');

  const isAdmin = v2Session.authenticated && v2Session.user?.role === 'admin';
  if (adminBtn) adminBtn.classList.toggle('hidden', !isAdmin);

  // Enforce per-user tab visibility across sidebar, mobile nav & topbar settings
  document.querySelectorAll('.nav-item[data-view], .mnav-item[data-view]').forEach((btn) => {
    const viewId = btn.dataset.view;
    if (viewId === 'admin') {
      btn.classList.toggle('hidden', !isAdmin);
    } else {
      btn.classList.toggle('hidden', !isTabAllowed(viewId));
    }
  });
  if (topbarSettingsBtn) {
    topbarSettingsBtn.classList.toggle('hidden', !isTabAllowed('settings'));
  }

  if (userChip) {
    if (v2Session.authenticated && v2Session.user) {
      const display = v2Session.user.preferredName || v2Session.user.name || v2Session.user.email;
      const roleTag = isAdmin ? 'Admin' : v2Session.user.cefrLevel || 'B1';
      userChip.innerHTML = `<span class="user-avatar-dot" aria-hidden="true">${escV2(display.slice(0, 1).toUpperCase())}</span><span class="user-chip-name">${escV2(display)}</span><span class="badge">${escV2(roleTag)}</span>`;
      userChip.classList.remove('hidden');
    } else {
      userChip.classList.add('hidden');
    }
  }

  if (logoutBtn) {
    logoutBtn.classList.toggle('hidden', !v2Session.authenticated);
    logoutBtn.onclick = async () => {
      await apiJson('/api/auth/logout', { method: 'POST' });
      v2Session.authenticated = false;
      v2Session.user = null;
      v2Session.memory = null;
      v2Session.continuity = null;
      v2Session.reports = [];
      syncAccountUiChrome();
      showAuthGate('login');
      v2Callbacks.onAuthChange?.(v2Session);
      v2Callbacks.showToast?.('Sicher abgemeldet.');
    };
  }
}

/* ============================================================================
   1. AUTH GATE (LOGIN, FIRST-RUN ADMIN SETUP, PASSWORD RECOVERY, REGISTRATION)
   ============================================================================ */
export function hideAuthGate() {
  const el = document.getElementById('auth-gate');
  if (el) {
    el.classList.add('hidden');
    el.innerHTML = '';
  }
}

export function showAuthGate(initialTab = 'login') {
  const el = document.getElementById('auth-gate');
  if (!el) return;

  let activeTab = v2Session.needsAdminSetup ? 'setup' : initialTab;

  const renderGate = (statusMsg = '', isError = false) => {
    const canRegister = v2Session.registrationMode === 'open' && !v2Session.needsAdminSetup;
    el.innerHTML = `
      <div class="auth-card">
        <div class="auth-brand-row">
          <div class="brand-logo" aria-hidden="true">DM</div>
          <div>
            <h2 style="margin:0; font-family:var(--font-display); font-size:1.25rem;">DeutschMeister AI v3.1.0</h2>
            <div class="muted">Personalisierte KI-Deutschplattform · Multi-User &amp; Langzeitgedächtnis</div>
          </div>
        </div>

        ${
          v2Session.needsAdminSetup
            ? `<div class="auth-notice">
                 <strong>🔐 Ersteinrichtung (Administrator-Konto)</strong><br />
                 Es existiert noch kein Administrator-Konto. Lege jetzt dein sicheres Admin-Konto fest (keine fest codierten Passwörter).
               </div>`
            : `<div class="auth-tabs" role="tablist">
                 <button type="button" class="auth-tab ${activeTab === 'login' ? 'active' : ''}" data-tab="login">Anmelden</button>
                 <button type="button" class="auth-tab ${activeTab === 'recover' ? 'active' : ''}" data-tab="recover">Passwort vergessen</button>
                 ${canRegister ? `<button type="button" class="auth-tab ${activeTab === 'register' ? 'active' : ''}" data-tab="register">Registrieren</button>` : ''}
               </div>`
        }

        ${
          statusMsg
            ? `<div class="auth-status ${isError ? 'error' : 'ok'}" role="alert">${escV2(statusMsg)}</div>`
            : ''
        }

        ${
          activeTab === 'setup'
            ? `<form id="form-admin-setup" class="auth-form">
                 <label><span>Name</span><input type="text" id="auth-setup-name" required placeholder="Dein Name" autocomplete="name" /></label>
                 <label><span>E-Mail-Adresse</span><input type="email" id="auth-setup-email" required placeholder="admin@beispiel.de" autocomplete="email" /></label>
                 <label><span>Sicheres Passwort (mind. 10 Zeichen)</span><input type="password" id="auth-setup-pass" required minlength="10" placeholder="Mindestens 10 Zeichen" autocomplete="new-password" /></label>
                 <label><span>Bootstrap-Token (optional, falls auf dem Server gesetzt)</span><input type="text" id="auth-setup-token" placeholder="Optional" autocomplete="off" /></label>
                 <button type="submit" class="btn btn-primary" style="width:100%;">🔐 Administrator-Konto erstellen</button>
               </form>`
            : activeTab === 'login'
              ? `<form id="form-login" class="auth-form">
                   <label><span>E-Mail-Adresse</span><input type="email" id="auth-login-email" required placeholder="name@beispiel.de" autocomplete="email" /></label>
                   <label><span>Passwort</span><input type="password" id="auth-login-pass" required placeholder="Passwort eingeben" autocomplete="current-password" /></label>
                   <button type="submit" class="btn btn-primary" style="width:100%;">Anmelden →</button>
                   ${!canRegister ? `<div class="muted" style="text-align:center; font-size:0.8rem;">Neue Benutzerkonten werden vom Administrator eingerichtet.</div>` : ''}
                 </form>`
              : activeTab === 'register'
                ? `<form id="form-register" class="auth-form">
                     <label><span>Name</span><input type="text" id="auth-reg-name" required placeholder="Vor- und Nachname" /></label>
                     <label><span>E-Mail-Adresse</span><input type="email" id="auth-reg-email" required placeholder="name@beispiel.de" /></label>
                     <label><span>Passwort (mind. 8 Zeichen)</span><input type="password" id="auth-reg-pass" required minlength="8" placeholder="Passwort wählen" /></label>
                     <label><span>Aktuelles CEFR-Niveau</span>
                       <select id="auth-reg-level">
                         <option value="A1">A1 · Anfänger</option><option value="A2">A2 · Grundlagen</option>
                         <option value="B1" selected>B1 · Mittelstufe</option><option value="B2">B2 · Fortgeschritten</option>
                         <option value="C1">C1 · Fachkundig</option><option value="C2">C2 · Muttersprachlich</option>
                       </select>
                     </label>
                     <button type="submit" class="btn btn-primary" style="width:100%;">Konto erstellen</button>
                   </form>`
                : `<form id="form-recover-req" class="auth-form">
                     <label><span>E-Mail für Wiederherstellungs-Token</span><input type="email" id="auth-rec-email" required placeholder="name@beispiel.de" /></label>
                     <button type="submit" class="btn btn-outline" style="width:100%;">Token anfordern</button>
                   </form>
                   <form id="form-recover-confirm" class="auth-form" style="margin-top:12px; padding-top:12px; border-top:1px solid var(--border);">
                     <label><span>Wiederherstellungs-Token</span><input type="text" id="auth-rec-token" required placeholder="Token eingeben" /></label>
                     <label><span>Neues Passwort (mind. 8 Zeichen)</span><input type="password" id="auth-rec-newpass" required minlength="8" placeholder="Neues Passwort" /></label>
                     <button type="submit" class="btn btn-primary" style="width:100%;">Passwort zurücksetzen</button>
                   </form>`
        }
      </div>
    `;

    el.querySelectorAll('.auth-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        renderGate();
      });
    });

    el.querySelector('#form-admin-setup')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiJson('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          name: el.querySelector('#auth-setup-name').value.trim(),
          email: el.querySelector('#auth-setup-email').value.trim(),
          password: el.querySelector('#auth-setup-pass').value,
          bootstrapToken: el.querySelector('#auth-setup-token').value.trim()
        })
      });
      if (!res.ok) return renderGate(res.json.error || 'Einrichtung fehlgeschlagen.', true);
      v2Session.authenticated = true;
      v2Session.needsAdminSetup = false;
      v2Session.user = res.json.user;
      await refreshUserMemoryAndReports();
      hideAuthGate();
      syncAccountUiChrome();
      v2Callbacks.onAuthChange?.(v2Session);
      v2Callbacks.showToast?.('✅ Administrator-Konto erfolgreich eingerichtet!');
    });

    el.querySelector('#form-login')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: el.querySelector('#auth-login-email').value.trim(),
          password: el.querySelector('#auth-login-pass').value
        })
      });
      if (!res.ok) return renderGate(res.json.error || 'Anmeldung fehlgeschlagen.', true);
      v2Session.authenticated = true;
      v2Session.user = res.json.user;
      await refreshUserMemoryAndReports();
      hideAuthGate();
      syncAccountUiChrome();
      v2Callbacks.onAuthChange?.(v2Session);
      v2Callbacks.showToast?.(`Willkommen zurück, ${v2Session.user.preferredName || v2Session.user.name}!`);
    });

    el.querySelector('#form-register')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiJson('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: el.querySelector('#auth-reg-name').value.trim(),
          email: el.querySelector('#auth-reg-email').value.trim(),
          password: el.querySelector('#auth-reg-pass').value,
          cefrLevel: el.querySelector('#auth-reg-level').value
        })
      });
      if (!res.ok) return renderGate(res.json.error || 'Registrierung fehlgeschlagen.', true);
      v2Session.authenticated = true;
      v2Session.user = res.json.user;
      await refreshUserMemoryAndReports();
      hideAuthGate();
      syncAccountUiChrome();
      v2Callbacks.onAuthChange?.(v2Session);
      v2Callbacks.showToast?.('✅ Konto erstellt!');
    });

    el.querySelector('#form-recover-req')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiJson('/api/auth/request-reset', {
        method: 'POST',
        body: JSON.stringify({ email: el.querySelector('#auth-rec-email').value.trim() })
      });
      if (!res.ok) return renderGate(res.json.error || 'Fehler bei Anfrage.', true);
      const tok = res.json.recoveryTokenForLocalDelivery || res.json.resetToken;
      const tokenHint = tok ? ` (Lokaler Token: ${tok})` : '';
      renderGate((res.json.message || 'Anfrage verarbeitet.') + tokenHint, false);
    });

    el.querySelector('#form-recover-confirm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiJson('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: el.querySelector('#auth-rec-token').value.trim(),
          newPassword: el.querySelector('#auth-rec-newpass').value
        })
      });
      if (!res.ok) return renderGate(res.json.error || 'Zurücksetzen fehlgeschlagen.', true);
      activeTab = 'login';
      renderGate('✅ Passwort aktualisiert. Bitte jetzt anmelden.', false);
    });
  };

  el.classList.remove('hidden');
  renderGate();
}

/* ============================================================================
   2. POST-SESSION PERFORMANCE ANALYSIS & A–G REPORT MODAL
   ============================================================================ */
export async function completeSessionAndShowReport({ scenario, cefrLevel, durationSec, messages, corrections }) {
  if (!v2Session.authenticated) {
    v2Callbacks.showToast?.('Bitte melde dich an, um Sitzungsberichte dauerhaft zu speichern.');
    return null;
  }
  const userMsgCount = (messages || []).filter((m) => m.role === 'user').length;
  if (userMsgCount === 0) {
    v2Callbacks.showToast?.('Führe zuerst mindestens einen eigenen Redebeitrag, bevor die Sitzung ausgewertet wird.');
    return null;
  }

  v2Callbacks.showToast?.('📊 Sitzung wird analysiert und gespeichert …');
  const res = await apiJson('/api/sessions/complete', {
    method: 'POST',
    body: JSON.stringify({
      scenario,
      cefrLevel,
      durationSec,
      messages: (messages || []).map((m) => ({
        role: m.role,
        textDe: m.textDe || m.text || '',
        corrections: m.corrections || [],
        introducedVocab: m.introducedVocab || []
      })),
      corrections: corrections || []
    })
  });

  if (!res.ok) {
    v2Callbacks.showToast?.(res.json.error || 'Sitzungsbericht konnte nicht erstellt werden.');
    return null;
  }

  if (res.json.memory) v2Session.memory = res.json.memory;
  if (res.json.continuity) v2Session.continuity = res.json.continuity;
  if (res.json.report) {
    v2Session.reports = [res.json.report, ...v2Session.reports.filter((r) => r.sessionId !== res.json.report.sessionId)];
    showSessionReportModal(res.json.report);
  }
  return res.json.report;
}

export function showSessionReportModal(report) {
  const root = document.getElementById('v2-modal-root');
  if (!root || !report) return;

  const m = report.measuredMetrics || {};
  const est = report.aiEstimates || {};
  const mistakes = report.mistakes || [];
  const strengths = report.strengths || [];
  const priorities = report.improvements || [];
  const recs = report.recommendations || [];
  const comp = report.comparison || {};
  const next = report.nextTopicRecommendation || {};
  const overallScore = report.overallScore ?? est.overallScore ?? '—';
  const cefr = report.estimatedCefr || est.estimatedCefr || 'B1';

  root.innerHTML = `
    <div class="v2-modal-backdrop" id="v2-modal-close-bg">
      <div class="v2-modal" role="dialog" aria-modal="true" aria-label="Sitzungsbericht">
        <div class="card-header" style="margin-bottom:12px;">
          <div>
            <h2 class="card-title" style="font-size:1.15rem;">📊 Leistungsbericht · ${escV2(report.scenario || 'Gespräch')}</h2>
            <div class="muted">${new Date(report.createdAt).toLocaleString('de-DE')} · Geschätztes CEFR ${escV2(cefr)}</div>
          </div>
          <button type="button" class="btn btn-sm btn-outline" id="v2-modal-close-btn">✕ Schließen</button>
        </div>

        <div class="report-kpi-grid">
          <div class="report-kpi">
            <span class="badge">Gemessen (Transkript)</span>
            <strong>${m.turnsCount ?? 0} Beiträge · ${m.totalWords ?? 0} Wörter</strong>
            <div class="muted">Ø ${m.avgWordsPerTurn ?? 0} Wörter/Beitrag · ${m.detectedMistakesCount ?? 0} Fehler erkannt</div>
          </div>
          <div class="report-kpi">
            <span class="badge badge-accent">KI-Schätzung</span>
            <strong>Gesamt: ${overallScore}/100 · CEFR ${escV2(cefr)}</strong>
            <div class="muted">Grammatik ${est.grammaticalAccuracy ?? '—'} · Wortschatz ${est.vocabularyRange ?? '—'} · Flüssigkeit ${est.fluency ?? '—'}</div>
          </div>
        </div>

        <div class="report-section">
          <h3>A. Gesamtleistung &amp; Einordnung</h3>
          <p>${escV2(est.disclaimerDe || '')} ${escV2(m.pronunciationNote || '')}</p>
        </div>

        <div class="report-section">
          <h3>B. Was gut lief (mit Original-Zitaten)</h3>
          ${
            strengths.length
              ? `<ul>${strengths.map((s) => `<li><strong>${escV2(s.area || s.point)}</strong>: ${escV2(s.detailDe || '')}${s.exampleQuote ? ` — <em>„${escV2(s.exampleQuote)}“</em>` : ''}</li>`).join('')}</ul>`
              : `<p class="muted">Noch zu wenige Sätze für Zitat-Auswertung.</p>`
          }
        </div>

        <div class="report-section">
          <h3>C. Korrekturen &amp; wiederkehrende Muster</h3>
          ${
            mistakes.length
              ? `<div class="table-scroll"><table class="v2-table">
                   <thead><tr><th>Original</th><th>Korrektur</th><th>Erklärung</th><th>Natürlicher</th><th>Priorität</th></tr></thead>
                   <tbody>
                     ${mistakes
                       .map(
                         (e) => `
                       <tr>
                         <td class="corr-orig">${escV2(e.original)}</td>
                         <td class="corr-fix">${escV2(e.corrected || e.correction)}</td>
                         <td>${escV2(e.explanationDe || e.explanation)}${e.isRecurring ? ' <span class="badge badge-danger">Wiederkehrend</span>' : ''}</td>
                         <td><em>${escV2(e.nativeAlternative || '')}</em></td>
                         <td><span class="badge">${escV2(e.priority || 'Mittel')}</span></td>
                       </tr>`
                       )
                       .join('')}
                   </tbody>
                 </table></div>`
              : `<p class="muted">In dieser Sitzung wurden keine Grammatikfehler erkannt.</p>`
          }
        </div>

        <div class="grid-2" style="gap:12px;">
          <div class="report-section">
            <h3>D. Priorisierte Fokusbereiche</h3>
            ${priorities.length ? `<ul>${priorities.map((p) => `<li><strong>#${p.rank || 1} ${escV2(p.area)}</strong>: ${escV2(p.whyItMattersDe || p.reason || '')}</li>`).join('')}</ul>` : `<p class="muted">Keine kritischen Schwerpunkte.</p>`}
          </div>
          <div class="report-section">
            <h3>E. Konkrete Empfehlungen</h3>
            ${recs.length ? `<ul>${recs.map((r) => `<li><strong>${escV2(r.titleDe || r)}</strong>${r.exerciseDe ? ` — ${escV2(r.exerciseDe)}` : ''}</li>`).join('')}</ul>` : `<p class="muted">Weiterhin regelmäßig sprechen.</p>`}
          </div>
        </div>

        <div class="grid-2" style="gap:12px;">
          <div class="report-section">
            <h3>F. Vergleich zu früheren Sitzungen</h3>
            <p>${comp.hasPreviousSession ? `Vorherige Sitzung: ${comp.previousScore}/100 → Aktuell: ${comp.currentScore}/100 (${comp.scoreDelta >= 0 ? '+' : ''}${comp.scoreDelta}). Wiederkehrend: ${escV2((comp.recurringWeaknesses || []).join(', ') || 'keine')}.` : escV2(comp.noteDe || 'Erste ausgewertete Sitzung — dient als Referenzwert.')}</p>
          </div>
          <div class="report-section">
            <h3>G. Nächste Sitzung &amp; Kontinuität</h3>
            <p><strong>${escV2(next.topicDe || next.recommendedTopic || 'Freies Anschlussgespräch')}</strong><br />${escV2(next.reasonDe || next.reason || '')}</p>
          </div>
        </div>
      </div>
    </div>
  `;

  root.classList.remove('hidden');
  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
  };
  root.querySelector('#v2-modal-close-btn')?.addEventListener('click', close);
  root.querySelector('#v2-modal-close-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'v2-modal-close-bg') close();
  });
}

/* ============================================================================
   3. 1–5 STAR FEEDBACK CONTROLS ON TUTOR MESSAGES
   ============================================================================ */
export function renderFeedbackStarsHtml(msgIndex, snippet) {
  if (!v2Session.authenticated) return '';
  return `
    <span class="star-rating" data-msg-idx="${msgIndex}" data-snippet="${escV2(String(snippet || '').slice(0, 140))}" title="Antwort bewerten (1–5 Sterne)">
      ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn" data-rating="${n}" aria-label="${n} Sterne">★</button>`).join('')}
    </span>`;
}

export function bindFeedbackStars(container) {
  if (!container) return;
  container.querySelectorAll('.star-rating .star-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const wrap = btn.closest('.star-rating');
      const rating = Number(btn.dataset.rating);
      const snippet = wrap?.dataset.snippet || '';
      wrap.querySelectorAll('.star-btn').forEach((b) => {
        b.classList.toggle('filled', Number(b.dataset.rating) <= rating);
      });
      const res = await apiJson('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'tutor_reply',
          rating,
          snippet,
          comment: rating <= 2 ? 'Niedrige Bewertung im Live-Gespräch' : ''
        })
      });
      if (res.ok) {
        v2Callbacks.showToast?.(`Danke für deine Bewertung (${rating}/5 ★)!`);
      }
    });
  });
}

/* ============================================================================
   4. PERSONAL LEARNING ANALYTICS V2 (SVG TREND CHART & SESSION REPORT HISTORY)
   ============================================================================ */
export function renderAnalyticsV2Html() {
  if (!v2Session.authenticated) return '';
  const reports = v2Session.reports || [];
  const chronological = [...reports].reverse().slice(-10);

  // Build compact inline SVG progress chart
  let chartHtml = '<p class="muted">Schließe deine erste Live-Sitzung mit „Sitzung auswerten“ ab, um deinen Fortschrittsverlauf zu sehen.</p>';
  if (chronological.length >= 1) {
    const w = 480;
    const h = 130;
    const pad = 22;
    const pts = chronological.map((r, i) => {
      const score = Number(r.overallScore ?? r.aiEstimates?.overallScore ?? 60);
      const x = chronological.length === 1 ? w / 2 : pad + (i / (chronological.length - 1)) * (w - pad * 2);
      const y = h - pad - (Math.max(0, Math.min(100, score)) / 100) * (h - pad * 2);
      return { x: Math.round(x), y: Math.round(y), score, label: `S${i + 1}` };
    });
    const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
    chartHtml = `
      <svg viewBox="0 0 ${w} ${h}" class="trend-svg" role="img" aria-label="Lernfortschritt über Sitzungen">
        <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="var(--border)" stroke-width="1" />
        <line x1="${pad}" y1="${pad}" x2="${w - pad}" y2="${pad}" stroke="var(--border)" stroke-dasharray="3,3" stroke-width="1" />
        ${pts.length > 1 ? `<polyline fill="none" stroke="var(--primary)" stroke-width="2.5" points="${polyline}" />` : ''}
        ${pts
          .map(
            (p) => `
          <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="var(--primary)" />
          <text x="${p.x}" y="${p.y - 8}" text-anchor="middle" font-size="10" fill="var(--text)">${p.score}</text>
          <text x="${p.x}" y="${h - 6}" text-anchor="middle" font-size="10" fill="var(--muted)">${p.label}</text>`
          )
          .join('')}
      </svg>`;
  }

  return `
    <section class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <h2 class="card-title">📈 Persönliche Lernanalytik &amp; Sitzungsberichte (V2)</h2>
        <span class="badge badge-accent">${reports.length} ausgewertete Sitzungen</span>
      </div>
      <div class="grid-2" style="gap:16px;">
        <div>
          <div class="muted" style="margin-bottom:6px;">Gesamtscore-Verlauf (KI-Schätzung 0–100 pro Sitzung)</div>
          ${chartHtml}
        </div>
        <div>
          <div class="muted" style="margin-bottom:6px;">Letzte Sitzungsberichte (klicken für A–G Vollbericht)</div>
          ${
            reports.length === 0
              ? `<p class="muted">Noch keine gespeicherten Sitzungsberichte.</p>`
              : `<div style="display:flex; flex-direction:column; gap:8px; max-height:170px; overflow-y:auto;">
                   ${reports
                     .slice(0, 6)
                     .map(
                       (r) => `
                     <button type="button" class="quiz-option v2-open-report" data-sid="${escV2(r.sessionId)}" style="display:flex; justify-content:space-between; align-items:center;">
                       <span><strong>${escV2(r.scenario || 'Gespräch')}</strong> · ${new Date(r.createdAt).toLocaleDateString('de-DE')}</span>
                       <span class="badge">${r.overallScore ?? '—'}/100 · ${r.measuredMetrics?.detectedMistakesCount ?? 0} Fehler</span>
                     </button>`
                     )
                     .join('')}
                 </div>`
          }
        </div>
      </div>
    </section>
  `;
}

export function bindAnalyticsV2Handlers(container) {
  container.querySelectorAll('.v2-open-report').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rep = (v2Session.reports || []).find((r) => r.sessionId === btn.dataset.sid);
      if (rep) showSessionReportModal(rep);
    });
  });
}

/* ============================================================================
   5. PERSONAL MEMORY REVIEW, EDIT, EXPORT & DELETION PANEL (IN SETTINGS)
   ============================================================================ */
function formatWeaknessesSummary(gw) {
  if (!gw) return '';
  if (Array.isArray(gw)) {
    return gw.map((w) => `${w.category || w} (${w.count || 1}×)`).join(', ');
  }
  if (typeof gw === 'object') {
    return Object.entries(gw)
      .map(([cat, info]) => `${cat} (${info?.count || 1}×)`)
      .join(', ');
  }
  return '';
}

export function renderMemorySettingsHtml() {
  if (!v2Session.authenticated || !v2Session.memory) return '';
  const mem = v2Session.memory;
  const id = mem.identity || {};
  const prof = mem.proficiency || {};
  const topics = Array.isArray(mem.interestsAndTopics) ? mem.interestsAndTopics.join(', ') : '';
  const objectives = Array.isArray(prof.objectives)
    ? prof.objectives
    : Array.isArray(id.learningObjectives)
      ? id.learningObjectives
      : [];
  const corrVal = String(prof.correctionIntensity || id.correctionIntensity || 'balanced');
  const corrMode = corrVal.includes('gentle') || corrVal.includes('Sanft')
    ? 'gentle'
    : corrVal.includes('strict') || corrVal.includes('Intensiv')
      ? 'strict'
      : 'balanced';
  const weaknesses = formatWeaknessesSummary(mem.grammarWeaknesses);
  const vocabCount = Array.isArray(mem.vocabularyLearned) ? mem.vocabularyLearned.length : 0;

  return `
    <section class="card" style="margin-top:16px;">
      <div class="card-header">
        <h2 class="card-title">🧠 Mein Langzeitgedächtnis (10-Kategorien-Profil)</h2>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-outline" id="v2-mem-export">💾 Gedächtnis exportieren</button>
          <button type="button" class="btn btn-sm btn-danger" id="v2-mem-clear">🗑️ Gedächtnis löschen</button>
        </div>
      </div>
      <p class="muted" style="margin-top:0;">Clara nutzt dieses strukturierte Gedächtnis, um Gespräche natürlich fortzusetzen. Du behältst jederzeit volle Kontrolle.</p>
      <form id="v2-mem-form" class="grid-2" style="gap:12px;">
        <label class="v2-field"><span>Bevorzugter Name</span><input type="text" id="v2-mem-name" value="${escV2(id.preferredName || '')}" /></label>
        <label class="v2-field"><span>Lernziele</span><input type="text" id="v2-mem-goals" value="${escV2(objectives.join(', '))}" /></label>
        <label class="v2-field"><span>Interessen &amp; Gesprächsthemen (kommagetrennt)</span><input type="text" id="v2-mem-topics" value="${escV2(topics)}" /></label>
        <label class="v2-field"><span>Gesprächsstil &amp; Korrekturintensität</span>
          <select id="v2-mem-corr">
            <option value="gentle" ${corrMode === 'gentle' ? 'selected' : ''}>Sanft (nur wichtige Fehler)</option>
            <option value="balanced" ${corrMode === 'balanced' ? 'selected' : ''}>Ausgewogen (Standard)</option>
            <option value="strict" ${corrMode === 'strict' ? 'selected' : ''}>Intensiv (alle Fehler &amp; Stil)</option>
          </select>
        </label>
        <div style="grid-column:1 / -1; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div class="muted">
            Gespeichert: <strong>${(mem.conversationSummaries || []).length}</strong> Sitzungszusammenfassungen · <strong>${vocabCount}</strong> Vokabeln · Erkannte Schwächen: ${escV2(weaknesses || 'noch keine')} · CEFR: ${escV2(prof.cefrLevel || prof.currentCefr || 'B1')}
          </div>
          <button type="submit" class="btn btn-sm btn-primary">💾 Gedächtnis speichern</button>
        </div>
      </form>
    </section>
  `;
}

export function bindMemorySettingsHandlers(container, rerender) {
  container.querySelector('#v2-mem-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const preferredName = container.querySelector('#v2-mem-name').value.trim();
    const goals = container
      .querySelector('#v2-mem-goals')
      .value.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const interests = container
      .querySelector('#v2-mem-topics')
      .value.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const correctionIntensity = container.querySelector('#v2-mem-corr').value;

    const res = await apiJson('/api/memory', {
      method: 'PATCH',
      body: JSON.stringify({
        identity: { preferredName },
        proficiency: { objectives: goals, correctionIntensity },
        interestsAndTopics: interests
      })
    });
    if (res.ok) {
      v2Session.memory = res.json.memory;
      v2Session.continuity = res.json.continuity;
      v2Callbacks.showToast?.('✅ Persönliches Gedächtnis aktualisiert.');
      rerender?.();
    }
  });

  container.querySelector('#v2-mem-export')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(v2Session.memory || {}, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deutschmeister-memory-${v2Session.user?.id || 'user'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    v2Callbacks.showToast?.('Gedächtnis als JSON exportiert.');
  });

  container.querySelector('#v2-mem-clear')?.addEventListener('click', async () => {
    const res = await apiJson('/api/memory', { method: 'DELETE' });
    if (res.ok) {
      v2Session.memory = res.json.memory;
      v2Session.continuity = res.json.continuity;
      v2Callbacks.showToast?.('🗑️ Langzeitgedächtnis zurückgesetzt.');
      rerender?.();
    }
  });
}

/* ============================================================================
   6. DEDICATED ADMINISTRATOR DASHBOARD (STRICTLY ADMIN-ONLY)
   ============================================================================ */
let adminTab = 'users';

export async function renderAdminDashboard(container) {
  if (!v2Session.authenticated || v2Session.user?.role !== 'admin') {
    container.innerHTML = `<div class="card"><h2>Zugriff verweigert</h2><p class="muted">Dieser Bereich ist nur für Administratoren freigegeben.</p></div>`;
    return;
  }

  container.innerHTML = `<div class="card"><p class="muted">Lade Administrator-Dashboard …</p></div>`;

  const [ovRes, usrRes, provRes, impRes, polRes, autoRes] = await Promise.all([
    apiJson('/api/admin/overview', { method: 'GET' }),
    apiJson('/api/admin/users', { method: 'GET' }),
    apiJson('/api/admin/providers', { method: 'GET' }),
    apiJson('/api/admin/improvements', { method: 'GET' }),
    apiJson('/api/admin/policies', { method: 'GET' }),
    apiJson('/api/admin/autonomy/status', { method: 'GET' })
  ]);

  const ov = ovRes.json || {};
  const users = usrRes.json?.users || [];
  const providers = provRes.json?.providers || [];
  const improvements = impRes.json?.improvements || [];
  const policies = polRes.json?.policies || {};
  const auto = autoRes.json || {};
  const aiSum = ov.aiUsageSummary || { todayCalls: 0, totalCalls: 0, todayTokens: 0, totalTokens: 0, totalCostUsd: 0 };
  const totalProvCalls = Math.max(1, providers.reduce((s, p) => s + (p.telemetry?.calls || 0), 0));

  container.innerHTML = `
    <div class="grid-4" style="margin-bottom:16px;">
      <div class="card"><div class="muted">Benutzerkonten</div><div class="kpi-value">${ov.userCount ?? users.length}</div><div class="muted">${ov.activeUserCount ?? users.filter((u) => u.active).length} aktiv</div></div>
      <div class="card"><div class="muted">KI-Anbieter</div><div class="kpi-value">${providers.filter((p) => p.configured).length} / ${providers.length}</div><div class="muted">konfiguriert</div></div>
      <div class="card"><div class="muted">KI-Nutzung (Heute / Gesamt)</div><div class="kpi-value">${aiSum.todayCalls} / ${aiSum.totalCalls}</div><div class="muted">${(aiSum.totalTokens || 0).toLocaleString('de-DE')} Tokens · ~$${Number(aiSum.totalCostUsd || 0).toFixed(4)}</div></div>
      <div class="card"><div class="muted">Autonomie &amp; Version</div><div class="kpi-value" style="font-size:1.1rem;">L${auto.autonomyLevel || 4} · v${escV2(auto.stableVersion || '3.2.0')}</div><div class="muted">${(auto.pendingApprovals || []).length} Freigaben · ${auto.learningStatus?.totalObservations || 0} Beobachtungen</div></div>
    </div>

    <div class="card">
      <div class="admin-tabs" role="tablist">
        <button type="button" class="auth-tab ${adminTab === 'users' ? 'active' : ''}" data-atab="users">👥 Benutzer &amp; Kontingente (${users.length})</button>
        <button type="button" class="auth-tab ${adminTab === 'access' ? 'active' : ''}" data-atab="access">🔐 Tab-Zugriff (7 Tabs)</button>
        <button type="button" class="auth-tab ${adminTab === 'providers' ? 'active' : ''}" data-atab="providers">🤖 KI-Provider &amp; Nutzung (${providers.length})</button>
        <button type="button" class="auth-tab ${adminTab === 'autonomy' ? 'active' : ''}" data-atab="autonomy">🧠 Autonomie (L${auto.autonomyLevel || 4})</button>
        <button type="button" class="auth-tab ${adminTab === 'improvements' ? 'active' : ''}" data-atab="improvements">🛠️ Verbesserungen &amp; Logs</button>
        <button type="button" class="auth-tab ${adminTab === 'policies' ? 'active' : ''}" data-atab="policies">🛡️ Richtlinien &amp; Backup</button>
      </div>

      ${
        adminTab === 'users'
          ? `
        <form id="admin-create-user" class="grid-4" style="margin:14px 0; padding:12px; background:var(--surface-2); border-radius:10px; align-items:end;">
          <label class="v2-field"><span>Name</span><input type="text" id="au-name" required placeholder="Max Mustermann" /></label>
          <label class="v2-field"><span>E-Mail</span><input type="email" id="au-email" required placeholder="max@beispiel.de" /></label>
          <label class="v2-field"><span>Start-Passwort</span><input type="password" id="au-pass" required minlength="8" placeholder="Mind. 8 Zeichen" /></label>
          <div style="display:flex; gap:6px; align-items:end;">
            <label class="v2-field" style="flex:1;"><span>CEFR</span><select id="au-level" aria-label="CEFR Niveau"><option value="A1">A1</option><option value="A2">A2</option><option value="B1" selected>B1</option><option value="B2">B2</option><option value="C1">C1</option><option value="C2">C2</option></select></label>
            <button type="submit" class="btn btn-sm btn-primary">+ Anlegen</button>
          </div>
        </form>
        <div class="table-scroll">
          <table class="v2-table">
            <thead><tr><th>Name</th><th>E-Mail / Rolle</th><th>CEFR</th><th>Status</th><th>KI-Nutzung &amp; Tageslimit (0 = ∞)</th><th>Aktionen</th></tr></thead>
            <tbody>
              ${users
                .map((u) => {
                  const us = u.usage || { aiEnabled: true, dailyAiCallsLimit: 100, todayCalls: 0, totalCalls: 0, totalTokens: 0 };
                  const pct = us.dailyAiCallsLimit > 0 ? Math.min(100, Math.round((us.todayCalls / us.dailyAiCallsLimit) * 100)) : 0;
                  const barCls = pct >= 95 ? 'danger' : pct >= 75 ? 'warn' : '';
                  return `
                <tr>
                  <td><strong>${escV2(u.displayName || u.preferredName || u.name || u.email)}</strong></td>
                  <td><div>${escV2(u.email)}</div><span class="badge" style="margin-top:3px;">${escV2(u.role)}</span></td>
                  <td>
                    <select class="au-level-sel" data-uid="${escV2(u.id)}">
                      ${['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((lv) => `<option value="${lv}" ${u.cefrLevel === lv ? 'selected' : ''}>${lv}</option>`).join('')}
                    </select>
                  </td>
                  <td><span class="badge ${u.active ? 'badge-accent' : 'badge-danger'}">${u.active ? 'Aktiv' : 'Deaktiviert'}</span></td>
                  <td style="min-width:215px;">
                    <div style="font-size:0.8rem;"><strong>${us.todayCalls}</strong> / ${us.dailyAiCallsLimit > 0 ? us.dailyAiCallsLimit : '∞'} heute · ${us.totalCalls} gesamt (${(us.totalTokens || 0).toLocaleString('de-DE')} Tok.)</div>
                    <div class="usage-bar"><div class="usage-bar-fill ${barCls}" style="width:${us.dailyAiCallsLimit > 0 ? pct : 0}%;"></div></div>
                    <div style="display:flex; gap:4px; align-items:center; margin-top:6px; flex-wrap:wrap;">
                      <input type="number" class="admin-limit-input au-limit-inp" data-uid="${escV2(u.id)}" min="0" max="100000" value="${us.dailyAiCallsLimit}" title="Tageslimit (0 = unbegrenzt)" aria-label="Tageslimit" />
                      <button type="button" class="btn btn-sm btn-primary au-save-limit" data-uid="${escV2(u.id)}" title="Limit speichern">💾</button>
                      <button type="button" class="btn btn-sm ${us.aiEnabled !== false ? 'btn-outline' : 'btn-danger'} au-toggle-ai" data-uid="${escV2(u.id)}" data-ai="${us.aiEnabled !== false ? '1' : '0'}">${us.aiEnabled !== false ? '⚡ KI An' : '⏸ KI Aus'}</button>
                      <button type="button" class="btn btn-sm btn-outline au-reset-today" data-uid="${escV2(u.id)}" title="Heutige Nutzung auf 0 setzen">Reset 0</button>
                    </div>
                  </td>
                  <td style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm btn-outline au-toggle" data-uid="${escV2(u.id)}" data-active="${u.active ? '1' : '0'}">${u.active ? 'Deaktivieren' : 'Aktivieren'}</button>
                    <button type="button" class="btn btn-sm btn-outline au-inspect" data-uid="${escV2(u.id)}">Profil</button>
                    <button type="button" class="btn btn-sm btn-outline au-backup" data-uid="${escV2(u.id)}">Backup</button>
                    <button type="button" class="btn btn-sm btn-outline au-reset-code" data-uid="${escV2(u.id)}">🔑 Reset-Code</button>
                  </td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        <div id="admin-user-inspector" style="margin-top:12px;"></div>`
          : adminTab === 'access'
            ? `
        <div style="margin:12px 0 10px;">
          <p class="muted" style="margin:0;">Steuere für jedes Benutzerkonto individuell, welche der <strong>7 Hauptbereiche</strong> sichtbar und per API zugänglich sind. Änderungen gelten sofort (Frontend &amp; Backend-Autorisierung). Administratoren behalten stets Vollzugriff.</p>
        </div>
        <div class="table-scroll">
          <table class="v2-table access-matrix-table">
            <thead>
              <tr>
                <th>Benutzer</th>
                ${ALL_APP_TABS.map((t) => `<th title="${escV2(TAB_LABELS[t])}">${escV2(TAB_LABELS[t])}</th>`).join('')}
                <th>Vorlagen &amp; Speichern</th>
              </tr>
            </thead>
            <tbody>
              ${users
                .map((u) => {
                  const isRowAdmin = u.role === 'admin';
                  const allowed = new Set(Array.isArray(u.allowedTabs) ? u.allowedTabs : ALL_APP_TABS);
                  return `
                <tr data-perm-uid="${escV2(u.id)}">
                  <td>
                    <strong>${escV2(u.preferredName || u.username || u.email)}</strong>
                    <div class="muted" style="font-size:0.74rem;">${escV2(u.email)} · ${isRowAdmin ? 'Admin (immer voll)' : `${allowed.size}/7 aktiv`}</div>
                  </td>
                  ${ALL_APP_TABS.map(
                    (tabId) => `
                    <td style="text-align:center;">
                      <input type="checkbox" class="au-tab-chk" data-uid="${escV2(u.id)}" data-tab="${escV2(tabId)}" ${isRowAdmin || allowed.has(tabId) ? 'checked' : ''} ${isRowAdmin ? 'disabled' : ''} aria-label="${escV2(TAB_LABELS[tabId])} für ${escV2(u.email)}" />
                    </td>`
                  ).join('')}
                  <td style="min-width:210px;">
                    ${
                      isRowAdmin
                        ? `<span class="badge badge-accent">Admin-Vollzugriff</span>`
                        : `<div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                             <select class="au-preset-sel" data-uid="${escV2(u.id)}" aria-label="Zugriffs-Vorlage" style="padding:4px 6px; font-size:0.78rem; width:auto;">
                               <option value="">Vorlage …</option>
                               <option value="full">Alle 7 Tabs</option>
                               <option value="core_study">Kern-Lernen (4)</option>
                               <option value="exam_focus">Prüfungsfokus (5)</option>
                               <option value="live_tutor">Live-Tutor (5)</option>
                             </select>
                             <button type="button" class="btn btn-sm btn-primary au-save-perms" data-uid="${escV2(u.id)}">💾 Speichern</button>
                             <button type="button" class="btn btn-sm btn-outline au-reset-perms" data-uid="${escV2(u.id)}" title="Standardrechte (alle 7 Tabs) wiederherstellen">↺ Standard</button>
                           </div>`
                    }
                  </td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`
          : adminTab === 'providers'
            ? `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin:10px 0;">
          <p class="muted" style="margin:0;">Persistente KI-Nutzung pro Anbieter (Heute / Gesamt, Tokens, Latenz &amp; geschätzte Kosten). API-Schlüssel bleiben serverseitig geschützt.</p>
          <button type="button" id="ap-reset-usage" class="btn btn-sm btn-outline">🔄 Nutzungszähler zurücksetzen</button>
        </div>
        <div class="table-scroll">
          <table class="v2-table">
            <thead><tr><th>Anbieter</th><th>Modell</th><th>Status</th><th>Aufrufe (Heute / Gesamt)</th><th>Tokens</th><th>Ø Latenz</th><th>Fehler</th><th>Kosten</th><th>Aktionen</th></tr></thead>
            <tbody>
              ${providers
                .map((p) => {
                  const t = p.telemetry || {};
                  const sharePct = t.calls ? Math.round((t.calls / totalProvCalls) * 100) : 0;
                  return `
                <tr>
                  <td><strong>${escV2(p.name)}</strong><div class="muted" style="font-size:0.74rem;">${escV2(p.region)} · Prio ${p.priority} · DE ${p.germanQualityScore ?? '—'}/100</div></td>
                  <td><code>${escV2(p.model)}</code></td>
                  <td><span class="badge ${p.configured && p.enabled ? 'badge-accent' : ''}">${p.configured ? (p.enabled ? 'Aktiv' : 'Deaktiviert') : 'Key fehlt'}</span></td>
                  <td style="min-width:135px;">
                    <div><strong>${t.todayCalls || 0}</strong> / ${t.calls || 0} <span class="muted">(${sharePct}%)</span></div>
                    <div class="usage-bar"><div class="usage-bar-fill" style="width:${sharePct}%;"></div></div>
                  </td>
                  <td>${(t.totalTokens || 0).toLocaleString('de-DE')}</td>
                  <td>${t.avgLatencyMs ? `${t.avgLatencyMs}ms` : '—'}</td>
                  <td>${t.errorRate != null ? `${Math.round(t.errorRate)}%` : '0%'}</td>
                  <td>$${Number(t.estimatedCostUsd || 0).toFixed(4)}</td>
                  <td style="display:flex; gap:6px;">
                    <button type="button" class="btn btn-sm btn-outline ap-toggle" data-pid="${escV2(p.id)}" data-enabled="${p.enabled ? '1' : '0'}">${p.enabled ? 'Aus' : 'An'}</button>
                    <button type="button" class="btn btn-sm btn-primary ap-test" data-pid="${escV2(p.id)}" ${!p.configured ? 'disabled title="Zuerst API-Key setzen"' : ''}>Test</button>
                  </td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        <div id="admin-provider-test-out" class="muted" style="margin-top:10px;"></div>`
            : adminTab === 'improvements'
              ? `
        <h3 style="margin-top:12px;">Kontrollierte Verbesserungs-Warteschlange (Admin-Freigabe erforderlich)</h3>
        ${
          improvements.length === 0
            ? `<p class="muted">Noch keine Verbesserungs-Einträge vorhanden.</p>`
            : `<div style="display:flex; flex-direction:column; gap:8px;">
                 ${improvements
                   .slice(0, 12)
                   .map((item) => {
                     const st = item.validationStatus || item.status || 'pending_review';
                     const stLabel = st === 'pending_review' ? 'Offen' : st === 'approved' ? 'Freigegeben' : st === 'rejected' ? 'Abgelehnt' : st;
                     const title = item.issueSummary || item.title || item.category || item.scope || 'Verbesserungsvorschlag';
                     const detail = item.proposedChange || item.rootCause || item.rationale || item.details || '';
                     return `
                   <div style="padding:10px; border:1px solid var(--border); border-radius:10px; display:flex; justify-content:space-between; gap:10px; align-items:center; flex-wrap:wrap;">
                     <div style="min-width:220px; flex:1;">
                       <strong>${escV2(title)}</strong> <span class="badge ${st === 'approved' ? 'badge-accent' : st === 'rejected' ? 'badge-danger' : ''}">${escV2(stLabel)}</span>
                       ${detail ? `<div class="muted" style="margin-top:3px;">${escV2(detail)}</div>` : ''}
                     </div>
                     ${
                       st === 'pending_review'
                         ? `<div style="display:flex; gap:6px;">
                              <button type="button" class="btn btn-sm btn-accent aimp-act" data-iid="${escV2(item.id)}" data-status="approved">Freigeben</button>
                              <button type="button" class="btn btn-sm btn-outline aimp-act" data-iid="${escV2(item.id)}" data-status="rejected">Ablehnen</button>
                            </div>`
                         : ''
                     }
                   </div>`;
                   })
                   .join('')}
               </div>`
        }
        <h3 style="margin-top:16px;">Letzte Systemfehler (${(ov.recentErrors || []).length})</h3>
        ${
          (ov.recentErrors || []).length === 0
            ? `<p class="muted">Keine Systemfehler aufgezeichnet.</p>`
            : `<pre class="v2-log-pre">${escV2(JSON.stringify((ov.recentErrors || []).slice(-6), null, 2))}</pre>`
        }`
              : adminTab === 'autonomy'
                ? `
        <div style="margin-top:14px; display:flex; flex-direction:column; gap:14px;">
          <div class="grid-4">
            <div class="card"><div class="muted">Lern-Engine</div><div class="kpi-value" style="font-size:1.1rem;">${auto.learningStatus?.operational ? '🟢 Aktiv' : '⚪ Aus'}</div><div class="muted">${auto.learningStatus?.totalObservations || 0} Beobachtungen · ${auto.learningStatus?.injectionAttemptsBlocked || 0} Injections blockiert</div></div>
            <div class="card"><div class="muted">Performance-Baseline</div><div class="kpi-value" style="font-size:1.1rem;">${auto.baseline?.errorRatePct ?? 0}% Fehler</div><div class="muted">Voice: ${auto.baseline?.avgVoiceLatencyMs || 0}ms · Rating: ${auto.baseline?.avgFeedbackRating || 0}/5</div></div>
            <div class="card"><div class="muted">Adaptive Intelligenz</div><div class="kpi-value" style="font-size:1.1rem;">Cfg v${auto.adaptiveConfig?.configVersion || 1}</div><div class="muted">${auto.adaptiveConfig?.promptDirectivesCount || 0} Regeln · Timing: ${escV2(auto.adaptiveConfig?.runtimeParams?.defaultResponseTiming || 'normal')}</div></div>
            <div class="card"><div class="muted">GitHub &amp; Drive Sync</div><div class="kpi-value" style="font-size:1.1rem;">${auto.manifest?.exists ? '✅ Manifest' : '⚠️ Fehlt'}</div><div class="muted">Approved: ${auto.manifest?.approvedCount || 0} · Rollbacks: ${auto.manifest?.rollbacksCount || 0}</div></div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:end; padding:12px; background:var(--surface-2); border-radius:10px;">
            <label class="v2-field" style="min-width:260px; flex:1;">
              <span>Autonomie-Stufe (Level 1–5)</span>
              <select id="admin-autonomy-level">
                ${(auto.availableLevels || []).map((lv) => `<option value="${lv.level}" ${lv.level === auto.autonomyLevel ? 'selected' : ''}>Level ${lv.level} — ${escV2(lv.name)}: ${escV2(lv.description)}</option>`).join('')}
              </select>
            </label>
            <button type="button" id="btn-save-autonomy-level" class="btn btn-primary">Stufe speichern</button>
            <button type="button" id="btn-run-autonomy-cycle" class="btn btn-accent">⚡ Autonomen Zyklus starten</button>
            <button type="button" id="btn-autonomy-rollback" class="btn btn-danger">↩️ Rollback (Stabile Version)</button>
          </div>

          <div>
            <h3>Ausstehende Freigaben (${(auto.pendingApprovals || []).length}) &amp; Vorschläge (${(auto.proposals || []).length})</h3>
            ${
              (auto.proposals || []).length === 0
                ? `<p class="muted">Noch keine autonomen Vorschläge erzeugt. Das System lernt kontinuierlich im Hintergrund.</p>`
                : `<div class="v2-list">${(auto.proposals || []).slice(0, 12).map((p) => `
                    <div class="v2-list-item">
                      <div>
                        <strong>${escV2(p.title)}</strong> <span class="badge">${escV2(p.riskLevel)}</span> <span class="badge">${escV2(p.status)}</span>
                        <div class="muted">${escV2(p.rootCause)} · Evidenz: ${p.evidenceCount || 0} · Branch: <code>${escV2(p.branchName || '—')}</code></div>
                      </div>
                      ${
                        p.status === 'pending_approval'
                          ? `<div style="display:flex; gap:6px;"><button type="button" class="btn btn-sm btn-primary auto-prop-act" data-pid="${escV2(p.id)}" data-dec="approve">Freigeben &amp; Deployen</button><button type="button" class="btn btn-sm btn-danger auto-prop-act" data-pid="${escV2(p.id)}" data-dec="reject">Ablehnen</button></div>`
                          : `<span class="muted">${escV2(p.deployedAt || p.createdAt || '')}</span>`
                      }
                    </div>`).join('')}</div>`
            }
          </div>

          <div>
            <h3>Deployments (${(auto.deployments || []).length}) &amp; Rollbacks (${(auto.rollbacks || []).length})</h3>
            <div class="muted">Letzter Testlauf: ${auto.lastTestRun ? `${auto.lastTestRun.passed ? '✅ PASS' : '❌ FAIL'} (${auto.lastTestRun.durationMs}ms, ${(auto.lastTestRun.checks || []).length} Checks)` : 'Noch kein Testlauf'} · Drive Recovery Package: <code>${escV2(auto.driveSync?.packagePath || 'Logs/Backups/drive-improvement-package.json')}</code></div>
          </div>
        </div>`
                : `
        <form id="admin-policies-form" style="margin-top:12px; display:flex; flex-direction:column; gap:12px; max-width:520px;">
          <label class="v2-field"><span>Registrierungsmodus</span>
            <select id="apol-reg">
              <option value="admin_only" ${policies.registrationMode !== 'open' ? 'selected' : ''}>Nur durch Administrator (empfohlen)</option>
              <option value="open" ${policies.registrationMode === 'open' ? 'selected' : ''}>Offene Selbstregistrierung</option>
            </select>
          </label>
          <label class="v2-field"><span>Aufbewahrungsfrist für Logs &amp; Berichte (Tage)</span>
            <input type="number" id="apol-ret" min="7" max="3650" value="${policies.conversationRetentionDays || policies.retentionDays || 365}" />
          </label>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary">Richtlinien speichern</button>
            <button type="button" id="admin-system-backup" class="btn btn-outline">💾 System-Backup exportieren (JSON)</button>
          </div>
        </form>
        <div class="muted" style="margin-top:12px;">Speicherpfad: <code>${escV2(ov.storageRoot || 'Tutor/Logs')}</code></div>`
      }
    </div>
  `;

  container.querySelectorAll('[data-atab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      adminTab = btn.dataset.atab;
      renderAdminDashboard(container);
    });
  });

  container.querySelector('#admin-create-user')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiJson('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        name: container.querySelector('#au-name').value.trim(),
        email: container.querySelector('#au-email').value.trim(),
        password: container.querySelector('#au-pass').value,
        cefrLevel: container.querySelector('#au-level').value
      })
    });
    v2Callbacks.showToast?.(res.ok ? '✅ Benutzer angelegt.' : res.json.error || 'Fehler beim Anlegen.');
    if (res.ok) renderAdminDashboard(container);
  });

  container.querySelectorAll('.au-level-sel').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(sel.dataset.uid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ cefrLevel: sel.value })
      });
      if (res.ok) v2Callbacks.showToast?.(`CEFR-Niveau auf ${sel.value} aktualisiert.`);
    });
  });

  container.querySelectorAll('.au-toggle').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextActive = btn.dataset.active !== '1';
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(btn.dataset.uid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: nextActive })
      });
      v2Callbacks.showToast?.(res.ok ? (nextActive ? 'Konto aktiviert.' : 'Konto deaktiviert & Sitzungen widerrufen.') : res.json.error || 'Fehler.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.au-inspect').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(btn.dataset.uid)}`, { method: 'GET' });
      const box = container.querySelector('#admin-user-inspector');
      if (box && res.ok) {
        const d = res.json;
        box.innerHTML = `
          <div class="correction-card" style="border-left-color:var(--primary);">
            <strong>Benutzer-Profil: ${escV2(d.user?.displayName || d.user?.name || d.user?.email)} (${escV2(d.user?.email)})</strong>
            <div class="muted">CEFR: ${escV2(d.user?.cefrLevel)} · Sitzungsberichte: ${(d.reports || []).length} · Interessen: ${escV2((d.memory?.interestsAndTopics || []).join(', ') || '—')} · Grammatik-Schwächen: ${escV2(formatWeaknessesSummary(d.memory?.grammarWeaknesses) || '—')}</div>
          </div>`;
      }
    });
  });

  container.querySelectorAll('.au-backup').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(btn.dataset.uid)}/backup`, { method: 'POST' });
      v2Callbacks.showToast?.(res.ok ? `✅ Backup erstellt (${res.json.backup?.fileName || res.json.backup?.filename || 'gespeichert'}).` : 'Backup fehlgeschlagen.');
    });
  });

  container.querySelectorAll('.au-save-limit').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const inp = container.querySelector(`.au-limit-inp[data-uid="${uid}"]`);
      const dailyAiCallsLimit = Math.max(0, Number(inp?.value || 0));
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(uid)}/usage`, {
        method: 'PATCH',
        body: JSON.stringify({ dailyAiCallsLimit })
      });
      v2Callbacks.showToast?.(res.ok ? `✅ Tageslimit auf ${dailyAiCallsLimit === 0 ? 'Unbegrenzt' : dailyAiCallsLimit} gesetzt.` : 'Fehler beim Speichern.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.au-toggle-ai').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const nextAi = btn.dataset.ai !== '1';
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(uid)}/usage`, {
        method: 'PATCH',
        body: JSON.stringify({ aiEnabled: nextAi })
      });
      v2Callbacks.showToast?.(res.ok ? (nextAi ? '⚡ KI-Zugang aktiviert.' : '⏸ KI-Zugang pausiert.') : 'Fehler.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.au-reset-today').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(uid)}/usage`, {
        method: 'PATCH',
        body: JSON.stringify({ resetToday: true })
      });
      v2Callbacks.showToast?.(res.ok ? '↺ Heutige Nutzung zurückgesetzt.' : 'Fehler.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.au-save-perms').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const checks = Array.from(container.querySelectorAll(`.au-tab-chk[data-uid="${uid}"]`));
      const allowedTabs = checks.filter((c) => c.checked).map((c) => c.dataset.tab);
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(uid)}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ allowedTabs })
      });
      v2Callbacks.showToast?.(res.ok ? `🔐 Tab-Zugriff gespeichert (${allowedTabs.length}/7 aktiv).` : res.json?.error || 'Fehler.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.au-preset-sel').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const uid = sel.dataset.uid;
      const tabPreset = sel.value;
      if (!tabPreset) return;
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(uid)}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ tabPreset })
      });
      v2Callbacks.showToast?.(res.ok ? '🔐 Zugriffs-Vorlage angewendet.' : res.json?.error || 'Fehler.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.au-reset-perms').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(uid)}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ resetDefault: true })
      });
      v2Callbacks.showToast?.(res.ok ? '↺ Standard-Berechtigungen (alle 7 Tabs) wiederhergestellt.' : res.json?.error || 'Fehler.');
      if (res.ok) renderAdminDashboard(container);
    });
  });

  container.querySelector('#ap-reset-usage')?.addEventListener('click', async () => {
    const res = await apiJson('/api/admin/providers/reset-usage', { method: 'POST' });
    v2Callbacks.showToast?.(res.ok ? '🔄 Provider-Nutzungszähler zurückgesetzt.' : 'Fehler.');
    if (res.ok) renderAdminDashboard(container);
  });

  container.querySelectorAll('.au-reset-code').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await apiJson(`/api/admin/users/${encodeURIComponent(btn.dataset.uid)}/reset-code`, { method: 'POST' });
      const box = container.querySelector('#admin-user-inspector');
      if (res.ok && res.json.code && box) {
        box.innerHTML = `
          <div class="correction-card" style="border-left-color:var(--warning);">
            <strong>🔑 Einmaliger Passwort-Reset-Code für ${escV2(res.json.email)}</strong>
            <div style="margin:6px 0;"><code style="font-size:0.95rem; user-select:all;">${escV2(res.json.code)}</code></div>
            <div class="muted">30 Minuten gültig (bis ${escV2(new Date(res.json.expiresAt).toLocaleTimeString('de-DE'))}). Nur privat an den Benutzer weitergeben.</div>
          </div>`;
        v2Callbacks.showToast?.('🔑 Einmaliger Reset-Code erstellt.');
      } else {
        v2Callbacks.showToast?.(res.json?.error || 'Reset-Code konnte nicht erstellt werden.');
      }
    });
  });

  container.querySelectorAll('.ap-toggle').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const enabled = btn.dataset.enabled !== '1';
      await apiJson(`/api/admin/providers/${encodeURIComponent(btn.dataset.pid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled })
      });
      renderAdminDashboard(container);
    });
  });

  container.querySelectorAll('.ap-test').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const out = container.querySelector('#admin-provider-test-out');
      if (out) out.textContent = `Teste ${btn.dataset.pid} …`;
      const res = await apiJson(`/api/admin/providers/${encodeURIComponent(btn.dataset.pid)}/test`, { method: 'POST' });
      if (out) {
        out.textContent = res.ok && res.json.ok
          ? `✅ ${btn.dataset.pid}: Verbunden (${res.json.latencyMs}ms)`
          : `⚠️ ${btn.dataset.pid}: ${res.json.error || 'Nicht erreichbar / Key fehlt'}`;
      }
    });
  });

  container.querySelectorAll('.aimp-act').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiJson(`/api/admin/improvements/${encodeURIComponent(btn.dataset.iid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: btn.dataset.status })
      });
      renderAdminDashboard(container);
    });
  });

  container.querySelector('#btn-save-autonomy-level')?.addEventListener('click', async () => {
    const lvl = Number(container.querySelector('#admin-autonomy-level')?.value || 4);
    const res = await apiJson('/api/admin/autonomy/level', { method: 'PATCH', body: JSON.stringify({ level: lvl }) });
    v2Callbacks.showToast?.(res.ok ? `✅ Autonomie-Stufe auf Level ${lvl} gesetzt.` : 'Fehler beim Speichern.');
    if (res.ok) renderAdminDashboard(container);
  });

  container.querySelector('#btn-run-autonomy-cycle')?.addEventListener('click', async () => {
    v2Callbacks.showToast?.('⚡ Autonomer Verbesserungszyklus läuft …');
    const res = await apiJson('/api/admin/autonomy/run-cycle', { method: 'POST', body: JSON.stringify({ runFullTests: true }) });
    v2Callbacks.showToast?.(res.ok ? `✅ Zyklus abgeschlossen (${res.json?.report?.deployedIds?.length || 0} deployed, ${res.json?.report?.pendingApprovalIds?.length || 0} offen).` : 'Zyklus fehlgeschlagen.');
    renderAdminDashboard(container);
  });

  container.querySelector('#btn-autonomy-rollback')?.addEventListener('click', async () => {
    const res = await apiJson('/api/admin/autonomy/rollback', { method: 'POST', body: JSON.stringify({ reason: 'manual_admin_rollback' }) });
    v2Callbacks.showToast?.(res.ok ? '↩️ Rollback auf letzte stabile Konfiguration ausgeführt.' : 'Rollback fehlgeschlagen.');
    renderAdminDashboard(container);
  });

  container.querySelectorAll('.auto-prop-act').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await apiJson(`/api/admin/autonomy/proposals/${encodeURIComponent(btn.dataset.pid)}/${encodeURIComponent(btn.dataset.dec)}`, { method: 'POST', body: JSON.stringify({}) });
      v2Callbacks.showToast?.(res.ok ? `✅ Vorschlag ${btn.dataset.dec === 'approve' ? 'freigegeben & deployed' : 'abgelehnt'}.` : 'Aktion fehlgeschlagen.');
      renderAdminDashboard(container);
    });
  });

  container.querySelector('#admin-policies-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiJson('/api/admin/policies', {
      method: 'PATCH',
      body: JSON.stringify({
        registrationMode: container.querySelector('#apol-reg').value,
        retentionDays: Number(container.querySelector('#apol-ret').value)
      })
    });
    v2Callbacks.showToast?.(res.ok ? '✅ Richtlinien gespeichert.' : 'Fehler beim Speichern.');
  });

  container.querySelector('#admin-system-backup')?.addEventListener('click', () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      overview: ov,
      users,
      providers: providers.map(({ id, name, model, enabled, configured, priority, telemetry }) => ({
        id, name, model, enabled, configured, priority, telemetry
      })),
      improvements,
      policies
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deutschmeister-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    v2Callbacks.showToast?.('💾 System-Backup als JSON exportiert.');
  });
}
