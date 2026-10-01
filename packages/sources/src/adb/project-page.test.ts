import { describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { PROJECT_PAGE } from './__fixtures__/project-page.js';
import { projectFromPage } from './project-page.js';

describe('projectFromPage', () => {
  it('reads the public PDS and its project document links', () => {
    const project = projectFromPage('52317-001', 'Uzbekistan', PROJECT_PAGE);
    expect(project).toMatchObject({
      id: '52317-001',
      name: 'Preparing Urban Development and Improvement Projects',
      description: 'Urban projects for ADB financing.',
      status: 'Active',
      officerName: 'Massimo Petrone',
      implementingAgency: 'Ministry of Ecology',
      approvalDate: '2019-01-28',
      documents: [
        {
          title: 'Technical Assistance Report',
          url: 'https://www.adb.org/projects/documents/uzb-52317-001-tar',
          isFile: false,
        },
      ],
    });
  });

  it('rejects a challenge or a page for a different project', () => {
    expect(() =>
      projectFromPage('52317-001', '', '<title>Just a moment... | Cloudflare</title>'),
    ).toThrow(UpstreamParseError);
    expect(() => projectFromPage('59425-001', '', PROJECT_PAGE)).toThrow(UpstreamParseError);
  });
});
