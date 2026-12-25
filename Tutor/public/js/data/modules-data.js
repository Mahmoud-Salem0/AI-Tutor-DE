/**
 * All 10 Dedicated Interactive German Learning Modules (CEFR A1-C2)
 * Authoritative sources: Goethe-Institut, DW Learn German, Duden, IDS, CEFR/GER, telc, ÖSD.
 * Each module provides:
 * - Rules & Explanations (distinguishing established linguistic rules vs stylistic recommendations)
 * - Practical Examples (DE + EN + AR + audio playback)
 * - Interactive Exercises / Tests with verified answer keys and explanations
 */

export const LEARNING_MODULES = [
  {
    id: 'grammatik',
    number: 1,
    titleDe: 'Grammatik',
    titleEn: 'Grammar',
    titleAr: 'القواعد',
    icon: '📐',
    skill: 'Grammatik',
    source: 'Duden Grammatik / IDS (Grammis) / Goethe-Institut',
    summaryDe: 'Satzbau (V2 & Satzklammer), Kasus, Nebensätze, Tempora, Konjunktiv II und Passiv — klar strukturiert nach CEFR.',
    lessons: [
      {
        level: 'A1-B1',
        titleDe: 'Verbposition: V2-Regel im Hauptsatz & Verb-Endstellung im Nebensatz',
        ruleType: 'Feste grammatische Regel (IDS / Duden)',
        explanationDe: 'Im deutschen Aussagesatz steht das konjugierte Verb immer an Position 2 (V2-Regel) — auch wenn ein Zeit- oder Ortsadverb an Position 1 steht („Heute lerne ich Deutsch“, nicht „Heute ich lerne Deutsch“). Nach subordinierenden Konjunktionen wie „weil“, „dass“, „obwohl“ oder „wenn“ wandert das konjugierte Verb an das Ende des Nebensatzes.',
        explanationEn: 'In German main declarative clauses, the conjugated verb always occupies Position 2 (V2 rule). After subordinating conjunctions (weil, dass, obwohl, wenn), the conjugated verb moves to the end of the clause.',
        explanationAr: 'في الجملة الخبرية الرئيسية بالألمانية يحتل الفعل المصرف دائمًا الموقع الثاني (قاعدة V2)، حتى لو بدأت الجملة بظرف زمان أو مكان. أما بعد أدوات الربط الثانوية مثل weil و dass و obwohl فينتقل الفعل المصرف إلى نهاية الجملة الفرعية.',
        examples: [
          { de: 'Morgen fahre ich mit dem Zug nach München.', en: 'Tomorrow I am going to Munich by train.', ar: 'غدًا سأسافر بالقطار إلى ميونخ.' },
          { de: 'Ich lerne täglich, weil ich bald die B2-Prüfung bestehen möchte.', en: 'I study daily because I want to pass the B2 exam soon.', ar: 'أدرس يوميًا لأنني أريد اجتياز امتحان B2 قريبًا.' }
        ]
      },
      {
        level: 'B2-C2',
        titleDe: 'Konzessive Strukturen (obwohl vs. trotzdem vs. trotz) & Stilniveau',
        ruleType: 'Regel + Stilempfehlung (Duden / IDS)',
        explanationDe: 'Feste Regel: „obwohl“ leitet einen Nebensatz ein (Verb am Ende), „trotzdem“ ist ein Konjunktionaladverb im Hauptsatz (Position 1 + Inversion), und „trotz“ verlangt als Präposition im Standarddeutschen den Genitiv („trotz des Regens“). Stilempfehlung: In formellen Texten (B2–C2) wirkt die Genitiv-Nominalisierung mit „trotz“ kompakter und gehobener.',
        explanationEn: 'Rule: "obwohl" takes a subordinate clause, "trotzdem" is a main-clause adverb triggering inversion, and "trotz" takes the genitive in standard German. Style tip: nominalization with "trotz" elevates formal B2–C2 writing.',
        explanationAr: 'قاعدة ثابتة: "obwohl" تفتح جملة فرعية (الفعل في النهاية)، و"trotzdem" ظرف ربط في جملة رئيسية، و"trotz" حرف جر يأخذ حالة المضاف إليه (Genitiv). نصيحة أسلوبية: استخدام "trotz + Genitiv" يمنح النص الرسمي طابعًا أكثر رقيًا في B2–C2.',
        examples: [
          { de: 'Obwohl er wenig Zeit hatte, half er uns.', en: 'Although he had little time, he helped us.', ar: 'رغم أنه لم يكن لديه وقت كافٍ، ساعدنا.' },
          { de: 'Trotz seines Zeitmangels unterstützte er das Projekt.', en: 'Despite his lack of time, he supported the project.', ar: 'رغم ضيق وقته، دعم المشروع.' }
        ]
      }
    ],
    exercises: [
      {
        id: 'gr_1',
        level: 'A2',
        promptDe: 'Welcher Satz beachtet die V2-Regel korrekt?',
        options: [
          'Am Wochenende ich besuche meine Familie.',
          'Am Wochenende besuche ich meine Familie.',
          'Am Wochenende meine Familie ich besuche.'
        ],
        correctIndex: 1,
        explanationDe: '„Am Wochenende“ besetzt Position 1, daher muss das konjugierte Verb „besuche“ direkt auf Position 2 stehen (Inversion).'
      },
      {
        id: 'gr_2',
        level: 'B1',
        promptDe: 'Ergänze den Nebensatz korrekt: „Er kommt heute nicht zur Arbeit, weil er sich ___ .“',
        options: [
          'hat erkältet',
          'erkältet hat',
          'erkältet ist'
        ],
        correctIndex: 1,
        explanationDe: 'Nach „weil“ steht das konjugierte Hilfsverb „hat“ am Satzende; reflexive Verben bilden das Perfekt immer mit „haben“.'
      },
      {
        id: 'gr_3',
        level: 'B2',
        promptDe: 'Wähle die standardsprachlich korrekte Genitivform: „Trotz ___ blieben alle ruhig.“',
        options: [
          'die große Verspätung',
          'der großen Verspätung',
          'den großen Verspätungen'
        ],
        correctIndex: 1,
        explanationDe: '„Verspätung“ ist feminin (die Verspätung); im Genitiv Singular lautet der Artikel „der“ und das Adjektiv erhält die Endung „-en“.'
      }
    ]
  },
  {
    id: 'wortschatz',
    number: 2,
    titleDe: 'Wortschatz',
    titleEn: 'Vocabulary',
    titleAr: 'المفردات',
    icon: '📚',
    skill: 'Wortschatz',
    source: 'Goethe-Institut Wortlisten (A1–B1) / Duden / DW',
    summaryDe: 'Nomen immer mit Artikel und Plural lernen, Nomen-Verb-Verbindungen (Funktionsverbgefüge) und präzise Synonyme.',
    lessons: [
      {
        level: 'A1-B2',
        titleDe: 'Wortschatz-Strategie: Artikel-Endungen & Nomen-Verb-Verbindungen',
        ruleType: 'Feste Regel + Lernstrategie (Duden / Goethe-Institut)',
        explanationDe: 'Feste Genus-Regel: Nomen auf -ung, -heit, -keit, -schaft, -tion, -tät sind immer feminin (die). Nomen auf -chen und -lein sind immer Neutrum (das). Ab B2 sind Funktionsverbgefüge wie „eine Entscheidung treffen“, „in Frage stellen“ oder „Kritik üben“ entscheidend für idiomatisches Deutsch.',
        explanationEn: 'Fixed gender rule: nouns ending in -ung, -heit, -keit, -schaft, -tion, -tät are always feminine (die); -chen/-lein are always neuter (das). From B2 onward, collocations like "eine Entscheidung treffen" are key to natural German.',
        explanationAr: 'قاعدة ثابتة للجنس: الأسماء المنتهية بـ -ung و -heit و -keit و -schaft و -tion و -tät تكون دائمًا مؤنثة (die)، والمنتهية بـ -chen و -lein دائمًا محايدة (das). ومن مستوى B2 تصبح التراكيب الاصطلاحية مثل "eine Entscheidung treffen" أساسية.',
        examples: [
          { de: 'Die Lösung, die Freiheit, die Möglichkeit (alle feminin: die)', en: 'The solution, freedom, possibility (all feminine)', ar: 'الحل، الحرية، الإمكانية (كلها مؤنثة)' },
          { de: 'Wir müssen endlich eine klare Entscheidung treffen.', en: 'We must finally make a clear decision.', ar: 'يجب أن نتخذ أخيرًا قرارًا واضحًا.' }
        ]
      }
    ],
    exercises: [
      {
        id: 'wo_1',
        level: 'A1',
        promptDe: 'Welchen Artikel hat jedes Nomen mit der Endung „-keit“ (z. B. Möglichkeit, Pünktlichkeit)?',
        options: ['der', 'die', 'das'],
        correctIndex: 1,
        explanationDe: 'Alle deutschen Nomen auf „-keit“ und „-heit“ sind ausnahmslos feminin (die).'
      },
      {
        id: 'wo_2',
        level: 'B2',
        promptDe: 'Welches Verb bildet das korrekte Funktionsverbgefüge mit „Kritik“? „Der Bericht ___ scharfe Kritik an der Planung.“',
        options: ['macht', 'übt', 'nimmt'],
        correctIndex: 1,
        explanationDe: 'Die idiomatische Nomen-Verb-Verbindung im Standarddeutschen lautet „Kritik üben an + Dativ“.'
      }
    ]
  },
  {
    id: 'sprechen',
    number: 3,
    titleDe: 'Sprechen',
    titleEn: 'Speaking',
    titleAr: 'المحادثة والتحدث',
    icon: '🎙️',
    skill: 'Sprechen',
    source: 'CEFR (GER) / Goethe-Zertifikat Mündliche Kommunikation',
    summaryDe: 'Spontanes Sprechen, Redemittel zum Strukturieren, Meinungsäußerung und direkte Mikrofon-Übungen.',
    lessons: [
      {
        level: 'A2-C1',
        titleDe: 'Strukturiert sprechen: Redemittel für Alltag & Diskussion',
        ruleType: 'Stilempfehlung / Pragmatik (Goethe-Institut / CEFR)',
        explanationDe: 'Gutes gesprochenes Deutsch wirkt flüssig durch klare Gesprächssignale (Diskursmarker): „Meiner Ansicht nach …“, „Einerseits …, andererseits …“, „Um auf Ihren Punkt zurückzukommen …“. Nutze diese Bausteine, um Zeit zum Nachdenken zu gewinnen, ohne den Gesprächsfluss zu verlieren.',
        explanationEn: 'Fluent spoken German relies on discourse markers like "Meiner Ansicht nach…" and "Einerseits…, andererseits…" to structure arguments and buy thinking time naturally.',
        explanationAr: 'يعتمد التحدث السلس بالألمانية على عبارات الربط والتنظيم مثل "Meiner Ansicht nach..." و"Einerseits..., andererseits..." لترتيب الأفكار ومنحك وقتًا طبيعيًا للتفكير.',
        examples: [
          { de: 'Meiner Erfahrung nach hilft regelmäßiges Sprechen am meisten.', en: 'In my experience, regular speaking helps the most.', ar: 'بحسب تجربتي، التحدث المنتظم هو أكثر ما يساعد.' },
          { de: 'Darf ich dazu kurz etwas ergänzen?', en: 'May I briefly add something to that?', ar: 'هل لي أن أضيف شيئًا قصيرًا إلى ذلك؟' }
        ]
      }
    ],
    speakingPractice: {
      promptDe: 'Sprich 2–3 Sätze ins Mikrofon: Stell dir vor, ein Freund fragt dich, wie man am besten eine neue Sprache lernt. Nutze mindestens ein Redemittel („Meiner Meinung nach …“ oder „Es ist wichtig, dass …“).',
      modelAnswerDe: 'Meiner Meinung nach lernt man eine neue Sprache am besten, indem man jeden Tag aktiv spricht und hört. Außerdem ist es wichtig, dass man keine Angst vor Fehlern hat, denn aus Fehlern lernt man am schnellsten.'
    },
    exercises: [
      {
        id: 'sp_1',
        level: 'B1',
        promptDe: 'Wie widerspricht man in einer Diskussion höflich und professionell?',
        options: [
          'Das ist komplett falsch!',
          'Ich verstehe Ihren Punkt, sehe das aber etwas anders, weil …',
          'Nein, niemals!'
        ],
        correctIndex: 1,
        explanationDe: 'Im Deutschen wirkt ein abgemilderter Widerspruch mit Anerkennung des Gegenübers („Ich verstehe Ihren Punkt, aber …“) diplomatisch und kompetent.'
      }
    ]
  },
  {
    id: 'hoeren',
    number: 4,
    titleDe: 'Hören',
    titleEn: 'Listening',
    titleAr: 'الاستماع',
    icon: '🎧',
    skill: 'Hören',
    source: 'DW Learn German (Langsam gesprochene Nachrichten) / Goethe-Institut',
    summaryDe: 'Authentisches Hörverstehen mit echter deutscher Sprachausgabe, regulierbarem Sprechtempo und ausblendbarem Transkript.',
    lessons: [
      {
        level: 'A2-C1',
        titleDe: 'Hörstrategien: Global-, Selektiv- und Detailverstehen',
        ruleType: 'Didaktische Methode (Goethe-Institut / DW)',
        explanationDe: 'Versuche nicht, beim ersten Hören jedes einzelne Wort zu übersetzen. Höre zuerst auf das Hauptthema (Globalverstehen), achte beim zweiten Hören auf Schlüsselwörter wie Zahlen, Zeiten, Orte und Negationen („nicht“, „kein“, „allerdings“).',
        explanationEn: 'Do not try to translate every single word on the first listen. Listen first for gist, then on the second pass focus on numbers, times, places, and negations.',
        explanationAr: 'لا تحاول ترجمة كل كلمة في الاستماع الأول. استمع أولاً للفكرة العامة، وفي المرة الثانية ركّز على الأرقام والأوقات والأماكن وأدوات النفي.',
        examples: [
          { de: 'Achtung auf Negationen: „Der Kurs findet NICHT am Dienstag, sondern erst am Donnerstag statt.“', en: 'Watch negations: "The course does NOT take place on Tuesday, but on Thursday."', ar: 'انتبه لأدوات النفي: "الدورة لا تُعقد يوم الثلاثاء بل يوم الخميس."' }
        ]
      }
    ],
    listeningAudio: {
      titleDe: 'Hörtext: Bahn-Durchsage & Terminänderung (B1/B2)',
      transcriptDe: 'Guten Tag, hier spricht Frau Lindner von der Zahnarztpraxis am Marktplatz. Leider müssen wir Ihren Termin am Mittwoch um 10 Uhr verschieben, da Frau Doktor Klein kurzfristig auf einer Fortbildung ist. Wir können Ihnen stattdessen Donnerstag um 14 Uhr 30 oder Freitag um 9 Uhr anbieten. Bitte rufen Sie uns bis morgen Mittag zurück.'
    },
    exercises: [
      {
        id: 'ho_1',
        level: 'B1',
        promptDe: 'Warum wird der ursprüngliche Termin am Mittwoch verschoben?',
        options: [
          'Die Praxis wird renoviert.',
          'Frau Doktor Klein ist auf einer Fortbildung.',
          'Der Patient hat den Termin abgesagt.'
        ],
        correctIndex: 1,
        explanationDe: 'Im Hörtext heißt es: „da Frau Doktor Klein kurzfristig auf einer Fortbildung ist.“'
      },
      {
        id: 'ho_2',
        level: 'B1',
        promptDe: 'Welche alternativen Termine bietet die Praxis an?',
        options: [
          'Donnerstag 14:30 Uhr oder Freitag 9:00 Uhr',
          'Mittwoch 14:30 Uhr oder Freitag 10:00 Uhr',
          'Montag 9:00 Uhr oder Dienstag 14:30 Uhr'
        ],
        correctIndex: 0,
        explanationDe: 'Frau Lindner nennt genau „Donnerstag um 14 Uhr 30 oder Freitag um 9 Uhr“.'
      }
    ]
  },
  {
    id: 'lesen',
    number: 5,
    titleDe: 'Lesen',
    titleEn: 'Reading',
    titleAr: 'القراءة',
    icon: '📖',
    skill: 'Lesen',
    source: 'Goethe-Zertifikat / telc / DW Kultur & Gesellschaft',
    summaryDe: 'Sachtexte, Zeitungsartikel und Alltagstexte gezielt analysieren — mit Schlüsselvokabeln und Verständnisfragen.',
    lessons: [
      {
        level: 'B1-C1',
        titleDe: 'Lesetext: Arbeiten im Wandel — Homeoffice in Deutschland',
        ruleType: 'Leseverstehen (Goethe / telc Format)',
        explanationDe: '„Seit einigen Jahren hat sich die Arbeitswelt in Deutschland spürbar verändert. Immer mehr Unternehmen ermöglichen ihren Beschäftigten hybrides Arbeiten: Zwei bis drei Tage pro Woche arbeiten viele Angestellte von zu Hause aus, die übrigen Tage im Büro. Befürworter schätzen vor allem den Wegfall langer Pendelzeiten und die bessere Vereinbarkeit von Familie und Beruf. Kritiker weisen jedoch darauf hin, dass der spontane Austausch unter Kolleginnen und Kollegen sowie die Einarbeitung neuer Mitarbeitender im Homeoffice schwieriger sein können.“',
        explanationEn: 'Read the German passage above carefully to practice identifying main ideas, pros, and cons without translating word for word.',
        explanationAr: 'اقرأ النص الألماني أعلاه بعناية للتدرب على استخراج الفكرة الرئيسية والمزايا والعيوب دون ترجمة حرفية.',
        examples: [
          { de: 'Schlüsselwort: „die Vereinbarkeit von Familie und Beruf“', en: 'Work-life / family-career balance', ar: 'التوفيق بين الأسرة والعمل' },
          { de: 'Schlüsselwort: „die Einarbeitung“', en: 'Onboarding / initial job training', ar: 'التدريب الأولي للموظف الجديد' }
        ]
      }
    ],
    exercises: [
      {
        id: 'le_1',
        level: 'B1',
        promptDe: 'Was versteht der Text unter „hybridem Arbeiten“?',
        options: [
          'Man arbeitet ausschließlich nachts.',
          'Man teilt die Arbeitswoche zwischen Homeoffice und Büro auf.',
          'Man arbeitet gleichzeitig für zwei verschiedene Firmen.'
        ],
        correctIndex: 1,
        explanationDe: 'Der Text erklärt direkt nach dem Doppelpunkt: „Zwei bis drei Tage pro Woche … von zu Hause aus, die übrigen Tage im Büro.“'
      },
      {
        id: 'le_2',
        level: 'B2',
        promptDe: 'Welchen Kritikpunkt nennen Kritiker laut Text?',
        options: [
          'Das Internet im Büro ist zu langsam.',
          'Der spontane Austausch und die Einarbeitung neuer Mitarbeitender können schwieriger sein.',
          'Angestellte pendeln im Homeoffice länger.'
        ],
        correctIndex: 1,
        explanationDe: 'Im letzten Satz nennen Kritiker ausdrücklich den schwierigeren spontanen Austausch und die Einarbeitung.'
      }
    ]
  },
  {
    id: 'schreiben',
    number: 6,
    titleDe: 'Schreiben',
    titleEn: 'Writing',
    titleAr: 'الكتابة',
    icon: '✍️',
    skill: 'Schreiben',
    source: 'Goethe-Zertifikat / ÖSD / Duden Briefe & E-Mails',
    summaryDe: 'Formelle & halbformelle E-Mails, Beschwerden, Stellungnahmen und Aufsätze — mit automatischer Korrektur und Musterlösung.',
    lessons: [
      {
        level: 'B1-C1',
        titleDe: 'Aufbau einer überzeugenden formellen E-Mail oder Stellungnahme',
        ruleType: 'Konvention & Stilempfehlung (Duden / Goethe-Institut)',
        explanationDe: 'Jeder formelle deutsche Text folgt einer klaren Struktur: 1. Präziser Betreff, 2. Passende Anrede („Sehr geehrte Damen und Herren,“ — danach Komma und im nächsten Satz klein weiter, außer bei „Sie“ oder Nomen), 3. Anlass/Hauptteil mit Konnektoren („zunächst“, „darüber hinaus“, „deshalb“), 4. Höflicher Schluss & Grußformel („Mit freundlichen Grüßen“ — ohne Komma!).',
        explanationEn: 'Standard German formal emails require a clear subject, salutation with comma (next line lowercase unless noun/"Sie"), structured body with connectors, and closing "Mit freundlichen Grüßen" (with NO comma after it).',
        explanationAr: 'تتبع الرسالة الرسمية بالألمانية هيكلًا واضحًا: عنوان دقيق، تحية رسمية متبوعة بفاصلة (ويبدأ السطر التالي بحرف صغير إلا إذا كان اسمًا أو Sie)، نص منظم بروابط منطقية، وخاتمة "Mit freundlichen Grüßen" بدون فاصلة بعدها.',
        examples: [
          { de: 'Sehr geehrter Herr Schneider,\nvielen Dank für Ihre schnelle Rückmeldung.', en: 'Dear Mr. Schneider, thank you for your quick reply.', ar: 'السيد شنايدر المحترم، شكرًا جزيلاً على ردكم السريع.' },
          { de: 'Mit freundlichen Grüßen\nMax Mustermann', en: 'Kind regards, Max Mustermann', ar: 'مع أطيب التحيات، ماكس موسترمان' }
        ]
      }
    ],
    writingTask: {
      promptDe: 'Schreibaufgabe (B1/B2): Schreibe eine kurze formelle E-Mail (4–6 Sätze) an eine Sprachschule. Du möchtest deinen Deutschkurs wegen einer Dienstreise um eine Woche verschieben und fragst nach den neuen Terminen.',
      modelSolutionDe: 'Betreff: Bitte um Verschiebung meines Deutschkurses\n\nSehr geehrte Damen und Herren,\n\nich habe mich für den B2-Intensivkurs ab dem 12. Mai angemeldet. Leider muss ich in dieser Woche kurzfristig an einer Dienstreise teilnehmen. Deshalb möchte ich Sie freundlich bitten, meine Teilnahme um eine Woche zu verschieben. Könnten Sie mir bitte mitteilen, ob im darauffolgenden Kurs noch ein Platz frei ist?\n\nFür Ihre Mühe bedanke ich mich im Voraus.\n\nMit freundlichen Grüßen\n[Dein Name]'
    },
    exercises: [
      {
        id: 'sc_1',
        level: 'B1',
        promptDe: 'Welche Zeichensetzung nach „Mit freundlichen Grüßen“ ist laut Duden korrekt?',
        options: [
          'Mit freundlichen Grüßen,',
          'Mit freundlichen Grüßen (kein Komma)',
          'Mit freundlichen Grüßen;'
        ],
        correctIndex: 1,
        explanationDe: 'Im Gegensatz zum Englischen („Kind regards,“) steht im Deutschen nach der Grußformel kein Komma (Duden-Regel).'
      }
    ]
  },
  {
    id: 'aussprache',
    number: 7,
    titleDe: 'Aussprache',
    titleEn: 'Pronunciation',
    titleAr: 'النطق والصوتيات',
    icon: '🗣️',
    skill: 'Aussprache',
    source: 'Duden Aussprachewörterbuch (Band 6) / DW Phonetik',
    summaryDe: 'Ich-Laut vs. Ach-Laut, Umlaute (ä, ö, ü), sp-/st-Anlaut, Auslautverhärtung und Wortakzent — mit Hör- und Nachsprechtraining.',
    lessons: [
      {
        level: 'A1-C1',
        titleDe: 'Ich-Laut [ç] vs. Ach-Laut [x] & Umlaute ü / ö',
        ruleType: 'Feste phonetische Regel (Duden Band 6)',
        explanationDe: 'Nach den dunklen Vokalen a, o, u, au wird „ch“ hinten am Gaumen als Ach-Laut [x] gesprochen (Buch, Nacht, doch, auch). Nach den hellen Vokalen e, i, ä, ö, ü, ei, eu sowie nach Konsonanten (l, n, r) wird „ch“ vorn als weicher Ich-Laut [ç] gesprochen (ich, sprechen, Bücher, Milch). Für „ü“ [yː] forme die Lippen wie bei „u“, sprich aber gleichzeitig ein „i“.',
        explanationEn: 'After back vowels (a, o, u, au), "ch" is pronounced as [x] (Buch, Nacht). After front vowels (e, i, ä, ö, ü, ei, eu) and consonants, "ch" is the soft [ç] (ich, Milch, Bücher). For "ü", round your lips for "u" while saying "i".',
        explanationAr: 'بعد الحروف الصوتية الخلفية (a, o, u, au) يُنطق "ch" كحرف الخاء [x] مثل Buch و Nacht. أما بعد الحروف الأمامية (e, i, ä, ö, ü, ei, eu) والسواكن فيُنطق ناعمًا [ç] مثل ich و Milch. ولنطق ü ضمّ شفتيك كحرف u وانطق i في الوقت نفسه.',
        examples: [
          { de: 'Ach-Laut [x]: das Buch, die Nacht, machen, auch', en: 'book, night, to do, also', ar: 'الكتاب، الليل، يفعل، أيضًا' },
          { de: 'Ich-Laut [ç]: die Bücher, ich, sprechen, die Milch, richtig', en: 'books, I, to speak, milk, correct', ar: 'الكتب، أنا، يتحدث، الحليب، صحيح' },
          { de: 'Minimalpaare: fühlen vs. füllen | schon vs. schön | zahlen vs. zählen', en: 'feel vs fill | already vs beautiful | pay vs count', ar: 'يشعر مقابل يملأ | بالفعل مقابل جميل | يدفع مقابل يعدّ' }
        ]
      }
    ],
    exercises: [
      {
        id: 'au_1',
        level: 'A2',
        promptDe: 'In welchem Wort wird „ch“ als weicher Ich-Laut [ç] ausgesprochen?',
        options: ['das Buch', 'die Bücher', 'die Nacht'],
        correctIndex: 1,
        explanationDe: 'In „die Bücher“ steht vor „ch“ der Umlaut „ü“ (heller Vokal), daher wird es als Ich-Laut [ç] gesprochen — anders als im Singular „das Buch“ [x].'
      },
      {
        id: 'au_2',
        level: 'B1',
        promptDe: 'Wie wird „sp“ am Wortanfang (z. B. sprechen, Sport) im Standarddeutschen ausgesprochen?',
        options: ['Wie [sp] im Englischen', 'Wie [ʃp] (schp)', 'Wie [zp]'],
        correctIndex: 1,
        explanationDe: 'Am Wort- oder Stammanfang werden „sp“ und „st“ im Standarddeutschen immer als [ʃp] und [ʃt] ausgesprochen (sprechen = [ˈʃpʁɛçn̩]).'
      }
    ]
  },
  {
    id: 'redewendungen',
    number: 8,
    titleDe: 'Redewendungen',
    titleEn: 'Idioms & Expressions',
    titleAr: 'التعبيرات الاصطلاحية والأمثال',
    icon: '💡',
    skill: 'Wortschatz',
    source: 'Duden Band 11 (Redewendungen) / DW Das sagt man so!',
    summaryDe: 'Authentische deutsche Idiome, umgangssprachliche Wendungen und gehobene Ausdrücke sicher verstehen und anwenden.',
    lessons: [
      {
        level: 'B1-C2',
        titleDe: 'Wörtliche Bedeutung vs. übertragene Bedeutung',
        ruleType: 'Idiomatik & Register (Duden Band 11)',
        explanationDe: 'Redewendungen lassen sich nicht Wort für Wort übersetzen. Achte immer auf das Register (umgangssprachlich vs. neutral/gehoben): „Ich drücke dir die Daumen!“ passt perfekt unter Freunden und Kollegen, während „etwas auf den Punkt bringen“ auch in formellen Präsentationen exzellent klingt.',
        explanationEn: 'Idioms cannot be translated literally. Always note register: "Daumen drücken" fits casual/collegial speech, while "etwas auf den Punkt bringen" excels even in formal presentations.',
        explanationAr: 'لا يمكن ترجمة التعبيرات الاصطلاحية حرفيًا، وينبغي الانتباه لمستوى الرسمية: "Daumen drücken" يناسب الأصدقاء والزملاء، بينما "etwas auf den Punkt bringen" ممتاز حتى في العروض الرسمية.',
        examples: [
          { de: 'Ich drücke dir für die Prüfung fest die Daumen! (viel Glück wünschen)', en: 'Fingers crossed for your exam!', ar: 'أتمنى لك كل التوفيق في الامتحان!' },
          { de: 'Sie hat das Problem genau auf den Punkt gebracht. (präzise zusammenfassen)', en: 'She hit the nail on the head / summarized it precisely.', ar: 'لخّصت المشكلة بدقة بالغة وأصابت كبد الحقيقة.' },
          { de: 'Das steht außer Frage. (das ist völlig sicher/unbestritten)', en: 'That is beyond question.', ar: 'هذا أمر لا شك فيه / مفروغ منه.' }
        ]
      }
    ],
    exercises: [
      {
        id: 're_1',
        level: 'B1',
        promptDe: 'Was bedeutet die Redewendung „nur Bahnhof verstehen“?',
        options: [
          'Man wartet am Hauptbahnhof auf einen Zug.',
          'Man versteht überhaupt nichts von dem, was gesagt wird.',
          'Man spricht sehr gut Deutsch.'
        ],
        correctIndex: 1,
        explanationDe: '„Nur Bahnhof verstehen“ ist eine verbreitete umgangssprachliche Wendung für „gar nichts verstehen“.'
      },
      {
        id: 're_2',
        level: 'B2',
        promptDe: 'Was bedeutet „etwas unter die Lupe nehmen“?',
        options: [
          'Etwas schnell vergessen',
          'Etwas sehr genau und kritisch untersuchen',
          'Etwas teuer verkaufen'
        ],
        correctIndex: 1,
        explanationDe: 'Laut Duden Band 11 bedeutet „unter die Lupe nehmen“, einen Sachverhalt äußerst genau zu prüfen.'
      }
    ]
  },
  {
    id: 'berufsdeutsch',
    number: 9,
    titleDe: 'Berufsdeutsch',
    titleEn: 'Professional & Business German',
    titleAr: 'الألمانية المهنية وبيئة العمل',
    icon: '💼',
    skill: 'Schreiben',
    source: 'Goethe-Institut Deutsch am Arbeitsplatz / telc Deutsch Beruf / Duden',
    summaryDe: 'Bewerbungen, Vorstellungsgespräche, geschäftliche E-Mails, Meetings, Protokolle und diplomatische Verhandlungen.',
    lessons: [
      {
        level: 'B1-C2',
        titleDe: 'Professionelle Kommunikation: Konjunktiv II & präzise Geschäftsformeln',
        ruleType: 'Stilempfehlung / Berufssprache (telc Beruf / Duden)',
        explanationDe: 'Im deutschen Berufsalltag gelten Klarheit, Pünktlichkeit und höfliche Distanz („Sie“). Nutze den Konjunktiv II („Könnten Sie …“, „Wäre es möglich …“) für Bitten und verbindliche Formulierungen statt vager Ausdrücke. Im Anhang einer E-Mail schreibt man „Im Anhang finden Sie …“ oder „Anbei sende ich Ihnen …“.',
        explanationEn: 'German workplace communication values clarity, punctuality, formal "Sie", and Konjunktiv II for polite requests. Standard attachment phrase: "Im Anhang finden Sie…" or "Anbei sende ich Ihnen…".',
        explanationAr: 'تتميز بيئة العمل الألمانية بالوضوح والالتزام بالمواعيد وصيغة الاحترام "Sie" واستخدام Konjunktiv II للطلبات المهذبة. ولإرفاق الملفات نستخدم: "Im Anhang finden Sie..." أو "Anbei sende ich Ihnen...".',
        examples: [
          { de: 'Anbei sende ich Ihnen die aktualisierte Präsentation zur Durchsicht.', en: 'Attached I am sending you the updated presentation for review.', ar: 'أرفق لكم العرض التقديمي المحدّث للمراجعة.' },
          { de: 'Wäre es Ihnen möglich, mir bis Donnerstag ein kurzes Feedback zu geben?', en: 'Would it be possible for you to give me brief feedback by Thursday?', ar: 'هل يمكنكم تزويدي بملاحظات موجزة بحلول يوم الخميس؟' }
        ]
      }
    ],
    exercises: [
      {
        id: 'be_1',
        level: 'B2',
        promptDe: 'Welche Formulierung ist in einer geschäftlichen E-Mail am professionellsten?',
        options: [
          'Schick mir die Datei bis morgen!',
          'Könnten Sie mir die Datei bitte bis morgen Mittag zukommen lassen?',
          'Ich will die Datei morgen haben.'
        ],
        correctIndex: 1,
        explanationDe: '„zukommen lassen“ in Verbindung mit Konjunktiv II („Könnten Sie …“) ist die höfliche Standardformulierung im deutschen Geschäftsverkehr.'
      },
      {
        id: 'be_2',
        level: 'B2',
        promptDe: 'Was bedeutet „über den Tellerrand hinausschauen“ im Vorstellungsgespräch?',
        options: [
          'In der Kantine arbeiten',
          'Zusammenhänge über den eigenen Aufgabenbereich hinaus erkennen und kreativ denken',
          'Immer pünktlich Feierabend machen'
        ],
        correctIndex: 1,
        explanationDe: 'Im Berufsdeutsch beschreibt diese Wendung bereichsübergreifendes, ganzheitliches Denken.'
      }
    ]
  },
  {
    id: 'pruefung',
    number: 10,
    titleDe: 'Prüfungsvorbereitung (Goethe / telc / ÖSD)',
    titleEn: 'Exam Preparation (Goethe, telc, ÖSD)',
    titleAr: 'التحضير للامتحانات الرسمية',
    icon: '🎓',
    skill: 'Prüfung',
    source: 'Goethe-Zertifikat / telc Deutsch / ÖSD Prüfungsordnungen / CEFR',
    summaryDe: 'Prüfungsformate, Bewertungskriterien, Zeitmanagement und authentische Übungsaufgaben für Goethe, telc und ÖSD (A1–C2).',
    lessons: [
      {
        level: 'A1-C2',
        titleDe: 'Vergleich der offiziellen Prüfungen & Bewertungsfokus',
        ruleType: 'Offizielle Prüfungsstruktur (Goethe / telc / ÖSD)',
        explanationDe: '• Goethe-Zertifikat (A1–C2): Modulare Prüfung ab B1 (Lesen, Hören, Schreiben, Sprechen können einzeln abgelegt werden; Bestehensgrenze 60 % pro Modul).\n• telc Deutsch (A1–C2 & Beruf): Enthält ab B1 einen eigenen Teil „Sprachbausteine“ (Grammatik & Wortschatz im Lückentext); schriftliche und mündliche Prüfung werden getrennt gewertet (je 60 %).\n• ÖSD (Österreichisches Sprachdiplom): Plurizentrischer Ansatz — berücksichtigt Standarddeutsch aus Deutschland, Österreich und der Schweiz (D-A-CH).',
        explanationEn: 'Goethe-Zertifikat (modular from B1, 60% pass per module); telc Deutsch (includes "Sprachbausteine" cloze grammar/vocab section, 60% written + 60% oral); ÖSD (pluricentric D-A-CH German).',
        explanationAr: 'شهادة غوته (Goethe): وحدات مستقلة بدءًا من B1 ونسبة النجاح 60%. شهادة telc: تتضمن قسم "Sprachbausteine" للقواعد والمفردات. شهادة ÖSD: تعتمد اللغة الألمانية المعيارية في ألمانيا والنمسا وسويسرا (D-A-CH).',
        examples: [
          { de: 'Prüfungstipp Schreiben: Alle Leitpunkte der Aufgabe abdecken — fehlende Leitpunkte kosten direkt Inhaltspunkte!', en: 'Writing exam tip: Address every single bullet point in the prompt!', ar: 'نصيحة لامتحان الكتابة: احرص على تغطية جميع النقاط المطلوبة في السؤال!' },
          { de: 'ÖSD D-A-CH Beispiel: das Brötchen (DE) = die Semmel (AT) = das Brötli (CH)', en: 'D-A-CH regional standard variants for bread roll', ar: 'أمثلة للتنوع المعياري (ألمانيا/النمسا/سويسرا) لخبز السندويتش' }
        ]
      }
    ],
    exercises: [
      {
        id: 'pr_1',
        level: 'B2',
        promptDe: 'telc-Sprachbausteine (Lückentext): „Ich wende mich heute ___ Sie, da ich eine Frage zu Ihrer Anzeige habe.“',
        options: ['zu', 'an', 'bei'],
        correctIndex: 1,
        explanationDe: 'Das reflexive Verb lautet fest „sich wenden an + Akkusativ“ (an Sie).'
      },
      {
        id: 'pr_2',
        level: 'B2',
        promptDe: 'Goethe-Zertifikat B2 Strategie: Wie viele Prozent braucht man in der Regel mindestens, um ein einzelnes Modul zu bestehen?',
        options: ['50 %', '60 %', '75 %'],
        correctIndex: 1,
        explanationDe: 'Bei den modularen Goethe-Zertifikaten (B1–C2) liegt die Bestehensgrenze bei 60 % (60 von 100 Punkten) pro Modul.'
      }
    ]
  }
];
