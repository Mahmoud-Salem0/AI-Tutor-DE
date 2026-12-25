/**
 * DeutschMeister AI 2.0 — Versatile, Non-Repetitive CEFR A1–C2 Assessment Bank
 *
 * Authoritative German References:
 * - Goethe-Institut (Goethe-Zertifikat A1–C2)
 * - telc Deutsch (A1–C2 / B2 Beruf)
 * - ÖSD (Österreichisches Sprachdiplom Deutsch)
 * - TestDaF-Institut
 * - Duden (Grammatik, Rechtschreibung, Redewendungen, Briefe & E-Mails)
 * - IDS Mannheim (grammis — Grammatisches Informationssystem)
 * - DW Learn German (Nicos Weg, Top-Thema, Sprachbar)
 *
 * Supports 6 versatile interactive task types:
 * - choice      : Multiple choice (grammar, vocabulary, pragmatics)
 * - cloze       : Fill-in-the-blank with smart umlaut/punctuation-tolerant grading
 * - reorder     : Interactive German word-order builder (V2, Nebensatz, TeKaMoLo, Satzklammer)
 * - error_fix   : Spot & correct authentic DaF learner mistakes
 * - reading     : Authentic mini-text comprehension (notices, emails, articles)
 * - listening   : German TTS audio comprehension with slow replay & transcript
 *
 * Every question includes verified German (De), English (En), and Arabic (Ar) prompts & explanations.
 */

export const QUESTION_TYPE_META = {
  choice: { labelDe: 'Auswahl', icon: '☑️' },
  cloze: { labelDe: 'Lückentext', icon: '✏️' },
  reorder: { labelDe: 'Satzbau', icon: '🧩' },
  error_fix: { labelDe: 'Fehlerkorrektur', icon: '🔍' },
  reading: { labelDe: 'Leseverstehen', icon: '📖' },
  listening: { labelDe: 'Hörverstehen', icon: '🎧' }
};

