import type { Messages } from '../../canonical.js';
import { ingestionActionsUz } from './actions.uz.js';
import { ingestionOperationsUz } from './operations.uz.js';
import { ingestionRunsUz } from './runs.uz.js';

export const consoleIngestionUz = {
  ...ingestionRunsUz,
  ...ingestionActionsUz,
  ...ingestionOperationsUz,
} satisfies Messages<'consoleIngestion'>;
