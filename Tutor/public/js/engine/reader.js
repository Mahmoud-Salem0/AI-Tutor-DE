/**
 * DeutschMeister AI V4.2.0 — LingQ-Style Interactive German Reader Engine
 */

export const WORD_STATUS_ORDER = ['new', 'learning', 'known'];

export const WORD_STATUS_META = {
  new: { labelDe: 'Neu', badgeClass: 'reader-badge-new', hintDe: 'Noch unbekanntes Wort' },
  learning: { labelDe: 'Lerne ich', badgeClass: 'reader-badge-learning', hintDe: 'Aktiv im Training / FSRS' },
  known: { labelDe: 'Bekannt', badgeClass: 'reader-badge-known', hintDe: 'Sicher beherrscht' }
};

export const READER_PASSAGES = [
  {
    id: 'reader_a1_cafe',
    level: 'A1',
    topic: 'Alltag · Im Café',
    titleDe: 'Ein Morgen im Berliner Café',
    source: 'DeutschMeister Lesestudio · A1',
    textDe:
      'Guten Morgen! Ich sitze heute in einem kleinen Café in Berlin. Die Sonne scheint und die Luft ist frisch. Ich bestelle einen Kaffee mit Milch und ein warmes Brötchen mit Käse. Der Kellner ist sehr freundlich und fragt: „Möchten Sie noch ein Glas Wasser?“ Ich antworte: „Ja, gern, vielen Dank!“ Neben mir liest eine Frau die Zeitung. Am Nachmittag treffe ich meinen Freund Lukas im Park.'
  },
  {
    id: 'reader_a2_termin',
    level: 'A2',
    topic: 'Alltag · Termine',
    titleDe: 'Einen Arzttermin verschieben',
    source: 'DeutschMeister Lesestudio · A2',
    textDe:
      'Gestern habe ich bemerkt, dass mein Termin beim Zahnarzt genau zur gleichen Zeit wie mein Deutschkurs ist. Deshalb habe ich heute früh in der Praxis angerufen. Die Mitarbeiterin am Telefon war sehr hilfsbereit. Ich habe gefragt, ob wir den Termin auf Donnerstag verschieben können. Zum Glück war um vierzehn Uhr noch etwas frei. Jetzt kann ich pünktlich zum Kurs gehen und danach entspannt zur Praxis fahren.'
  },
  {
    id: 'reader_b1_homeoffice',
    level: 'B1',
    topic: 'Beruf · Arbeitswelt',
    titleDe: 'Flexibles Arbeiten im Team',
    source: 'DeutschMeister Lesestudio · B1',
    textDe:
      'In vielen deutschen Unternehmen arbeiten die Mitarbeiter heute hybrid: Zwei Tage pro Woche sind sie im Büro, und an den übrigen Tagen erledigen sie ihre Aufgaben im Homeoffice. Ein klarer Vorteil besteht darin, dass man viel Zeit für den Arbeitsweg spart. Gleichzeitig ist es wichtig, regelmäßige Videokonferenzen zu planen, damit der persönliche Austausch im Team nicht verloren geht. Wer klare Pausen einhält, bleibt langfristig produktiver.'
  },
  {
    id: 'reader_b2_nachhaltigkeit',
    level: 'B2',
    topic: 'Gesellschaft · Mobilität',
    titleDe: 'Die Verkehrswende in europäischen Großstädten',
    source: 'DeutschMeister Lesestudio · B2',
    textDe:
      'Immer mehr Städte im deutschsprachigen Raum investieren gezielt in den Ausbau des öffentlichen Nahverkehrs sowie in sichere Fahrradwege. Obwohl zahlreiche Pendler zunächst skeptisch reagierten, zeigen aktuelle Studien, dass zuverlässige Taktzeiten und transparente Tarife die Bereitschaft zum Umstieg deutlich erhöhen. Entscheidend für den Erfolg bleibt jedoch, dass auch ländliche Regionen verlässlich an das Schienennetz angebunden werden.'
  },
  {
    id: 'reader_c1_ki_bildung',
    level: 'C1',
    topic: 'Wissenschaft · Bildung',
    titleDe: 'Adaptives Lernen mit künstlicher Intelligenz',
    source: 'DeutschMeister Lesestudio · C1',
    textDe:
      'Künstliche Intelligenz verändert die Fremdsprachendidaktik grundlegend, sofern sie pädagogisch durchdacht eingesetzt wird. Anstatt standardisierte Übungsblätter abzuarbeiten, erhalten Lernende unmittelbare Rückmeldungen zu Syntax, Register und Pragmatik. Dennoch warnen Bildungsforscher davor, menschliche Kommunikation vollständig zu ersetzen: Erst im Zusammenspiel aus adaptiver Diagnostik und authentischem Austausch entfaltet digitale Sprachförderung ihr volles Potenzial.'
  },
  {
    id: 'reader_c2_dach_sprache',
    level: 'C2',
    topic: 'Kultur · Plurizentrik (D-A-CH)',
    titleDe: 'Sprachliche Vielfalt zwischen Hamburg, Wien und Zürich',
    source: 'DeutschMeister Lesestudio · C2',
    textDe:
      'Als plurizentrische Sprache verfügt das Deutsche über drei gleichberechtigte Standardvarietäten, deren lexikalische und pragmatische Nuancen weit über bloße Dialektfärbungen hinausreichen. Während man in Deutschland im Herbst nach der Arbeit rasch in den Supermarkt geht, kauft man in Österreich Paradeiser und Erdäpfel ein, und in der Schweiz schätzt man neben präzisen Höflichkeitsformen auch das Fehlen des Eszetts im amtlichen Schriftverkehr. Gerade diese Mehrstimmigkeit verleiht der Sprache ihre kulturelle Tiefenschärfe.'
  }
];

