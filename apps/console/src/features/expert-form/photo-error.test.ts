import { ApiRequestError } from '@pintell/api-client';
import { describe, expect, it } from 'vitest';

import { photoIssueOf } from './photo-error';

const refused = (fields: { path: string; code: string }[]) =>
  new ApiRequestError({ code: 'invalid', status: 400, message: 'invalid', fields });

describe('photoIssueOf', () => {
  it('names the photo problem the API reported on photoKey', () => {
    expect(photoIssueOf(refused([{ path: 'photoKey', code: 'unsupported' }]))).toBe('unsupported');
    expect(photoIssueOf(refused([{ path: 'photoKey', code: 'in_use' }]))).toBe('in_use');
  });

  it('ignores other fields, unknown codes and errors that are not API refusals', () => {
    expect(photoIssueOf(refused([{ path: 'fullName', code: 'unsupported' }]))).toBeNull();
    expect(photoIssueOf(refused([{ path: 'photoKey', code: 'custom' }]))).toBeNull();
    expect(photoIssueOf(new Error('offline'))).toBeNull();
  });
});
