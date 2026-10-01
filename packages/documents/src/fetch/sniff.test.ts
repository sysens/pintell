import { describe, expect, it } from 'vitest';

import { buildDocx, buildXlsx, buildZip, wordParagraph } from '../__fixtures__/office.js';
import {
  charsetOf,
  isAccessWall,
  mediaType,
  sniffFormat,
  suffixForFormat,
  zipDocumentFormat,
} from './sniff.js';

const ascii = (text: string): Buffer => Buffer.from(text, 'utf8');

describe('sniffFormat', () => {
  it('decides by magic bytes, not by the header', () => {
    // Borrowers mislabel content types constantly; the bytes do not lie.
    expect(sniffFormat(ascii('%PDF-1.7\n...'), 'application/octet-stream')).toBe('pdf');
    expect(sniffFormat(ascii('%PDF-1.4'), 'text/html')).toBe('pdf');
  });

  it('tells a DOCX from an XLSX by the zip directory', () => {
    expect(sniffFormat(buildDocx(wordParagraph('Terms of Reference')), 'application/zip')).toBe(
      'docx',
    );
    expect(
      sniffFormat(buildXlsx([{ name: 'Sheet1', rows: [['a']] }]), 'application/octet-stream'),
    ).toBe('xlsx');
  });

  it('reports a zip that is neither as unreadable', () => {
    const archive = buildZip([{ name: 'ppt/presentation.xml', data: '<p/>' }]);
    expect(sniffFormat(archive, 'application/zip')).toBeNull();
    expect(sniffFormat(ascii('PK\u0003\u0004 truncated'), null)).toBeNull();
  });

  it('recognises HTML by its markup or by its declared type', () => {
    expect(sniffFormat(ascii('<!DOCTYPE html><html><body>ToR</body></html>'), null)).toBe('html');
    expect(sniffFormat(ascii('  <HTML><body>x</body></HTML>'), 'application/octet-stream')).toBe(
      'html',
    );
    expect(sniffFormat(ascii('<p>Terms of Reference</p>'), 'text/html; charset=utf-8')).toBe(
      'html',
    );
  });

  it('reads plain text only when the type says text/*', () => {
    expect(sniffFormat(ascii('Terms of Reference'), 'text/plain')).toBe('text');
    expect(sniffFormat(ascii('Terms of Reference'), 'application/octet-stream')).toBeNull();
    expect(sniffFormat(ascii('Terms of Reference'), null)).toBeNull();
  });

  it('refuses binary that claims to be text', () => {
    expect(sniffFormat(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x01]), 'text/plain')).toBeNull();
    expect(sniffFormat(Buffer.from([0x00, 0x01, 0x02, 0x62]), 'application/x-thing')).toBeNull();
  });

  it('accepts UTF-16 text, whose NUL bytes are not a sign of binary', () => {
    expect(sniffFormat(Buffer.from('\ufeffToR', 'utf16le'), 'text/plain')).toBe('text');
  });
});

describe('zipDocumentFormat', () => {
  it('matches part names case-insensitively, as OPC requires', () => {
    expect(zipDocumentFormat(buildZip([{ name: 'XL/Workbook.xml', data: '<w/>' }]))).toBe('xlsx');
  });
});

describe('content-type helpers', () => {
  it('extracts the media type and charset', () => {
    expect(mediaType('Text/HTML; charset=UTF-8')).toBe('text/html');
    expect(mediaType(null)).toBe('');
    expect(charsetOf('text/html; charset="windows-1251"')).toBe('windows-1251');
    expect(charsetOf('text/html')).toBeNull();
  });

  it('names content-addressed files by format', () => {
    expect(suffixForFormat('pdf')).toBe('.pdf');
    expect(suffixForFormat('text')).toBe('.txt');
    expect(suffixForFormat(null)).toBe('.bin');
  });
});

describe('isAccessWall', () => {
  it.each([
    ['<html><body>You need permission to access this document</body></html>'],
    ['<html><body><a>Request access</a></body></html>'],
    ['<html><body>Sign in to continue to Google Drive</body></html>'],
    ['<html><title>403 Forbidden</title></html>'],
    ['<html><body>Accès refusé</body></html>'],
    ['<html><body>ACCESO DENEGADO</body></html>'],
  ])('recognises %s', (html) => {
    expect(isAccessWall(ascii(html))).toBe(true);
  });

  it('passes a real document page', () => {
    expect(
      isAccessWall(
        ascii('<html><body><h1>Terms of Reference</h1><p>Scope of services.</p></body></html>'),
      ),
    ).toBe(false);
  });

  it('reads only the first 20 KB', () => {
    const late = `<html><body>${'x'.repeat(21_000)} sign in</body></html>`;
    expect(isAccessWall(ascii(late))).toBe(false);
  });
});
