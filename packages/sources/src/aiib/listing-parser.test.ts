import { describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { parseAiibListing } from './listing-parser.js';

const URL = 'https://www.aiib.org/ppo-data-all.js';
const ROW =
  '{id:"Sep 25, 2026",cd:"Oct 5, 2026",mb:"Uzbekistan",pj:"Water Project",ds:"Network works",cr:"",sd:"",pc:"",st:"Water",ct:"Notices",tp:"Request for Bids",dc:"/en/file.pdf"}';

describe('parseAiibListing', () => {
  it('reads the complete static-register grammar without executing it', () => {
    const rows = parseAiibListing(`var ppoData = [${ROW}];`, URL);
    expect(rows).toEqual([
      expect.objectContaining({ mb: 'Uzbekistan', tp: 'Request for Bids', dc: '/en/file.pdf' }),
    ]);
  });

  it('reads past a field AIIB adds later, but not a field it repeats', () => {
    const extra = ROW.replace('{id:', '{newField2:"x",id:');
    expect(parseAiibListing(`var ppoData = [${extra}];`, URL)[0]).not.toHaveProperty('newField2');
    const repeated = ROW.replace('{id:"Sep 25, 2026",', '{id:"Sep 25, 2026",id:"x",');
    expect(() => parseAiibListing(`var ppoData = [${repeated}];`, URL)).toThrow(/repeated field/u);
  });

  it('rejects executable content and incomplete rows', () => {
    expect(() => parseAiibListing('var ppoData = [alert(1)];', URL)).toThrow(UpstreamParseError);
    expect(() => parseAiibListing('var ppoData = [{id:"x"}];', URL)).toThrow(/missing field/u);
  });
});
