export interface AgreementClause {
  number: number;
  title: string;
  body: string;
}

export const ASTROWAVE_AGREEMENT_HEADER = {
  title: "ASTROWAVE ASTROLOGER ONBOARDING RULES AND REGULATIONS",
  subtitle: "ఆన్‌బోర్డింగ్ నియమ నిబంధనలు & ఒప్పందం",
  introPrefix: "నుండి AstroWave లో జ్యోతిష్యుడిగా ఆన్‌బోర్డ్ అవుతూ, క్రింది నియమ నిబంధనలను అంగీకరిస్తున్నాను:",
  declarationText:
    "పై నియమ నిబంధనలను చదివి, అర్థం చేసుకొని, స్వచ్ఛందంగా అంగీకరిస్తున్నాను. AstroWave నిబంధనలను ఎల్లప్పుడూ తప్పనిసరిగా పాటిస్తాను.",
  agreedPaymentNote: "Admin ద్వారా నిర్ణయించబడిన రేటు (₹ / నిమిషం)",
  paymentCycleNote: "AstroWave Payout Cycle (నెలవారీ / అభ్యర్థన ప్రకారం)",
};

export const ASTROWAVE_AGREEMENT_CLAUSES: AgreementClause[] = [
  {
    number: 1,
    title: "ప్రవర్తన",
    body: "ప్రతి User పట్ల గౌరవంగా, వృత్తిపరంగా వ్యవహరించాలి. అసభ్య పదాలు, బెదిరింపులు, అవహేళన, కుల/మత/రాజకీయ వ్యాఖ్యలు మరియు భయపెట్టే మాటలు ఉపయోగించకూడదు.",
  },
  {
    number: 2,
    title: "వ్యక్తిగత సంప్రదింపులు",
    body: "Userల వ్యక్తిగత ఫోన్ నంబర్లు అడగకూడదు; WhatsApp, Telegram, Instagram లేదా ఇతర వ్యక్తిగత మాధ్యమాలకు తీసుకెళ్లకూడదు. App వెలుపల Consultation/Payment చేయకూడదు; AstroWave ద్వారా పరిచయమైన Userలను వ్యక్తిగత ప్రయోజనాలకు ఉపయోగించకూడదు.",
  },
  {
    number: 3,
    title: "చెల్లింపులు",
    body: "User Payments అన్నీ App ద్వారానే జరగాలి. అంగీకరించిన Rate, Commission, Payment Schedule, Refund/Cancellation నియమాలు వర్తిస్తాయి. Call Duration లేదా Payments విషయంలో మోసం చేయకూడదు.",
  },
  {
    number: 4,
    title: "జ్యోతిష్య సేవలు",
    body: "తమకు తెలిసిన సరైన సేవలు అందించాలి. 100% ఫలితాలు అని హామీ ఇవ్వకూడదు; భయపెట్టి పూజలు/పరిహారాల కోసం అదనపు డబ్బులు అడగకూడదు. వైద్య, న్యాయ, ఆర్థిక నిపుణుల సలహాలకు బదులుగా సూచనలు ఇవ్వకూడదు.",
  },
  {
    number: 5,
    title: "గోప్యత",
    body: "User పేరు, ఫోన్, జనన వివరాలు, Kundli, Calls/Chats మరియు సంస్థ అంతర్గత సమాచారం గోప్యంగా ఉంచాలి. అనుమతి లేకుండా వివరాలు పంచడం, Screenshots/Recordings బయటకు పంపడం నిషేధం. ఈ బాధ్యత ఒప్పందం ముగిసిన తర్వాత కూడా కొనసాగుతుంది.",
  },
  {
    number: 6,
    title: "Profile & Account",
    body: "నిజమైన పేరు, ఫోటో, నైపుణ్యాలు, అనుభవం మాత్రమే ఇవ్వాలి. తప్పుడు అర్హతలు/ఇతరుల ఫోటోలు వాడకూడదు; Accountను ఇతరులకు ఇవ్వకూడదు. ముఖ్యమైన Profile మార్పులకు సంస్థ అనుమతి తప్పనిసరి.",
  },
  {
    number: 7,
    title: "Availability & Quality",
    body: "నిర్ణయించిన అందుబాటు సమయాలను పాటించి Calls/Chatsకు స్పందించాలి. సమయ మార్పులను ముందుగా తెలియజేయాలి. User Feedback, Service Quality ఆధారంగా జరిగే సమీక్షలకు సహకరించాలి.",
  },
  {
    number: 8,
    title: "AstroWave హక్కులు",
    body: "Astrologer ఎంపిక, ర్యాంకింగ్, Profile Activation, Suspension మరియు Termination పై AstroWave నిర్ణయం తీసుకోవచ్చు. సేవల నిర్వహణ మరియు ప్రచారం కోసం వర్తించే చట్టాలు/Privacy Policy ప్రకారం వివరాలను ప్రదర్శించవచ్చు. ఉల్లంఘనకు Warning, Suspension లేదా Termination; తీవ్రమైన సందర్భాల్లో తక్షణ Access Suspension చేయవచ్చు. కారణం ఉన్నప్పుడు సంబంధిత బ్యాలెన్స్‌పై హోల్డ్ ఉంచి, ధృవీకరించిన బకాయిలను ఒప్పందం/చట్టం ప్రకారం చెల్లిస్తుంది.",
  },
  {
    number: 9,
    title: "బ్రాండింగ్ నిబంధనలు",
    body: "AstroWave పేరు, Logo, Branding లేదా సంస్థ తరపున ప్రకటనలను అనుమతి లేకుండా ఉపయోగించకూడదు. సంస్థ సేవలకు లేదా గౌరవ ప్రతిష్టకు నష్టం కలిగించకూడదు.",
  },
  {
    number: 10,
    title: "ఒప్పందం ముగింపు",
    body: "Astrologer సేవలు నిలిపివేయాలనుకుంటే ముందుగా తగినంత సమయం ఇచ్చి తెలియజేయాలి. అసత్య సమాచారం, మోసాలు, నియమ ఉల్లంఘన లేదా సేవా నాణ్యత లోపాల వల్ల సంస్థ ఒప్పందాన్ని ముగించవచ్చు. Profile Deactivate చేసి, ధృవీకరించిన బకాయిలను నిబంధనల ప్రకారం పరిష్కరిస్తుంది.",
  },
  {
    number: 11,
    title: "ఒప్పంద స్వరూపం",
    body: "Astrologer స్వతంత్ర భాగస్వామిగా సేవలందిస్తారు; ఈ ఒప్పందం ఉద్యోగ నియామక ఒప్పందం కాదు. వర్తించే చట్టాల ప్రకారం చట్టపరమైన హక్కులు యథాతథంగా ఉంటాయి.",
  },
];
