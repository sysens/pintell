import { describe, expect, it } from 'vitest';

import {
  isResponseManager,
  isSignedInExercisePage,
  parseAccessedExercises,
  parseSectionFiles,
  parseSectionMenu,
  sectionListId,
} from './exercise-pages.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const PAGE = `${ORIGIN}/delta/select/questionnaireResponse.html?id=47027229`;

/** A Response Manager row as ECEPP prints it: sort key, country, ECEPP ID, the tender link. */
const RESPONSES = `<table><tr>
  <td>202611051000</td><td>Moldova</td><td>36306119</td>
  <td>Project: Balti Mobility<br/>Tender:
    <a href="/delta/select/questionnaireResponse.html?id=47027229&guidance=true">
      BMSLP04 Corporate Development Programme</a></td>
  <td>ITT</td><td>Not Submitted</td>
</tr></table>`;

const MENU = `<ul>
  <li><a href="javascript:document.getElementById('validate').value='false';javascript:submitForm(0, false, false, 'Edit');">1. Instructions to Participants</a></li>
  <li><a href="javascript:submitForm(1, false, false, 'Edit');">2. Data Sheet</a></li>
  <li class="sections-active"><span>4. Eligibility and Qualification Criteria</span></li>
  <li><a href="javascript:submitForm(6, false, false, 'Edit');">7. Requirements</a></li>
</ul>
<a id="continue" class="btn" onClick="javascript:submitForm(4, false, null, 'Edit');">Next Section</a>`;

const FILES = `<fieldset><legend>4.1.1 Eligibility and Qualification Requirements</legend>
  <a class="icons docx"
     href="downloadDocument.html?questionId=36306176&supplierListId=36306257&pqqId=36306164&docIndex=0">
    IV - Eligibility and Qualification Criteria.docx</a>
</fieldset>
<fieldset><legend>1.1.1 Instructions to Participants</legend>
  <a class="icons pdf" href="downloadDocument.html?questionId=36306162&supplierListId=36306257&pqqId=36306164&docIndex=0">
    <span class="no-cluetip" title="I - Instructions to Participants - Single Stage 2 Envelopes.pdf">I - Instructions ...pdf</span></a>
</fieldset>
<a href="downloadDocument.html?supplierListId=36306257&pqqId=36306164&pageId=0&zipAllFiles=true">Download All Documents</a>`;

describe('ECEPP exercise pages', () => {
  it('ties each accessed exercise to the ECEPP ID its notice prints', () => {
    expect(
      parseAccessedExercises(RESPONSES, `${ORIGIN}/delta/suppliers/select/addToList.html`),
    ).toEqual([
      {
        eceppId: '36306119',
        exerciseId: '47027229',
        name: 'BMSLP04 Corporate Development Programme',
      },
    ]);
  });

  it('reads the section menu with the page each entry opens, the active one included', () => {
    expect(parseSectionMenu(MENU, 3)).toEqual([
      { pageId: 0, label: '1. Instructions to Participants' },
      { pageId: 1, label: '2. Data Sheet' },
      { pageId: 3, label: '4. Eligibility and Qualification Criteria' },
      { pageId: 6, label: '7. Requirements' },
    ]);
  });

  it('names each file in full with its question and signed-in link, skipping Download All', () => {
    const files = parseSectionFiles(FILES, PAGE);
    expect(files).toHaveLength(2);
    expect(files[0]).toEqual({
      fileName: 'IV - Eligibility and Qualification Criteria.docx',
      url: `${ORIGIN}/delta/select/downloadDocument.html?questionId=36306176&supplierListId=36306257&pqqId=36306164&docIndex=0`,
      question: '4.1.1 Eligibility and Qualification Requirements',
      fileId: '36306176:0',
    });
    expect(files[1]?.fileName).toBe(
      'I - Instructions to Participants - Single Stage 2 Envelopes.pdf',
    );
    expect(files[1]?.fileId).toBe('36306162:0');
    expect(sectionListId(FILES)).toBe('36306257');
  });

  it('tells the signed-in Response Manager and exercise pages from what a dropped session is served', () => {
    const manager = `${ORIGIN}/delta/suppliers/select/addToList.html`;
    const responses = `<title>Response Manager | ECEPP</title><table id="responses">${RESPONSES}</table>`;
    const signedOut =
      '<title>Search Opportunities | ECEPP</title><a href="/delta/mainMenu.html">Login / Register</a>';
    const at = (url: string, text: string) => ({
      url,
      text,
      status: 200,
      contentType: 'text/html',
    });
    expect(isResponseManager(at(manager, responses))).toBe(true);
    expect(isResponseManager(at(manager, '<table id="responses"></table>'))).toBe(true);
    expect(isResponseManager(at(manager, signedOut))).toBe(false);
    expect(isSignedInExercisePage(at(PAGE, MENU))).toBe(true);
    expect(isSignedInExercisePage(at(PAGE, signedOut))).toBe(false);
    expect(isSignedInExercisePage(at(manager, MENU))).toBe(false);
  });
});
