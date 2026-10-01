import type { Readable } from 'node:stream';

import { Inject, Injectable } from '@nestjs/common';
import type { SyncedSource } from '@pintell/contracts';
import type { ObjectStore } from '@pintell/documents/storage';

import { notFound } from '../../common/errors/app-error.js';
import { InjectObjectStore } from '../../infrastructure/storage/storage.module.js';
import { SourceLogosRepository, type StoredLogoRecord } from './source-logos.repository.js';

/** A bank's logo, ready to stream. */
export interface LogoFile {
  readonly contentType: string;
  readonly size: number | null;
  readonly body: Readable;
}

export type LogoLookup = Pick<SourceLogosRepository, 'find'>;

@Injectable()
export class SourceLogosService {
  constructor(
    @Inject(SourceLogosRepository) private readonly logos: LogoLookup,
    @InjectObjectStore() private readonly objects: Pick<ObjectStore, 'getObjectStream'>,
  ) {}

  /** The stored logo, typed as it was checked when stored; 404 before the first refresh stored one. */
  async logo(source: SyncedSource): Promise<LogoFile> {
    const record: StoredLogoRecord | null = await this.logos.find(source);
    const object = record === null ? null : await this.objects.getObjectStream(record.storageKey);
    if (record === null || object === null) {
      throw notFound(`No logo is stored for ${source} yet.`);
    }
    return { contentType: record.contentType, size: object.size, body: object.body };
  }
}
