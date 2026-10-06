import type { LocaleMessages } from '../../types.js';
import type { profileEnumsEn } from './profile.en.js';
import { vocabListsUz } from './vocab-lists.uz.js';
import { vocabSectorsUz } from './vocab-sectors.uz.js';

export const profileEnumsUz = {
  profileSection: {
    legal: 'Yuridik maʼlumotlar',
    registrations: 'Bank tizimlarida roʻyxatdan oʻtish',
    financials: 'Moliyaviy maʼlumotlar',
    projects: 'Loyihalar',
    staff: 'Xodimlar',
    certificates: 'Sertifikatlar va sifat tizimi',
    integrity: 'Halollik va manfaatlar toʻqnashuvi',
    languages: 'Ishchi tillar',
    other: 'Boshqa maʼlumotlar',
  },
  profilePriority: { P1: 'Majburiy', P2: 'Tavsiya etiladi', P3: 'Keyinroq' },
  vocab: { ...vocabSectorsUz, ...vocabListsUz },
} satisfies LocaleMessages<typeof profileEnumsEn>;
