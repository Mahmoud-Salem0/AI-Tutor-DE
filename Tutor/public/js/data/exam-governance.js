/**
 * DeutschMeister AI — Exam Governance & Content Quality Module (V4.1.0)
 * Separates official exam body metadata (Goethe-Institut, telc, ÖSD),
 * linguistic registers, 7-skill CEFR matrix, content source registry,
 * and runtime validation for educational items.
 */

export const OFFICIAL_EXAM_BODIES = Object.freeze({
  goethe: Object.freeze({
    id: 'goethe',
    name: 'Goethe-Institut',
    fullName: 'Goethe-Zertifikat (A1–C2)',
    modules: Object.freeze(['Lesen', 'Hören', 'Schreiben', 'Sprechen']),
    passingRule:
      'A1: >=60/100 total (75 written + 25 oral). A2: >=60/100 total with sub-minimums (>=45 written AND >=15 oral). B1/B2/C1 (2024+)/C2: Modular — >=60/100 (60%) per module independently.',
    officialSampleUrls: Object.freeze({
      A1: 'https://www.goethe.de/pro/relaunch/prf/de/Pruefungsziele_Testbeschreibung_A1_SD1.pdf',
      A2: 'https://www.goethe.de/pro/relaunch/prf/materialien/A2/A2_Modellsatz_Erwachsene.pdf',
      B1: 'https://www.goethe.de/pro/relaunch/prf/materialien/B1/b1_modellsatz_erwachsene.pdf',
      B2: 'https://www.goethe.de/ins/mm/de/spr/prf/gzb2/ue9.html',
    }),
    practiceDisclaimerDe:
      'KI-generierte Übungsaufgaben im Goethe-Format — kein offizieller Prüfungsbogen des Goethe-Instituts.',
  }),
  telc: Object.freeze({
    id: 'telc',
    name: 'telc',
    fullName: 'telc Deutsch (A1–C1, B2+ Beruf, C1 Hochschule)',
    modules: Object.freeze([
      'Leseverstehen',
      'Sprachbausteine',
      'Hörverstehen',
      'Schriftlicher Ausdruck',
      'Mündliche Prüfung',
    ]),
    passingRule:
      'B1/B2 300-point scale: Written (Teilergebnis I) = 225 pts (75%), Oral (Teilergebnis II) = 75 pts (25%). Must achieve >=60% in BOTH written AND oral separately.',
    officialSampleUrls: Object.freeze({
      hub: 'https://www.telc.net/sprachpruefungen/zertifikatspruefung/deutsch/',
      B1: 'https://shop.telc.net/media/catalog/product/file/telc_deutsch_b1_zd_uebungstest_1.pdf',
      B2: 'https://shop.telc.net/media/catalog/product/file/2/0/20201223_5023-b00-010201_web.pdf',
      C1: 'https://shop.telc.net/media/catalog/product/file/2/0/20201224_5029-b00-010101_web_1.pdf',
    }),
    practiceDisclaimerDe:
      'KI-generierte Übungsaufgaben im telc-Format — kein offizieller Prüfungsbogen der telc gGmbH.',
  }),
  osd: Object.freeze({
    id: 'osd',
    name: 'ÖSD',
    fullName: 'Österreichisches Sprachdiplom Deutsch (ZA1–ZC2)',
    regionalFocus:
      'Pluricentric D-A-CH German: authentic texts & audio variants from Austria, Germany, and Switzerland',
    modules: Object.freeze(['Lesen', 'Hören', 'Schreiben', 'Sprechen']),
    passingRule:
      '60% pass threshold per module. ZB2: Written max 70 pts (>=42/70 = 60% + subtest minimums), Oral max 30 pts (>=18/30 = 60%). Full certificate if all modules passed within 1 year.',
    officialSampleUrls: Object.freeze({
      hub: 'https://osd.at/downloads/',
      A1: 'https://osd.at/wp-content/uploads/2024/09/ZA1-Modellsatzbroschure_WEB.pdf',
      B2: 'https://osd.at/portfolio-item/osd-zertifikat-b2-zb2/',
      B2_DB: 'https://osd.at/wp-content/uploads/2023/09/ZB2-Durchfuhrungsbestimmungen_10_2023.pdf',
    }),
    practiceDisclaimerDe:
      'KI-generierte Übungsaufgaben im ÖSD-Format (D-A-CH) — kein offizieller Prüfungsbogen des ÖSD.',
  }),
});

