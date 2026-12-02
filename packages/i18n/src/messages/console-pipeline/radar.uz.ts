import type { LocaleMessages } from '../../types.js';
import type { pipelineRadarEn } from './radar.en.js';

export const pipelineRadarUz = {
  radar: {
    title: 'Xavf radari',
    description:
      'Tender xavf radari ishlayaptimi: kunlik yangilash, natijalarning qanchasi joriy qoidalar boʻyicha, qaysi hisobotlarni oʻqiy olmadi va ishtirokchi hamda loyihalarni solishtiradigan roʻyxatlar qanchalik yangi.',
    checkedAt: 'Tekshirildi: {time}',
    unknown: '—',
    tiles: {
      lastSweep: 'Soʻnggi yangilash',
      noSweep: 'Yozilmagan',
      sanctions: 'Chetlatilganlar roʻyxati',
      noList: 'Roʻyxat yoʻq',
      daysLeft: '{days, plural, other {Sanksiya tekshiruviga # kun qoldi}}',
      lastDay: 'Sanksiya tekshiruvining oxirgi kuni',
      stopped: 'Sanksiya tekshiruvi toʻxtagan sana: {date}',
      panel: 'Tekshiruv paneli reyestri',
      noPanel: 'Yuklanmagan',
      cases: '{count, plural, other {# ta ish}}',
      alerts: 'Radar ogohlantirishlari, soʻnggi {days} kun',
      alertsHint:
        '{tenders, plural, other {# ta tender}}, {organizations, plural, other {# ta tashkilot}}',
    },
    state: {
      ran: 'Bajarildi',
      waiting: 'Vaqti keldi, hali boshlanmadi',
      missed: 'Oʻtkazib yuborildi',
      never: 'Hali yozilmagan',
    },
    alerts: {
      missedTitle: 'Kunlik yangilash ishlamadi',
      missedBody:
        'Rejadagi vaqti: {due}, lekin hech qanday ishga tushish yozilmadi. Worker ishlayotganini, enrich navbati yurayotganini va RADAR_ENABLED yoqiqligini tekshiring.',
      neverTitle: 'Hali birorta yangilash yozilmagan',
      neverBody:
        'Har bir yangilash shu relizdan boshlab yoziladi. Keyingisi har kuni UTC boʻyicha soat {time} da.',
      noListTitle: 'Chetlatilganlar roʻyxati yoʻq',
      noListBody:
        'Sanksiya tekshiruvlari roʻyxat yoʻqligini aytadi: u yuklanmaguncha hech bir ishtirokchi tekshirilmaydi.',
      staleListTitle: 'Sanksiya tekshiruvlari toʻxtagan',
      staleListBody:
        'Chetlatilganlar roʻyxati oxirgi marta tasdiqlangan sana: {date}. Bu {days} kundan koʻp, shuning uchun ishtirokchilar endi tekshirilmayapti. Mirror va haftalik sanksiya yangilanishini tekshiring.',
      soonListTitle:
        '{days, plural, =0 {Sanksiya tekshiruvlari ertaga toʻxtaydi} other {Sanksiya tekshiruvlari # kundan keyin toʻxtaydi}}',
      soonListBody:
        'Chetlatilganlar roʻyxati oxirgi marta tasdiqlangan sana: {date}. Yana tasdiqlanmasa, tekshiruvlar {stopsOn} kuni toʻxtaydi.',
      panelTitle: 'Tekshiruv paneli reyestri eskirgan',
      panelBody:
        'Haftalik yangilash uni {days} kundan beri almashtirmadi, shuning uchun panelning yangi ishlari koʻrinmaydi. Kunlik yangilash uni avval qayta yuklashga urinadi.',
      failedTitle:
        'Soʻnggi yangilashdan beri {count, plural, other {# ta loyiha radari xato berdi}}',
      failedBody:
        'Sabablari yangilash boʻlimida. Keyingi yangilash har bir loyihani qayta ishga tushiradi.',
      outdatedTitle:
        '{count, plural, other {# ta natija}} eski qoidalar boʻyicha yoki umuman hisoblanmagan',
      outdatedBody:
        'Biror ishga tushish ularni v{version} qoidalari boʻyicha hisoblamaguncha, tender va loyiha sahifalari ularni «kutilmoqda» deb koʻrsatadi.',
    },
    sweep: {
      title: 'Kunlik yangilash',
      description:
        'Jonli eʼloni bor har bir Jahon banki loyihasi, har kuni UTC boʻyicha soat {time} da.',
      state: 'Holat',
      lastRun: 'Soʻnggi ishga tushish',
      due: 'Soʻnggi rejadagi vaqt',
      queued: 'Navbatga qoʻygan loyihalar',
      projects: 'Hozir tekshiriladigan loyihalar',
      behind: 'Boshlanganidan beri qayta hisoblanmagan',
      behindHint: 'hali navbatda yoki xato bergan',
      failed: 'Boshlanganidan beri xato bergan loyiha ishlari',
      failedCapped: 'kamida {count}',
      queueUnreadable: 'Navbatni oʻqib boʻlmadi',
      panelRefreshed: 'Avval panel reyestrini yangiladi',
      yes: 'Ha',
      no: 'Yoʻq',
      failuresTitle: 'Xato bergan loyiha ishlari',
      failuresCaption:
        'Soʻnggi yangilash boshlanganidan beri xato bergan loyiha radari ishlari, yangisidan boshlab',
      project: 'Loyiha',
      reason: 'Sabab',
      failedAt: 'Xato vaqti',
      noFailures: 'Soʻnggi yangilash boshlanganidan beri birorta loyiha ishi xato bermadi.',
    },
    coverage: {
      title: 'Saqlangan natijalar',
      description:
        'Jahon bankining jonli eʼlonlari va ular nomlagan loyihalar, v{version} qoidalariga nisbatan.',
      caption: 'Radar natijalari qamrovi boʻyicha',
      kind: 'Qamrov',
      notices: 'Eʼlonlar',
      projects: 'Loyihalar',
      total: 'Jami',
      current: 'Joriy qoidalar',
      outdated: 'Eski qoidalar',
      missing: 'Hisoblanmagan',
    },
    lists: {
      title: 'Radar solishtiradigan roʻyxatlar',
      sanctions: 'Chetlatilganlar roʻyxati oxirgi tasdiqlangan',
      listings: 'Yozuvlar',
      stopsOn: 'Sanksiya tekshiruvi toʻxtaydigan kun',
      panel: 'Tekshiruv paneli reyestri yuklangan',
      cases: 'Panel ishlari',
      none: 'Yoʻq',
    },
    isr: {
      title: 'Amalga oshirish holati hisobotlari (ISR)',
      description:
        'Radar baholar, mablagʻ ajratish va sanalarni oʻqiydigan loyiha hisobotlari. Yuklab boʻlmagan hisobot bir haftadan keyin qayta yuklanadi.',
      parsed: 'Oʻqildi',
      failed: 'Yuklab boʻlmadi',
      notIsr: 'ISR sifatida oʻqilmadi',
      caption: 'Radar foydalana olmagan hisobotlar, yangisidan boshlab',
      project: 'Loyiha',
      document: 'Hujjat',
      status: 'Muammo',
      error: 'Tafsilot',
      fetchedAt: 'Urinilgan',
      empty: 'Hozirgacha yuklangan har bir ISR oʻqildi.',
    },
  },
} satisfies LocaleMessages<typeof pipelineRadarEn>;
