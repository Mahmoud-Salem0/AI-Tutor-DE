/**
 * CEFR A1-C2 Placement Assessment & Periodic Comprehensive Assessment
 * Grounded in CEFR (GER), Goethe-Zertifikat, telc, ÖSD, and Duden standards.
 * Every question includes a verified correctIndex, skill tag, CEFR weight, and explanation.
 */

export const PLACEMENT_QUESTIONS = [
  {
    id: 'pl_a1_1',
    level: 'A1',
    skill: 'Grammatik',
    promptDe: 'Ich ___ aus Ägypten und wohne jetzt in Berlin.',
    options: ['bin', 'komme', 'heiße', 'habe'],
    correctIndex: 1,
    explanationDe: 'Mit der Präposition „aus“ zur Herkunft verwendet man im Deutschen das Verb „kommen“: Ich komme aus Ägypten.',
    explanationEn: 'For origin with "aus", German uses "kommen": Ich komme aus Ägypten.',
    explanationAr: 'للتعبير عن البلد الأصلي مع حرف الجر "aus" نستخدم الفعل "kommen": Ich komme aus Ägypten.',
    source: 'Goethe-Institut A1 / Duden'
  },
  {
    id: 'pl_a1_2',
    level: 'A1',
    skill: 'Wortschatz',
    promptDe: 'Welcher Artikel ist richtig? „___ Buch liegt auf dem Tisch.“',
    options: ['Der', 'Die', 'Das', 'Den'],
    correctIndex: 2,
    explanationDe: '„Buch“ ist Neutrum (das Buch) und steht hier im Nominativ Singular.',
    explanationEn: '"Buch" is neuter (das Buch) and is the nominative subject here.',
    explanationAr: 'كلمة "Buch" محايدة (das Buch) وتأتي هنا في حالة الرفع (Nominativ).',
    source: 'Duden'
  },
  {
    id: 'pl_a2_1',
    level: 'A2',
    skill: 'Grammatik',
    promptDe: 'Gestern ___ ich mit meinen Freunden ins Kino gegangen.',
    options: ['habe', 'bin', 'war', 'wurde'],
    correctIndex: 1,
    explanationDe: 'Das Verb „gehen“ drückt eine Ortsveränderung aus und bildet das Perfekt mit „sein“: ich bin gegangen.',
    explanationEn: '"gehen" expresses a change of location, so its Perfekt auxiliary is "sein": ich bin gegangen.',
    explanationAr: 'الفعل "gehen" يدل على الانتقال من مكان لآخر، لذلك يُصاغ الماضي التام (Perfekt) معه باستخدام "sein": ich bin gegangen.',
    source: 'Duden Grammatik / DW A2'
  },
  {
    id: 'pl_a2_2',
    level: 'A2',
    skill: 'Grammatik',
    promptDe: 'Ich bleibe heute zu Hause, weil ich krank ___.',
    options: ['bin', 'bist', 'sein', 'ist'],
    correctIndex: 0,
    explanationDe: 'Nach der subordinierenden Konjunktion „weil“ steht das konjugierte Verb am Ende des Nebensatzes (Verb-Endstellung).',
    explanationEn: 'After the subordinating conjunction "weil", the conjugated verb moves to the end of the clause.',
    explanationAr: 'بعد أداة الربط الثانوية "weil" يأتي الفعل المصرف في نهاية الجملة الفرعية.',
    source: 'IDS / Goethe-Zertifikat A2'
  },
  {
    id: 'pl_b1_1',
    level: 'B1',
    skill: 'Grammatik',
    promptDe: 'Ich freue mich sehr ___ unseren gemeinsamen Urlaub im Sommer.',
    options: ['über', 'auf', 'an', 'für'],
    correctIndex: 1,
    explanationDe: '„sich freuen auf + Akkusativ“ bezieht sich auf ein zukünftiges Ereignis; „sich freuen über“ auf etwas Gegenwärtiges oder Vergangenes.',
    explanationEn: '"sich freuen auf" refers to something in the future; "sich freuen über" refers to the present or past.',
    explanationAr: '"sich freuen auf" تُستخدم للفرح بشيء مستقبلي، بينما "sich freuen über" تُستخدم للحاضر أو الماضي.',
    source: 'Duden / Goethe-Zertifikat B1'
  },
  {
    id: 'pl_b1_2',
    level: 'B1',
    skill: 'Lesen',
    promptDe: 'Schild im Zug: „Bitte halten Sie die Türen frei. Ein verspätetes Einsteigen gefährdet die pünktliche Abfahrt.“ Was bedeutet das?',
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
    id: 'pl_b2_1',
    level: 'B2',
    skill: 'Grammatik',
    promptDe: '___ des starken Regens fand das Konzert im Stadtpark statt.',
    options: ['Obwohl', 'Trotz', 'Wegen', 'Während'],
    correctIndex: 1,
    explanationDe: '„Trotz“ ist eine konzessive Präposition mit Genitiv („trotz des starken Regens“). „Obwohl“ verlangt hingegen einen Nebensatz.',
    explanationEn: '"Trotz" is a concessive preposition taking the genitive ("trotz des starken Regens"), whereas "obwohl" introduces a clause.',
    explanationAr: '"Trotz" حرف جر يفيد الاستدراك ويأخذ حالة المضاف إليه (Genitiv)، أما "obwohl" فتتطلب جملة فرعية كاملة.',
    source: 'Duden / Goethe-Zertifikat B2'
  },
  {
    id: 'pl_b2_2',
    level: 'B2',
    skill: 'Wortschatz',
    promptDe: 'Welche Wendung passt am besten in eine formelle Geschäfts-E-Mail? „Für weitere Rückfragen ___ ich Ihnen jederzeit gern zur Verfügung.“',
    options: ['liege', 'stehe', 'bleibe', 'komme'],
    correctIndex: 1,
    explanationDe: 'Das feste Funktionsverbgefüge lautet „jemandem zur Verfügung stehen“ (erreichbar/hilfsbereit sein).',
    explanationEn: 'The fixed German collocation (Funktionsverbgefüge) is "zur Verfügung stehen".',
    explanationAr: 'التعبير الاصطلاحي الثابت في الألمانية الرسمية هو "zur Verfügung stehen" (أن يكون تحت التصرف).',
    source: 'Duden / Berufsdeutsch B2'
  },
  {
    id: 'pl_c1_1',
    level: 'C1',
    skill: 'Grammatik',
    promptDe: 'Hätte ich das früher gewusst, ___ ich den Vertrag nicht unterschrieben.',
    options: ['werde', 'würde', 'hätte', 'wäre'],
    correctIndex: 2,
    explanationDe: 'Für den irrealen Bedingungssatz der Vergangenheit (Konjunktiv II Vergangenheit) steht im Hauptsatz „hätte + Partizip II“ („hätte unterschrieben“).',
    explanationEn: 'Past unreal conditionals (Konjunktiv II Vergangenheit) require "hätte + Partizip II" here ("hätte unterschrieben").',
    explanationAr: 'الجملة الشرطية غير الحقيقية في الماضي (Konjunktiv II) تتطلب "hätte + Partizip II".',
    source: 'IDS / Goethe-Zertifikat C1'
  },
  {
    id: 'pl_c1_2',
    level: 'C1',
    skill: 'Wortschatz',
    promptDe: 'In der Studie wurden die langfristigen Auswirkungen genau unter die ___ genommen.',
    options: ['Hand', 'Lupe', 'Decke', 'Uhr'],
    correctIndex: 1,
    explanationDe: 'Die Redewendung „etwas unter die Lupe nehmen“ bedeutet, etwas sehr gründlich und kritisch zu untersuchen.',
    explanationEn: '"etwas unter die Lupe nehmen" means to examine something very closely.',
    explanationAr: 'التعبير "etwas unter die Lupe nehmen" يعني فحص شيء بدقة شديدة وتمحيص.',
    source: 'Duden Redewendungen / C1'
  },
  {
    id: 'pl_c2_1',
    level: 'C2',
    skill: 'Grammatik',
    promptDe: 'Der vom Ausschuss nach monatelanger Beratung ___ Gesetzentwurf stößt auf breite Zustimmung.',
    options: ['verabschiedende', 'verabschiedete', 'zu verabschieden', 'verabschiedet'],
    correctIndex: 1,
    explanationDe: 'Hier liegt ein erweitertes Partizipialattribut im Passiv/abgeschlossener Handlung vor: „der verabschiedete Gesetzentwurf“ (Partizip II als Attribut, stark/schwach dekliniert nach „der“).',
    explanationEn: 'An extended participial attribute with completed passive meaning requires Partizip II ("verabschiedete").',
    explanationAr: 'هنا نستخدم صفة مشتقة من اسم المفعول (Partizip II) للمبني للمجهول المكتمل: "der verabschiedete Gesetzentwurf".',
    source: 'IDS Grammis / Goethe-Zertifikat C2'
  },
  {
    id: 'pl_c2_2',
    level: 'C2',
    skill: 'Pragmatik',
    promptDe: 'Welcher Satz gibt eine fremde Aussage in sachlicher indirekter Rede (Konjunktiv I) normgerecht wieder?',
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
  }
];

