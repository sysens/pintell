import type { Messages } from '../../canonical.js';
import { complianceCheckUz } from './check.uz.js';
import { complianceDecisionUz } from './decision.uz.js';
import { complianceJvUz } from './jv.uz.js';
import { complianceLayoutUz } from './layout.uz.js';
import { compliancePanelsUz } from './panels.uz.js';
import { complianceWorkspaceUz } from './workspace.uz.js';

export const webComplianceUz = {
  ...complianceCheckUz,
  ...complianceDecisionUz,
  ...complianceJvUz,
  ...compliancePanelsUz,
  ...complianceWorkspaceUz,
  ...complianceLayoutUz,
} as const satisfies Messages<'webCompliance'>;
