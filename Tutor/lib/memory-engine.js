/**
 * DeutschMeister AI 2.0 — 10-Category Persistent User Memory & Continuity Engine
 *
 * Strictly isolated per userId inside Logs/Users/<User_ID>/
 * Categories:
 * 1. identity (preferredName, nativeLang, roleOrProfession)
 * 2. proficiency (cefrLevel, objectives, conversationStyle, correctionIntensity, mainDifficulties)
 * 3. conversationSummaries (rolling structured summaries + open threads)
 * 4. interestsAndTopics (recurring interests & enjoyed subjects)
 * 5. vocabularyLearned (de, en, ar, exampleDe, synonyms, collocations, grammarInfo, learnedAt, revisionStatus)
 * 6. grammarWeaknesses (category -> { count, examples, tipDe, status })
 * 7. repeatedMistakes (cross-session recurring mistakes with occurrenceCount & isRecurring)
 * 8. pronunciationObservations
 * 9. previousRecommendations
 * 10. progressAndAchievements (sessionsCompleted, totalTurns, xp, skillTrends, badges)
 */
import { readUserRecord, writeUserRecord, logSystemEvent } from './storage.js';

export function createDefaultMemory(user = {}) {
  return {
    schemaVersion: '2.0.0',
    identity: {
      preferredName: user.preferredName || '',
      nativeLang: user.helpLang === 'ar' ? 'Arabisch' : user.helpLang === 'en' ? 'Englisch' : '',
      roleOrProfession: ''
    },
    proficiency: {
      cefrLevel: user.cefrLevel || 'B1',
      objectives: user.learningGoal ? [user.learningGoal] : [],
      conversationStyle: 'natürlich & ausgewogen',
      correctionIntensity: 'ausgewogen (wichtige Fehler erklären, Gesprächsfluss bewahren)',
      mainDifficulties: []
    },
    conversationSummaries: [],
    interestsAndTopics: [],
    vocabularyLearned: [],
    grammarWeaknesses: {},
    repeatedMistakes: [],
    pronunciationObservations: [],
    previousRecommendations: [],
    progressAndAchievements: {
      sessionsCompleted: 0,
      totalTurns: 0,
      lastEstimatedCefr: user.cefrLevel || 'B1',
      achievements: [],
      skillSnapshots: []
    },
    updatedAt: new Date().toISOString()
  };
}

export async function getUserMemory(userId, fallbackUser = {}) {
  const saved = await readUserRecord(userId, 'profile', 'memory.json', null);
  if (!saved) {
    const fresh = createDefaultMemory(fallbackUser);
    await writeUserRecord(userId, 'profile', 'memory.json', fresh);
    return fresh;
  }
  const base = createDefaultMemory(fallbackUser);
  return {
    ...base,
    ...saved,
    identity: { ...base.identity, ...(saved.identity || {}) },
    proficiency: { ...base.proficiency, ...(saved.proficiency || {}) },
    progressAndAchievements: { ...base.progressAndAchievements, ...(saved.progressAndAchievements || {}) }
  };
}

export async function saveUserMemory(userId, memory) {
  const next = {
    ...memory,
    updatedAt: new Date().toISOString()
  };
  await writeUserRecord(userId, 'profile', 'memory.json', next);
  // Sync mirrored per-user folders so local Logs/Users/<User_ID>/ is always complete
  await Promise.all([
    writeUserRecord(userId, 'mistakes', 'mistakes.json', next.repeatedMistakes || []),
    writeUserRecord(userId, 'vocabulary', 'vocabulary.json', next.vocabularyLearned || []),
    writeUserRecord(userId, 'recommendations', 'recommendations.json', next.previousRecommendations || []),
    writeUserRecord(userId, 'learningHistory', 'history.json', next.conversationSummaries || [])
  ]);
  return next;
}