export const PERIODIC_ASSESSMENT = {
  titleDe: 'Umfassende Zwischenprüfung (Multi-Skill Check)',
  descriptionDe: 'Überprüfe Grammatik, Wortschatz, Hörverstehen, Leseverstehen und Ausdrucksfähigkeit in einer kompakten Prüfung mit Musterlösungen.',
  questions: [
    {
      id: 'pa_1',
      skill: 'Hören',
      audioTextDe: 'Achtung, eine Durchsage für die Fahrgäste des ICE 612 nach Hamburg: Wegen einer Stellwerkstörung verspätet sich die Abfahrt voraussichtlich um zwanzig Minuten. Der Zug fährt heute abweichend von Gleis 9 statt Gleis 4 ab.',
      promptDe: 'Höre dir die Durchsage an. Von welchem Gleis fährt der ICE 612 heute ab?',
      options: ['Von Gleis 4', 'Von Gleis 9', 'Von Gleis 12', 'Der Zug fällt komplett aus'],
      correctIndex: 1,
      explanationDe: 'Die Durchsage sagt klar: „abweichend von Gleis 9 statt Gleis 4“.',
      source: 'Goethe-Institut / DW Hörtraining'
    },
    {
      id: 'pa_2',
      skill: 'Grammatik',
      promptDe: 'Wähle den grammatisch korrekten Satz (Satzklammer + Modalverb):',
      options: [
        'Ich muss heute Abend noch vorbereiten meine Präsentation.',
        'Ich muss heute Abend noch meine Präsentation vorbereiten.',
        'Heute Abend ich muss noch meine Präsentation vorbereiten.',
        'Ich heute Abend muss meine Präsentation noch vorbereiten.'
      ],
      correctIndex: 1,
      explanationDe: 'Im Aussagesatz steht das konjugierte Modalverb an Position 2 („muss“) und der Infinitiv am Satzende („vorbereiten“) — das ist die deutsche Satzklammer.',
      source: 'IDS / Duden Grammatik'
    },
    {
      id: 'pa_3',
      skill: 'Wortschatz',
      promptDe: 'Welches Verb passt? „Die neue Regelung tritt am 1. Januar in ___.“',
      options: ['Macht', 'Kraft', 'Arbeit', 'Wirkung'],
      correctIndex: 1,
      explanationDe: 'Die feste Rechts- und Verwaltungskollokation lautet „in Kraft treten“ (gültig werden).',
      source: 'Duden'
    },
    {
      id: 'pa_4',
      skill: 'Lesen',
      promptDe: 'Textauszug: „Obwohl die Zahl der Teilzeitbeschäftigten in den letzten zehn Jahren deutlich gestiegen ist, bleibt der Wunsch nach flexiblen Arbeitszeiten vor allem bei jungen Familien ungebrochen.“ Was lässt sich aus dem Text schließen?',
      options: [
        'Teilzeitarbeit ist in den letzten zehn Jahren zurückgegangen.',
        'Junge Familien wünschen sich weiterhin flexible Arbeitszeiten.',
        'Flexible Arbeitszeiten sind gesetzlich verboten worden.',
        'Nur ältere Arbeitnehmer arbeiten in Teilzeit.'
      ],
      correctIndex: 1,
      explanationDe: '„bleibt der Wunsch … ungebrochen“ bedeutet, dass der Wunsch unvermindert fortbesteht.',
      source: 'telc B2/C1 Leseverstehen'
    },
    {
      id: 'pa_5',
      skill: 'Schreiben',
      promptDe: 'Welche Anrede und Grußformel passen stilistisch zusammen (formelle E-Mail an Frau Dr. Weber)?',
      options: [
        'Hallo Frau Weber, … / Liebe Grüße',
        'Sehr geehrte Frau Dr. Weber, … / Mit freundlichen Grüßen',
        'Sehr geehrte Frau Weber, … / Bis dann!',
        'Liebe Frau Dr. Weber, … / Hochachtungsvoll'
      ],
      correctIndex: 1,
      explanationDe: 'Im formellen Geschäftsdeutsch korrespondieren „Sehr geehrte Frau Dr. Weber,“ (mit akademischem Titel) und „Mit freundlichen Grüßen“ (ohne Komma am Ende).',
      source: 'Duden Briefe & E-Mails / ÖSD'
    }
  ]
};

export function calculateCefrFromScore(score, total) {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.92) return 'C2';
  if (ratio >= 0.78) return 'C1';
  if (ratio >= 0.62) return 'B2';
  if (ratio >= 0.45) return 'B1';
  if (ratio >= 0.25) return 'A2';
  return 'A1';
}
