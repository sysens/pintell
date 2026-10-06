import { complianceCheckEn } from './check.en.js';
import { complianceDecisionEn } from './decision.en.js';
import { complianceLayoutEn } from './layout.en.js';
import { compliancePanelsEn } from './panels.en.js';
import { complianceWorkspaceEn } from './workspace.en.js';

/** The compliance check and the other member pages of one tender (apps/web), split into parts. */
export const webComplianceEn = {
  ...complianceCheckEn,
  ...complianceDecisionEn,
  ...compliancePanelsEn,
  ...complianceWorkspaceEn,
  ...complianceLayoutEn,
} as const;