export function normalizeGermanToken(word) {
  return String(word || '')
    .trim()
    .replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g, '')
    .toLowerCase();
}

export function tokenizeGermanText(text) {
  const raw = String(text || '');
  if (!raw) return [];
  const tokens = [];
  const re = /([A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*)|([^A-Za-zÄÖÜäöüß]+)/g;
  let match;
  while ((match = re.exec(raw)) !== null) {
    if (match[1]) {
      const surface = match[1];
      tokens.push({ type: 'word', text: surface, key: normalizeGermanToken(surface) });
    } else if (match[2]) {
      tokens.push({ type: 'sep', text: match[2], key: '' });
    }
  }
  return tokens;
}

export function nextWordStatus(currentStatus) {
  const idx = WORD_STATUS_ORDER.indexOf(currentStatus);
  if (idx < 0) return 'learning';
  return WORD_STATUS_ORDER[(idx + 1) % WORD_STATUS_ORDER.length];
}

export function computePassageStats(text, wordStatusMap = {}) {
  const tokens = tokenizeGermanText(text);
  const uniqueKeys = new Set();
  let totalWords = 0;

  for (const tok of tokens) {
    if (tok.type === 'word' && tok.key) {
      totalWords += 1;
      uniqueKeys.add(tok.key);
    }
  }

  let newCount = 0;
  let learningCount = 0;
  let knownCount = 0;

  for (const key of uniqueKeys) {
    const status = wordStatusMap[key] || 'new';
    if (status === 'known') knownCount += 1;
    else if (status === 'learning') learningCount += 1;
    else newCount += 1;
  }

  const uniqueTotal = uniqueKeys.size;
  const knownPct = uniqueTotal > 0 ? Math.round((knownCount / uniqueTotal) * 100) : 0;

  return { totalWords, uniqueWords: uniqueTotal, newCount, learningCount, knownCount, knownPct };
}

export function parseImportedReaderText(rawText, filename = '') {
  const cleaned = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 20000);
  const title = filename ? String(filename).replace(/\.(txt|md|markdown)$/i, '').trim() : 'Eigener deutscher Text';
  const stats = computePassageStats(cleaned, {});
  return { title: title || 'Eigener deutscher Text', text: cleaned, wordCount: stats.totalWords };
}
