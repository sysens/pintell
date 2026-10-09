import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  SerializeOptions,
} from '@nestjs/common';
import {
  type ChatAnswer,
  chatAnswerSchema,
  type ChatStreamBody,
  chatStreamBodySchema,
  type ChatStreamEvent,
  chatStreamEventSchema,
  type Conversation,
  type ConversationListQuery,
  conversationListQuerySchema,
  type ConversationListResponse,
  conversationListResponseSchema,
  type ConversationMessagesQuery,
  conversationMessagesQuerySchema,
  type ConversationMessagesResponse,
  conversationMessagesResponseSchema,
  conversationSchema,
  idSchema,
  type RenameConversationBody,
  renameConversationBodySchema,
} from '@pintell/contracts';
import { RouteConfig } from '@nestjs/platform-fastify';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { InjectPinoLogger } from 'nestjs-pino';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { watchResponse } from '../../common/http/response-watch.js';
import { streamErrorData, streamSse } from '../../common/http/sse.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { LifecycleService } from '../../infrastructure/lifecycle/lifecycle.module.js';
import { organizationOf } from '../member/active-organization.js';
import { ChatService } from './chat.service.js';
import { ChatOrchestrator } from './chat-orchestrator.js';

@Controller('chat')
@RequireOrganization()
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly orchestrator: ChatOrchestrator,
    private readonly lifecycle: LifecycleService,
    @InjectPinoLogger(ChatController.name) private readonly logger: LogSink,
  ) {}

  /**
   * One question, answered as a server-sent event stream. An unknown
   * conversation or notice is an ordinary JSON error, decided before the
   * stream opens. The allowance is checked only when a model call is needed,
   * so `quota_exhausted` arrives in-band; the reservation is closed by the
   * stream itself on every exit.
   */
  @Post('stream')
  @RateLimit('chat')
  async stream(
    @Body({ schema: chatStreamBodySchema }) body: ChatStreamBody,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const turn = await this.chat.prepare(principal, organizationOf(principal), body);
    await streamSse(
      request,
      reply,
      {
        schema: chatStreamEventSchema,
        shutdownSignal: this.lifecycle.shutdownSignal,
        logger: this.logger,
        onError: (error): ChatStreamEvent => ({ event: 'error', data: streamErrorData(error) }),
      },
      (signal) => this.orchestrator.run(turn, signal),
    );
  }

  /**
   * The same turn answered in one response once it is stored (legacy
   * `POST /api/v1/chat/`): same checks, rate limit, quota and conversation.
   * It waits for the whole answer, so its handler timeout is the model's plus a
   * margin (`waitsForModel`), and a response that is over before the answer — the
   * client went away, or a timeout answered first — stops the model call, so
   * nothing is stored or charged beyond what the provider bills for the
   * cancelled call, as on the stream.
   */
  @Post()
  @HttpCode(200)
  @RateLimit('chat')
  @RouteConfig({ waitsForModel: true })
  @SerializeOptions({ schema: chatAnswerSchema })
  async ask(
    @Body({ schema: chatStreamBodySchema }) body: ChatStreamBody,
    @CurrentPrincipal() principal: Principal,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ChatAnswer> {
    const turn = await this.chat.prepare(principal, organizationOf(principal), body);
    const response = watchResponse(reply.raw);
    try {
      return await this.orchestrator.complete(
        turn,
        AbortSignal.any([response.signal, this.lifecycle.shutdownSignal]),
      );
    } finally {
      response.release();
    }
  }

  @Get('conversations')
  @SerializeOptions({ schema: conversationListResponseSchema })
  conversations(
    @Query({ schema: conversationListQuerySchema }) query: ConversationListQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ConversationListResponse> {
    return this.chat.list(principal, organizationOf(principal), query);
  }

  @Get('conversations/:id')
  @SerializeOptions({ schema: conversationSchema })
  conversation(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<Conversation> {
    return this.chat.get(principal, organizationOf(principal), id);
  }

  @Patch('conversations/:id')
  @SerializeOptions({ schema: conversationSchema })
  rename(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: renameConversationBodySchema }) body: RenameConversationBody,
    @CurrentPrincipal() principal: Principal,
  ): Promise<Conversation> {
    return this.chat.rename(principal, organizationOf(principal), id, body.title);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  remove(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<void> {
    return this.chat.remove(principal, organizationOf(principal), id);
  }

  @Get('conversations/:id/messages')
  @SerializeOptions({ schema: conversationMessagesResponseSchema })
  messages(
    @Param('id', { schema: idSchema }) id: string,
    @Query({ schema: conversationMessagesQuerySchema }) query: ConversationMessagesQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ConversationMessagesResponse> {
    return this.chat.messages(principal, organizationOf(principal), id, query);
  }
}
