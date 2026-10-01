import { describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamTransportError } from '../errors.js';
import type { HttpResponse } from '../http/http-types.js';
import {
  inspectExercise,
  listResponseExercises,
  responseExercises,
} from './response-inspection.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const LIST = `<table>
  <tr><td><a href="/delta/select/questionnaireResponse.html?id=47027229">BMSLP04 Programme</a></td>
      <td><a href="/delta/suppliers/select/emailBuyer.html?id=47027229">0</a></td></tr>
  <tr><td><a href="/delta/select/questionnaireResponse.html?id=47024646">Boiler houses</a></td></tr>
  <tr><td><a href="/delta/select/questionnaireResponse.html?id=47024646">Boiler houses</a></td></tr>
</table>`;
const EXERCISE = { exerciseId: '47027229', name: 'BMSLP04 Programme' };

function page(url: string, text: string): HttpResponse {
  return { url, status: 200, contentType: 'text/html', text };
}

describe('Response Manager inspection', () => {
  it('lists each accessed exercise once, by its id', async () => {
    const reader = { readPage: (url: string) => Promise.resolve(page(url, LIST)) };
    expect(responseExercises(LIST, `${ORIGIN}/delta/suppliers/select/addToList.html`)).toEqual(
      await listResponseExercises(reader, ORIGIN),
    );
    expect(await listResponseExercises(reader, ORIGIN)).toEqual([
      EXERCISE,
      { exerciseId: '47024646', name: 'Boiler houses' },
    ]);
  });

  it('reads the three steps of an exercise directly, never Access Opportunity', async () => {
    const read: string[] = [];
    const reader = {
      readPage: (url: string) => {
        read.push(new URL(url).pathname + new URL(url).search);
        return Promise.resolve(page(url, '<h1>Step</h1>'));
      },
    };
    expect((await inspectExercise(reader, ORIGIN, EXERCISE)).steps).toHaveLength(3);
    expect(read).toEqual([
      '/delta/select/questionnaireResponse.html?id=47027229',
      '/delta/suppliers/select/suppRespStatus.html?id=47027229',
      '/delta/suppliers/select/submitListResponse.html?id=47027229',
    ]);
  });

  it('records a page the portal refuses, but lets a failed connection be retried', async () => {
    const refusing = {
      readPage: (url: string) => Promise.reject(new UpstreamHttpError('ebrd', url, 500)),
    };
    const { steps } = await inspectExercise(refusing, ORIGIN, EXERCISE);
    expect(steps.map((step) => ('error' in step ? step.error : 'ok'))).toEqual([
      'HTTP 500',
      'HTTP 500',
      'HTTP 500',
    ]);
    const offline = {
      readPage: (url: string) => Promise.reject(new UpstreamTransportError('ebrd', url, 'timeout')),
    };
    await expect(inspectExercise(offline, ORIGIN, EXERCISE)).rejects.toThrow(/timeout/u);
  });
});
