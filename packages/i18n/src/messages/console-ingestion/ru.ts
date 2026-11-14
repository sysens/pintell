import type { Messages } from '../../canonical.js';
import { ingestionActionsRu } from './actions.ru.js';
import { ingestionMirrorRu } from './mirror.ru.js';
import { ingestionOperationsRu } from './operations.ru.js';
import { ingestionRunsRu } from './runs.ru.js';

export const consoleIngestionRu = {
  ...ingestionRunsRu,
  ...ingestionActionsRu,
  ...ingestionOperationsRu,
  ...ingestionMirrorRu,
} satisfies Messages<'consoleIngestion'>;
