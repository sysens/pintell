import type { Messages } from '../../canonical.js';
import { expertsAdminUz } from './admin.uz.js';
import { expertsDirectoryUz } from './directory.uz.js';
import { expertsProfileUz } from './profile.uz.js';

export const consoleExpertsUz = {
  meta: {
    directory: 'Ekspertlar katalogi',
    categories: 'Ekspert toifalari',
    terms: 'Lugʻatlar',
    profile: 'Ekspert profili',
  },
  ...expertsDirectoryUz,
  ...expertsProfileUz,
  ...expertsAdminUz,
} satisfies Messages<'consoleExperts'>;
