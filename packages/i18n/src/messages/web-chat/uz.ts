import type { Messages } from '../../canonical.js';

export const webChatUz = {
  meta: {
    title: 'Arxivdan soʻrash',
    description: 'Tenderlar va shartnomalar haqidagi savollarga manba parchalari bilan javoblar.',
  },
  rail: {
    title: 'Suhbatlar',
    description: 'Saqlangan suhbatlaringiz, eng yangisi birinchi.',
    new: 'Yangi suhbat',
    empty: 'Hali suhbat yoʻq. Boshlash uchun savol bering.',
    more: 'Oldingi suhbatlarni koʻrsatish',
    show: 'Suhbatlarni koʻrsatish',
    hide: 'Suhbatlarni yashirish',
    untitled: 'Nomsiz suhbat',
    scoped: 'bitta tender',
    rename: '“{title}” nomini oʻzgartirish',
    renameLabel: 'Suhbat nomi',
    delete: '“{title}” ni oʻchirish',
    deleteTitle: 'Bu suhbat oʻchirilsinmi?',
    deleteBody: '“{title}” va undagi javoblar butunlay oʻchiriladi.',
  },
  thread: {
    you: 'Siz',
    answer: 'Javob',
    sending: 'Savol yuborilmoqda…',
    reading: '{count, plural, other {# ta manba oʻqilmoqda…}}',
    ready: 'Javob tayyor.',
    retry: 'Qayta soʻrash',
    older: 'Oldingi xabarlarni yuklash',
    emptyTitle: 'Tenderlar, talablar va oʻtgan shartnomalar haqida soʻrang',
    emptyBody:
      'Javobning har bir gapi raqamlangan manbalarga ega; parchani oʻqish uchun manbani oching.',
    emptyScoped: 'Bu suhbatdagi savollarga shu tender eʼloni va hujjatlari asosida javob beriladi.',
  },
  starters: {
    title: 'Quyidagi savollardan birini sinab koʻring',
    archive: {
      first: 'Oʻzbekistondagi qaysi ochiq tenderlar ISO 9001 sertifikatini talab qiladi?',
      second: 'Yaqindagi yoʻl qurilishi tenderlari qancha oʻrtacha yillik aylanmani talab qiladi?',
      third: 'Bu yil Qirgʻizistonda qaysi firmalar konsalting shartnomalarini yutgan?',
    },
    tender: {
      first: 'Bu tender qanday moliyaviy talablar qoʻyadi?',
      second: 'Qoʻshma korxonaga ruxsat berilganmi, qanday shartlarda?',
      third: 'Taklif bilan birga qanday hujjatlar topshiriladi?',
      radar: 'Radar bu tenderda qanday xavf signallarini topdi va ular nimaga asoslanadi?',
    },
  },
  answer: {
    sources: 'Manbalar',
    page: '{page}-sahifa',
    writing: 'Yozilmoqda:',
    nothingFound: 'Bu savol boʻyicha arxivdan tegishli maʼlumot topilmadi.',
    noAnswerButSources:
      'Topilgan maʼlumotdan javob yozib boʻlmadi, lekin bu parchalar foydali boʻlishi mumkin.',
    unanswered:
      'Javob beruvchi model sozlanmagan, shuning uchun faqat topilgan parchalar koʻrsatildi.',
    dropped: '{count, plural, other {Manbasi tasdiqlanmagani uchun # ta gap chiqarib tashlandi.}}',
  },
  composer: {
    label: 'Savolingiz',
    placeholder: 'Masalan: Oʻzbekistondagi qaysi tenderlar ISO 9001 ni talab qiladi?',
    send: 'Soʻrash',
    stop: 'Toʻxtatish',
    hint: 'Enter — yuborish, Shift+Enter — yangi qator. {left} ta belgi qoldi.',
  },
  quota: {
    remaining: 'Bu davrda {limit} tadan {remaining} ta token qoldi; limit {date} da yangilanadi.',
    unlimited: 'Tashkilotingiz uchun oylik limit yoʻq.',
    exhausted:
      'Tashkilotingiz bu davr limitini tugatdi. Arxiv avval javob bergan savollarga javob olish mumkin; yangi javoblar {date} dan boshlab.',
  },
  scope: {
    label: 'Javoblar quyidagi tender bilan cheklangan:',
    clear: 'Barcha tenderlar boʻyicha soʻrash',
  },
  cite: {
    number: '{number}-manba: {label}',
    open: '“{title}” ni javob yonida ochish',
    record: 'tenderga oʻtish',
    recordList: 'ochiq tenderlarga oʻtish',
    recordRadar: 'tenderning xavf signallariga oʻtish',
  },
  dock: {
    title: 'Manba',
    close: 'Manbani yopish',
    resize: 'Manba panelining oʻlchamini oʻzgartirish',
    page: '{page}-sahifa',
    pdfFailed: 'Hujjatni bu yerda ochib boʻlmadi.',
    openTender: 'Tenderni ochish',
  },
  launcher: {
    title: 'Bu tender haqida soʻrang',
    label: 'Savolingiz',
    placeholder: 'Masalan: ishtirokchidan qanday tajriba talab qilinadi?',
    submit: 'Chatda soʻrash',
    hint: 'Enter — yuborish, Shift+Enter — yangi qator. Javobda shu eʼlon va uning hujjatlaridan parchalar keltiriladi.',
  },
  widget: {
    open: 'Arxivdan soʻrash',
    title: 'Arxivdan soʻrash',
    scopedTender: 'Shu tender boʻyicha javob beradi',
    scopedArchive: 'Butun arxiv boʻyicha javob beradi',
    openFull: 'Toʻliq oynada ochish',
    close: 'Suhbatni yopish',
    back: 'Suhbatga qaytish',
  },
} as const satisfies Messages<'webChat'>;
