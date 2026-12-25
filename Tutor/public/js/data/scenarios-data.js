/**
 * All 7 Dedicated Live-Learning Modes (A-G) & Role-Play Scenarios
 * Grounded in Goethe-Institut, DW Learn German / Nicos Weg, Duden, IDS grammis,
 * Council of Europe CEFR Companion Volume (A1-C2), telc, and ÖSD.
 */

export const LIVE_LEARNING_MODES = [
  { id: 'A', label: 'A. Freies Gespräch', description: 'Natürliche Alltagsgespräche über Themen deiner Wahl.' },
  { id: 'B', label: 'B. Berufsdeutsch', description: 'Meetings, Präsentationen, Bewerbungen und Büroalltag.' },
  { id: 'C', label: 'C. Diskussionen', description: 'Strukturierte Debatten mit Meinungen, Argumenten und Gegenargumenten.' },
  { id: 'D', label: 'D. Rollenspiele', description: 'Vorstellungsgespräch, Restaurant, Reisen, Kundenservice, Verhandlung & Präsentation.' },
  { id: 'E', label: 'E. Hörverständnis', description: 'Der Tutor spricht Deutsch und prüft dein Verständnis mit gezielten Fragen.' },
  { id: 'F', label: 'F. Aussprachetraining', description: 'Gezieltes Training für Ich-/Ach-Laut, Umlaute (ä/ö/ü), sp-/st- und Wortakzent.' },
  { id: 'G', label: 'G. Prüfungsvorbereitung', description: 'Live-Simulationen für Goethe-Zertifikat, telc und ÖSD (A1–C2).' }
];

