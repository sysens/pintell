import { expertsAdminEn } from './admin.en.js';
import { expertsDirectoryEn } from './directory.en.js';
import { expertsProfileEn } from './profile.en.js';

/** Operator console: expert directory, profiles, categories and vocabularies (module `experts`). */
export const consoleExpertsEn = {
  meta: {
    directory: 'Expert directory',
    categories: 'Expert categories',
    terms: 'Vocabularies',
    profile: 'Expert profile',
  },
  ...expertsDirectoryEn,
  ...expertsProfileEn,
  ...expertsAdminEn,
} as const;
