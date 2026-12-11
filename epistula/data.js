'use strict';

/* 四份真实文本。
   1. Euclidis Elementa, I, definitiones 1-4, Adelard of Bath 拉丁译本 (约 1125-1150)。
   2. Newton, Principia, Definitiones I-VIII, 1687。缩写已展开。
   3. Edictum de pretiis, 公元 301 年, 谷物章。
   4. Tab.Vindol. 291, 约公元 100 年, 生日邀请。 */

const DOCVMENTA = [
  {
    label: 'I',
    pages: [
      { lines: [
        ['PVNCTVS', 'EST', 'CVIVS', 'PARS', 'NON', 'EST'],
        ['LINEA', 'VERO', 'LONGITVDO', 'SINE', 'LATITVDINE'],
        ['LINEAE', 'AVTEM', 'TERMINI', 'SVNT', 'DVO', 'PVNCTA'],
        ['LINEA', 'RECTA', 'EST', 'AB', 'VNO', 'PVNCTO', 'AD', 'ALIVM', 'EXTENSIO'],
        ['IN', 'EXTREMITATES', 'SVAS', 'VTRVMQVE', 'EORVM', 'RECIPIENS']
      ] },
      { lines: [
        ['SVPERFICIES', 'EST', 'QVAE', 'LONGITVDINEM', 'ET', 'LATITVDINEM'],
        ['TANTVM', 'HABET'],
        ['SVPERFICIEI', 'TERMINI', 'SVNT', 'LINEAE']
      ] },
      { lines: [
        ['SVPERFICIES', 'PLANA', 'EST', 'AB', 'VNA', 'LINEA', 'AD', 'ALIAM'],
        ['BREVISSIMA', 'EXTENSIO', 'IN', 'EXTREMITATES', 'SVAS', 'EAS'],
        ['RECIPIENS']
      ] },
      { lines: [
        ['ANGVLVS', 'PLANVS', 'EST', 'DVARVM', 'LINEARVM'],
        ['IN', 'PLANO', 'SE', 'MVTVO', 'TANGENTIVM', 'ET'],
        ['NON', 'IN', 'DIRECTVM', 'IACENTIVM'],
        ['ALTERIVS', 'AD', 'ALTERAM', 'INCLINATIO']
      ] },
      { lines: [
        ['POSTVLATVM'],
        ['A', 'QVOVIS', 'PVNCTO', 'AD', 'QVODVIS', 'PVNCTVM'],
        ['RECTAM', 'LINEAM', 'DVCERE']
      ] },
      { lines: [
        ['COMMVNIS', 'ANIMI', 'NOTIO'],
        ['QVAE', 'SVNT', 'EIDEM', 'AEQVALIA'],
        ['ET', 'INTER', 'SE', 'SVNT', 'AEQVALIA']
      ] }
    ]
  },
  {
    label: 'II',
    pages: [
      { lines: [
        ['QVANTITAS', 'MATERIAE', 'EST', 'MENSVRA', 'EIVSDEM'],
        ['ORTA', 'EX', 'ILLIVS', 'DENSITATE', 'ET', 'MAGNITVDINE'],
        ['CONIVNCTIM']
      ] },
      { lines: [
        ['QVANTITAS', 'MOTVS', 'EST', 'MENSVRA', 'EIVSDEM'],
        ['ORTA', 'EX', 'VELOCITATE', 'ET', 'QVANTITATE'],
        ['MATERIAE', 'CONIVNCTIM']
      ] },
      { lines: [
        ['MATERIAE', 'VIS', 'INSITA', 'EST', 'POTENTIA', 'RESISTENDI'],
        ['QVA', 'CORPVS', 'VNVMQVDQVE', 'QVANTVM', 'IN', 'SE', 'EST'],
        ['PERSEVERAT', 'IN', 'STATV', 'SVO'],
        ['VEL', 'QVIESCENDI', 'VEL', 'MOVENDI', 'VNIFORMITER', 'IN', 'DIRECTVM']
      ] },
      { lines: [
        ['VIS', 'IMPRESSA', 'EST', 'ACTIO', 'IN', 'CORPVS', 'EXERCITA'],
        ['AD', 'MVTANDVM', 'EIVS', 'STATVM'],
        ['VEL', 'QVIESCENDI', 'VEL', 'MOVENDI', 'VNIFORMITER', 'IN', 'DIRECTVM']
      ] },
      { lines: [
        ['VIS', 'CENTRIPETA', 'EST', 'QVA', 'CORPVS', 'VERSVS'],
        ['PVNCTVM', 'ALIQVOD', 'TANQVAM', 'AD', 'CENTRVM', 'TRAHITVR'],
        ['IMPELLITVR', 'VEL', 'VTCVNQVE', 'TENDIT']
      ] },
      { lines: [
        ['VIS', 'CENTRIPETAE', 'QVANTITAS', 'ABSOLVTA', 'EST', 'MENSVRA', 'EIVSDEM'],
        ['MAIOR', 'VEL', 'MINOR', 'PRO', 'EFFICACIA', 'CAVSAE'],
        ['EAM', 'PROPAGANTIS', 'A', 'CENTRO', 'PER', 'REGIONES', 'IN', 'CIRCUITV']
      ] },
      { lines: [
        ['VIS', 'CENTRIPETAE', 'QVANTITAS', 'ACCELERATRIX'],
        ['EST', 'IPSIVS', 'MENSVRA', 'VELOCITATI', 'PROPORTIONALIS'],
        ['QVAM', 'DATO', 'TEMPORE', 'GENERAT']
      ] },
      { lines: [
        ['VIS', 'CENTRIPETAE', 'QVANTITAS', 'MOTRIX'],
        ['EST', 'IPSIVS', 'MENSVRA', 'PROPORTIONALIS', 'MOTVI'],
        ['QVEM', 'DATO', 'TEMPORE', 'GENERAT']
      ] },
      { lines: [
        ['LEX', 'I'],
        ['CORPVS', 'OMNE', 'PERSEVERARE', 'IN', 'STATV', 'SVO'],
        ['QVIESCENDI', 'VEL', 'MOVENDI', 'VNIFORMITER', 'IN', 'DIRECTVM'],
        ['NISI', 'QVATENVS', 'A', 'VIRIBVS', 'IMPRESSIS'],
        ['COGITVR', 'STATVM', 'ILLVM', 'MVTARE']
      ] },
      { lines: [
        ['LEX', 'II'],
        ['MVTATIONEM', 'MOTVS', 'PROPORTIONALEM', 'ESSE'],
        ['VI', 'MOTRICI', 'IMPRESSAE'],
        ['ET', 'FIERI', 'SECVNDVM', 'LINEAM', 'RECTAM'],
        ['QVA', 'VIS', 'ILLA', 'IMPRIMITVR']
      ] },
      { lines: [
        ['LEX', 'III'],
        ['ACTIONI', 'CONTRARIAM', 'SEMPER', 'ET', 'AEQVALEM', 'ESSE', 'REACTIONEM'],
        ['SIVE', 'CORPORVM', 'DVORVM', 'ACTIONES', 'IN', 'SE', 'MVTVO'],
        ['SEMPER', 'ESSE', 'AEQVALES', 'ET', 'IN', 'PARTES', 'CONTRARIAS', 'DIRIGI']
      ] }
    ]
  },
  {
    label: 'III',
    pages: [
      { lines: [
        ['DE', 'FRVGIBVS'],
        ['FRVMENTI', 'K', 'MODIVM', 'VNVM', 'X', 'C'],
        ['CENTENI', 'SIVE', 'SICALIS', 'K', 'MODIVM', 'VNVM', 'X', 'LX'],
        ['SPELTAE', 'MVNDAE', 'K', 'MODIVM', 'VNVM', 'X', 'C']
      ] }
    ]
  },
  {
    label: 'IV',
    pages: [
      { lines: [['SVLPICIAE', 'LEPIDINAE']] },
      { lines: [['CLAVDIA', 'SEVERA', 'LEPIDINAE', 'SALVTEM']] },
      { lines: [['III', 'IDVS', 'SEPTEMBRES'], ['SOROR', 'AD', 'DIEM']] },
      { lines: [['SOLLEMNEM', 'NATALEM', 'MEVM'], ['ROGO', 'LIBENTER', 'FACIAS'], ['VT', 'VENIAS', 'AD', 'NOS']] },
      { lines: [['VALE', 'SOROR', 'ANIMA', 'MEA'], ['KARISSIMA', 'ET', 'HAVE']] }
    ]
  }
];

