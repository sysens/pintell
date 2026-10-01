import type { LocaleMessages } from '../../types.js';
import type { complianceWorkspaceEn } from './workspace.en.js';

export const complianceWorkspaceUz = {
  readFrom: {
    label: 'Manba:',
    noneHeld: 'faqat eʼlon matni',
    noTor:
      'Texnik topshiriq hali yoʻq: quyidagi talablar ularning faqat bir qismi boʻlishi mumkin.',
    open: '{name} hujjatini yangi oynada ochish',
    openFailed: 'Hujjatni ochib boʻlmadi. Birozdan soʻng qayta urinib koʻring.',
  },
  trace: {
    show: 'Hisob-kitobni koʻrsatish',
    hide: 'Hisob-kitobni yashirish',
    label: 'Xulosa qanday chiqarilgani',
  },
  footer: {
    assessedAs: '{name} sifatida baholandi',
    coverage: 'Aniq javob olingan mezonlar: {share}',
    disclaimer:
      'Bu tahlil tenderda koʻrsatilgan mezonlarni tashkilotingiz bildirgan maʼlumotlar bilan solishtiradi. Bu ariza topshirish emas va tender hujjatlarini oʻqish oʻrnini bosmaydi: kim mos kelishini xarid qiluvchi tashkilot hal qiladi.',
  },
} as const satisfies LocaleMessages<typeof complianceWorkspaceEn>;
