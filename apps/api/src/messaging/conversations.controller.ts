import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle, minutes } from '@nestjs/throttler';
import {
  conversationLookupQuerySchema,
  conversationsQuerySchema,
  messagesQuerySchema,
  sendMessageSchema,
  startConversationSchema,
  type ConversationLookupQuery,
  type ConversationsQuery,
  type MessagesQuery,
  type SendMessageInput,
  type StartConversationInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { ConversationsService } from './conversations.service.js';

const uuid = new ParseUUIDPipe();

/** Nhắn tin giữa khách và host (G7, H5). Người không thuộc hội thoại nhận 404. */
@Can.Anyone()
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  /** Khách nhắn host về một listing (tạo hội thoại nếu chưa có) */
  @Post()
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  start(
    @CurrentUser() user: AuthUser,
    @Body({ schema: startConversationSchema }) input: StartConversationInput,
  ) {
    return this.conversations.start(user, input);
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: conversationsQuerySchema }) query: ConversationsQuery,
  ) {
    return this.conversations.list(user.id, query);
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.conversations.unreadCount(user.id);
  }

  @Get('lookup')
  lookup(
    @CurrentUser() user: AuthUser,
    @Query({ schema: conversationLookupQuerySchema }) query: ConversationLookupQuery,
  ) {
    return this.conversations.lookup(user.id, query.listingId);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.conversations.detail(user.id, id);
  }

  @Get(':id/messages')
  messages(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Query({ schema: messagesQuerySchema }) query: MessagesQuery,
  ) {
    return this.conversations.messages(user.id, id, query);
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 30, ttl: minutes(1) } })
  send(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: sendMessageSchema }) input: SendMessageInput,
  ) {
    return this.conversations.send(user, id, input.body);
  }

  @Post(':id/read')
  @HttpCode(204)
  read(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.conversations.read(user.id, id);
  }
}
