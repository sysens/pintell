import type { Messages } from '../../canonical.js';

export const errorsUz = {
  code: {
    invalid: 'Soʻrov notoʻgʻri deb rad etildi. Belgilangan maydonlarni tekshiring.',
    parse_error: 'Soʻrovni oʻqib boʻlmadi.',
    not_authenticated: 'Davom etish uchun tizimga kiring.',
    authentication_failed: 'Sessiyangizni tasdiqlab boʻlmadi. Iltimos, qaytadan kiring.',
    permission_denied: 'Bu amalni bajarishga ruxsatingiz yoʻq.',
    not_found: 'Soʻralgan yozuv topilmadi.',
    method_not_allowed: 'Bu amal bu yerda qoʻllab-quvvatlanmaydi.',
    conflict:
      'Bu yozuv shu orada oʻzgartirilgan yoki allaqachon mavjud. Sahifani yangilab, qayta urinib koʻring.',
    payload_too_large: 'Soʻrov hajmi juda katta.',
    unsupported_media_type: 'Bu turdagi maʼlumot qoʻllab-quvvatlanmaydi.',
    throttled: 'Soʻrovlar juda koʻp. Bir oz kutib, qayta urinib koʻring.',
    service_unavailable:
      'Pintell bogʻliq boʻlgan xizmat ishlamayapti. Birozdan soʻng qayta urinib koʻring.',
    internal_error: 'Serverda kutilmagan xatolik yuz berdi. Birozdan soʻng urinib koʻring.',
    organization_required: 'Davom etish uchun tashkilotni tanlang yoki yarating.',
    organization_pending:
      'Tashkilotingiz operator tasdigʻini kutmoqda. Tasdiqlangach, xabar beramiz.',
    organization_rejected:
      'Tashkilotingiz tasdiqlanmadi. Xato deb hisoblasangiz, biz bilan bogʻlaning.',
    quota_exhausted:
      'Tashkilotingizning bu oylik limiti tugadi. Limitni oshirish uchun operatorga murojaat qiling.',
    feature_disabled: 'Bu imkoniyat oʻchirilgan.',
    module_required: 'Konsoldagi rolingiz bu boʻlimni oʻz ichiga olmaydi.',
    platform_admin_required: 'Buni faqat platforma administratori bajara oladi.',
    self_access_locked: 'Bu boʻlimga oʻzingizning kirish huquqingizni olib tashlay olmaysiz.',
    self_delete: 'Oʻz hisobingizni oʻchira olmaysiz.',
    category_exists: 'Bunday nomli turkum allaqachon mavjud.',
    category_inactive: 'Bu turkum faolsizlantirilgan.',
    category_in_use:
      'Bu turkum ishlatilmoqda, uni oʻchirib boʻlmaydi. Oʻrniga uni faolsizlantiring.',
    duplicate_expert: 'Bu ekspert katalogda allaqachon bor.',
    duplicate_notice: 'Bu tender Pintellda allaqachon bor.',
    unknown_partition: 'Arxivning bunday boʻlagi mavjud emas.',
    task_dispatch_failed: 'Fon vazifasini navbatga qoʻyib boʻlmadi. Birozdan soʻng urinib koʻring.',
    document_rejected: 'Hujjat rad etildi: havolaga ruxsat yoʻq yoki u hujjatga olib bormaydi.',
    document_too_large: 'Hujjat hajmi juda katta.',
    unsupported_document:
      'Bu turdagi faylni oʻqib boʻlmaydi. PDF, DOCX, XLSX, HTML yoki oddiy matn yuklang.',
    upload_incomplete: 'Yuklash yakunlanmadi. Faylni qaytadan yuklang.',
    webhook_invalid: 'Webhook imzosi haqiqiy emas.',
  },
  field: {
    required: 'Bu maydonni toʻldirish majburiy.',
    invalid_type: 'Mos turdagi qiymat kiriting.',
    too_small: 'Qiymat juda qisqa yoki juda kichik.',
    too_big: 'Qiymat juda uzun yoki juda katta.',
    invalid_format: 'Format notoʻgʻri.',
    invalid_value: 'Ruxsat etilgan qiymatlardan birini tanlang.',
    not_multiple_of: 'Qiymat ruxsat etilgan qadamga mos emas.',
    unrecognized_keys: 'Shaklda ruxsat etilmagan maydonlar bor.',
    invalid_union: 'Qiymat qabul qilinadigan shakllarning birortasiga mos emas.',
    invalid_key: 'Bu qiymatdagi kalitlardan biri notoʻgʻri.',
    invalid_element: 'Roʻyxatdagi elementlardan biri notoʻgʻri.',
    custom: 'Qiymat notoʻgʻri.',
  },
  client: {
    network: 'Serverga ulanib boʻlmadi. Internet aloqangizni tekshirib, qayta urinib koʻring.',
    timeout: 'Server juda uzoq javob bermadi. Qayta urinib koʻring.',
    http: 'Soʻrov bajarilmadi ({status}-holat kodi).',
    unexpected: 'Nimadir notoʻgʻri ketdi.',
    requestId: 'Maʼlumotnoma raqami: {requestId}',
    retryAfter: '{seconds, plural, other {# soniyadan}} soʻng qayta urinib koʻrishingiz mumkin.',
  },
} satisfies Messages<'errors'>;
