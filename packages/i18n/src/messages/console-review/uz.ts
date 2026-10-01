import type { Messages } from '../../canonical.js';
import { auditUz } from './audit.uz.js';
import { categoriesUz } from './categories.uz.js';
import { keysUz } from './keys.uz.js';
import { queueUz } from './queue.uz.js';
import { summariesUz } from './summaries.uz.js';

export const consoleReviewUz = {
  meta: {
    requirements: 'Talablar auditi',
    queue: 'Tekshiruv navbati',
    keys: 'Talab kalitlari',
    categories: 'Toifalarni tekshirish',
    summaries: 'Xulosalarni tekshirish',
    summary: 'Ish hajmi xulosasi',
  },
  ...auditUz,
  ...queueUz,
  ...keysUz,
  ...categoriesUz,
  ...summariesUz,
} satisfies Messages<'consoleReview'>;