export async function patchUserMemory(userId, patch, actorUserId) {
  const current = await getUserMemory(userId);
  const next = { ...current };
  if (patch.identity && typeof patch.identity === 'object') {
    next.identity = {
      preferredName: String(patch.identity.preferredName ?? current.identity.preferredName).trim().slice(0, 80),
      nativeLang: String(patch.identity.nativeLang ?? current.identity.nativeLang).trim().slice(0, 60),
      roleOrProfession: String(patch.identity.roleOrProfession ?? current.identity.roleOrProfession).trim().slice(0, 120)
    };
  }
  if (patch.proficiency && typeof patch.proficiency === 'object') {
    next.proficiency = {
      ...current.proficiency,
      ...(patch.proficiency.cefrLevel ? { cefrLevel: patch.proficiency.cefrLevel } : {}),
      ...(Array.isArray(patch.proficiency.objectives) ? { objectives: patch.proficiency.objectives.slice(0, 8) } : {}),
      ...(typeof patch.proficiency.conversationStyle === 'string' ? { conversationStyle: patch.proficiency.conversationStyle.slice(0, 120) } : {}),
      ...(typeof patch.proficiency.correctionIntensity === 'string' ? { correctionIntensity: patch.proficiency.correctionIntensity.slice(0, 120) } : {}),
      ...(Array.isArray(patch.proficiency.mainDifficulties) ? { mainDifficulties: patch.proficiency.mainDifficulties.slice(0, 10) } : {})
    };
  }
  if (Array.isArray(patch.interestsAndTopics)) {
    next.interestsAndTopics = Array.from(new Set(patch.interestsAndTopics.map((t) => String(t).trim()).filter(Boolean))).slice(0, 20);
  }
  if (Array.isArray(patch.pronunciationObservations)) {
    next.pronunciationObservations = patch.pronunciationObservations.slice(0, 20);
  }
  const saved = await saveUserMemory(userId, next);
  await logSystemEvent({ actorUserId, action: 'memory_updated', targetType: 'user_memory', targetId: userId });
  return saved;
}

export async function deleteUserMemory(userId, actorUserId, fallbackUser = {}) {
  const fresh = createDefaultMemory(fallbackUser);
  const saved = await saveUserMemory(userId, fresh);
  await logSystemEvent({ actorUserId, action: 'memory_cleared', targetType: 'user_memory', targetId: userId });
  return saved;
}

/**
 * Extracts lightweight personal signals from user transcript turns (preferred name, interests/topics)
 * without storing sensitive personal data (no IDs, passwords, financial/medical records).
 */
export function extractSignalsFromTurns(userTurns = []) {
  const joined = userTurns.join(' ');
  let detectedName = '';
  const nameMatch = joined.match(/\b(?:ich heiße|ich bin|mein name ist|nenn mich|du kannst mich)\s+([A-ZÄÖÜ][a-zäöüß]{1,24})\b/);
  if (nameMatch) {
    const candidate = nameMatch[1];
    const notNames = new Set(['Student', 'Ingenieur', 'Arzt', 'Lehrer', 'Entwickler', 'Berater', 'Manager', 'Deutsch', 'Müde', 'Froh', 'Fertig', 'Sicher', 'Hier']);
    if (!notNames.has(candidate)) detectedName = candidate;
  }

  const topicMatchers = [
    { re: /vorstellungsgespräch|bewerbung|karriere|beruf|job|gehalt|projekt|chef|arbeit/i, label: 'Beruf & Karriere' },
    { re: /künstliche intelligenz|\bki\b|software|programmieren|technologie|sap|daten|computer/i, label: 'Technologie & KI' },
    { re: /reise|urlaub|flug|stadt|land|deutschland|berlin|münchen|wien|zürich/i, label: 'Reisen & Kultur' },
    { re: /wirtschaft|finanzen|markt|unternehmen|investieren|geld/i, label: 'Wirtschaft & Finanzen' },
    { re: /wissenschaft|studium|universität|bildung|lernen|prüfung|goethe|telc/i, label: 'Bildung & Prüfungen' },
    { re: /sport|musik|film|buch|kochen|hobby|freizeit|wochenende/i, label: 'Freizeit & Hobbys' },
    { re: /gesellschaft|politik|umwelt|klima|nachrichten|zukunft/i, label: 'Gesellschaft & Zeitgeschehen' }
  ];
  const topics = topicMatchers.filter((m) => m.re.test(joined)).map((m) => m.label);

  return { detectedName, topics };
}

/**
 * Builds compact, privacy-minimized continuity context for Clara's system prompt
 * and a natural German session opener (never replaying full raw historical transcripts).
 */