export const LINGUISTIC_REGISTERS = Object.freeze({
  formal: Object.freeze({
    id: 'formal',
    labelDe: 'Formell (Sie / Amtssprache)',
    pronoun: 'Sie',
    examples: Object.freeze(['Sehr geehrte Damen und Herren', 'Könnten Sie mir bitte helfen?']),
  }),
  neutral: Object.freeze({
    id: 'neutral',
    labelDe: 'Neutral (Standardsprache)',
    pronoun: 'Sie / du',
    examples: Object.freeze(['Guten Tag', 'Vielen Dank für die Information.']),
  }),
  informal: Object.freeze({
    id: 'informal',
    labelDe: 'Informell (du / Alltag)',
    pronoun: 'du',
    examples: Object.freeze(['Hallo, wie geht es dir?', 'Hast du morgen Zeit?']),
  }),
  professional: Object.freeze({
    id: 'professional',
    labelDe: 'Beruflich (B2+ Beruf / Büro)',
    pronoun: 'Sie',
    examples: Object.freeze(['Im Anhang sende ich Ihnen die Unterlagen.', 'Können wir den Termin verschieben?']),
  }),
  academic: Object.freeze({
    id: 'academic',
    labelDe: 'Akademisch (C1 Hochschule)',
    pronoun: 'Sie / unpersönlich',
    examples: Object.freeze(['Aus der Grafik geht hervor, dass …', 'Zusammenfassend lässt sich feststellen, dass …']),
  }),
});

export const CEFR_SEVEN_SKILL_MATRIX = Object.freeze({
  speaking: Object.freeze({ id: 'speaking', labelDe: 'Sprechen (Produktion)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
  listening: Object.freeze({ id: 'listening', labelDe: 'Hören (Rezeption)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
  reading: Object.freeze({ id: 'reading', labelDe: 'Lesen (Rezeption)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
  writing: Object.freeze({ id: 'writing', labelDe: 'Schreiben (Produktion)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
  interaction: Object.freeze({ id: 'interaction', labelDe: 'Interaktion (Dialog)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
  grammar: Object.freeze({ id: 'grammar', labelDe: 'Grammatik (Strukturen)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
  vocabulary: Object.freeze({ id: 'vocabulary', labelDe: 'Wortschatz (Lexik)', levels: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) }),
});

export const CONTENT_SOURCE_REGISTRY = Object.freeze({
  goethe: Object.freeze({ name: 'Goethe-Institut', url: 'https://www.goethe.de/de/spr/kup/prf.html', type: 'official-exam-body' }),
  telc: Object.freeze({ name: 'telc gGmbH', url: 'https://www.telc.net/sprachpruefungen/zertifikatspruefung/deutsch/', type: 'official-exam-body' }),
  osd: Object.freeze({ name: 'ÖSD', url: 'https://osd.at/downloads/', type: 'official-exam-body' }),
  dwds: Object.freeze({ name: 'DWDS', url: 'https://www.dwds.de/', type: 'reference-corpus' }),
  duden: Object.freeze({ name: 'Duden', url: 'https://www.duden.de/', type: 'orthography-reference' }),
  coeCefr: Object.freeze({ name: 'Council of Europe CEFR', url: 'https://www.coe.int/en/web/common-european-framework-reference-languages', type: 'framework' }),
});

const VALID_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const VALID_EXAM_BODIES = new Set(Object.keys(OFFICIAL_EXAM_BODIES));

export function validateEducationalItem(item) {
  const errors = [];
  if (!item || typeof item !== 'object') {
    return { valid: false, errors: ['Item must be a non-null object.'] };
  }
  if (!item.id || typeof item.id !== 'string') {
    errors.push('Missing or invalid string id.');
  }
  if (!item.level || !VALID_LEVELS.has(item.level)) {
    errors.push(`Invalid CEFR level: ${String(item.level)}`);
  }
  if (item.examBody && !VALID_EXAM_BODIES.has(item.examBody)) {
    errors.push(`Unknown examBody: ${String(item.examBody)}`);
  }
  if (item.register && !Object.prototype.hasOwnProperty.call(LINGUISTIC_REGISTERS, item.register)) {
    errors.push(`Unknown linguistic register: ${String(item.register)}`);
  }
  if (item.skill && !Object.prototype.hasOwnProperty.call(CEFR_SEVEN_SKILL_MATRIX, item.skill)) {
    errors.push(`Unknown CEFR skill: ${String(item.skill)}`);
  }
  return { valid: errors.length === 0, errors };
}
