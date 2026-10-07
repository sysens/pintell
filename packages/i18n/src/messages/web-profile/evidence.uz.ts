import type { LocaleMessages } from '../../types.js';
import type { evidenceProfileEn } from './evidence.en.js';

export const evidenceProfileUz = {
  evidence: {
    title: 'Dalil hujjatlari',
    lead: 'Maʼlumot faqat hujjat bilan tasdiqlangandagina “tasdiqlangan” hisoblanadi: shartnoma, bajarilganlik dalolatnomasi, moliyaviy hisobot. Hujjatsiz u “aytilgan” boʻlib qoladi va aytilgan maʼlumot hech qachon mezonga mos deb hisoblanmaydi.',
    empty:
      'Hozircha hujjat yoʻq. Profilingiz tayanadigan shartnomalar, sertifikatlar va hisobotlarni yuklang.',
    readOnly: 'Hujjatlarni faqat tashkilotingiz administratori yuklashi yoki oʻchirishi mumkin.',
    add: 'Hujjat yuklash',
    form: {
      type: 'Hujjat turi',
      typePlaceholder: 'Turini tanlang',
      label: 'Nomi (ixtiyoriy)',
      labelPlaceholder: 'Masalan: 15/2023-sonli shartnoma, bajarilganlik dalolatnomasi',
      issuedOn: 'Berilgan sana (ixtiyoriy)',
      file: 'Fayl',
      fileHint: 'PDF, JPEG, PNG yoki DOCX, {max} MB gacha.',
      submit: 'Yuklash',
      cancel: 'Bekor qilish',
    },
    progress: {
      preparing: 'Yuklashga tayyorlanmoqda…',
      uploading: 'Yuklanmoqda… {percent}%',
      completing: 'Yuklangan fayl tekshirilmoqda…',
    },
    status: { awaiting_upload: 'Yuklash tugallanmagan', stored: 'Saqlangan' },
    uploaded: 'Hujjat yuklandi.',
    issued: 'Berilgan sana: {date}',
    download: '{name} hujjatini yuklab olish',
    remove: '{name} hujjatini oʻchirish',
    removeTitle: 'Bu hujjat oʻchirilsinmi?',
    removeBody:
      'Hujjat unga tayangan barcha maʼlumotlardan uziladi va boshqa hujjat bilan tasdiqlanmaguncha ular yana “aytilgan” hisoblanadi.',
    removeConfirm: 'Oʻchirish',
    removed: 'Hujjat oʻchirildi.',
    problem: {
      type: 'Hujjat turini tanlang.',
      file: 'Faylni tanlang.',
      empty: 'Fayl boʻsh.',
      too_large: 'Fayl {max} MB dan katta.',
      unsupported_type: 'PDF, JPEG, PNG yoki DOCX faylidan foydalaning.',
      transfer: 'Faylni saqlash joyiga yuborib boʻlmadi. Qayta urinib koʻring.',
    },
    picker: {
      none: 'Hozircha saqlangan hujjat yoʻq: uni “Dalil hujjatlari” boʻlimida yuklang.',
      missing: 'Endi saqlanmayotgan hujjat',
      count: '{count, plural, =0 {Hujjat biriktirilmagan} other {# ta hujjat biriktirilgan}}',
    },
    verified: 'Tasdiqlangan: hujjat bilan asoslangan',
    claimed: 'Aytilgan: hali hujjat yoʻq',
  },
  saveIssues: {
    title: 'Profil saqlanmadi. Quyidagi maydonlarni tuzatib, qayta saqlang:',
    record: '{collection}, {number}-yozuv: {field}',
    evidenceOf: '{field} (dalil hujjatlari)',
  },
} satisfies LocaleMessages<typeof evidenceProfileEn>;
