import { describe, expect, it } from 'vitest';

import { outlineEceppPage } from './opportunity-outline.js';

const PAGE = `<title>Respond to Opportunity | ECEPP</title>
<ul class="nav-tabs"><li><a href="/delta/q.html?id=7&step=1&token=secret">Instructions</a></li>
<li><a href="/delta/q.html?id=7&step=2">Documents</a></li></ul>
<h1>Tender #1 - Supply of boiler houses</h1>
<fieldset><legend>Qualification Questions</legend></fieldset>
<table><caption>Buyer Attachments</caption><tr><th>File Name</th><th>Size</th></tr></table>
<p>Contact buyer@example.com</p>
<button>Express Interest</button><input type="submit" value="Save Draft">
<a href="https://elsewhere.test/page">Other site</a>`;

describe('outlineEceppPage', () => {
  it('names the steps, sections and controls of a portal page', () => {
    const outline = outlineEceppPage(PAGE, 'https://ecepp.ebrd.com/delta/q.html?id=7');
    expect(outline).toMatchObject({
      url: 'https://ecepp.ebrd.com/delta/q.html?id=7',
      title: 'Respond to Opportunity | ECEPP',
      headings: ['Tender #1 - Supply of boiler houses'],
      steps: ['Instructions', 'Documents'],
      sections: ['Qualification Questions', 'Buyer Attachments', 'File Name', 'Size'],
      actions: ['Express Interest', 'Save Draft'],
    });
  });

  it('keeps only same-origin links, without session tokens', () => {
    const { links } = outlineEceppPage(PAGE, 'https://ecepp.ebrd.com/delta/q.html?id=7');
    expect(links.map((link) => link.text)).toEqual(['Instructions', 'Documents']);
    expect(links[0]?.path).toBe('https://ecepp.ebrd.com/delta/q.html?id=7');
    expect(JSON.stringify(links)).not.toContain('secret');
  });
});