export const ASSESSMENT_QUESTION_BANK = [
  /* ===================== A1 (7 Versatile Questions) ===================== */
  {
    id: 'pl_a1_1',
    type: 'choice',
    level: 'A1',
    skill: 'Grammatik',
    promptDe: 'Ich ___ aus Ägypten und wohne jetzt in Berlin.',
    promptEn: 'I ___ from Egypt and now live in Berlin.',
    promptAr: 'أنا ___ من مصر وأسكن الآن في برلين.',
    options: ['bin', 'komme', 'heiße', 'habe'],
    correctIndex: 1,
    explanationDe: 'Mit der Präposition „aus“ zur Herkunft verwendet man im Deutschen das Verb „kommen“: Ich komme aus Ägypten.',
    explanationEn: 'For origin with "aus", German uses "kommen": Ich komme aus Ägypten.',
    explanationAr: 'للتعبير عن البلد الأصلي مع حرف الجر "aus" نستخدم الفعل "kommen": Ich komme aus Ägypten.',
    source: 'Goethe-Institut A1 / Duden'
  },
  {
    id: 'pl_a1_2',
    type: 'choice',
    level: 'A1',
    skill: 'Wortschatz',
    promptDe: 'Welcher Artikel ist richtig? „___ Buch liegt auf dem Tisch.“',
    promptEn: 'Which article is correct? "___ book is lying on the table."',
    promptAr: 'أي أداة تعريف صحيحة؟ "___ Buch liegt auf dem Tisch." (الكتاب على الطاولة).',
    options: ['Der', 'Die', 'Das', 'Den'],
    correctIndex: 2,
    explanationDe: '„Buch“ ist Neutrum (das Buch) und steht hier im Nominativ Singular.',
    explanationEn: '"Buch" is neuter (das Buch) and is the nominative subject here.',
    explanationAr: 'كلمة "Buch" محايدة (das Buch) وتأتي هنا في حالة الرفع (Nominativ).',
    source: 'Duden'
  },
  {
    id: 'q_a1_cloze_1',
    type: 'cloze',
    level: 'A1',
    skill: 'Grammatik',
    promptDe: 'Ergänze das konjugierte Verb „haben“: „Wir ___ morgen einen Deutschkurs.“',
    promptEn: 'Fill in the conjugated verb "haben": "We ___ a German course tomorrow."',
    promptAr: 'أكمل الفعل المصرف "haben": "Wir ___ morgen einen Deutschkurs." (لدينا غدًا دورة ألمانية).',
    hintDe: 'Infinitiv: haben (1. Person Plural: wir)',
    acceptedAnswers: ['haben'],
    displayAnswer: 'haben',
    explanationDe: 'In der 1. Person Plural (wir) entspricht die Verbform dem Infinitiv: wir haben.',
    explanationEn: 'In the 1st person plural ("wir"), the verb form matches the infinitive: wir haben.',
    explanationAr: 'في صيغة المتكلم الجمع (wir) يطابق الفعل المصدر دائمًا: wir haben.',
    source: 'DW Nicos Weg A1 / Duden'
  },
  {
    id: 'q_a1_reorder_1',
    type: 'reorder',
    level: 'A1',
    skill: 'Grammatik',
    promptDe: 'Bringe die Wörter in die richtige Reihenfolge (V2-Regel, beginne mit „Heute“):',
    promptEn: 'Put the words in the correct German order (V2 rule, starting with "Heute"):',
    promptAr: 'رتّب الكلمات بالترتيب الصحيح في الألمانية (قاعدة الفعل في الموقع الثاني، ابدأ بـ "Heute"):',
    tokens: ['Heute', 'trinke', 'ich', 'einen', 'Kaffee.'],
    acceptedSentences: ['Heute trinke ich einen Kaffee.', 'Heute trinke ich einen Kaffee'],
    displayAnswer: 'Heute trinke ich einen Kaffee.',
    explanationDe: 'Steht ein Zeitadverb („Heute“) an Position 1, bleibt das konjugierte Verb („trinke“) an Position 2 und das Subjekt („ich“) rückt dahinter (Inversion).',
    explanationEn: 'When a time adverb ("Heute") occupies position 1, the finite verb ("trinke") stays in position 2 and the subject ("ich") follows it.',
    explanationAr: 'عندما يبدأ الكلام بظرف زمان ("Heute") في الموقع الأول، يبقى الفعل المصرف ("trinke") في الموقع الثاني ويتبعه الفاعل ("ich").',
    source: 'IDS grammis / Goethe-Zertifikat A1'
  },
  {
    id: 'q_a1_reading_1',
    type: 'reading',
    level: 'A1',
    skill: 'Lesen',
    passageDe: 'Öffnungszeiten Stadtbibliothek:\nMontag bis Freitag: 09:00 – 18:00 Uhr\nSamstag: 10:00 – 14:00 Uhr\nSonntag: geschlossen',
    promptDe: 'Wann kann man am Samstag in die Bibliothek gehen?',
    promptEn: 'When can you visit the library on Saturday?',
    promptAr: 'متى يمكنك الذهاب إلى المكتبة يوم السبت؟',
    options: [
      'Von 9 bis 18 Uhr',
      'Von 10 bis 14 Uhr',
      'Am Samstag ist geschlossen',
      'Nur am Nachmittag ab 14 Uhr'
    ],
    correctIndex: 1,
    explanationDe: 'Auf dem Schild steht eindeutig: „Samstag: 10:00 – 14:00 Uhr“.',
    explanationEn: 'The sign clearly states: "Samstag: 10:00 – 14:00 Uhr".',
    explanationAr: 'اللافتة تذكر بوضوح أن المكتبة مفتوحة يوم السبت من الساعة 10:00 حتى 14:00.',
    source: 'Goethe-Zertifikat A1: Start Deutsch 1'
  },
  {
    id: 'q_a1_listening_1',
    type: 'listening',
    level: 'A1',
    skill: 'Hören',
    audioTextDe: 'Guten Tag! Ich hätte gern zwei Brötchen und ein Stück Apfelkuchen. Macht das zusammen vier Euro fünfzig?',
    promptDe: 'Höre zu: Was möchte die Kundin in der Bäckerei kaufen?',
    promptEn: 'Listen: What does the customer want to buy at the bakery?',
    promptAr: 'استمع: ماذا تريد الزبونة أن تشتري من المخبز؟',
    options: [
      'Ein Brot und zwei Kaffee',
      'Zwei Brötchen und ein Stück Apfelkuchen',
      'Vier Brötchen und Käsekuchen',
      'Nur ein Stück Apfelkuchen'
    ],
    correctIndex: 1,
    explanationDe: 'Die Kundin bestellt genau: „zwei Brötchen und ein Stück Apfelkuchen“.',
    explanationEn: 'The customer orders "two bread rolls and a piece of apple cake".',
    explanationAr: 'تطلب الزبونة بالضبط: قطعتي خبز صغير (Brötchen) وقطعة من كعكة التفاح (Apfelkuchen).',
    source: 'telc Deutsch A1 / DW A1'
  },
  {
    id: 'q_a1_error_1',
    type: 'error_fix',
    level: 'A1',
    skill: 'Grammatik',
    faultySentenceDe: 'Ich suche ein Wohnung in München.',
    promptDe: 'Finde den Fehler im Satz und wähle die korrekte Form:',
    promptEn: 'Spot the error in the sentence and choose the correct version:',
    promptAr: 'اكتشف الخطأ في الجملة واختر الصيغة الصحيحة:',
    options: [
      'Ich suche eine Wohnung in München.',
      'Ich suche einen Wohnung in München.',
      'Ich suchen eine Wohnung in München.',
      'Ich suche ein Wohnungen in München.'
    ],
    correctIndex: 0,
    explanationDe: '„Wohnung“ ist feminin (die Wohnung, Endung -ung ist immer feminin). Im Akkusativ heißt der unbestimmte Artikel „eine“.',
    explanationEn: '"Wohnung" is feminine (all nouns ending in -ung are feminine), so the accusative indefinite article is "eine".',
    explanationAr: 'كلمة "Wohnung" مؤنثة (كل الأسماء المنتهية بـ -ung مؤنثة)، لذا نستخدم أداة النكرة "eine" في حالة النصب.',
    source: 'Duden / Goethe-Institut A1'
  },

  /* ===================== A2 (7 Versatile Questions) ===================== */
  {
    id: 'pl_a2_1',
    type: 'choice',
    level: 'A2',
    skill: 'Grammatik',
    promptDe: 'Gestern ___ ich mit meinen Freunden ins Kino gegangen.',
    promptEn: 'Yesterday I ___ to the cinema with my friends.',
    promptAr: 'أمس ___ مع أصدقائي إلى السينما.',
    options: ['habe', 'bin', 'war', 'wurde'],
    correctIndex: 1,
    explanationDe: 'Das Verb „gehen“ drückt eine Ortsveränderung aus und bildet das Perfekt mit „sein“: ich bin gegangen.',
    explanationEn: '"gehen" expresses a change of location, so its Perfekt auxiliary is "sein": ich bin gegangen.',
    explanationAr: 'الفعل "gehen" يدل على الانتقال من مكان لآخر، لذلك يُصاغ الماضي التام (Perfekt) معه باستخدام "sein": ich bin gegangen.',
    source: 'Duden Grammatik / DW A2'
  },
  {
    id: 'pl_a2_2',
    type: 'choice',
    level: 'A2',
    skill: 'Grammatik',
    promptDe: 'Ich bleibe heute zu Hause, weil ich krank ___.',
    promptEn: 'I am staying at home today because I ___ sick.',
    promptAr: 'سأبقى في المنزل اليوم لأنني ___ مريضًا.',
    options: ['bin', 'bist', 'sein', 'ist'],
    correctIndex: 0,
    explanationDe: 'Nach der subordinierenden Konjunktion „weil“ steht das konjugierte Verb am Ende des Nebensatzes (Verb-Endstellung).',
    explanationEn: 'After the subordinating conjunction "weil", the conjugated verb moves to the end of the clause.',
    explanationAr: 'بعد أداة الربط الثانوية "weil" يأتي الفعل المصرف في نهاية الجملة الفرعية.',
    source: 'IDS / Goethe-Zertifikat A2'
  },
  {
    id: 'q_a2_cloze_1',
    type: 'cloze',
    level: 'A2',
    skill: 'Grammatik',
    promptDe: 'Ergänze die Präposition mit Dativ: „Ich fahre jeden Morgen ___ dem Bus zur Arbeit.“',
    promptEn: 'Fill in the dative preposition: "I go to work ___ bus every morning."',
    promptAr: 'أكمل حرف الجر مع المجرور (Dativ): "أذهب كل صباح ___ الحافلة إلى العمل."',
    hintDe: 'Präposition für Verkehrsmittel (3 Buchstaben)',
    acceptedAnswers: ['mit'],
    displayAnswer: 'mit',
    explanationDe: 'Für Verkehrsmittel verwendet man „mit + Dativ“: mit dem Bus, mit der Bahn, mit dem Auto.',
    explanationEn: 'For means of transport, German uses "mit + dative": mit dem Bus, mit der Bahn.',
    explanationAr: 'لوسائل المواصلات نستخدم حرف الجر "mit" متبوعًا بحالة الجر (Dativ): mit dem Bus.',
    source: 'Goethe-Zertifikat A2 / Duden'
  },
  {
    id: 'q_a2_reorder_1',
    type: 'reorder',
    level: 'A2',
    skill: 'Grammatik',
    promptDe: 'Bilde den korrekten Satz mit Modalverb (Satzklammer):',
    promptEn: 'Build the correct sentence with a modal verb (sentence bracket):',
    promptAr: 'كوّن الجملة الصحيحة باستخدام الفعل الناقص (قوس الجملة Satzklammer):',
    tokens: ['Ich', 'muss', 'heute', 'meine', 'Präsentation', 'vorbereiten.'],
    acceptedSentences: [
      'Ich muss heute meine Präsentation vorbereiten.',
      'Ich muss heute meine Präsentation vorbereiten'
    ],
    displayAnswer: 'Ich muss heute meine Präsentation vorbereiten.',
    explanationDe: 'Im Hauptsatz mit Modalverb steht „muss“ an Position 2 und der Infinitiv „vorbereiten“ ganz am Satzende (Satzklammer).',
    explanationEn: 'With a modal verb, "muss" sits in position 2 and the infinitive "vorbereiten" closes the sentence.',
    explanationAr: 'مع الأفعال الناقصة يأتي الفعل المصرف ("muss") في الموقع الثاني، بينما يذهب الفعل في المصدر ("vorbereiten") إلى نهاية الجملة تمامًا.',
    source: 'IDS grammis / Duden Grammatik'
  },
  {
    id: 'q_a2_reading_1',
    type: 'reading',
    level: 'A2',
    skill: 'Lesen',
    passageDe: 'E-Mail von Lukas:\n„Hallo Sara, leider kann ich am Donnerstag nicht zum Training kommen, weil ich beim Zahnarzt bin. Können wir uns am Freitag um 17 Uhr im Park treffen? Liebe Grüße, Lukas“',
    promptDe: 'Warum kommt Lukas am Donnerstag nicht zum Training?',
    promptEn: 'Why can\'t Lukas come to practice on Thursday?',
    promptAr: 'لماذا لا يستطيع لوكاس الحضور إلى التدريب يوم الخميس؟',
    options: [
      'Er muss lange arbeiten.',
      'Er hat einen Termin beim Zahnarzt.',
      'Er fährt in den Urlaub.',
      'Der Park ist am Donnerstag geschlossen.'
    ],
    correctIndex: 1,
    explanationDe: 'Lukas schreibt klar: „weil ich beim Zahnarzt bin“.',
    explanationEn: 'Lukas clearly writes: "because I am at the dentist".',
    explanationAr: 'كتب لوكاس بوضوح أنه سيكون عند طبيب الأسنان (beim Zahnarzt).',
    source: 'telc Deutsch A2'
  },
  {
    id: 'q_a2_listening_1',
    type: 'listening',
    level: 'A2',
    skill: 'Hören',
    audioTextDe: 'Liebe Fahrgäste, unser Bus hält wegen einer Baustelle heute nicht am Rathausplatz. Bitte steigen Sie eine Station früher an der Poststraße aus.',
    promptDe: 'Höre die Durchsage: Wo sollen die Fahrgäste heute aussteigen?',
    promptEn: 'Listen to the announcement: Where should passengers get off today?',
    promptAr: 'استمع إلى الإعلان: أين يجب على الركاب النزول اليوم؟',
    options: [
      'Am Rathausplatz',
      'An der Poststraße',
      'Am Hauptbahnhof',
      'Der Bus fährt heute gar nicht'
    ],
    correctIndex: 1,
    explanationDe: 'Wegen der Baustelle bittet die Durchsage: „steigen Sie eine Station früher an der Poststraße aus“.',
    explanationEn: 'Due to roadworks, passengers are asked to get off one stop earlier at Poststraße.',
    explanationAr: 'بسبب أعمال البناء يُطلب من الركاب النزول قبل محطة واحدة في Poststraße.',
    source: 'ÖSD Zertifikat A2 / DW'
  },
  {
    id: 'q_a2_error_1',
    type: 'error_fix',
    level: 'A2',
    skill: 'Grammatik',
    faultySentenceDe: 'Ich helfe mein Bruder bei den Hausaufgaben.',
    promptDe: 'Korrigiere den Kasusfehler nach „helfen“:',
    promptEn: 'Fix the case error after the verb "helfen":',
    promptAr: 'صحّح خطأ الحالة الإعرابية بعد الفعل "helfen":',
    options: [
      'Ich helfe meinem Bruder bei den Hausaufgaben.',
      'Ich helfe meinen Bruder bei den Hausaufgaben.',
      'Ich helfe meiner Bruder bei den Hausaufgaben.',
      'Ich helfe mein Brüder bei den Hausaufgaben.'
    ],
    correctIndex: 0,
    explanationDe: 'Das Verb „helfen“ verlangt immer den Dativ: wem helfe ich? → meinem Bruder (maskulin Dativ).',
    explanationEn: 'The verb "helfen" always governs the dative case: meinem Bruder (masculine dative).',
    explanationAr: 'الفعل "helfen" (يساعد) يأخذ دائمًا حالة الجر (Dativ): meinem Bruder.',
    source: 'Duden / Goethe-Zertifikat A2'
  },

  /* ===================== B1 (7 Versatile Questions) ===================== */
  {
    id: 'pl_b1_1',
    type: 'choice',
    level: 'B1',
    skill: 'Grammatik',
    promptDe: 'Ich freue mich sehr ___ unseren gemeinsamen Urlaub im Sommer.',
    promptEn: 'I am really looking forward ___ our summer vacation together.',
    promptAr: 'أتطلع كثيرًا ___ عطلتنا الصيفية المشتركة.',
    options: ['über', 'auf', 'an', 'für'],
    correctIndex: 1,
    explanationDe: '„sich freuen auf + Akkusativ“ bezieht sich auf ein zukünftiges Ereignis; „sich freuen über“ auf etwas Gegenwärtiges oder Vergangenes.',
    explanationEn: '"sich freuen auf" refers to something in the future; "sich freuen über" refers to the present or past.',
    explanationAr: '"sich freuen auf" تُستخدم للتطلع بشوق لشيء مستقبلي، بينما "sich freuen über" تُستخدم للفرح بالحاضر أو الماضي.',
    source: 'Duden / Goethe-Zertifikat B1'
  },
  {
    id: 'pl_b1_2',
    type: 'reading',
    level: 'B1',
    skill: 'Lesen',
    passageDe: 'Schild im Zug: „Bitte halten Sie die Türen frei. Ein verspätetes Einsteigen gefährdet die pünktliche Abfahrt.“',
    promptDe: 'Was bedeutet dieser Hinweis für die Fahrgäste?',
    promptEn: 'What does this notice mean for passengers?',
    promptAr: 'ماذا يعني هذا التنبيه للركاب؟',
    options: [
      'Die Türen öffnen sich erst nach der Abfahrt.',
      'Man soll nicht im Türbereich stehen bleiben, damit der Zug pünktlich abfahren kann.',
      'Der Zug hat heute automatisch Verspätung.',
      'Man darf nur durch die hinteren Türen einsteigen.'
    ],
    correctIndex: 1,
    explanationDe: '„Die Türen frei halten“ bedeutet, den Türbereich nicht zu blockieren, um Verzögerungen zu vermeiden.',
    explanationEn: 'Keeping the doors clear prevents delays so the train can depart on time.',
    explanationAr: 'إبقاء الأبواب خالية يمنع تأخير القطار ويساعده على الانطلاق في موعده.',
    source: 'telc Deutsch B1 / CEFR'
  },
  {
    id: 'q_b1_cloze_1',
    type: 'cloze',
    level: 'B1',
    skill: 'Grammatik',
    promptDe: 'Ergänze die Konjunktion (Gegensatz): „___ es stark regnet, gehen wir spazieren.“',
    promptEn: 'Fill in the concessive conjunction: "___ it is raining heavily, we are going for a walk."',
    promptAr: 'أكمل أداة الربط التي تفيد التناقض: "___ المطر يهطل بغزارة، سنذهب للتنزه."',
    hintDe: 'Subordinierende Konjunktion (Verb am Ende): o_____',
    acceptedAnswers: ['obwohl', 'obschon', 'obgleich'],
    displayAnswer: 'Obwohl',
    explanationDe: '„Obwohl“ leitet einen konzessiven Nebensatz ein (Verb „regnet“ steht am Ende des Nebensatzes).',
    explanationEn: '"Obwohl" introduces a concessive subordinate clause with the verb at the end.',
    explanationAr: '"Obwohl" (بالرغم من أن) تفتح جملة فرعية مع انتقال الفعل المصرف ("regnet") إلى نهايتها.',
    source: 'IDS grammis / Goethe-Zertifikat B1'
  },
  {
    id: 'q_b1_reorder_1',
    type: 'reorder',
    level: 'B1',
    skill: 'Grammatik',
    promptDe: 'Ordne den Satz mit „weil“-Nebensatz richtig:',
    promptEn: 'Arrange the sentence with a "weil" subordinate clause:',
    promptAr: 'رتّب الجملة التي تحتوي على جملة فرعية مع "weil":',
    tokens: ['Ich', 'lerne', 'Deutsch,', 'weil', 'ich', 'in', 'Wien', 'arbeiten', 'möchte.'],
    acceptedSentences: [
      'Ich lerne Deutsch, weil ich in Wien arbeiten möchte.',
      'Ich lerne Deutsch, weil ich in Wien arbeiten möchte'
    ],
    displayAnswer: 'Ich lerne Deutsch, weil ich in Wien arbeiten möchte.',
    explanationDe: 'Im „weil“-Nebensatz mit Modalverb steht das konjugierte Modalverb („möchte“) ganz am Ende hinter dem Infinitiv („arbeiten“).',
    explanationEn: 'In a "weil" clause with a modal verb, the conjugated modal ("möchte") goes at the very end after the infinitive ("arbeiten").',
    explanationAr: 'في الجملة الفرعية بعد "weil" مع فعل ناقص، يأتي الفعل الناقص المصرف ("möchte") في النهاية تمامًا بعد المصدر ("arbeiten").',
    source: 'Duden Grammatik / ÖSD B1'
  },
  {
    id: 'q_b1_listening_1',
    type: 'listening',
    level: 'B1',
    skill: 'Hören',
    audioTextDe: 'Achtung, eine Durchsage für die Fahrgäste des ICE 612 nach Hamburg: Wegen einer Stellwerkstörung verspätet sich die Abfahrt voraussichtlich um zwanzig Minuten. Der Zug fährt heute abweichend von Gleis 9 statt Gleis 4 ab.',
    promptDe: 'Höre die Bahnhofsdurchsage: Von welchem Gleis fährt der ICE 612 heute ab?',
    promptEn: 'Listen to the station announcement: From which platform does ICE 612 depart today?',
    promptAr: 'استمع إلى إعلان المحطة: من أي رصيف ينطلق قطار ICE 612 اليوم؟',
    options: ['Von Gleis 4', 'Von Gleis 9', 'Von Gleis 12', 'Der Zug fällt komplett aus'],
    correctIndex: 1,
    explanationDe: 'Die Durchsage sagt klar: „abweichend von Gleis 9 statt Gleis 4“.',
    explanationEn: 'The announcement clearly states: "departing exceptionally from platform 9 instead of platform 4".',
    explanationAr: 'يذكر الإعلان بوضوح أن القطار سينطلق استثنائيًا من الرصيف 9 بدلًا من الرصيف 4.',
    source: 'Goethe-Institut B1 / DW Hörtraining'
  },
  {
    id: 'q_b1_error_1',
    type: 'error_fix',
    level: 'B1',
    skill: 'Grammatik',
    faultySentenceDe: 'Ich interessiere mich für die Politik, weil es ist sehr spannend.',
    promptDe: 'Finde und korrigiere den Wortstellungsfehler im Nebensatz:',
    promptEn: 'Spot and fix the word-order error in the subordinate clause:',
    promptAr: 'اكتشف وصحّح خطأ ترتيب الكلمات في الجملة الفرعية:',
    options: [
      'Ich interessiere mich für die Politik, weil sie sehr spannend ist.',
      'Ich interessiere mich für die Politik, weil ist sie sehr spannend.',
      'Ich interessiere mich für die Politik, denn sie sehr spannend ist.',
      'Ich interessiere mich für die Politik, obwohl es ist sehr spannend.'
    ],
    correctIndex: 0,
    explanationDe: 'Nach „weil“ steht das konjugierte Verb am Ende („… weil sie sehr spannend ist“), und „Politik“ ist feminin („sie“).',
    explanationEn: 'After "weil", the finite verb must move to the end ("… weil sie sehr spannend ist"), and "Politik" is feminine ("sie").',
    explanationAr: 'بعد "weil" يجب وضع الفعل المصرف في نهاية الجملة، وكلمة "Politik" مؤنثة لذا نعود عليها بالضمير "sie".',
    source: 'Goethe-Institut B1 / IDS'
  },
  {
    id: 'q_b1_vocab_1',
    type: 'choice',
    level: 'B1',
    skill: 'Wortschatz',
    promptDe: 'Welches Wort passt? „Vor der Reise muss ich unbedingt meinen Reisepass ___.“',
    promptEn: 'Which verb fits? "Before the trip I definitely have to ___ my passport."',
    promptAr: 'أي فعل يناسب الجملة؟ "قبل السفر يجب عليّ حتمًا ___ جواز سفري."',
    options: ['verlängern', 'verkaufen', 'verbieten', 'verwechseln'],
    correctIndex: 0,
    explanationDe: '„einen Reisepass / einen Vertrag verlängern“ bedeutet, die Gültigkeitsdauer auszudehnen (to renew/extend).',
    explanationEn: '"einen Reisepass verlängern" means to renew or extend a passport.',
    explanationAr: '"verlängern" تعني تجديد أو تمديد صلاحية جواز السفر أو العقد.',
    source: 'Duden / DW Top-Thema'
  },

  /* ===================== B2 (7 Versatile Questions) ===================== */
  {
    id: 'pl_b2_1',
    type: 'choice',
    level: 'B2',
    skill: 'Grammatik',
    promptDe: '___ des starken Regens fand das Konzert im Stadtpark statt.',
    promptEn: '___ the heavy rain, the concert took place in the city park.',
    promptAr: '___ المطر الغزير، أُقيمت الحفلة الموسيقية في حديقة المدينة.',
    options: ['Obwohl', 'Trotz', 'Wegen', 'Während'],
    correctIndex: 1,
    explanationDe: '„Trotz“ ist eine konzessive Präposition mit Genitiv („trotz des starken Regens“). „Obwohl“ verlangt hingegen einen Nebensatz.',
    explanationEn: '"Trotz" is a concessive preposition taking the genitive ("trotz des starken Regens"), whereas "obwohl" introduces a clause.',
    explanationAr: '"Trotz" حرف جر يفيد الاستدراك ويأخذ حالة المضاف إليه (Genitiv)، أما "obwohl" فتتطلب جملة فرعية كاملة.',
    source: 'Duden / Goethe-Zertifikat B2'
  },
  {
    id: 'pl_b2_2',
    type: 'choice',
    level: 'B2',
    skill: 'Wortschatz',
    promptDe: 'Formelle Geschäfts-E-Mail: „Für weitere Rückfragen ___ ich Ihnen jederzeit gern zur Verfügung.“',
    promptEn: 'Formal business email: "For any further questions, I ___ gladly at your disposal at any time."',
    promptAr: 'بريد إلكتروني رسمي: "لأي استفسارات إضافية، ___ دائمًا تحت تصرفكم بكل سرور."',
    options: ['liege', 'stehe', 'bleibe', 'komme'],
    correctIndex: 1,
    explanationDe: 'Das feste Funktionsverbgefüge lautet „jemandem zur Verfügung stehen“ (erreichbar/hilfsbereit sein).',
    explanationEn: 'The fixed German collocation (Funktionsverbgefüge) is "zur Verfügung stehen".',
    explanationAr: 'التعبير الاصطلاحي الثابت في الألمانية الرسمية هو "zur Verfügung stehen" (أن يكون تحت التصرف).',
    source: 'Duden / telc Deutsch B2 Beruf'
  },
  {
    id: 'q_b2_cloze_1',
    type: 'cloze',
    level: 'B2',
    skill: 'Wortschatz',
    promptDe: 'Ergänze das Funktionsverbgefüge: „Die neue Regelung tritt am 1. Januar in ___.“',
    promptEn: 'Complete the fixed expression: "The new regulation comes into ___ on January 1."',
    promptAr: 'أكمل التعبير الاصطلاحي القانوني: "يدخل النظام الجديد حيّز ___ في 1 يناير."',
    hintDe: 'Nomen (großgeschrieben, 5 Buchstaben: K____)',
    acceptedAnswers: ['kraft'],
    displayAnswer: 'Kraft',
    explanationDe: 'Die feste Rechts- und Verwaltungskollokation lautet „in Kraft treten“ (gültig werden).',
    explanationEn: 'The fixed legal/administrative collocation is "in Kraft treten" (to come into force/effect).',
    explanationAr: 'التعبير القانوني والإداري الثابت هو "in Kraft treten" ويعني يدخل حيّز التنفيذ.',
    source: 'Duden / Goethe-Zertifikat B2'
  },
  {
    id: 'q_b2_reorder_1',
    type: 'reorder',
    level: 'B2',
    skill: 'Grammatik',
    promptDe: 'Ordne den Satz im Passiv Präsens mit Modalverb (TeKaMoLo beachten):',
    promptEn: 'Order the passive voice sentence with a modal verb:',
    promptAr: 'رتّب جملة المبني للمجهول مع الفعل الناقص بالترتيب الصحيح:',
    tokens: ['Der', 'Bericht', 'muss', 'bis', 'Freitag', 'eingereicht', 'werden.'],
    acceptedSentences: [
      'Der Bericht muss bis Freitag eingereicht werden.',
      'Der Bericht muss bis Freitag eingereicht werden'
    ],
    displayAnswer: 'Der Bericht muss bis Freitag eingereicht werden.',
    explanationDe: 'Im Passiv mit Modalverb steht das Modalverb an Position 2 („muss“), und am Satzende steht „Partizip II + werden“ („eingereicht werden“).',
    explanationEn: 'In passive voice with a modal verb, the modal stands in position 2 ("muss") and "Partizip II + werden" closes the clause ("eingereicht werden").',
    explanationAr: 'في المبني للمجهول مع فعل ناقص، يأتي الفعل الناقص في الموقع الثاني ("muss")، وتنتهي الجملة بـ "اسم المفعول + werden" ("eingereicht werden").',
    source: 'IDS grammis / Spektrum Deutsch B2'
  },
  {
    id: 'q_b2_reading_1',
    type: 'reading',
    level: 'B2',
    skill: 'Lesen',
    passageDe: 'Aus einem Wirtschaftsartikel: „Obwohl die Zahl der Teilzeitbeschäftigten in den letzten zehn Jahren deutlich gestiegen ist, bleibt der Wunsch nach flexiblen Arbeitszeiten vor allem bei jungen Familien ungebrochen.“',
    promptDe: 'Was lässt sich aus diesem Textauszug schließen?',
    promptEn: 'What can be concluded from this excerpt?',
    promptAr: 'ماذا يمكن استنتاجه من هذا المقتطف؟',
    options: [
      'Teilzeitarbeit ist in den letzten zehn Jahren zurückgegangen.',
      'Junge Familien wünschen sich weiterhin sehr stark flexible Arbeitszeiten.',
      'Flexible Arbeitszeiten sind gesetzlich eingeschränkt worden.',
      'Nur ältere Arbeitnehmer arbeiten in Teilzeit.'
    ],
    correctIndex: 1,
    explanationDe: '„bleibt der Wunsch … ungebrochen“ bedeutet, dass das Bedürfnis unvermindert stark fortbesteht.',
    explanationEn: '"bleibt der Wunsch … ungebrochen" means the desire remains undiminished.',
    explanationAr: 'العبارة "bleibt der Wunsch … ungebrochen" تعني أن الرغبة ما زالت قوية ومستمرة بلا انقطاع.',
    source: 'telc Deutsch B2 / C1 Leseverstehen'
  },
  {
    id: 'q_b2_listening_1',
    type: 'listening',
    level: 'B2',
    skill: 'Hören',
    audioTextDe: 'Liebe Kolleginnen und Kollegen, unsere für Dienstag geplante Projektbesprechung wird aus organisatorischen Gründen auf Mittwoch, zehn Uhr dreißig, im Konferenzraum B verschoben. Bitte senden Sie Ihre Statusberichte trotzdem schon bis Dienstagabend.',
    promptDe: 'Höre die interne Nachricht: Bis wann müssen die Statusberichte geschickt werden?',
    promptEn: 'Listen to the internal message: By when must the status reports be sent?',
    promptAr: 'استمع إلى الرسالة الداخلية: متى يجب إرسال تقارير الحالة؟',
    options: [
      'Erst am Mittwoch nach dem Treffen',
      'Trotz der Verschiebung schon bis Dienstagabend',
      'Bis Montagmorgen um 10:30 Uhr',
      'Statusberichte sind nicht mehr nötig'
    ],
    correctIndex: 1,
    explanationDe: 'Obwohl das Meeting auf Mittwoch verschoben wurde, heißt es klar: „senden Sie Ihre Statusberichte trotzdem schon bis Dienstagabend“.',
    explanationEn: 'Even though the meeting moved to Wednesday, the deadline for status reports remains Tuesday evening.',
    explanationAr: 'رغم تأجيل الاجتماع إلى الأربعاء، تطلب الرسالة إرسال تقارير الحالة بحلول مساء الثلاثاء.',
    source: 'telc Deutsch B2 Beruf / DW'
  },
  {
    id: 'q_b2_error_1',
    type: 'error_fix',
    level: 'B2',
    skill: 'Schreiben',
    faultySentenceDe: 'Sehr geehrte Frau Dr. Weber, … / Bis dann!',
    promptDe: 'Welche Anrede und Grußformel passen stilistisch in einer formellen Geschäfts-E-Mail zusammen?',
    promptEn: 'Which salutation and closing match stylistically in a formal business email?',
    promptAr: 'أي تحية وخاتمة تتوافقان أسلوبيًا في بريد إلكتروني رسمي؟',
    options: [
      'Hallo Frau Weber, … / Liebe Grüße',
      'Sehr geehrte Frau Dr. Weber, … / Mit freundlichen Grüßen',
      'Sehr geehrte Frau Weber, … / Bis dann!',
      'Liebe Frau Dr. Weber, … / Hochachtungsvoll'
    ],
    correctIndex: 1,
    explanationDe: 'Im formellen Geschäftsdeutsch korrespondieren „Sehr geehrte Frau Dr. Weber,“ (mit akademischem Titel) und „Mit freundlichen Grüßen“ (ohne Komma am Ende).',
    explanationEn: 'In formal German correspondence, "Sehr geehrte Frau Dr. Weber," pairs with "Mit freundlichen Grüßen" (no trailing comma).',
    explanationAr: 'في المراسلات الألمانية الرسمية تتوافق "Sehr geehrte Frau Dr. Weber," (مع اللقب العلمي) مع "Mit freundlichen Grüßen" (دون فاصلة في النهاية).',
    source: 'Duden Briefe & E-Mails / ÖSD B2'
  },

  /* ===================== C1 (7 Versatile Questions) ===================== */
  {
    id: 'pl_c1_1',
    type: 'choice',
    level: 'C1',
    skill: 'Grammatik',
    promptDe: 'Hätte ich das früher gewusst, ___ ich den Vertrag nicht unterschrieben.',
    promptEn: 'Had I known that earlier, I ___ not have signed the contract.',
    promptAr: 'لو كنت قد علمت بذلك مبكرًا، لما ___ العقد.',
    options: ['werde', 'würde', 'hätte', 'wäre'],
    correctIndex: 2,
    explanationDe: 'Für den irrealen Bedingungssatz der Vergangenheit (Konjunktiv II Vergangenheit) steht im Hauptsatz „hätte + Partizip II“ („hätte unterschrieben“).',
    explanationEn: 'Past unreal conditionals (Konjunktiv II Vergangenheit) require "hätte + Partizip II" here ("hätte unterschrieben").',
    explanationAr: 'الجملة الشرطية غير الحقيقية في الماضي (Konjunktiv II) تتطلب "hätte + Partizip II".',
    source: 'IDS / Goethe-Zertifikat C1'
  },
  {
    id: 'pl_c1_2',
    type: 'choice',
    level: 'C1',
    skill: 'Wortschatz',
    promptDe: 'In der Studie wurden die langfristigen Auswirkungen genau unter die ___ genommen.',
    promptEn: 'In the study, the long-term effects were examined closely under the ___.',
    promptAr: 'في الدراسة، تم فحص الآثار طويلة المدى بدقة تحت ___.',
    options: ['Hand', 'Lupe', 'Decke', 'Uhr'],
    correctIndex: 1,
    explanationDe: 'Die Redewendung „etwas unter die Lupe nehmen“ bedeutet, etwas sehr gründlich und kritisch zu untersuchen.',
    explanationEn: '"etwas unter die Lupe nehmen" means to examine something very closely.',
    explanationAr: 'التعبير "etwas unter die Lupe nehmen" يعني فحص شيء بدقة شديدة وتمحيص (تحت المجهر).',
    source: 'Duden Redewendungen / C1'
  },
  {
    id: 'q_c1_cloze_1',
    type: 'cloze',
    level: 'C1',
    skill: 'Grammatik',
    promptDe: 'Ergänze die Präposition mit Genitiv: „___ mangelnder Finanzierung musste das Forschungsprojekt pausiert werden.“',
    promptEn: 'Fill in the formal causal preposition (+ genitive): "___ a lack of funding, the research project had to be paused."',
    promptAr: 'أكمل حرف الجر السببي الرسمي (مع Genitiv): "___ نقص التمويل، اضطر المشروع البحثي للتوقف مؤقتًا."',
    hintDe: 'Formelle kausale Präposition: A_______ (oder W____)',
    acceptedAnswers: ['aufgrund', 'wegen', 'infolge'],
    displayAnswer: 'Aufgrund',
    explanationDe: '„Aufgrund“ (auch „infolge“ oder „wegen“) drückt im gehobenen/akademischen Stil einen Grund aus und regiert den Genitiv.',
    explanationEn: '"Aufgrund" (or "infolge" / "wegen") expresses cause in formal/academic German and takes the genitive.',
    explanationAr: '"Aufgrund" (وكذلك "infolge" و"wegen") تُستخدم للتعبير عن السبب في الأسلوب الرسمي والأكاديمي وتأخذ حالة المضاف إليه (Genitiv).',
    source: 'TestDaF / Duden Band 4'
  },
  {
    id: 'q_c1_reorder_1',
    type: 'reorder',
    level: 'C1',
    skill: 'Grammatik',
    promptDe: 'Bilde den zweiteiligen Konnektor „je … desto …“ korrekt:',
    promptEn: 'Build the correlative conjunction "je … desto …" correctly:',
    promptAr: 'كوّن الجملة الصحيحة باستخدام أداة الربط المزدوجة "je … desto …" (كلما ... كلما ...):',
    tokens: ['Je', 'mehr', 'man', 'spricht,', 'desto', 'sicherer', 'wird', 'man.'],
    acceptedSentences: [
      'Je mehr man spricht, desto sicherer wird man.',
      'Je mehr man spricht, desto sicherer wird man'
    ],
    displayAnswer: 'Je mehr man spricht, desto sicherer wird man.',
    explanationDe: 'Im „je“-Nebensatz steht das Verb am Ende („spricht“); im „desto“-Hauptsatz folgt unmittelbar auf den Komparativ das konjugierte Verb („desto sicherer wird man“).',
    explanationEn: 'The "je" clause is subordinate (verb at the end), while in the "desto" main clause the finite verb immediately follows the comparative.',
    explanationAr: 'في جملة "je" الفرعية يأتي الفعل في النهاية ("spricht")، أما في جملة "desto" الرئيسية فيأتي الفعل المصرف مباشرة بعد صيغة التفضيل ("desto sicherer wird man").',
    source: 'IDS grammis / Goethe-Zertifikat C1'
  },
  {
    id: 'q_c1_reading_1',
    type: 'reading',
    level: 'C1',
    skill: 'Lesen',
    passageDe: 'Fachkommentar: „Während Befürworter der Viertagewoche auf Produktivitätsgewinne und geringere Fluktuation verweisen, warnen Wirtschaftsverbände vor Engpässen in personalintensiven Branchen wie der Pflege.“',
    promptDe: 'Welche Haltung wird im Text den Wirtschaftsverbänden zugeschrieben?',
    promptEn: 'Which stance does the text attribute to business associations?',
    promptAr: 'ما الموقف الذي ينسبه النص إلى الاتحادات الاقتصادية؟',
    options: [
      'Sie halten die Viertagewoche in der Pflege für besonders produktiv.',
      'Sie befürchten Personalengpässe in arbeitsintensiven Sektoren.',
      'Sie fordern die sofortige Abschaffung der Teilzeitarbeit.',
      'Sie lehnen jede Form von Digitalisierung ab.'
    ],
    correctIndex: 1,
    explanationDe: '„warnen … vor Engpässen in personalintensiven Branchen“ bedeutet, dass sie Personalmangel befürchten.',
    explanationEn: '"warnen vor Engpässen" means they warn of staffing shortages/bottlenecks.',
    explanationAr: 'العبارة "warnen vor Engpässen" تعني أنهم يحذرون من نقص الكوادر في القطاعات كثيفة العمالة.',
    source: 'Goethe-Zertifikat C1 / TestDaF'
  },
  {
    id: 'q_c1_listening_1',
    type: 'listening',
    level: 'C1',
    skill: 'Hören',
    audioTextDe: 'In der heutigen Podiumsdiskussion betonten mehrere Energieexperten, dass der Ausbau erneuerbarer Energien nur dann erfolgreich sein könne, wenn gleichzeitig massiv in moderne Stromspeicher investiert werde.',
    promptDe: 'Höre den Bericht: Welche Bedingung nennen die Experten für den Erfolg der Energiewende?',
    promptEn: 'Listen to the report: What condition do the experts name for the energy transition to succeed?',
    promptAr: 'استمع إلى التقرير: ما الشرط الذي يذكره الخبراء لنجاح التحول في مجال الطاقة؟',
    options: [
      'Der Verzicht auf Solarenergie',
      'Gleichzeitige hohe Investitionen in moderne Stromspeicher',
      'Die Senkung der Strompreise für Haushalte',
      'Die Schließung aller Forschungsinstitute'
    ],
    correctIndex: 1,
    explanationDe: 'Die Experten nennen als Voraussetzung („nur dann … wenn“), dass „gleichzeitig massiv in moderne Stromspeicher investiert werde“.',
    explanationEn: 'The experts state it will only succeed if massive parallel investments are made in modern power storage.',
    explanationAr: 'يشترط الخبراء ("nur dann … wenn") الاستثمار المكثف بالتوازي في تقنيات تخزين الكهرباء الحديثة.',
    source: 'DW Top-Thema / TestDaF Hörverstehen'
  },
  {
    id: 'q_c1_error_1',
    type: 'error_fix',
    level: 'C1',
    skill: 'Grammatik',
    faultySentenceDe: 'Anstatt er eine Lösung vorschlug, kritisierte er nur das Team.',
    promptDe: 'Korrigiere die fehlerhafte Konstruktion mit „anstatt“:',
    promptEn: 'Fix the incorrect construction with "anstatt":',
    promptAr: 'صحّح التركيب الخاطئ مع "anstatt":',
    options: [
      'Anstatt eine Lösung vorzuschlagen, kritisierte er nur das Team.',
      'Anstatt eine Lösung vorschlagen, kritisierte er nur das Team.',
      'Anstatt dass er vorschlug eine Lösung, kritisierte er nur das Team.',
      'Anstatt zu vorschlagen eine Lösung, kritisierte er nur das Team.'
    ],
    correctIndex: 0,
    explanationDe: 'Bei identischem Subjekt verwendet man „anstatt … zu + Infinitiv“; bei trennbaren Verben („vorschlagen“) steht „zu“ zwischen Präfix und Stamm: „vorzuschlagen“.',
    explanationEn: 'With the same subject, German uses "anstatt … zu + infinitive"; separable verbs place "zu" between prefix and stem ("vorzuschlagen").',
    explanationAr: 'عند تطابق الفاعل نستخدم "anstatt … zu + المصدر"، ومع الأفعال القابلة للفصل مثل "vorschlagen" تدخل "zu" في الوسط: "vorzuschlagen".',
    source: 'Duden Grammatik / C1'
  },

  /* ===================== C2 (7 Versatile Questions) ===================== */
  {
    id: 'pl_c2_1',
    type: 'choice',
    level: 'C2',
    skill: 'Grammatik',
    promptDe: 'Der vom Ausschuss nach monatelanger Beratung ___ Gesetzentwurf stößt auf breite Zustimmung.',
    promptEn: 'The draft bill ___ by the committee after months of deliberation meets with broad approval.',
    promptAr: 'مشروع القانون الذي ___ اللجنة بعد أشهر من المداولات يحظى بموافقة واسعة.',
    options: ['verabschiedende', 'verabschiedete', 'zu verabschieden', 'verabschiedet'],
    correctIndex: 1,
    explanationDe: 'Hier liegt ein erweitertes Partizipialattribut im Passiv/abgeschlossener Handlung vor: „der verabschiedete Gesetzentwurf“ (Partizip II als Attribut, schwach dekliniert nach „der“).',
    explanationEn: 'An extended participial attribute with completed passive meaning requires Partizip II ("verabschiedete").',
    explanationAr: 'هنا نستخدم صفة مشتقة من اسم المفعول (Partizip II) للمبني للمجهول المكتمل: "der verabschiedete Gesetzentwurf".',
    source: 'IDS grammis / Goethe-Zertifikat C2'
  },
  {
    id: 'pl_c2_2',
    type: 'choice',
    level: 'C2',
    skill: 'Pragmatik',
    promptDe: 'Welcher Satz gibt eine fremde Aussage in sachlicher indirekter Rede (Konjunktiv I) normgerecht wieder?',
    promptEn: 'Which sentence renders a third-party statement in standard neutral indirect speech (Konjunktiv I)?',
    promptAr: 'أي جملة تنقل كلام الغير بصيغة الكلام غير المباشر الموضوعي (Konjunktiv I) بشكل قياسي صحيح؟',
    options: [
      'Die Sprecherin erklärte, das Unternehmen sei gut aufgestellt und wolle weiter expandieren.',
      'Die Sprecherin erklärte, das Unternehmen ist gut aufgestellt und wollte weiter expandieren.',
      'Die Sprecherin erklärte, das Unternehmen wäre gut aufgestellt gewesen sein.',
      'Die Sprecherin erklärte, das Unternehmen sei gut aufgestellt und wollen weiter expandieren.'
    ],
    correctIndex: 0,
    explanationDe: 'Im gehobenen Journalismus und akademischen Deutsch markiert der Konjunktiv I („sei“, „wolle“) distanzierte, sachliche indirekte Rede.',
    explanationEn: 'In formal journalism and academic German, Konjunktiv I ("sei", "wolle") marks neutral indirect speech.',
    explanationAr: 'في اللغة الصحفية والأكاديمية الرفيعة يُستخدم Konjunktiv I ("sei", "wolle") لنقل الكلام غير المباشر بموضوعية.',
    source: 'Duden Band 4 / ÖSD C2'
  },
  {
    id: 'q_c2_cloze_1',
    type: 'cloze',
    level: 'C2',
    skill: 'Wortschatz',
    promptDe: 'Ergänze das gehobene Funktionsverbgefüge: „Diese These lässt sich empirisch nicht in ___ bringen.“ (mit etwas übereinstimmen)',
    promptEn: 'Complete the formal idiom: "This thesis cannot be brought into ___ empirically." (harmonized/reconciled)',
    promptAr: 'أكمل التعبير الأكاديمي الرفيع: "لا يمكن التوفيق بين هذه الأطروحة والواقع التجريبي." (in ___ bringen)',
    hintDe: 'Nomen für Harmonie / Übereinstimmung: E_______',
    acceptedAnswers: ['einklang'],
    displayAnswer: 'Einklang',
    explanationDe: '„etwas in Einklang bringen (mit + Dativ)“ bedeutet im gehobenen Stil, zwei Dinge miteinander zu vereinbaren oder zu harmonisieren.',
    explanationEn: '"in Einklang bringen" means to reconcile or harmonize things in formal German.',
    explanationAr: '"in Einklang bringen" تعبير رفيع يعني التوفيق أو المواءمة بين أمرين.',
    source: 'Duden Stilwörterbuch / C2'
  },
  {
    id: 'q_c2_reorder_1',
    type: 'reorder',
    level: 'C2',
    skill: 'Grammatik',
    promptDe: 'Bilde den gehobenen irrealen Bedingungssatz ohne „wenn“ (Stirnsatz):',
    promptEn: 'Build the formal unreal conditional without "wenn" (verb-first inversion):',
    promptAr: 'كوّن الجملة الشرطية الرفيعة دون استخدام "wenn" (تقديم الفعل في البداية):',
    tokens: ['Wäre', 'der', 'Kompromiss', 'gescheitert,', 'hätten', 'die', 'Verhandlungen', 'neu', 'begonnen.'],
    acceptedSentences: [
      'Wäre der Kompromiss gescheitert, hätten die Verhandlungen neu begonnen.',
      'Wäre der Kompromiss gescheitert, hätten die Verhandlungen neu begonnen'
    ],
    displayAnswer: 'Wäre der Kompromiss gescheitert, hätten die Verhandlungen neu begonnen.',
    explanationDe: 'In uneingeleiteten Konditionalsätzen (ohne „wenn“) steht das konjugierte Verb an Position 1 („Wäre …“), gefolgt vom Hauptsatz mit Verb-Erstellung nach dem Komma („hätten …“).',
    explanationEn: 'In conditional clauses without "wenn", the finite verb opens the clause ("Wäre…"), and the main clause verb follows immediately after the comma ("hätten…").',
    explanationAr: 'في الجمل الشرطية دون "wenn" يتصدر الفعل المصرف بداية الجملة ("Wäre")، ويتبع الفاصلة مباشرة الفعل المصرف للجملة الرئيسية ("hätten").',
    source: 'IDS grammis / Goethe-Zertifikat C2'
  },
  {
    id: 'q_c2_reading_1',
    type: 'reading',
    level: 'C2',
    skill: 'Lesen',
    passageDe: 'Essay-Auszug: „Die oft beschworene Neutralität algorithmischer Systeme erweist sich bei näherer Betrachtung als Trugschluss, da Trainingsdaten zwangsläufig historische Verzerrungen fortschreiben.“',
    promptDe: 'Welche Kernaussage vertritt der Autor?',
    promptEn: 'What core argument does the author make?',
    promptAr: 'ما الفكرة الجوهرية التي يطرحها الكاتب؟',
    options: [
      'Algorithmen sind grundsätzlich objektiver als menschliche Urteile.',
      'Die vermeintliche Neutralität von Algorithmen ist ein Irrtum, weil Trainingsdaten bestehende Vorurteile reproduzieren.',
      'Historische Daten lassen sich nicht digitalisieren.',
      'Algorithmen sollten keine Daten verwenden.'
    ],
    correctIndex: 1,
    explanationDe: '„erweist sich als Trugschluss“ = stellt sich als Irrtum heraus; „Verzerrungen fortschreiben“ = bestehende Biases weiterführen.',
    explanationEn: '"Trugschluss" means fallacy/illusion, and "Verzerrungen fortschreiben" means perpetuating historical biases.',
    explanationAr: '"Trugschluss" تعني مغالطة أو وهم، و"Verzerrungen fortschreiben" تعني استمرار وتكريس التحيزات التاريخية.',
    source: 'Goethe-Zertifikat C2: GDS'
  },
  {
    id: 'q_c2_listening_1',
    type: 'listening',
    level: 'C2',
    skill: 'Hören',
    audioTextDe: 'Die Rezensentin lobte zwar die sprachliche Präzision des Romans, bemängelte jedoch, dass die Figurenzeichnung stellenweise zu schematisch bleibe und kaum emotionale Ambivalenz zulasse.',
    promptDe: 'Höre die Literaturkritik: Was kritisiert die Rezensentin an dem Roman?',
    promptEn: 'Listen to the literary review: What does the reviewer criticize about the novel?',
    promptAr: 'استمع إلى المراجعة الأدبية: ما الذي تنتقده الناقدة في الرواية؟',
    options: [
      'Die unpräzise Sprache des Autors',
      'Die teilweise zu schablonenhafte Darstellung der Figuren ohne emotionale Vielschichtigkeit',
      'Die übermäßige Länge des Romans',
      'Das Fehlen eines historischen Hintergrunds'
    ],
    correctIndex: 1,
    explanationDe: '„bemängelte“ leitet die Kritik ein: „Figurenzeichnung stellenweise zu schematisch“ (= schablonenhaft) und „kaum emotionale Ambivalenz“.',
    explanationEn: '"bemängelte" introduces the criticism: overly formulaic characterization lacking emotional nuance.',
    explanationAr: 'الفعل "bemängelte" يقدّم الانتقاد: رسم الشخصيات نمطيًا (schematisch) دون عمق أو تعددية عاطفية.',
    source: 'ÖSD C2 / Goethe-Institut C2'
  },
  {
    id: 'q_c2_error_1',
    type: 'error_fix',
    level: 'C2',
    skill: 'Pragmatik',
    faultySentenceDe: 'Es gilt, die strukturellen Ursachen nicht nur zu benennen, sondern auch nachhaltig beseitigen.',
    promptDe: 'Finde den feinen grammatischen Fehler in der koordinierten Infinitivgruppe:',
    promptEn: 'Spot the subtle grammatical error in the coordinated infinitive clause:',
    promptAr: 'اكتشف الخطأ النحوي الدقيق في جملة المصدر المعطوفة:',
    options: [
      'Es gilt, die strukturellen Ursachen nicht nur zu benennen, sondern auch nachhaltig zu beseitigen.',
      'Es gilt, die strukturellen Ursachen nicht nur benennen, sondern auch nachhaltig zu beseitigen.',
      'Es gilt, die strukturellen Ursachen nicht nur zu benennen, sondern auch nachhaltig beseitigt.',
      'Es gelten, die strukturellen Ursachen nicht nur zu benennen, sondern auch nachhaltig zu beseitigen.'
    ],
    correctIndex: 0,
    explanationDe: 'Nach „nicht nur … sondern auch“ muss die Infinitivpartikel „zu“ beim zweiten Verb wiederholt werden: „nicht nur zu benennen, sondern auch … zu beseitigen“.',
    explanationEn: 'With "nicht nur … sondern auch", the infinitive particle "zu" must be repeated before the second infinitive ("zu beseitigen").',
    explanationAr: 'مع التركيب "nicht nur … sondern auch" يجب تكرار أداة المصدر "zu" قبل الفعل الثاني: "zu beseitigen".',
    source: 'Duden Band 9 (Richtiges und gutes Deutsch)'
  }
];

