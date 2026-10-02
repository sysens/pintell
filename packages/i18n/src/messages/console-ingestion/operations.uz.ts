import type { LocaleMessages } from '../../types.js';
import type { ingestionOperationsEn } from './operations.en.js';

export const ingestionOperationsUz = {
  operations: {
    title: 'Maʼlumotlar oqimi amallari',
    description:
      'Hujjatlarni yigʻish va tasniflash qayergacha yetgani, ularni qoʻlda ishga tushirish va fokusdan tashqaridagi maʼlumotlarni tozalash.',
    back: 'Sinxronlashlar',
    harvest: {
      title: 'Hujjatlarni yigʻish',
      description:
        'Eʼlonlar havola qilgan hujjatlar, butun koʻchirilgan korpus boʻyicha: qanchasi ochiq, qanchasi kirish devori ortida, qanchasi matnsiz skan.',
      unscheduled:
        'HARVEST_ENABLED oʻchiq: hujjatlar faqat quyidagi qoʻlda ishga tushirishlar orqali topiladi va yuklanadi.',
      tiles: {
        registered: 'Roʻyxatga olingan',
        pending: '{count} tasi hali urinilmagan',
        reachable: 'Yetib borish ulushi',
        nothingTried: 'Hali hech narsa urinilmagan',
        reachableHint: 'Urinilgan {attempted} tadan {fetched} tasi matn berdi',
        accessDenied: 'Kirish devori ortida',
        unreachable: 'Yetib boʻlmadi',
        scanned: 'Matnsiz skanlar',
        scannedHint: 'Soni katta boʻlsa, OCR hal qiluvchi boʻladi',
        noText: 'Saqlangan, matnsiz',
        rejected: 'Rad etilgan',
        averageChars: 'Oʻrtacha belgilar',
        none: 'Yoʻq',
        dueNow: '{count} tasini hozir yuklab olish vaqti keldi',
        share: 'Jamining {percent}',
      },
      failures: {
        title: 'Soʻnggi muvaffaqiyatsizliklar',
        empty: 'Hech bir urinish muvaffaqiyatsiz boʻlmagan.',
        lastAttempt: 'Soʻnggi urinish',
        status: 'Holat',
        document: 'Hujjat',
        attempts: 'Urinishlar',
        nextAttempt: 'Keyingi urinish',
        settled: 'Qayta urinilmaydi',
        unopenedArchive: 'Arxiv (ochilmadi)',
        error: 'Xato',
        httpStatus: 'HTTP {status}',
      },
      run: {
        heading: 'Yigʻishni ishga tushirish',
        description:
          'Havolalarni roʻyxatga olish bepul; yuklab olish har bir qarz oluvchi serveridan fayllarni soʻraydi, har bir xost uchun oraliq bilan.',
        mode: 'Nima ishga tushiriladi',
        modes: {
          all: 'Topish, keyin yuklab olish',
          discover: 'Faqat havolalarni topish',
          fetch: 'Faqat vaqti kelgan hujjatlarni yuklab olish',
        },
        discoverLimit: 'Oʻqiladigan eʼlonlar',
        fetchLimit: 'Yuklab olinadigan hujjatlar',
        button: 'Ishga tushirish',
        confirmTitle: 'Yigʻish hozir ishga tushirilsinmi?',
        confirmBody: {
          all: 'Ochiq fokus eʼlonlari va loyiha lentalaridagi havolalar roʻyxatga olinadi, soʻng urinish vaqti kelgan hujjatlar yuklab olinadi.',
          discover:
            'Ochiq fokus eʼlonlari va loyiha lentalaridagi havolalar roʻyxatga olinadi; hech narsa yuklab olinmaydi.',
          fetch: 'Urinish vaqti kelgan hujjatlar yuklab olinadi; yangi havolalar oʻqilmaydi.',
        },
      },
    },
    classification: {
      title: 'Tender yoʻnalishlari',
      description:
        'Fokus eʼlonlari va butun koʻchirmada qancha eʼlonning yoʻnalishi bor. Qoidalar qoʻlda, AI yoki agent qoʻygan yorliqni hech qachon almashtirmaydi.',
      focus: 'Fokus eʼlonlari: fokus mamlakatlarning ochiq eʼlonlari',
      archive: 'Butun koʻchirma',
      modelOn:
        'Model kaliti bor: AI_CLASSIFY_ENABLED yoqilganda fokus eʼlonlarining ishonchsiz qoida yorliqlari modelga yuboriladi.',
      modelOff: 'Model kaliti yoʻq: yoʻnalishlar faqat qoidalar boʻyicha aniqlanadi.',
      aiOff:
        'Model kaliti bor, lekin AI_CLASSIFY_ENABLED oʻchiq: yoʻnalishlar faqat qoidalar boʻyicha aniqlanadi.',
      coverage: {
        notices: 'Eʼlonlar',
        classified: 'Yoʻnalishi bor',
        classifiedValue: '{count} ({percent})',
        unread: 'Hech oʻqilmagan',
        lowConfidence: 'Ishonchsiz qoida yorliqlari',
        bySource: 'Qoʻygan: {source}',
      },
      run: {
        heading: 'Tasniflashni ishga tushirish',
        scope: 'Eʼlonlar',
        scopes: {
          pending: 'Oʻqilmagan ochiq eʼlonlar',
          archive: 'Butun koʻchirmadagi yoʻnalishsiz eʼlonlar',
          reclassify: 'Barcha qoida yorliqlarini qayta',
          selected: 'Koʻrsatilgan eʼlonlar',
        },
        scopeHint: {
          pending:
            'Jadvaldagi toʻplam: qoidalar hali oʻqimagan ochiq eʼlonlar. Model faqat fokus eʼlonlari haqida soʻraladi.',
          archive:
            'Butun koʻchirmadagi hali yoʻnalishsiz eʼlonlar, yopilganlari va shartnoma natijalari bilan. Yopilgan eʼlonlar haqida model hech qachon soʻralmaydi.',
          reclassify:
            'Kalit soʻzlar oʻzgargandan keyin: qoidalar oʻzlariga tegishli har bir qatorni qayta oʻqiydi. Bepul: model chaqirilmaydi.',
          selected:
            'Aynan quyida koʻrsatilgan eʼlonlar: qoidalar bilan, fokus eʼlonlarida esa model bilan ham.',
        },
        limit: 'Toʻplamdagi eʼlonlar',
        continue: 'Hech narsa qolmaguncha toʻplamlar bilan davom etish',
        rulesOnly: 'Faqat qoidalar, model hech qachon',
        noticeIds: 'Eʼlon identifikatorlari',
        noticeIdsPlaceholder: 'OP00312345, har qatorda bittadan',
        noticeIdsInvalid: '1 dan 500 gacha toʻgʻri eʼlon identifikatori.',
        button: 'Ishga tushirish',
        confirmTitle: 'Tasniflash hozir ishga tushirilsinmi?',
        confirmBody: {
          pending: 'Oʻqilmagan ochiq eʼlonlarning navbatdagi toʻplami tasniflanadi.',
          archive: 'Yoʻnalishsiz eʼlonlar identifikator tartibida tasniflanadi.',
          reclassify:
            'Qoida yorliqlari joriy kalit soʻzlar jadvali bilan qayta oʻqiladi va qoidalar endi boshqacha qaror qilgan joyda almashtiriladi.',
          selected: 'Koʻrsatilgan eʼlonlar qayta tasniflanadi.',
        },
        confirmBodySelected: '{count, plural, other {# ta eʼlon}} qayta tasniflanadi.',
      },
    },
    prune: {
      title: 'Fokusdan tashqaridagi eʼlonlarni tozalash',
      description:
        'Fokus guruhidan tashqaridagi Jahon banki eʼlonlarini shartnoma natijalari va havolalari bilan, soʻng egasiz qolgan hujjatlar, loyihalar va arxiv qismlarini oʻchiradi. Maʼlumot faqat fokus guruhi uchun qabul qilinmasa, rad etiladi.',
      dryRun: {
        heading: '1. Sinov',
        button: 'Nima oʻchishini koʻrsatish',
        confirmTitle: 'Tozalash sinovi ishga tushirilsinmi?',
        confirmBody:
          'Saqlangan har bir Jahon banki eʼloni fokus guruhi bilan solishtiriladi. Hech narsa oʻchirilmaydi.',
      },
      apply: {
        heading: '2. Qoʻllash',
        ready: 'Yuqoridagi sinov nima oʻchirilishini koʻrsatadi.',
        needsDryRun:
          'Avval sinovni ishga tushiring: faqat biror narsa topgan va tugagan sinovni qoʻllash mumkin.',
        keepBlobs: 'Oʻchirilgan hujjatlarning saqlangan fayllarini qoldirish',
        button: 'Oʻchirish',
        confirmTitle: 'Fokusdan tashqaridagi eʼlonlar oʻchirilsinmi?',
        confirmBody:
          '{count} ta eʼlon va ularga bogʻliq hamma narsa butunlay oʻchiriladi; {files}. Joyni boʻshatish uchun keyin VACUUM ANALYZE ni ishga tushiring.',
        filesKept: 'ularning saqlangan fayllari qoldiriladi',
        filesDeleted: 'ularning saqlangan fayllari boshqa hech narsa ishlatmasa oʻchiriladi',
      },
      report: {
        group: 'Fokus guruhi',
        scanned: 'Tekshirilgan eʼlonlar',
        outOfScope: 'Guruhdan tashqarida',
        countries: 'Mamlakatlar',
        noCountries: 'Yoʻq',
        removedNotices: 'Oʻchirilgan eʼlonlar',
        removedDocuments: 'Oʻchirilgan hujjatlar',
        documentsValue:
          '{documents} ta qator, {blobs} ta fayl oʻchirildi, {failures} ta fayl qoldi',
        removedProjects: 'Oʻchirilgan loyihalar',
        removedPartitions: 'Oʻchirilgan qismlar',
        refused: {
          focus_ingestion_off:
            'Rad etildi: maʼlumot faqat fokus guruhi uchun qabul qilinmayapti, shuning uchun keyingi sinxronlash oʻchirilganlarni qayta tiklaydi.',
          unknown_group:
            'Rad etildi: fokus mamlakatlar guruhi nomaʼlum, boʻsh guruh esa hamma narsani oʻchirib yuboradi.',
        },
      },
    },
  },
} satisfies LocaleMessages<typeof ingestionOperationsEn>;
