import type { Messages } from '../../canonical.js';
import { complianceCheckRu } from './check.ru.js';
import { complianceDecisionRu } from './decision.ru.js';
import { complianceLayoutRu } from './layout.ru.js';
import { compliancePanelsRu } from './panels.ru.js';
import { complianceWorkspaceRu } from './workspace.ru.js';

export const webComplianceRu = {
  ...complianceCheckRu,
  ...complianceDecisionRu,
  ...compliancePanelsRu,
  ...complianceWorkspaceRu,
  ...complianceLayoutRu,
} as const satisfies Messages<'webCompliance'>;
