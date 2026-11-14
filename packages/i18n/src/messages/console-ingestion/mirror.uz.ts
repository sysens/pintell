import type { LocaleMessages } from '../../types.js';
import type { ingestionMirrorEn } from './mirror.en.js';

export const ingestionMirrorUz = {
  mirror: {
    title: 'IFI Aggregator koʻzgusi',
    description:
      'Bank sinxronlashlari oʻrnini egallaydigan oʻzgarishlar oqimi: Pintell undagi oʻrni va soya rejimida oqim bilan saqlangan yozuvlar qayerda farq qilishi.',
    mode: {
      label: 'Rejim',
      off: 'Oʻchirilgan',
      shadow: 'Soya: solishtiriladi, yozilmaydi',
      write: 'Yozish: jadvallarga qoʻllanadi',
    },
    seq: {
      label: 'Qoʻllangan tartib raqami',
      none: 'Hali yoʻq',
      announced: 'Oxirgi eʼlon: {seq}',
    },
    lag: {
      label: 'Kechikish, koʻpi bilan',
      none: 'Hali yetib olinmagan',
      hint: 'Bundan eskisi hammasi qoʻllangan',
    },
    lastRun: {
      label: 'Oxirgi oʻqish',
      none: 'Hali oʻqilmagan',
      caught_up: 'Yetib olindi',
      partial: 'Vaqt chegarasida toʻxtadi',
      failed: 'Muvaffaqiyatsiz',
      detail: '{events} hodisa, {applied} qoʻllandi, {compared} solishtirildi',
      error: 'Sababi: {error}',
    },
    seeding:
      'Roʻyxatlardan qayta toʻldirilmoqda ({phase}), {since} dan beri, {started} da boshlangan.',
    seedingAll: 'Barcha roʻyxatlar qayta toʻldirilmoqda ({phase}), {started} da boshlangan.',
    discrepancies: {
      title: 'Ochiq farqlar',
      none: 'Solishtirilgan hamma narsada oqim va saqlangan yozuvlar mos.',
      total: '{count} ta ochiq',
      field: '{entity} · {field}',
      sample: '{entity} {id} · {field}: {local} → {feed}',
      empty: '(yoʻq)',
    },
  },
} satisfies LocaleMessages<typeof ingestionMirrorEn>;
