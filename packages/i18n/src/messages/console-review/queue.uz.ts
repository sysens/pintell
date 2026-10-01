import type { LocaleMessages } from '../../types.js';
import type { queueEn } from './queue.en.js';

export const queueUz = {
  queue: {
    title: 'Tekshiruv navbati',
    description:
      '70% dan past ishonch bilan ajratib olingan talablar shu yerda kutadi. Siz qaror qilmaguningizcha yetkazib beruvchilar ularni “tekshiruvni kutmoqda” belgisi bilan koʻradi; rad etilgan talab yetkazib beruvchiga hech qachon koʻrsatilmaydi.',
    remaining: '{count, plural, other {# ta talab tekshiruvni kutmoqda}}',
    listTitle: 'Tekshiruvni kutayotganlar',
    sortNote: 'Shu sahifada eng past ishonchlilari birinchi.',
    caption: 'Tekshiruvni kutayotgan talablar, eng past ishonchlisi birinchi',
    column: {
      confidence: 'Ishonch',
      requirement: 'Talab',
      quote: 'Dalil iqtibosi',
      notice: 'Eʼlon',
      actions: 'Qaror',
    },
    approve: 'Tasdiqlash',
    reject: 'Rad etish',
    approveRow: '“{key}” talabini tasdiqlash',
    rejectRow: '“{key}” talabini rad etish',
    approved: 'Tasdiqlandi: {key}.',
    rejected: 'Rad etildi: {key}.',
    openSource: 'Manbani ochish',
    note: 'Qaror uchun izoh (ixtiyoriy)',
    noteHint: 'Qaror bilan birga saqlanadi. Roʻyxatga qaytish uchun Esc tugmasini bosing.',
    noteTooLong: 'Izoh 1000 belgidan oshmasin.',
    announce: '{count} tadan {position}-qator: {key}, {notice} eʼloni, ishonch {confidence}.',
    empty: 'Tekshiruv navbati boʻsh.',
    emptyBody:
      'Past ishonch bilan ajratib olingan yangi talablar oʻqilishi bilan shu yerda paydo boʻladi.',
    openAudit: 'Talablar auditini ochish',
    detail: {
      title: 'Tanlangan talab',
      requirement: 'Talab',
      quote: 'Dalil iqtibosi',
      notice: 'Eʼlon',
      grounding: 'Iqtibos tekshiruvi',
      layer: 'Qatlam',
      importance: 'Muhimlik',
      confidence: 'Ishonch',
      source: 'Manba',
    },
    summaries: 'Xulosalarni tekshirish',
    shortcuts: {
      toggle: 'Klaviatura tugmalari',
      title: 'Klaviatura tugmalari',
      next: 'Keyingi qatorni tanlash',
      previous: 'Oldingi qatorni tanlash',
      approve: 'Tanlangan talabni tasdiqlash',
      reject: 'Tanlangan talabni rad etish',
      open: 'Manbani yangi varaqda ochish',
      help: 'Shu roʻyxatni koʻrsatish yoki yashirish',
      paused: 'Izoh yozayotganingizda yoki dialog oynasi ochiq turganda tugmalar ishlamaydi.',
    },
  },
} satisfies LocaleMessages<typeof queueEn>;
