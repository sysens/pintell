import { Module } from '@nestjs/common';

import { RadarModule } from '../radar/radar.module.js';
import { SearchModule } from '../search/search.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { ChatMemory } from './chat-memory.service.js';
import { ChatOrchestrator } from './chat-orchestrator.js';
import { ChatWriter } from './chat-writer.js';
import { ConversationsRepository } from './conversations.repository.js';

/** Cited chat answers over SSE and in one response, and saved conversations (L-36..L-38, L-40). */
@Module({
  imports: [SearchModule, RadarModule],
  controllers: [ChatController],
  providers: [ConversationsRepository, ChatService, ChatMemory, ChatWriter, ChatOrchestrator],
})
export class ChatModule {}
