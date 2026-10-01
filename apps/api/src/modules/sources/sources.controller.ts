import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { type SyncedSource, syncedSourceSchema } from '@pintell/contracts';
import type { FastifyReply } from 'fastify';

import { Public } from '../../common/auth/auth.decorators.js';
import { SourceLogosService } from './source-logos.service.js';

/** A day in any cache, a week more while revalidating: the logos are refreshed weekly. */
const LOGO_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';
/**
 * Opened on its own, an SVG is a document: nothing in it may run, load or
 * navigate. Only its inline styles apply (the refresh already removed the rest).
 */
const LOGO_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

/** The banks as the site shows them. */
@Controller('sources')
@Public()
export class SourcesController {
  constructor(private readonly logos: SourceLogosService) {}

  /** `GET /v1/sources/:source/logo` — the bank's logo from our storage, never hotlinked. */
  @Get(':source/logo')
  async logo(
    @Param('source', { schema: syncedSourceSchema }) source: SyncedSource,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StreamableFile> {
    const file = await this.logos.logo(source);
    void reply.header('cache-control', LOGO_CACHE_CONTROL);
    void reply.header('content-security-policy', LOGO_CSP);
    return new StreamableFile(file.body, {
      type: file.contentType,
      ...(file.size === null ? {} : { length: file.size }),
    });
  }
}
