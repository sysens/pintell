import { describe, expect, it } from 'vitest';

import { readStorageConfig } from './storage-env.js';

const LOCAL = {
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'auto',
  S3_BUCKET: 'pintell-documents',
  S3_ACCESS_KEY_ID: 'pintell',
  S3_SECRET_ACCESS_KEY: 'pintell-dev-secret',
  S3_FORCE_PATH_STYLE: 'true',
};

describe('readStorageConfig', () => {
  it('reads the variables the apps use', () => {
    expect(readStorageConfig(LOCAL)).toEqual({
      endpoint: 'http://localhost:9000',
      region: 'auto',
      bucket: 'pintell-documents',
      accessKeyId: 'pintell',
      secretAccessKey: 'pintell-dev-secret',
      forcePathStyle: true,
    });
  });

  it('defaults like the apps: AWS in S3_REGION, virtual-hosted addressing', () => {
    const aws = {
      ...LOCAL,
      S3_ENDPOINT: undefined,
      S3_FORCE_PATH_STYLE: '',
      S3_REGION: 'eu-central-1',
    };
    expect(readStorageConfig(aws)).toMatchObject({
      endpoint: 'https://s3.eu-central-1.amazonaws.com',
      forcePathStyle: false,
    });
  });

  it('names a missing or malformed variable without echoing any value', () => {
    expect(() => readStorageConfig({ ...LOCAL, S3_SECRET_ACCESS_KEY: ' ' })).toThrow(
      'S3_SECRET_ACCESS_KEY is not set',
    );
    expect(() => readStorageConfig({ ...LOCAL, S3_FORCE_PATH_STYLE: 'maybe' })).toThrow(
      'S3_FORCE_PATH_STYLE must be a boolean',
    );
    expect(() => readStorageConfig({ ...LOCAL, S3_BUCKET: 'Bad_Bucket' })).toThrow(RangeError);
  });
});