export function buildContinuityContext(memory, user = {}) {
  const name = memory.identity?.preferredName || user.preferredName || '';
  const summaries = Array.isArray(memory.conversationSummaries) ? memory.conversationSummaries : [];
  const lastSession = summaries[0] || null;
  const isFirstSession = summaries.length === 0;
  const topWeaknesses = Object.entries(memory.grammarWeaknesses || {})
    .sort((a, b) => (b[1].count || 0) - (a[1].count || 0))
    .slice(0, 4)
    .map(([cat, info]) => `${cat} (${info.count}×)`);
  const recurringMistakes = (memory.repeatedMistakes || [])
    .filter((m) => (m.occurrenceCount || 1) >= 2)
    .slice(0, 3)
    .map((m) => `${m.category}: „${m.original}“ → „${m.corrected}“`);
  const recentVocab = (memory.vocabularyLearned || []).slice(0, 6).map((v) => v.german);
  const interests = (memory.interestsAndTopics || []).slice(0, 5);
  const nextRec = (memory.previousRecommendations || [])[0] || null;

  let suggestedOpenerDe = '';
  if (isFirstSession) {
    suggestedOpenerDe = name
      ? `Hallo ${name}! Schön, dich kennenzulernen — ich bin Clara, deine persönliche Deutsch-Gesprächspartnerin. Worauf hast du heute Lust, und was ist dein wichtigstes Ziel auf Deutsch?`
      : 'Hallo! Schön, dich kennenzulernen — ich bin Clara, deine persönliche Deutsch-Gesprächspartnerin. Wie darf ich dich nennen, und worüber möchtest du heute am liebsten sprechen?';
  } else {
    const greet = name ? `Hallo ${name}, schön dich wiederzusehen!` : 'Hallo, schön dich wiederzusehen!';
    const lastTopic = lastSession?.topicLabel || lastSession?.scenario || 'unser letztes Thema';
    const openThread = lastSession?.openThreadDe || '';
    if (openThread) {
      suggestedOpenerDe = `${greet} Letztes Mal haben wir über ${lastTopic} gesprochen. ${openThread} Hast du inzwischen etwas Neues dazu erlebt, oder möchtest du heute ein anderes Thema ansprechen?`;
    } else {
      suggestedOpenerDe = `${greet} Letztes Mal ging es bei uns um ${lastTopic}. Wie lief es seitdem damit — oder gibt es heute etwas Spannendes, worüber du reden möchtest?`;
    }
  }

  const promptLines = [
    isFirstSession
      ? 'FIRST-SESSION ONBOARDING: This is your first conversation with this learner. Introduce yourself warmly as Clara, ask their preferred name if unknown, and naturally learn their goals, interests, and preferred style during the chat — NEVER turn it into a checklist or rigid interview.'
      : 'CONVERSATION CONTINUITY: You know this learner from earlier sessions. Address them naturally by their preferred name, refer organically to relevant past discussions when helpful, and never repeat onboarding questions whose answers are already stored below. If a detail is not in this memory, never pretend to remember it.'
  ];

  if (name) promptLines.push(`Learner preferred name: ${name}`);
  if (memory.proficiency?.objectives?.length) {
    promptLines.push(`Learning objectives: ${memory.proficiency.objectives.join('; ')}`);
  }
  if (interests.length) {
    promptLines.push(`Enjoyed topics & interests: ${interests.join(', ')}`);
  }
  if (lastSession) {
    promptLines.push(`Previous session summary (${lastSession.date?.slice(0, 10) || 'recent'}): ${lastSession.summaryDe}`);
    if (lastSession.openThreadDe) {
      promptLines.push(`Open follow-up thread: ${lastSession.openThreadDe}`);
    }
  }
  if (topWeaknesses.length) {
    promptLines.push(`Recurring grammar weaknesses to coach gently when they appear: ${topWeaknesses.join(', ')}`);
  }
  if (recurringMistakes.length) {
    promptLines.push(`Specific repeated mistakes to watch for: ${recurringMistakes.join(' | ')}`);
  }
  if (recentVocab.length) {
    promptLines.push(`Recently introduced vocabulary (recycle naturally when fitting): ${recentVocab.join(', ')}`);
  }
  if (nextRec?.topicDe) {
    promptLines.push(`Recommended focus for this session: ${nextRec.topicDe}`);
  }

  return {
    isFirstSession,
    preferredName: name,
    suggestedOpenerDe,
    lastSession,
    topWeaknesses,
    recurringMistakes,
    interests,
    promptContextBlock: promptLines.join('\n')
  };
}
