import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { HttpResponse } from '../http/http-types.js';
import { ebrdMfaForm, hasLoginForm, hasMfaForm } from './http-login.js';
import { diagnosePage } from './page-diagnosis.js';

const fixture = (name: string) =>
  readFileSync(resolve(import.meta.dirname, '__fixtures__', name), 'utf-8');

function page(text: string, url = 'https://ecepp.ebrd.com/cas/login'): HttpResponse {
  return { url, status: 200, contentType: 'text/html', text };
}

describe('MFA page detection', () => {
  const mfaHtml = fixture('mfa.html');
  const rejectedHtml = fixture('mfa-rejected.html');

  it('hasMfaForm recognizes the MFA token page', () => {
    expect(hasMfaForm(mfaHtml)).toBe(true);
  });

  it('hasMfaForm recognizes the rejected-token page', () => {
    expect(hasMfaForm(rejectedHtml)).toBe(true);
  });

  it('hasLoginForm is false for MFA pages (no password field)', () => {
    expect(hasLoginForm(mfaHtml)).toBe(false);
    expect(hasLoginForm(rejectedHtml)).toBe(false);
  });

  it('hasMfaForm is false for a regular login page', () => {
    const loginHtml = `<form method="post"><input name="username"/><input name="password" type="password"/></form>`;
    expect(hasMfaForm(loginHtml)).toBe(false);
    expect(hasLoginForm(loginHtml)).toBe(true);
  });

  it('diagnosePage classifies MFA page as kind "mfa"', () => {
    expect(diagnosePage(page(mfaHtml)).kind).toBe('mfa');
  });

  it('diagnosePage classifies rejected MFA page as kind "mfa"', () => {
    expect(diagnosePage(page(rejectedHtml)).kind).toBe('mfa');
  });

  it('diagnosis title captures the CAS MFA heading', () => {
    const diagnosis = diagnosePage(page(mfaHtml));
    expect(diagnosis.title).toContain('Multifactor Authentication');
  });
});

describe('MFA form parsing', () => {
  const mfaHtml = fixture('mfa.html');
  const rejectedHtml = fixture('mfa-rejected.html');
  const url = 'https://ecepp.ebrd.com/cas/login';

  it('builds the token submission with the current execution state', () => {
    const form = ebrdMfaForm(mfaHtml, url, '144179');
    const fields = new Map(form.fields);
    expect(form.action).toBe(url);
    expect(fields.get('token')).toBe('144179');
    expect(fields.get('_eventId')).toBe('submit');
    expect(fields.get('submit')).toBe('Submit Token');
    expect(fields.get('execution')).toMatch(/^d80ba95c/u);
    expect(fields.has('resend')).toBe(false);
  });

  it('builds the resend request without a token', () => {
    const form = ebrdMfaForm(rejectedHtml, url, null);
    const fields = new Map(form.fields);
    expect(fields.get('token')).toBe('');
    expect(fields.get('_eventId')).toBe('resend');
    expect(fields.get('resend')).toBe('Resend');
    expect(fields.get('execution')).not.toBe('');
    expect(fields.has('submit')).toBe(false);
  });

  it('replays the rejected page execution, not the original one', () => {
    const original = new Map(ebrdMfaForm(mfaHtml, url, null).fields).get('execution');
    const rejected = new Map(ebrdMfaForm(rejectedHtml, url, null).fields).get('execution');
    expect(rejected).not.toBe(original);
  });

  it('rejects a page without an MFA form', () => {
    expect(() => ebrdMfaForm('<form method="post"></form>', url, '123456')).toThrow(
      'ambiguous MFA form',
    );
  });
});
