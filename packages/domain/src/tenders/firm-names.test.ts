import { describe, expect, it } from 'vitest';

import { firmCountry, firmName, firmTokens } from './firm-names.js';

describe('firmName', () => {
  it('drops one leading form and every trailing one', () => {
    expect(firmName('LLC PROMSTROY LTD')).toMatchObject({
      full: 'llc promstroy ltd',
      core: 'promstroy',
    });
    expect(firmName('Sinohydro Corporation Limited Ltd').core).toBe('sinohydro');
    expect(firmName('Limited liability company «ASIL SOHKTMON»').core).toBe('asil sohktmon');
  });

  it('keeps a name that is nothing but a form', () => {
    expect(firmName('LLC').core).toBe('llc');
  });

  it('says where the dropped forms exist', () => {
    expect(firmName('Tractebel Engineering GmbH').places).toEqual(['de', 'at', 'ch', 'li']);
    expect(firmName('ООО «Навои Мухандислик»')).toMatchObject({
      core: 'navoi muhandislik',
      places: ['cis'],
    });
    expect(firmName('Navoi Muhandislik LLC').places).toBeNull();
    // A brand that carries a foreign form says nothing: "A/S" is TechnoServ's name.
    expect(firmName('AO TECHNOSERV A/S').places).toBeNull();
  });

  it('does not strip leading forms that are names elsewhere', () => {
    expect(firmName('AB MEDICAL UAB').core).toBe('ab medical');
    expect(firmName('SA Power Networks').core).toBe('sa pover netvorks');
  });
});

describe('firmTokens', () => {
  it('folds script, accents, dotless i, apostrophes and "&"', () => {
    expect(firmTokens('ADAY GRUP İNŞAAT')).toEqual(['aday', 'group', 'insaat']);
    expect(firmTokens('DRIVERʻS VILLAGE')).toEqual(['drivers', 'village']);
    expect(firmTokens('Road & Bridge')).toEqual(['road', 'and', 'bridge']);
    expect(firmTokens('СОФТ СИСТЕМС')).toEqual(['soft', 'sistems']);
    expect(firmTokens('SНAVADООN')).toEqual(['shavadoon']);
  });
});

describe('firmCountry', () => {
  it('reads one country however it is spelled', () => {
    expect(firmCountry('Kyrgyzstan')).toBe('kyrgyz republic');
    expect(firmCountry('Turkey')).toBe(firmCountry('Türkiye'));
    expect(firmCountry('Korea (the Republic of)')).toBe(firmCountry('Korea, Republic of'));
    expect(firmCountry('Iran (Islamic Republic of)')).toBe(
      firmCountry('Iran, Islamic Republic of'),
    );
    expect(firmCountry('Netherlands (the)')).toBe('netherlands');
  });

  it('takes the country from the end of an address', () => {
    expect(firmCountry('Moscow, Russian Federation (the), 109052')).toBe('russian federation');
    expect(firmCountry('Tesanjska 24A, Sarajevo, 71000, Bosnia And Herzegovina')).toBe(
      'bosnia and herzegovina',
    );
  });

  it('reads no country from another field or a placeholder', () => {
    expect(firmCountry('Reason For Rejection: Not the lowest evaluated')).toBeNull();
    expect(firmCountry('JVCA? No')).toBeNull();
    expect(firmCountry('World')).toBeNull();
    expect(firmCountry(null)).toBeNull();
    expect(firmCountry('  ')).toBeNull();
  });
});
