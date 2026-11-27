import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { type ContactRequestBody, contactRequestBodySchema } from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/auth/auth.decorators.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { ContactService } from './contact.service.js';

/**
 * `POST /v1/contact-requests` — the contact form of the closed site's welcome
 * page. Anyone may post, so it has its own tight per-address budget (`contact`)
 * and answers 204 whatever became of the message: a bot that filled the hidden
 * field learns nothing from the reply.
 */
@Controller('contact-requests')
@Public()
@RateLimit('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post()
  @HttpCode(204)
  async create(
    @Body({ schema: contactRequestBodySchema }) body: ContactRequestBody,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.contact.receive(body, request.id);
  }
}
