import type { LocaleMessages } from '../../types.js';
import type { compliancePanelsEn } from './panels.en.js';

export const compliancePanelsUz = {
  upload: {
    preparing: 'Yuklash tayyorlanmoqda…',
    uploading: 'Yuklanmoqda: {share}',
    completing: 'Yuklash tugadi, ishlovga topshirilmoqda…',
    processing: 'Ishlanmoqda: {stage}',
    done: 'Ishlab chiqildi.',
    doneFound: '{count, plural, other {Ishlab chiqildi: # ta talab topildi.}}',
    noText: {
      scan: 'Ishlab chiqildi, lekin faylda matn qatlami yoʻq (skaner), shuning uchun undan hech narsa oʻqilmadi.',
      archive:
        'Ishlab chiqildi, lekin arxivni ochib boʻlmadi, shuning uchun undan hech narsa oʻqilmadi.',
      unreadable:
        'Ishlab chiqildi, lekin fayldan oʻqiladigan matn chiqmadi, shuning uchun undan hech narsa oʻqilmadi.',
    },
    failed: 'Ishlab chiqilmadi: {reason}',
    processingFailed: 'hujjatni oʻqib boʻlmadi',
    transferFailed:
      'faylni omborga yuborib boʻlmadi. Internet aloqasini tekshirib, qayta urinib koʻring.',
    cancel: '{name} yuklanishini bekor qilish',
    dismiss: '{name} ni yashirish',
    progressLabel: '{name} yuklanish jarayoni',
    problem: {
      empty: 'fayl boʻsh',
      too_large: 'fayl hajmi 60 MB dan katta',
      unsupported_type:
        'faqat PDF, Word (DOCX), Excel (XLSX), HTML va oddiy matn fayllarini oʻqish mumkin',
    },
  },
  documents: {
    open: 'Ochish',
    title: 'Tender hujjatlari',
    lead: 'Aksariyat tenderlarning talablari eʼlonda nomi keltirilgan, lekin havolasi berilmagan hujjatda boʻladi. Uni shu yerga qoʻshing — u oʻqiladi.',
    leadPartial:
      'Oʻqiladigan hujjatlar mavjud. Sizda boshqa hujjatlar boʻlsa, ularni ham qoʻshing: qoʻshimcha yoki tushuntirish talablarni oʻzgartirishi mumkin.',
    held: 'Mavjud',
    complete: 'Bu hujjat allaqachon mavjud.',
    drop: 'Faylni shu yerga tashlang yoki',
    choose: 'faylni tanlang',
    chooseFor: 'Fayl tanlash: {slot}',
    pasteLink: 'Oʻrniga havola qoʻyish',
    urlLabel: 'Hujjatga havola (umumiy papka yoki buyurtmachi portali)',
    urlPlaceholder: 'https://…',
    urlSubmit: 'Qoʻshish',
    urlInvalid: 'http:// yoki https:// bilan boshlanadigan toʻliq veb-manzilni kiriting',
    chars: '{chars} ta belgi matn',
    requestContact: 'Hujjatlarni kimdan soʻrash mumkin',
    privacy:
      'Siz qoʻshgan hujjatlar faqat tashkilotingizga koʻrinadi: boshqa yetkazib beruvchilar ularni ham, ulardan oʻqilgan maʼlumotni ham koʻrmaydi.',
    slot: {
      tor: {
        title: 'Texnik topshiriq',
        hint: 'Texnik topshiriqda vazifa va odatda malaka mezonlari bayon qilinadi.',
      },
      bidding: { title: 'Tender hujjati', hint: 'Takliflar soʻrovi va uning baholash boʻlimi.' },
      other: {
        title: 'Boshqa hujjatlar',
        hint: 'Qoʻshimchalar, tushuntirishlar, ilovalar — buyurtmachi yuborgan boshqa hujjatlar.',
      },
    },
  },
  source: {
    title: 'Tender manbasi',
    open: 'Manbani ochish',
    hide: 'Manbani yashirish',
    close: 'Manbani yopish',
    resize: 'Manba panelining oʻlchamini oʻzgartirish',
    document: 'Hujjat',
    best: 'Talablar oʻqilgan manba',
    page: '{page}-sahifa',
    loadingPdf: 'Hujjat ochilmoqda…',
    pdfFailed:
      'Hujjatni bu yerda ochib boʻlmadi. Chapdagi talablar va ularning iqtiboslari oʻz kuchida qoladi.',
    notLocated:
      'Bu iqtibos ushbu manbadan topilmadi. U oʻqilganda tasdiqlangan; uni topish uchun boshqa hujjatni oching.',
    pdfUnavailable: {
      not_a_pdf: 'Bu hujjat PDF emas, shuning uchun matn sifatida koʻrsatiladi.',
      no_text_layer:
        'Bu PDF da matn qatlami yoʻq, shuning uchun sahifalar oʻrniga matni koʻrsatiladi.',
      not_indexed:
        'Bu PDF sahifalarining joylashuvi hali indekslanmagan, shuning uchun matn sifatida koʻrsatiladi.',
    },
  },
  experts: {
    withheld: '{count, plural, other {# ta lavozim koʻrsatilmadi: iqtibosi manbada topilmadi.}}',
    title: 'Asosiy mutaxassis lavozimlari',
    lead: 'Tenderda koʻrsatilgan lavozimlar iqtiboslari bilan va ularni egallashi mumkin boʻlgan mutaxassislar bazasidagi shaxslar. Nomzodlar — tavsiya, tender haqidagi daʼvo emas.',
    none: 'Tenderda biz oʻqiy oladigan asosiy mutaxassis lavozimlari yoʻq.',
    notReady: 'Mutaxassis lavozimlari hali oʻqilmagan ({state}).',
    count: '{count, plural, other {# ta lavozim}}',
    mandatory: 'Majburiy',
    noRole:
      'Bu lavozimga bazadagi hech bir rol mos kelmaydi, shuning uchun hech kim tavsiya qilinmaydi.',
    noCandidates: 'Bazada hali bu rolga ega mutaxassis yoʻq.',
    candidates: '{total, plural, other {Bazada # ta mutaxassis}}',
    viewAll: 'Bazadagi barcha {total} tasini koʻrish',
  },
  similar: {
    noWinner: 'Gʻolib nomlanmagan',
    alsoBid: 'Tanlovda yana qatnashganlar:',
    openPassage: 'Bu jumlani u olingan gʻoliblar eʼlonida ochish',
    openUpstream: 'Bankdagi gʻoliblar eʼloni',
    lead: 'Oʻxshash ishlar uchun allaqachon berilgan shartnomalar, eng yaqinlari birinchi. Ariza berish qarori uchun kontekst; bu tender haqida hech narsa demaydi.',
    note: 'Topilgan jumla bu tenderga qanchalik yaqinligi boʻyicha tartiblangan; koʻrsatkich faqat shu roʻyxat qatorlarini solishtiradi va bashorat emas.',
    title: 'Oʻxshash shartnomalar',
    viewAll: 'Barchasini koʻrish',
    none: 'Taqqoslanadigan shartnomalar topilmadi.',
    similarity: '{share} oʻxshash',
    similarityHint: 'Oʻxshashlikni faqat shu roʻyxat ichida solishtirish mumkin.',
    winner: 'Gʻolib',
    passage: 'Moslik asosi',
  },
  partners: {
    title: 'Qoʻshma korxona hamkorlari',
    lead: 'Shu soha yoki mamlakatda gʻolib boʻlgan kompaniyalar va har bir tavsiyani asoslovchi shartnomalar.',
    viewAll: 'Barchasini koʻrish',
    none: 'Bu tender uchun hali hamkor tavsiyalari yoʻq.',
    categoryWins: '{count, plural, other {Shu sohada # ta gʻalaba}}',
    countryWins: '{count, plural, other {Shu mamlakatda # ta gʻalaba}}',
    totalWins: '{count, plural, other {Jami # ta shartnoma}}',
    evidence: '{count, plural, other {Tavsiya asosidagi # ta shartnoma}}',
    withPartners: 'hamkorlar: {partners}',
  },
  torLetter: {
    open: 'Texnik topshiriqni soʻrash',
    title: 'Texnik topshiriqni soʻrash xati',
    pageLead:
      'Eʼlonda koʻrsatilgan kontaktga texnik topshiriqni soʻrab xat tayyorlang. Uni oʻzingiz tekshirib, oʻzingiz yuborasiz.',
    disclaimer:
      'Xatdagi faktlar faqat eʼlondan olinadi. Yuborishdan oldin qabul qiluvchini va har bir tafsilotni tekshiring.',
    language: 'Xat tili',
    notes: 'Xatda nima eslatilishi kerak (ixtiyoriy)',
    notesPlaceholder:
      'Masalan: biz shu sohada tajribaga ega roʻyxatdan oʻtgan konsalting kompaniyasimiz.',
    generate: 'Xat tayyorlash',
    regenerate: 'Qayta tayyorlash',
    drafting: 'Xat yozilmoqda…',
    download: 'Yuklab olish (.txt)',
    to: 'Kimga',
    subject: 'Mavzu',
  },
} as const satisfies LocaleMessages<typeof compliancePanelsEn>;