export const CONVERSATION_SCENARIOS = [
  {
    id: 'freies_gespraech',
    modeCode: 'A',
    title: 'A · Freies Gespräch (Alltag & Themen nach Wahl)',
    category: 'Freies Gespräch',
    recommendedLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    roleDe: 'Persönliche/r DaF-Deutschlehrer/in',
    descriptionDe: 'Sprich völlig frei über Alltag, Hobbys, Kultur oder Aktuelles — mit lebendigen Rückfragen und gezieltem Feedback.',
    descriptionEn: 'Speak freely about everyday topics, hobbies, or current events with natural follow-up questions.',
    descriptionAr: 'تحدث بحرية عن المواضيع اليومية أو الهوايات أو الأحداث الجارية مع أسئلة متابعة طبيعية.',
    openers: {
      A1: 'Hallo! Schön, dass du da bist. Wie geht es dir heute und was machst du am liebsten in deiner Freizeit?',
      A2: 'Hallo! Worüber möchtest du heute auf Deutsch sprechen? Erzähl mir gern, wie deine Woche bisher war.',
      B1: 'Willkommen zu unserer Deutschstunde! Welches Thema interessiert dich heute besonders — Alltag, Reisen, Arbeit oder Kultur?',
      B2: 'Herzlich willkommen! Worüber wollen wir heute diskutieren? Schlage gern ein Thema vor, das dich aktuell beschäftigt.',
      C1: 'Hallo! Heute können wir frei auf gehobenem Niveau sprechen. Welches gesellschaftliche oder persönliche Thema möchtest du vertiefen?',
      C2: 'Willkommen! Wähle gern ein anspruchsvolles Thema — wir achten heute besonders auf Stilnuancen, Präzision und idiomatischen Ausdruck.'
    },
    followUps: [
      'Das klingt spannend! Kannst du mir ein konkretes Beispiel dazu erzählen?',
      'Warum ist dir dieser Aspekt persönlich besonders wichtig?',
      'Wie unterscheidet sich das von deinen früheren Erfahrungen?'
    ],
    listeningPrompt: {
      textDe: 'Wer jeden Tag fünfzehn Minuten aktiv Deutsch spricht und neue Ausdrücke direkt im Gespräch anwendet, verbessert seine Sprachflüssigkeit deutlich schneller als durch reines Auswendiglernen.',
      questionDe: 'Was empfiehlt der Sprecher für schnellere Fortschritte?',
      options: [
        'Nur einzelne Wörter auswendig lernen',
        'Täglich 15 Minuten aktiv sprechen und Ausdrücke im Gespräch anwenden',
        'Einmal im Monat eine Vokabelliste lesen'
      ],
      correctIndex: 1,
      explanationDe: 'Der Text empfiehlt ausdrücklich tägliches aktives Sprechen (15 Minuten) und direkte Anwendung im Gespräch.'
    },
    usefulPhrases: [
      { de: 'Meiner Erfahrung nach …', en: 'In my experience …', ar: 'بحسب تجربتي …' },
      { de: 'Das erinnert mich daran, dass …', en: 'That reminds me that …', ar: 'هذا يذكرني بأن …' },
      { de: 'Könnten Sie das bitte etwas langsamer wiederholen?', en: 'Could you repeat that a bit more slowly?', ar: 'هل يمكنك تكرار ذلك ببطء أكثر؟' }
    ]
  },
  {
    id: 'berufsdeutsch_meeting',
    modeCode: 'B',
    title: 'B · Berufsdeutsch: Geschäftsmeeting & Projektupdate',
    category: 'Berufsdeutsch',
    recommendedLevels: ['B1', 'B2', 'C1', 'C2'],
    roleDe: 'Abteilungsleiter/in in einem deutschen Unternehmen',
    descriptionDe: 'Projektstatus berichten, Zeitpläne abstimmen, Risiken benennen und professionell im Team kommunizieren.',
    descriptionEn: 'Report project status, align schedules, flag risks, and communicate professionally in a German workplace.',
    descriptionAr: 'تقديم تقارير المشاريع، تنسيق الجداول الزمنية، وتوضيح المخاطر بأسلوب مهني ألماني.',
    openers: {
      A1: 'Guten Tag! Heute sprechen wir über unsere Arbeit. Was machen Sie heute im Büro?',
      A2: 'Guten Tag! Wie läuft Ihr aktuelles Projekt? Haben Sie alle Aufgaben für diese Woche geschafft?',
      B1: 'Willkommen zur Wochenbesprechung! Könnten Sie uns kurz den aktuellen Stand Ihres Projekts vorstellen?',
      B2: 'Vielen Dank für Ihre Teilnahme. Unser Hauptpunkt heute ist der Zeitplan für das nächste Quartal: Welche Risiken sehen Sie aktuell?',
      C1: 'Lassen Sie uns direkt in die Agenda einsteigen. Angesichts knapper Ressourcen müssen wir Prioritäten neu setzen. Was schlagen Sie vor?',
      C2: 'Willkommen zur Lenkungsrunde. Bitte skizzieren Sie prägnant die strategischen Meilensteine und mögliche Abhängigkeiten bis zum Quartalsende.'
    },
    followUps: [
      'Welche konkreten nächsten Schritte schlagen Sie bis Freitag vor?',
      'Wie können wir diesen Engpass realistisch abfedern?',
      'Wen sollten wir für die Freigabe noch einbinden?'
    ],
    listeningPrompt: {
      textDe: 'Ich stimme dem Entwurf grundsätzlich zu, halte jedoch den Abgabetermin am 10. Mai für zu knapp. Mein Vorschlag wäre der 17. Mai, damit wir die Qualitätssicherung sauber abschließen können.',
      questionDe: 'Welchen neuen Abgabetermin schlägt der Sprecher vor?',
      options: ['10. Mai', '17. Mai', '24. Mai'],
      correctIndex: 1,
      explanationDe: 'Der Sprecher schlägt ausdrücklich den 17. Mai vor.'
    },
    usefulPhrases: [
      { de: 'Lassen Sie mich kurz den aktuellen Stand zusammenfassen.', en: 'Let me briefly summarize the current status.', ar: 'اسمح لي أن ألخص سريعًا الوضع الحالي.' },
      { de: 'Ich verstehe Ihren Einwand, möchte jedoch ergänzen, dass …', en: 'I see your objection, however I would like to add that …', ar: 'أتفهم اعتراضك، غير أنني أود أن أضيف أن …' },
      { de: 'Halten wir die nächsten Schritte verbindlich fest.', en: 'Let us record the next steps clearly.', ar: 'دعنا نثبّت الخطوات القادمة بوضوح.' }
    ]
  },
  {
    id: 'diskussion_pro_contra',
    modeCode: 'C',
    title: 'C · Diskussion: Strukturierte Pro-/Contra-Debatte',
    category: 'Diskussionen',
    recommendedLevels: ['B1', 'B2', 'C1', 'C2'],
    roleDe: 'Diskussionspartner/in & Moderator/in',
    descriptionDe: 'Eigene Thesen vertreten, Argumente logisch begründen, auf Gegenargumente eingehen und überzeugend abwägen.',
    descriptionEn: 'Defend theses, justify arguments logically, respond to counterarguments, and weigh trade-offs.',
    descriptionAr: 'طرح الآراء والدفاع عنها، تقديم الحجج المنطقية، والرد على الحجج المضادة بموضوعية.',
    openers: {
      A1: 'Hallo! Findest du das Leben in der Stadt oder auf dem Land besser? Warum?',
      A2: 'Heute diskutieren wir: Ist Online-Unterricht besser als Unterricht im Klassenzimmer? Was meinst du?',
      B1: 'Unser Diskussionsthema heute: „Sollten Autos aus den Innenstädten verbannt werden?“ Welche Position vertreten Sie und warum?',
      B2: 'Herzlich willkommen zur Debatte! Thema: „Künstliche Intelligenz am Arbeitsplatz — eher Chance oder Risiko?“ Bitte begründen Sie Ihre These.',
      C1: 'Steigen wir in die Kontroverse ein: „Sollte eine Vier-Tage-Woche bei vollem Lohnausgleich gesetzlich gefördert werden?“ Wie wägen Sie Chancen und Risiken ab?',
      C2: 'Zur heutigen Streitfrage: „Bedroht die zunehmende Algorithmisierung unsere kulturelle Urteilskraft?“ Ich freue mich auf Ihre differenzierte Stellungnahme.'
    },
    followUps: [
      'Ein starkes Argument! Aber wie würden Sie Kritikern antworten, die vor hohen Kosten warnen?',
      'Welches konkrete Beispiel aus dem Alltag oder der Wirtschaft stützt Ihre These?',
      'Welche Kompromisslösung halten Sie langfristig für am sinnvollsten?'
    ],
    listeningPrompt: {
      textDe: 'Einerseits sparen Beschäftigte durch Homeoffice viel Pendelzeit. Andererseits betonen viele Teams, dass spontane Ideen häufiger im direkten persönlichen Austausch entstehen.',
      questionDe: 'Welchen Nachteil nennt der Sprecher nach „Andererseits“?',
      options: [
        'Homeoffice ist gesetzlich verboten',
        'Spontane Ideen entstehen häufiger im direkten persönlichen Austausch',
        'Pendeln ist günstiger geworden'
      ],
      correctIndex: 1,
      explanationDe: 'Der Sprecher nennt den Verlust des direkten persönlichen Austauschs für spontane Ideen.'
    },
    usefulPhrases: [
      { de: 'Einerseits …, andererseits …', en: 'On the one hand …, on the other hand …', ar: 'من ناحية … ومن ناحية أخرى …' },
      { de: 'Ein überzeugendes Argument dafür ist, dass …', en: 'A convincing argument for this is that …', ar: 'ومن الحجج المقنعة لذلك أن …' },
      { de: 'Dem möchte ich entgegenhalten, dass …', en: 'I would counter that by saying …', ar: 'وأود الرد على ذلك بأن …' }
    ]
  },
  {
    id: 'rollenspiel_vorstellung',
    modeCode: 'D',
    title: 'D · Rollenspiel: Vorstellungsgespräch',
    category: 'Rollenspiele',
    recommendedLevels: ['B1', 'B2', 'C1', 'C2'],
    roleDe: 'Personalleiter/in',
    descriptionDe: 'Überzeugend über Qualifikationen, Stärken, Motivation und Gehaltsvorstellungen sprechen.',
    descriptionEn: 'Practice job interview questions on experience, strengths, motivation, and expectations.',
    descriptionAr: 'التدرب على مقابلة العمل باللغة الألمانية: الخبرة، نقاط القوة، الدوافع، وتوقعات الراتب.',
    openers: {
      A1: 'Guten Tag! Willkommen zum Gespräch. Bitte stellen Sie sich kurz vor.',
      A2: 'Willkommen! Vielen Dank für Ihre Bewerbung. Warum möchten Sie gern bei uns arbeiten?',
      B1: 'Guten Tag! Wir haben Ihren Lebenslauf gelesen. Erzählen Sie bitte: Was interessiert Sie besonders an dieser Position?',
      B2: 'Herzlich willkommen zum Vorstellungsgespräch! Welche Erfahrungen aus Ihren bisherigen Projekten qualifizieren Sie besonders für diese Stelle?',
      C1: 'Schön, dass wir uns kennenlernen. Schildern Sie bitte eine anspruchsvolle berufliche Situation, die Sie erfolgreich gelöst haben.',
      C2: 'Willkommen! Welchen strategischen Mehrwert würden Sie in den ersten hundert Tagen in unserem Unternehmen schaffen?'
    },
    followUps: [
      'Welche Stärken schätzen Ihre Kolleginnen und Kollegen besonders an Ihnen?',
      'Wie gehen Sie mit kritischem Feedback oder engem Zeitdruck um?',
      'Welche Fragen haben Sie selbst noch an unser Team?'
    ],
    listeningPrompt: {
      textDe: 'Diese Position interessiert mich besonders, weil ich meine dreijährige Erfahrung im Projektmanagement mit internationaler Kundenkommunikation verbinden kann.',
      questionDe: 'Wie viele Jahre Erfahrung im Projektmanagement nennt die Bewerberin?',
      options: ['Ein Jahr', 'Drei Jahre', 'Fünf Jahre'],
      correctIndex: 1,
      explanationDe: 'Sie spricht ausdrücklich von ihrer „dreijährigen Erfahrung im Projektmanagement“.'
    },
    usefulPhrases: [
      { de: 'Ich interessiere mich besonders für diese Position, weil …', en: 'I am particularly interested in this position because …', ar: 'أنا مهتم بشكل خاص بهذه الوظيفة لأن …' },
      { de: 'Zu meinen wichtigsten Stärken zählt …', en: 'One of my key strengths is …', ar: 'من أهم نقاط قوتي …' },
      { de: 'Ich verfüge über fundierte Erfahrung im Bereich …', en: 'I have solid experience in the field of …', ar: 'لدي خبرة راسخة في مجال …' }
    ]
  },
  {
    id: 'rollenspiel_restaurant',
    modeCode: 'D',
    title: 'D · Rollenspiel: Restaurant & Café',
    category: 'Rollenspiele',
    recommendedLevels: ['A1', 'A2', 'B1'],
    roleDe: 'Kellner/in in einem deutschen Restaurant',
    descriptionDe: 'Tisch reservieren, nach Zutaten/Allergien fragen, bestellen, reklamieren und bezahlen.',
    descriptionEn: 'Reserve a table, ask about ingredients, order politely, handle issues, and pay.',
    descriptionAr: 'حجز طاولة، السؤال عن المكونات، الطلب بأدب، والتعامل مع الفاتورة.',
    openers: {
      A1: 'Guten Abend! Herzlich willkommen. Haben Sie einen Tisch reserviert? Was möchten Sie trinken?',
      A2: 'Guten Abend! Hier ist die Speisekarte. Darf ich Ihnen schon ein Getränk bringen?',
      B1: 'Herzlich willkommen! Unser Tagesgericht heute ist frischer Lachs mit Rosmarinkartoffeln. Haben Sie Allergien oder besondere Wünsche?',
      B2: 'Guten Abend! Darf ich Ihnen unsere saisonale Empfehlung vorstellen, oder haben Sie bereits etwas ausgewählt?',
      C1: 'Herzlich willkommen! Falls Sie eine Weinbegleitung oder eine vegetarische Alternative wünschen, berate ich Sie sehr gern.',
      C2: 'Guten Abend! Darf ich Sie zunächst mit einem Aperitif begrüßen, bevor wir die Menüfolge besprechen?'
    },
    followUps: [
      'Möchten Sie dazu noch eine Vorspeise oder einen Beilagensalat?',
      'War alles zu Ihrer Zufriedenheit?',
      'Möchten Sie zusammen oder getrennt bezahlen — bar oder mit Karte?'
    ],
    listeningPrompt: {
      textDe: 'Ich hätte gern die Gemüsesuppe als Vorspeise und danach die Käsespätzle. Könnten Sie mir bitte noch ein großes stilles Wasser bringen?',
      questionDe: 'Welches Getränk bestellt der Gast?',
      options: ['Ein großes stilles Wasser', 'Eine Apfelschorle', 'Einen Espresso'],
      correctIndex: 0,
      explanationDe: 'Der Gast bittet um „ein großes stilles Wasser“.'
    },
    usefulPhrases: [
      { de: 'Ich hätte gern …', en: 'I would like …', ar: 'أود الحصول على …' },
      { de: 'Könnten Sie mir etwas Vegetarisches empfehlen?', en: 'Could you recommend something vegetarian?', ar: 'هل يمكنك اقتراح طبق نباتي؟' },
      { de: 'Die Rechnung, bitte! Stimmt so.', en: 'The bill, please! Keep the change.', ar: 'الحساب من فضلك! احتفظ بالباقي.' }
    ]
  },
  {
    id: 'rollenspiel_reisen_kundenservice',
    modeCode: 'D',
    title: 'D · Rollenspiel: Reisen, Hotel & Kundenservice',
    category: 'Rollenspiele',
    recommendedLevels: ['A2', 'B1', 'B2'],
    roleDe: 'Kundenservice-Mitarbeiter/in (Bahn / Hotel / Service)',
    descriptionDe: 'Zugverspätung klären, Umbuchung verhandeln, Beschwerde höflich formulieren und Lösungen finden.',
    descriptionEn: 'Resolve train delays, rebook tickets/hotels, and make polite customer service complaints.',
    descriptionAr: 'التعامل مع تأخير القطارات، تعديل الحجوزات، وتقديم الشكاوى بأسلوب مهذب وفعّال.',
    openers: {
      A1: 'Guten Tag! Willkommen am Schalter. Wie kann ich Ihnen helfen?',
      A2: 'Guten Tag beim Kundenservice! Haben Sie eine Frage zu Ihrer Reise oder Ihrer Buchung?',
      B1: 'Guten Tag! Ich sehe, Ihr Zug nach Frankfurt hat Verspätung. Wie kann ich Ihnen am besten weiterhelfen?',
      B2: 'Guten Tag, Kundenservice! Schildern Sie mir bitte kurz Ihr Anliegen zu Ihrer Buchung oder Bestellung, damit wir schnell eine Lösung finden.',
      C1: 'Willkommen beim Service-Team. Es tut mir leid, falls es zu Unannehmlichkeiten kam — schildern Sie mir gern den genauen Sachverhalt.',
      C2: 'Guten Tag! Lassen Sie uns Ihr Anliegen direkt klären und prüfen, welche Kulanz- oder Umbuchungsoptionen wir Ihnen anbieten können.'
    },
    followUps: [
      'Haben Sie Ihre Buchungsnummer kurz zur Hand?',
      'Wäre eine kostenfreie Umbuchung auf die nächste Verbindung für Sie passend?',
      'Kann ich sonst noch etwas für Sie erledigen?'
    ],
    listeningPrompt: {
      textDe: 'Mein Anschlusszug ist leider abgefahren, weil der ICE dreißig Minuten Verspätung hatte. Könnten Sie mir bitte die Zugbindung aufheben und eine neue Verbindung heraussuchen?',
      questionDe: 'Warum hat der Fahrgast seinen Anschlusszug verpasst?',
      options: ['Er hat das falsche Ticket gekauft', 'Der ICE hatte 30 Minuten Verspätung', 'Der Bahnhof war geschlossen'],
      correctIndex: 1,
      explanationDe: 'Der ICE hatte dreißig Minuten Verspätung.'
    },
    usefulPhrases: [
      { de: 'Ich möchte mich über … beschweren / ein Problem melden.', en: 'I would like to report a problem regarding …', ar: 'أود الإبلاغ عن مشكلة بخصوص …' },
      { de: 'Besteht die Möglichkeit einer kostenfreien Umbuchung?', en: 'Is a free rebooking possible?', ar: 'هل توجد إمكانية لإعادة الحجز مجانًا؟' },
      { de: 'Vielen Dank für Ihr Verständnis und Ihre schnelle Hilfe!', en: 'Thank you for your understanding and quick help!', ar: 'شكرًا جزيلاً لتفهمكم ومساعدتكم السريعة!' }
    ]
  },
  {
    id: 'rollenspiel_verhandlung_praesentation',
    modeCode: 'D',
    title: 'D · Rollenspiel: Verhandlung & Präsentation',
    category: 'Rollenspiele',
    recommendedLevels: ['B2', 'C1', 'C2'],
    roleDe: 'Geschäftspartner/in / Publikum einer Fachpräsentation',
    descriptionDe: 'Preise & Konditionen diplomatisch verhandeln oder eine Kurzpräsentation halten und kritische Rückfragen meistern.',
    descriptionEn: 'Negotiate terms diplomatically or deliver a brief presentation and handle tough Q&A.',
    descriptionAr: 'التفاوض على الشروط بأسلوب دبلوماسي أو تقديم عرض تقديمي والإجابة عن أسئلة نقدية.',
    openers: {
      A1: 'Hallo! Bitte zeigen Sie mir kurz Ihre Idee.',
      A2: 'Guten Tag! Wir möchten heute über den Preis sprechen. Was ist Ihr Angebot?',
      B1: 'Willkommen zur Verhandlung! Bitte stellen Sie Ihr Angebot kurz vor — danach besprechen wir Preis und Liefertermin.',
      B2: 'Vielen Dank für Ihr Angebot. Die Qualität überzeugt uns, aber der Preis liegt 15 % über unserem Budget. Wo sehen Sie Verhandlungsspielraum?',
      C1: 'Vielen Dank für Ihre Präsentation! Zwei Rückfragen aus dem Publikum: Wie sichern Sie die Skalierbarkeit und welche Risiken bestehen im ersten Jahr?',
      C2: 'Kommen wir zum Kern der Vertragsverhandlung: Unter welchen Bedingungen wären Sie bereit, verbindliche Leistungsstufen (SLAs) aufzunehmen?'
    },
    followUps: [
      'Wenn wir die Laufzeit auf zwei Jahre verlängern, könnten Sie uns beim Preis entgegenkommen?',
      'Wie lässt sich dieser Nutzen konkret in Zahlen belegen?',
      'Fassen wir unseren Kompromissvorschlag noch einmal kurz zusammen.'
    ],
    listeningPrompt: {
      textDe: 'Wenn wir einen Zweijahresvertrag abschließen, können wir Ihnen einen Rabatt von zehn Prozent sowie kostenlose Schulungen für Ihr Team anbieten.',
      questionDe: 'Welchen Rabatt bietet der Geschäftspartner bei einem Zweijahresvertrag an?',
      options: ['Fünf Prozent', 'Zehn Prozent', 'Zwanzig Prozent'],
      correctIndex: 1,
      explanationDe: 'Er nennt ausdrücklich „einen Rabatt von zehn Prozent“.'
    },
    usefulPhrases: [
      { de: 'Wo sehen Sie hier noch Verhandlungsspielraum?', en: 'Where do you see room for negotiation here?', ar: 'أين ترى مجالاً للتفاوض هنا؟' },
      { de: 'Unter der Voraussetzung, dass …, können wir Ihnen entgegenkommen.', en: 'On the condition that …, we can meet you halfway.', ar: 'بشرط أن … يمكننا تقديم تنازل مناسب.' },
      { de: 'Ich danke Ihnen für diese wichtige Rückfrage.', en: 'Thank you for that important follow-up question.', ar: 'أشكرك على هذا السؤال المهم.' }
    ]
  },
  {
    id: 'hoerverstaendnis_live',
    modeCode: 'E',
    title: 'E · Hörverständnis (Live-Hörtraining)',
    category: 'Hörverständnis',
    recommendedLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    roleDe: 'Hörtrainer/in (DW / Goethe-Institut Stil)',
    descriptionDe: 'Der Tutor spricht authentische deutsche Kurznachrichten oder Durchsagen und prüft dein Verständnis im Dialog.',
    descriptionEn: 'The tutor speaks authentic German announcements or short reports and tests your comprehension live.',
    descriptionAr: 'يتحدث المعلم بالألمانية بنصوص استماع واقعية ثم يختبر فهمك عبر أسئلة تفاعلية مباشرة.',
    openers: {
      A1: 'Willkommen zum Hörtraining! Hör gut zu: „Der Zug nach Köln fährt heute um 14 Uhr 15 von Gleis 3 ab.“ Wann fährt der Zug ab?',
      A2: 'Starten wir mit dem Hörverständnis! Hör zu: „Am Samstag bleibt das Schwimmbad wegen Reparaturen geschlossen, am Sonntag öffnet es wieder um 9 Uhr.“ Wann kann man wieder schwimmen gehen?',
      B1: 'Willkommen zum Hörtraining B1! Hör genau zu: „Immer mehr Städte in Deutschland bauen neue Fahrradwege, um den Autoverkehr zu reduzieren und die Luftqualität zu verbessern.“ Nenne die zwei Gründe aus dem Text!',
      B2: 'Hörverständnis B2: „Obwohl die Zahl der Ausbildungsplätze stabil geblieben ist, klagen viele Handwerksbetriebe über fehlende Bewerberinnen und Bewerber.“ Welchen Widerspruch beschreibt der Satz?',
      C1: 'Hörverständnis C1: „Die Studie legt nahe, dass nicht die reine Bildschirmzeit, sondern die fehlende aktive Interaktion entscheidend für den Lernerfolg ist.“ Fasse die Kernaussage mit eigenen Worten zusammen.',
      C2: 'Hörverständnis C2: „Zwischen technologischer Machbarkeit und gesellschaftlicher Akzeptanz klafft häufig eine Lücke, die allein durch Aufklärung kaum zu schließen ist.“ Wie interpretierst du diese Aussage?'
    },
    followUps: [
      'Sehr aufmerksam gehört! Bereit für den nächsten kurzen Hörtext?',
      'Achte beim nächsten Satz besonders auf Zahlen und Einschränkungen („allerdings“, „nicht“).',
      'Möchtest du den Text etwas langsamer noch einmal hören?'
    ],
    listeningPrompt: {
      textDe: 'Achtung, Durchsage am Hauptbahnhof: Der Regionalexpress nach Dresden hat heute voraussichtlich fünfzehn Minuten Verspätung und fährt abweichend von Gleis 11 ab.',
      questionDe: 'Von welchem Gleis fährt der Regionalexpress nach Dresden heute ab?',
      options: ['Gleis 5', 'Gleis 11', 'Gleis 15'],
      correctIndex: 1,
      explanationDe: 'Die Durchsage nennt „abweichend von Gleis 11“.'
    },
    usefulPhrases: [
      { de: 'Wenn ich es richtig verstanden habe, …', en: 'If I understood correctly, …', ar: 'إذا فهمت بشكل صحيح، …' },
      { de: 'Könnten Sie den letzten Satz bitte noch einmal langsamer sprechen?', en: 'Could you please repeat the last sentence more slowly?', ar: 'هل يمكنك إعادة الجملة الأخيرة ببطء أكثر؟' },
      { de: 'Die Kernaussage des Textes ist, dass …', en: 'The main point of the text is that …', ar: 'الفكرة الرئيسية في النص هي أن …' }
    ]
  },
  {
    id: 'aussprachetraining_live',
    modeCode: 'F',
    title: 'F · Aussprachetraining (Phonetik-Coach)',
    category: 'Aussprachetraining',
    recommendedLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    roleDe: 'Phonetik- und Aussprachetrainer/in (Duden Band 6)',
    descriptionDe: 'Übe gezielt Ich-Laut vs. Ach-Laut, Umlaute (ä/ö/ü), sp-/st-, Auslautverhärtung und natürliche Satzmelodie.',
    descriptionEn: 'Targeted pronunciation practice for ch-sounds, umlauts (ä/ö/ü), sp-/st-, and German intonation.',
    descriptionAr: 'تدريب نطق مخصص لصوت ch والحروف الممالة (ä/ö/ü) وبدايات sp/st ونبرة الجملة الألمانية.',
    openers: {
      A1: 'Willkommen beim Aussprachetraining! Sprich mir bitte laut nach: „Ich möchte bitte Milch, Bücher und Kuchen.“ Achte auf den Unterschied zwischen „ich“ und „Kuchen“!',
      A2: 'Lass uns Umlaute trainieren! Sprich deutlich ins Mikrofon: „Ich möchte schöne Bücher über München lesen.“',
      B1: 'Heute üben wir sp- und st- am Wortanfang sowie den Ich-Laut: „Ich spreche ständig über spannende Geschichten.“ Sprich den Satz jetzt laut aus!',
      B2: 'Aussprache-Challenge B2 (lange vs. kurze Vokale): „Wir fühlen die kühle Luft und füllen die Flaschen in der Küche.“ Sprich den Satz klar und ruhig aus!',
      C1: 'Satzmelodie & Betonung C1: „Obwohl die Entwicklung überraschend war, hat sie sich langfristig ausgezahlt.“ Achte auf die steigende Intonation vor dem Komma!',
      C2: 'Feinartikulation C2 (Komposita & Akzent): „Die Verantwortungsbewusstseinsfrage verlangt eine differenzierte Aussprache.“ Sprich klar mit Hauptakzent auf dem Bestimmungswort!'
    },
    followUps: [
      'Gut gemacht! Versuche den Satz noch einmal etwas langsamer und mit klar gerundeten Lippen bei „ü“ und „ö“.',
      'Welcher Laut fällt dir im Deutschen am schwersten: ch, r, ü/ö oder die Satzmelodie?',
      'Lass uns direkt ein Minimalpaar üben: „schon“ vs. „schön“ und „Buch“ vs. „Bücher“!'
    ],
    listeningPrompt: {
      textDe: 'Im Wort „das Buch“ hört man den dunklen Ach-Laut, aber im Plural „die Bücher“ wird daraus der weiche Ich-Laut.',
      questionDe: 'Welches Wort enthält den weichen Ich-Laut [ç]?',
      options: ['das Buch', 'die Bücher', 'die Nacht'],
      correctIndex: 1,
      explanationDe: 'Nach dem hellen Umlaut „ü“ in „Bücher“ wird „ch“ als weicher Ich-Laut [ç] gesprochen (Duden Band 6).'
    },
    usefulPhrases: [
      { de: 'Buch [x] vs. Bücher [ç]', en: 'Ach-Laut vs. Ich-Laut', ar: 'الفرق بين صوت الخاء والصوت الناعم' },
      { de: 'schon vs. schön · fühlen vs. füllen', en: 'Umlaut & vowel length minimal pairs', ar: 'أزواج صوتية للتدريب على ä/ö/ü وطول الحركة' },
      { de: 'sprechen [ʃp] · stehen [ʃt]', en: 'Initial sp-/st- pronounced schp/scht', ar: 'نطق sp و st في بداية الكلمة كـ شـب / شـت' }
    ]
  },
  {
    id: 'pruefung_simulation',
    modeCode: 'G',
    title: 'G · Prüfungsvorbereitung (Goethe / telc / ÖSD)',
    category: 'Prüfungsvorbereitung',
    recommendedLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    roleDe: 'Offizielle/r Prüfer/in (Goethe-Zertifikat / telc / ÖSD)',
    descriptionDe: 'Realistische mündliche Prüfungssimulation mit Vortrag, Planungsteil, Prüfer-Rückfragen und Bewertungsfeedback.',
    descriptionEn: 'Realistic oral exam simulation for Goethe, telc, and ÖSD with feedback on criteria.',
    descriptionAr: 'محاكاة واقعية للامتحان الشفهي لشهادات Goethe و telc و ÖSD مع تقييم وفق معايير الامتحان.',
    openers: {
      A1: 'Guten Tag! Willkommen zur Prüfung Start Deutsch 1. Bitte stellen Sie sich kurz vor: Name, Alter, Land, Wohnort, Sprachen und Beruf.',
      A2: 'Willkommen zur mündlichen Prüfung A2! Teil 1: Stellen Sie mir bitte Fragen zum Thema „Wochenende“ und „Urlaub“.',
      B1: 'Willkommen zum Goethe-/telc-Zertifikat B1, Sprechen Teil 1: Gemeinsam etwas planen. Ein Freund zieht um — wie organisieren wir die Hilfe?',
      B2: 'Herzlich willkommen zum Goethe-Zertifikat B2, Modul Sprechen! Teil 1: Halten Sie bitte einen kurzen Vortrag zum Thema „Flexibles Arbeiten im Homeoffice“: Nennen Sie Alternativen, Vor- und Nachteile und Ihre Meinung.',
      C1: 'Willkommen zur mündlichen Prüfung C1 (Goethe/ÖSD)! Bitte nehmen Sie strukturiert Stellung zu: „Lebenslanges Lernen — individuelle Verantwortung oder staatliche Aufgabe?“',
      C2: 'Willkommen zur Prüfung C2! Bitte entwickeln Sie eine differenzierte Argumentation zum Thema „Sprachwandel durch digitale Medien: Bereicherung oder Qualitätsverlust?“'
    },
    followUps: [
      'Vielen Dank für Ihren Vortrag! Eine Prüfer-Rückfrage: Welche persönlichen Erfahrungen haben Sie damit gemacht?',
      'Könnten Sie einen weiteren Aspekt nennen und Ihre Position noch genauer begründen?',
      'Wie schätzen Sie die Entwicklung in Ihrem Heimatland im Vergleich zum deutschsprachigen Raum ein?'
    ],
    listeningPrompt: {
      textDe: 'In meinem Vortrag möchte ich zunächst die Vorteile von Homeoffice darstellen, besonders die Zeitersparnis beim Pendeln. Anschließend gehe ich auf Nachteile wie die schwierigere Trennung von Arbeit und Freizeit ein.',
      questionDe: 'Welchen Vorteil nennt der Prüfungsteilnehmer ausdrücklich?',
      options: ['Höheres Gehalt', 'Zeitersparnis beim Pendeln', 'Längere Mittagspausen'],
      correctIndex: 1,
      explanationDe: 'Er nennt ausdrücklich „die Zeitersparnis beim Pendeln“.'
    },
    usefulPhrases: [
      { de: 'Zunächst möchte ich kurz auf … eingehen.', en: 'First, I would like to briefly address …', ar: 'أولاً، أود التطرق سريعًا إلى …' },
      { de: 'Ein wesentlicher Vorteil besteht darin, dass …', en: 'A major advantage is that …', ar: 'تتمثل إحدى المزايا الرئيسية في أن …' },
      { de: 'Abschließend komme ich zu dem Schluss, dass …', en: 'In conclusion, I come to the conclusion that …', ar: 'وختامًا أخلص إلى أن …' }
    ]
  }, { id: 'grammatiktraining_live', modeCode: 'H', title: 'H · Grammatiktraining im freien Gespräch', category: 'Grammatiktraining', recommendedLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], roleDe: 'Sprachpartnerin & Grammatik-Coach (Clara)', descriptionDe: 'Natürliches freies Gespräch mit direktem, freundlichem Grammatik-Feedback zu Satzbau, Fällen, Verben und Konnektoren.', descriptionEn: 'Natural free conversation with direct, friendly grammar coaching on word order, cases, verbs, and connectors.', descriptionAr: 'محادثة حرة طبيعية مع تدريب مباشر وودود على قواعد اللغة الألمانية مثل بناء الجملة والحالات الإعرابية والأفعال والروابط.', openers: { A1: 'Hallo! Ich bin Clara. Heute üben wir einfach Grammatik im Gespräch: Wie heißt du, wo wohnst du und was machst du gern?', A2: 'Hallo! Schön, dass du mit mir übst. Erzähl mir gern kurz: Was hast du gestern gemacht und was planst du für das Wochenende?', B1: 'Hallo! Ich bin Clara, dein Grammatik-Coach. Sprich einfach frei drauflos — zum Beispiel über deinen Beruf oder ein Hobby — und ich gebe dir gezielte Tipps zu deinen Sätzen.', B2: 'Willkommen zum Grammatiktraining im freien Gespräch! Welches Thema interessiert dich heute besonders? Ich achte neben dem Inhalt besonders auf Konnektoren, Passiv und Nebensätze.', C1: 'Hallo! In dieser Sitzung feilen wir im freien Gespräch an präzisen Strukturen, Nominalisierungen, Konjunktiv I/II und stilistischen Nuancen. Womit möchtest du starten?', C2: 'Herzlich willkommen! Lass uns ein anspruchsvolles Thema diskutieren — ich gebe dir gezieltes Feedback zu Satzbau, Register und feinen grammatischen Nuancen.' }, followUps: ['Sehr gut! Kannst du diesen Satz noch einmal mit „weil“ oder „obwohl“ verbinden?', 'Achte kurz auf die Verbposition — möchtest du es noch einmal probieren?', 'Super formuliert! Wie würdest du das in der Vergangenheit oder im Konjunktiv II sagen?'], listeningPrompt: { textDe: 'Obwohl es heute stark regnet, gehe ich nach der Arbeit spazieren, weil mich die frische Luft entspannt.', questionDe: 'Wo steht das konjugierte Verb im Nebensatz mit „weil“?', options: ['An Position 1', 'An Position 2', 'Am Satzende'], correctIndex: 2, explanationDe: 'Im Nebensatz mit „weil“ steht das konjugierte Verb am Satzende („… entspannt“).' }, usefulPhrases: [{ de: 'Kannst du das bitte mit einem Beispiel erklären?', en: 'Could you please explain that with an example?', ar: 'هل يمكنك شرح ذلك بمثال من فضلك؟' }, { de: 'Ich versuche den Satz noch einmal umzuformulieren.', en: 'I will try to rephrase the sentence again.', ar: 'سأحاول إعادة صياغة الجملة مرة أخرى.' }, { de: 'Welcher Fall steht nach dieser Präposition?', en: 'Which case follows this preposition?', ar: 'أي حالة إعرابية تأتي بعد حرف الجر هذا؟' }] }
];