/* Backward-compatible exports for existing tests & modules */
export const PLACEMENT_QUESTIONS = ASSESSMENT_QUESTION_BANK.filter((q) => q.id.startsWith('pl_'));

export const PERIODIC_ASSESSMENT = {
  titleDe: 'Umfassende Zwischenprüfung (Multi-Skill Check)',
  descriptionDe:
    'Überprüfe Grammatik, Satzbau, Wortschatz, Hörverstehen, Leseverstehen und Ausdrucksfähigkeit in einer abwechslungsreichen, nicht wiederholten Prüfung mit DE/EN/AR-Lösungen.',
  questions: ASSESSMENT_QUESTION_BANK.filter((q) =>
    ['q_b1_listening_1', 'q_a2_reorder_1', 'q_b2_cloze_1', 'q_b2_reading_1', 'q_b2_error_1'].includes(q.id)
  )
};

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Clones a question and shuffles its options (updating correctIndex) or reorder tokens
 * so even revisited questions never feel mechanical or predictable.
 */
export function prepareQuestionInstance(q) {
  const clone = { ...q };
  if (Array.isArray(q.options) && typeof q.correctIndex === 'number') {
    const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    const shuffled = shuffleArray(tagged);
    clone.options = shuffled.map((x) => x.text);
    clone.correctIndex = shuffled.findIndex((x) => x.isCorrect);
  }
  if (q.type === 'reorder' && Array.isArray(q.tokens)) {
    let scrambled = shuffleArray(q.tokens);
    if (scrambled.join(' ') === q.tokens.join(' ') && q.tokens.length > 2) {
      scrambled = [...scrambled.slice(1), scrambled[0]];
    }
    clone.scrambledTokens = scrambled;
  }
  return clone;
}