/* 目录: 每条对应一份文献。全拉丁文。 */
const INDEX = [
  { label: 'I', author: 'EVCLIDES', work: 'ELEMENTA', part: 'LIBER PRIMVS · DEFINITIONES I-VIII', genre: 'GEOMETRIA', date: 'A.C. CCC' },
  { label: 'II', author: 'NEWTONVS', work: 'PRINCIPIA', part: 'PHILOSOPHIAE NATURALIS PRINCIPIA MATHEMATICA · DEFINITIONES I-VIII', genre: 'PHILOSOPHIA NATURALIS', date: 'A.D. MDCLXXXVII' },
  { label: 'III', author: 'DIOCLETIANVS', work: 'EDICTVM DE PRETIIS', part: 'CAPVT PRIMVM · DE FRVGIBVS', genre: 'EDICTVM', date: 'A.D. CCCI' },
  { label: 'IV', author: 'SEVERA', work: 'EPISTVLA', part: 'TABVLA VINDOLANDENSIS CCXCI', genre: 'EPISTVLA', date: 'A.D. C' }
];
/* 词典: 用拉丁语解释拉丁语。
   lemma 是词典形式, pos 是词性缩写, gloss 是释义。
   只收实词与关键虚词, 按实际需要扩充。 */
const LEXICON = {
  'SVLPICIAE': { lemma: 'Sulpicia', pos: 'f.', gloss: 'nomen feminae' },
  'LEPIDINAE': { lemma: 'Lepida', pos: 'f.', gloss: 'nomen feminae' },
  'CLAVDIA': { lemma: 'Claudia', pos: 'f.', gloss: 'nomen feminae' },
  'SEVERA': { lemma: 'Severa', pos: 'f.', gloss: 'nomen feminae' },

  'SALVTEM': { lemma: 'salus', pos: 'f.', gloss: 'bona valetudo. ita epistula incipit' },
  'VALE': { lemma: 'valere', pos: 'v.', gloss: 'sanum esse. ita epistula finitur' },
  'HAVE': { lemma: 'havere', pos: 'v.', gloss: 'salvere. verbum salutationis' },

  'III': { lemma: 'tres', pos: 'num.', gloss: 'numerus' },
  'IDVS': { lemma: 'Idus', pos: 'f.', gloss: 'dies medius mensis' },
  'SEPTEMBRES': { lemma: 'September', pos: 'm.', gloss: 'nomen mensis' },

  'SOROR': { lemma: 'soror', pos: 'f.', gloss: 'femina ex eisdem parentibus nata' },
  'ANIMA': { lemma: 'anima', pos: 'f.', gloss: 'spiritus. vita' },
  'KARISSIMA': { lemma: 'carus', pos: 'adi.', gloss: 'qui valde amatur' },
  'MEA': { lemma: 'meus', pos: 'pron.', gloss: 'quae ad me pertinet' },
  'MEVM': { lemma: 'meus', pos: 'pron.', gloss: 'quod ad me pertinet' },

  'AD': { lemma: 'ad', pos: 'praep.', gloss: 'praepositio cum accusativo' },
  'AB': { lemma: 'ab', pos: 'praep.', gloss: 'praepositio cum ablativo' },
  'DE': { lemma: 'de', pos: 'praep.', gloss: 'praepositio cum ablativo' },
  'EX': { lemma: 'ex', pos: 'praep.', gloss: 'praepositio cum ablativo' },
  'SINE': { lemma: 'sine', pos: 'praep.', gloss: 'praepositio cum ablativo' },
  'IN': { lemma: 'in', pos: 'praep.', gloss: 'praepositio cum accusativo vel ablativo' },
  'PRO': { lemma: 'pro', pos: 'praep.', gloss: 'praepositio cum ablativo' },
  'PER': { lemma: 'per', pos: 'praep.', gloss: 'praepositio cum accusativo' },
  'A': { lemma: 'a', pos: 'praep.', gloss: 'praepositio cum ablativo' },
  'VERSVS': { lemma: 'versus', pos: 'praep.', gloss: 'praepositio cum accusativo' },
  'TANQVAM': { lemma: 'tanquam', pos: 'adv.', gloss: 'sicut' },

  'ET': { lemma: 'et', pos: 'coni.', gloss: 'coniunctio copulativa' },
  'VT': { lemma: 'ut', pos: 'coni.', gloss: 'coniunctio' },
  'SIVE': { lemma: 'sive', pos: 'coni.', gloss: 'coniunctio' },
  'AVTEM': { lemma: 'autem', pos: 'coni.', gloss: 'coniunctio. sed' },
  'VERO': { lemma: 'vero', pos: 'adv.', gloss: 'autem. sed' },
  'NON': { lemma: 'non', pos: 'adv.', gloss: 'negatio' },
  'VEL': { lemma: 'vel', pos: 'coni.', gloss: 'coniunctio' },
  'QVA': { lemma: 'qui', pos: 'pron.', gloss: 'pronomen relativum' },
  'QVAM': { lemma: 'qui', pos: 'pron.', gloss: 'pronomen relativum' },
  'QVEM': { lemma: 'qui', pos: 'pron.', gloss: 'pronomen relativum' },
  'CVIVS': { lemma: 'qui', pos: 'pron.', gloss: 'pronomen relativum' },
  'QVAE': { lemma: 'qui', pos: 'pron.', gloss: 'pronomen relativum' },

  'EST': { lemma: 'esse', pos: 'v.', gloss: 'existere' },
  'SVNT': { lemma: 'esse', pos: 'v.', gloss: 'existere' },
  'HABET': { lemma: 'habere', pos: 'v.', gloss: 'tenere. possidere' },

  'PVNCTVS': { lemma: 'punctus', pos: 'm.', gloss: 'nota minima. cuius pars non est' },
  'PVNCTA': { lemma: 'punctus', pos: 'n. pl.', gloss: 'notae minimae' },
  'PVNCTO': { lemma: 'punctus', pos: 'm.', gloss: 'nota minima' },
  'PVNCTVM': { lemma: 'punctum', pos: 'n.', gloss: 'nota minima' },
  'PARS': { lemma: 'pars', pos: 'f.', gloss: 'quod ex toto sumitur' },
  'LINEA': { lemma: 'linea', pos: 'f.', gloss: 'longitudo sine latitudine' },
  'LINEAE': { lemma: 'linea', pos: 'f.', gloss: 'longitudines sine latitudine' },
  'RECTA': { lemma: 'rectus', pos: 'adi.', gloss: 'qui non est curvus' },
  'LONGITVDO': { lemma: 'longitudo', pos: 'f.', gloss: 'quod longum est' },
  'LATITVDINE': { lemma: 'latitudo', pos: 'f.', gloss: 'quod latum est' },
  'TERMINI': { lemma: 'terminus', pos: 'm.', gloss: 'fines. extremitates' },
  'EXTENSIO': { lemma: 'extensio', pos: 'f.', gloss: 'quod extenditur' },
  'EXTREMITATES': { lemma: 'extremitas', pos: 'f.', gloss: 'finis. pars extrema' },
  'RECIPIENS': { lemma: 'recipere', pos: 'v.', gloss: 'accipere. capere' },
  'VNO': { lemma: 'unus', pos: 'num.', gloss: 'numerus' },
  'ALIVM': { lemma: 'alius', pos: 'pron.', gloss: 'non idem' },
  'VTRVMQVE': { lemma: 'uterque', pos: 'pron.', gloss: 'ambo. duo' },
  'EORVM': { lemma: 'is', pos: 'pron.', gloss: 'pronomen demonstrativum' },

  'QVANTITAS': { lemma: 'quantitas', pos: 'f.', gloss: 'quod metiri possumus' },
  'MATERIAE': { lemma: 'materia', pos: 'f.', gloss: 'id ex quo corpus constat' },
  'MENSVRA': { lemma: 'mensura', pos: 'f.', gloss: 'quod rem metitur' },
  'EIVSDEM': { lemma: 'idem', pos: 'pron.', gloss: 'qui idem est' },
  'ORTA': { lemma: 'ortus', pos: 'adi.', gloss: 'quod nascitur. quod procedit' },
  'ILLIVS': { lemma: 'ille', pos: 'pron.', gloss: 'pronomen demonstrativum' },
  'DENSITATE': { lemma: 'densitas', pos: 'f.', gloss: 'quam densum est' },
  'MAGNITVDINE': { lemma: 'magnitudo', pos: 'f.', gloss: 'quam magnum est' },
  'CONIVNCTIM': { lemma: 'coniunctim', pos: 'adv.', gloss: 'simul. una' },
  'MOTVS': { lemma: 'motus', pos: 'm.', gloss: 'translatio de loco in locum' },
  'MOTVI': { lemma: 'motus', pos: 'm.', gloss: 'translatio de loco in locum' },
  'VELOCITATE': { lemma: 'velocitas', pos: 'f.', gloss: 'quam velox est' },
  'VELOCITATI': { lemma: 'velocitas', pos: 'f.', gloss: 'quam velox est' },

  'VIS': { lemma: 'vis', pos: 'f.', gloss: 'potentia agendi' },
  'INSITA': { lemma: 'insitus', pos: 'adi.', gloss: 'qui inest. naturalis' },
  'IMPRESSA': { lemma: 'impressus', pos: 'adi.', gloss: 'quod aliunde iniectum est' },
  'POTENTIA': { lemma: 'potentia', pos: 'f.', gloss: 'vis. facultas' },
  'RESISTENDI': { lemma: 'resistere', pos: 'v.', gloss: 'contra stare. repugnare' },
  'CORPVS': { lemma: 'corpus', pos: 'n.', gloss: 'res solida. quod est' },
  'VNVMQVDQVE': { lemma: 'unusquisque', pos: 'pron.', gloss: 'omne unum' },
  'QVANTVM': { lemma: 'quantum', pos: 'adv.', gloss: 'quatenus. in eo quod' },
  'PERSEVERAT': { lemma: 'perseverare', pos: 'v.', gloss: 'manere. permanere' },
  'STATV': { lemma: 'status', pos: 'm.', gloss: 'condicio. modus essendi' },
  'STATVM': { lemma: 'status', pos: 'm.', gloss: 'condicio. modus essendi' },
  'QVIESCENDI': { lemma: 'quiescere', pos: 'v.', gloss: 'non moveri' },
  'MOVENDI': { lemma: 'movere', pos: 'v.', gloss: 'locum mutare' },
  'VNIFORMITER': { lemma: 'uniformiter', pos: 'adv.', gloss: 'eodem modo' },
  'DIRECTVM': { lemma: 'directus', pos: 'adi.', gloss: 'in linea recta' },
  'ACTIO': { lemma: 'actio', pos: 'f.', gloss: 'quod agitur. operatio' },
  'EXERCITA': { lemma: 'exercere', pos: 'v.', gloss: 'agere. facere' },
  'MVTANDVM': { lemma: 'mutare', pos: 'v.', gloss: 'aliud facere. commutare' },
  'CENTRIPETA': { lemma: 'centripetus', pos: 'adi.', gloss: 'quod ad centrum tendit' },
  'CENTRVM': { lemma: 'centrum', pos: 'n.', gloss: 'punctum medium' },
  'ALIQVOD': { lemma: 'aliquis', pos: 'pron.', gloss: 'quidam. non nullus' },
  'TRAHITVR': { lemma: 'trahere', pos: 'v.', gloss: 'ad se ducere' },
  'IMPELLITVR': { lemma: 'impellere', pos: 'v.', gloss: 'pellere. urgere' },
  'TENDIT': { lemma: 'tendere', pos: 'v.', gloss: 'ire. contendere' },
  'VTCVNQVE': { lemma: 'utcunque', pos: 'adv.', gloss: 'quolibet modo' },
  'ABSOLVTA': { lemma: 'absolutus', pos: 'adi.', gloss: 'perfectus. solutus' },
  'MAIOR': { lemma: 'major', pos: 'adi.', gloss: 'qui maior est' },
  'MINOR': { lemma: 'minor', pos: 'adi.', gloss: 'qui minor est' },
  'EFFICACIA': { lemma: 'efficacia', pos: 'f.', gloss: 'vis agendi' },
  'CAVSAE': { lemma: 'causa', pos: 'f.', gloss: 'id quod rem facit' },
  'PROPAGANTIS': { lemma: 'propagare', pos: 'v.', gloss: 'late mittere. extendere' },
  'REGIONES': { lemma: 'regio', pos: 'f.', gloss: 'pars loci. fines' },
  'CIRCUITV': { lemma: 'circuitus', pos: 'm.', gloss: 'qui circum it' },
  'ACCELERATRIX': { lemma: 'acceleratrix', pos: 'adi.', gloss: 'quae velocitatem auget' },
  'MOTRIX': { lemma: 'motrix', pos: 'adi.', gloss: 'quae motum generat' },
  'IPSIVS': { lemma: 'ipse', pos: 'pron.', gloss: 'pronomen demonstrativum' },
  'PROPORTIONALIS': { lemma: 'proportionalis', pos: 'adi.', gloss: 'qui in eadem ratione est' },
  'DATO': { lemma: 'dare', pos: 'v.', gloss: 'tradere. concedere' },
  'TEMPORE': { lemma: 'tempus', pos: 'n.', gloss: 'duratio' },
  'GENERAT': { lemma: 'generare', pos: 'v.', gloss: 'facere. producere' },

  'DIEM': { lemma: 'dies', pos: 'm.', gloss: 'tempus' },
  'SOLLEMNEM': { lemma: 'sollemnis', pos: 'adi.', gloss: 'festus' },
  'NATALEM': { lemma: 'natalis', pos: 'adi.', gloss: 'qui ad nascendum pertinet' },
  'ROGO': { lemma: 'rogare', pos: 'v.', gloss: 'petere. quaerere' },
  'LIBENTER': { lemma: 'libenter', pos: 'adv.', gloss: 'cum voluptate' },
  'FACIAS': { lemma: 'facere', pos: 'v.', gloss: 'agere. efficere' },
  'VENIAS': { lemma: 'venire', pos: 'v.', gloss: 'ire ad aliquem locum' },
  'NOS': { lemma: 'nos', pos: 'pron.', gloss: 'pronomen primae personae pluralis' },

  'FRVGIBVS': { lemma: 'frux', pos: 'f.', gloss: 'quod ex agro sumitur' },
  'FRVMENTI': { lemma: 'frumentum', pos: 'n.', gloss: 'frux. quod ex agro sumitur' },
  'K': { lemma: 'kastrensis', pos: 'adi.', gloss: 'ad castra pertinens' },
  'MODIVM': { lemma: 'modius', pos: 'm.', gloss: 'mensura frumenti' },
  'VNVM': { lemma: 'unus', pos: 'num.', gloss: 'numerus' },
  'X': { lemma: 'denarius', pos: 'm.', gloss: 'nummus' },
  'C': { lemma: 'centum', pos: 'num.', gloss: 'numerus' },
  'CENTENI': { lemma: 'centenum', pos: 'n.', gloss: 'genus frumenti' },
  'SICALIS': { lemma: 'sicale', pos: 'n.', gloss: 'genus frumenti' },
  'LX': { lemma: 'sexaginta', pos: 'num.', gloss: 'numerus' },
  'SPELTAE': { lemma: 'spelta', pos: 'f.', gloss: 'genus frumenti' },
  'SVPERFICIES': { lemma: 'superficies', pos: 'f.', gloss: 'quod longitudinem et latitudinem habet' },
  'SVPERFICIEI': { lemma: 'superficies', pos: 'f.', gloss: 'quod longitudinem et latitudinem habet' },
  'LONGITVDINEM': { lemma: 'longitudo', pos: 'f.', gloss: 'quod longum est' },
  'LATITVDINEM': { lemma: 'latitudo', pos: 'f.', gloss: 'quod latum est' },
  'TANTVM': { lemma: 'tantum', pos: 'adv.', gloss: 'non plus' },
  'PLANA': { lemma: 'planus', pos: 'adi.', gloss: 'quod aequaliter iacet' },
  'PLANVS': { lemma: 'planus', pos: 'adi.', gloss: 'quod aequaliter iacet' },
  'PLANO': { lemma: 'planus', pos: 'adi.', gloss: 'quod aequaliter iacet' },
  'ALIAM': { lemma: 'alius', pos: 'pron.', gloss: 'non eadem' },
  'BREVISSIMA': { lemma: 'brevis', pos: 'adi.', gloss: 'minima. non longa' },
  'EAS': { lemma: 'is', pos: 'pron.', gloss: 'pronomen demonstrativum' },
  'ANGVLVS': { lemma: 'angulus', pos: 'm.', gloss: 'quod duae lineae faciunt' },
  'DVARVM': { lemma: 'duo', pos: 'num.', gloss: 'numerus' },
  'SE': { lemma: 'se', pos: 'pron.', gloss: 'pronomen reflexivum' },
  'MVTVO': { lemma: 'mutuus', pos: 'adi.', gloss: 'alter alterius' },
  'TANGENTIVM': { lemma: 'tangere', pos: 'v.', gloss: 'contingere. attingere' },
  'IACENTIVM': { lemma: 'iacere', pos: 'v.', gloss: 'positum esse. situm esse' },
  'ALTERIVS': { lemma: 'alter', pos: 'pron.', gloss: 'ex duobus' },
  'ALTERAM': { lemma: 'alter', pos: 'pron.', gloss: 'ex duobus' },
  'INCLINATIO': { lemma: 'inclinatio', pos: 'f.', gloss: 'quod in latus vergit' },  'LEX': { lemma: 'lex', pos: 'f.', gloss: 'regula. quod iussum est' },
  'OMNE': { lemma: 'omnis', pos: 'adi.', gloss: 'totum. nullo excepto' },
  'NISI': { lemma: 'nisi', pos: 'coni.', gloss: 'si non' },
  'QVATENVS': { lemma: 'quatenus', pos: 'adv.', gloss: 'in eo quod. quousque' },
  'VIRIBVS': { lemma: 'vis', pos: 'f.', gloss: 'potentia agendi' },
  'COGITVR': { lemma: 'cogere', pos: 'v.', gloss: 'compellere. urgere' },
  'ILLVM': { lemma: 'ille', pos: 'pron.', gloss: 'pronomen demonstrativum' },
  'MVTATIONEM': { lemma: 'mutatio', pos: 'f.', gloss: 'quod mutatur' },
  'PROPORTIONALEM': { lemma: 'proportionalis', pos: 'adi.', gloss: 'qui in eadem ratione est' },
  'ESSE': { lemma: 'esse', pos: 'v.', gloss: 'existere' },
  'VI': { lemma: 'vis', pos: 'f.', gloss: 'potentia agendi' },
  'MOTRICI': { lemma: 'motrix', pos: 'adi.', gloss: 'quae motum generat' },
  'IMPRESSAE': { lemma: 'impressus', pos: 'adi.', gloss: 'quod aliunde iniectum est' },
  'FIERI': { lemma: 'fieri', pos: 'v.', gloss: 'accidere. esse factum' },
  'SECVNDVM': { lemma: 'secundum', pos: 'praep.', gloss: 'praepositio cum accusativo' },
  'LINEAM': { lemma: 'linea', pos: 'f.', gloss: 'longitudo sine latitudine' },
  'ILLA': { lemma: 'ille', pos: 'pron.', gloss: 'pronomen demonstrativum' },
  'IMPRIMITVR': { lemma: 'imprimere', pos: 'v.', gloss: 'inurere. inferre' },
  'ACTIONI': { lemma: 'actio', pos: 'f.', gloss: 'quod agitur. operatio' },
  'CONTRARIAM': { lemma: 'contrarius', pos: 'adi.', gloss: 'qui adversus est' },
  'SEMPER': { lemma: 'semper', pos: 'adv.', gloss: 'omni tempore' },
  'AEQVALEM': { lemma: 'aequalis', pos: 'adi.', gloss: 'qui eiusdem magnitudinis est' },
  'REACTIONEM': { lemma: 'reactio', pos: 'f.', gloss: 'actio contraria' },
  'CORPORVM': { lemma: 'corpus', pos: 'n.', gloss: 'res solida. quod est' },
  'DVORVM': { lemma: 'duo', pos: 'num.', gloss: 'numerus' },
  'ACTIONES': { lemma: 'actio', pos: 'f.', gloss: 'quod agitur. operatio' },
  'AEQVALES': { lemma: 'aequalis', pos: 'adi.', gloss: 'qui eiusdem magnitudinis est' },
  'PARTES': { lemma: 'pars', pos: 'f.', gloss: 'quod ex toto sumitur' },
  'CONTRARIAS': { lemma: 'contrarius', pos: 'adi.', gloss: 'qui adversus est' },
  'DIRIGI': { lemma: 'dirigere', pos: 'v.', gloss: 'in lineam mittere. flectere' },  'POSTVLATVM': { lemma: 'postulatum', pos: 'n.', gloss: 'quod petitur. quod conceditur' },
  'QVOVIS': { lemma: 'quivis', pos: 'pron.', gloss: 'quilibet. omnis' },
  'QVODVIS': { lemma: 'quivis', pos: 'pron.', gloss: 'quilibet. omnis' },
  'DVCERE': { lemma: 'ducere', pos: 'v.', gloss: 'trahere. in lineam extendere' },
  'COMMVNIS': { lemma: 'communis', pos: 'adi.', gloss: 'qui omnibus notus est' },
  'ANIMI': { lemma: 'animus', pos: 'm.', gloss: 'mens. cogitatio' },
  'NOTIO': { lemma: 'notio', pos: 'f.', gloss: 'quod animo notum est' },
  'EIDEM': { lemma: 'idem', pos: 'pron.', gloss: 'qui idem est' },
  'INTER': { lemma: 'inter', pos: 'praep.', gloss: 'praepositio cum accusativo' },  'MVNDAE': { lemma: 'mundus', pos: 'adi.', gloss: 'purus' }
};
