import { describe, expect, it } from 'vitest';

import type { CsrnRow } from './listing-parser.js';
import { portalChannel } from './portal-link.js';

const PORTAL = 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';
const TENDERS = 'https://www.adb.org/projects/tenders';
const LINKS = { portalUrl: PORTAL, tendersUrl: TENDERS };
const TITLE =
  'TA E-060044-001 UZB: Supporting Sustainable Integrated and Resilient Urban Development - [Development of Economic Corridor Nodes Program] Industrial Development Expert';

function row(changes: Partial<CsrnRow>): CsrnRow {
  return {
    csrnId: '126052',
    title: TITLE,
    projectUrl: 'https://www.adb.org/projects/60044-001/main',
    projectId: '60044-001',
    expertise: 'economics, industrial development, planning',
    consultantType: 'Individual',
    engagementMonths: '6.6',
    published: '08-Oct-2026',
    deadline: '14-Oct-2026 11:59 PM',
    tokens: { csrnId: '126052', rowIndex: '', rowId: '' },
    ...changes,
  };
}

describe('the link a vendor opens to reach a CSRN', () => {
  it("is ADB's tender search narrowed to the project, naming the notice as that list does", () => {
    expect(portalChannel(row({}), LINKS)).toEqual({
      kind: 'portal',
      url: `${TENDERS}?searchstax%5Bquery%5D=60044-001&searchstax%5Bpage%5D=1`,
      deepLink: false,
      reference: '[Development of Economic Corridor Nodes Program] Industrial Development Expert',
    });
  });

  it('names a title with no separator whole', () => {
    expect(portalChannel(row({ title: 'Rural  Roads Expert' }), LINKS)).toMatchObject({
      reference: 'Rural Roads Expert',
    });
  });

  it('sends a notice with no project to the CMS listing, to be found by its Expertise text', () => {
    const noProject = row({
      projectId: '',
      expertise: 'economics,  industrial development,   planning',
    });
    expect(portalChannel(noProject, LINKS)).toEqual({
      kind: 'portal',
      url: PORTAL,
      deepLink: false,
      reference: 'economics, industrial development, planning',
    });
  });

  it('has nothing to type for such a row without expertise, so it is found by title', () => {
    expect(portalChannel(row({ projectId: '', expertise: '  ' }), LINKS)).toMatchObject({
      url: PORTAL,
      reference: null,
    });
  });
});