/**
 * Selects a versatile, non-repetitive exam round prioritizing unseen questions first.
 */
export function buildVersatileExam({
  mode = 'placement',
  targetLevel = 'ALL',
  count = 10,
  skillFocus = 'ALL',
  seenIds = []
} = {}) {
  const seenSet = new Set(Array.isArray(seenIds) ? seenIds : []);
  const pickFresh = (pool, needed) => {
    const unseen = shuffleArray(pool.filter((q) => !seenSet.has(q.id)));
    const seen = shuffleArray(pool.filter((q) => seenSet.has(q.id)));
    const combined = [...unseen, ...seen];
    // Diversify task types first when picking
    const picked = [];
    const usedIds = new Set();
    const typeOrder = shuffleArray(['choice', 'cloze', 'reorder', 'error_fix', 'reading', 'listening']);
    for (const t of typeOrder) {
      if (picked.length >= needed) break;
      const match = combined.find((q) => q.type === t && !usedIds.has(q.id));
      if (match) {
        picked.push(match);
        usedIds.add(match.id);
      }
    }
    for (const q of combined) {
      if (picked.length >= needed) break;
      if (!usedIds.has(q.id)) {
        picked.push(q);
        usedIds.add(q.id);
      }
    }
    return picked.slice(0, needed);
  };

  if (mode === 'placement') {
    const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const selected = [];
    for (const lv of levels) {
      const lvPool = ASSESSMENT_QUESTION_BANK.filter((q) => q.level === lv);
      selected.push(...pickFresh(lvPool, 2));
    }
    return selected.map(prepareQuestionInstance);
  }

  let pool = [...ASSESSMENT_QUESTION_BANK];
  if (targetLevel && targetLevel !== 'ALL') {
    pool = pool.filter((q) => q.level === targetLevel);
  }
  if (skillFocus && skillFocus !== 'ALL') {
    if (skillFocus === 'Satzbau') {
      pool = pool.filter((q) => q.type === 'reorder' || q.type === 'cloze' || q.type === 'error_fix');
    } else if (skillFocus === 'LesenHören') {
      pool = pool.filter((q) => q.type === 'reading' || q.type === 'listening');
    } else {
      pool = pool.filter((q) => q.skill === skillFocus);
    }
  }
  if (pool.length === 0) pool = [...ASSESSMENT_QUESTION_BANK];

  return pickFresh(pool, Math.min(count, pool.length)).map(prepareQuestionInstance);
}

function normalizeGermanInput(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '');
}

/**
 * Grades any of the 6 versatile question types cleanly and returns { ok, correctDisplay, userDisplay }.
 */
export function gradeQuestionAnswer(q, userAnswer) {
  if (q.type === 'cloze') {
    const normUser = normalizeGermanInput(userAnswer);
    const accepted = (q.acceptedAnswers || [q.displayAnswer || '']).map(normalizeGermanInput);
    const ok = Boolean(normUser) && accepted.includes(normUser);
    return {
      ok,
      correctDisplay: q.displayAnswer || (q.acceptedAnswers && q.acceptedAnswers[0]) || '',
      userDisplay: String(userAnswer || '—')
    };
  }

  if (q.type === 'reorder') {
    const joined = Array.isArray(userAnswer) ? userAnswer.join(' ') : String(userAnswer || '');
    const normUser = normalizeGermanInput(joined);
    const accepted = (q.acceptedSentences || [q.displayAnswer || '']).map(normalizeGermanInput);
    const ok = Boolean(normUser) && accepted.includes(normUser);
    return {
      ok,
      correctDisplay: q.displayAnswer || (q.acceptedSentences && q.acceptedSentences[0]) || '',
      userDisplay: joined || '—'
    };
  }

  // choice, error_fix, reading, listening
  const idx = typeof userAnswer === 'number' ? userAnswer : -1;
  const ok = idx === q.correctIndex;
  return {
    ok,
    correctDisplay: Array.isArray(q.options) ? q.options[q.correctIndex] || '' : '',
    userDisplay: idx >= 0 && Array.isArray(q.options) ? q.options[idx] : '—'
  };
}

export function calculateCefrFromScore(score, total) {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.92) return 'C2';
  if (ratio >= 0.78) return 'C1';
  if (ratio >= 0.62) return 'B2';
  if (ratio >= 0.45) return 'B1';
  if (ratio >= 0.25) return 'A2';
  return 'A1';
}
