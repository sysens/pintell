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
  SerializeOptions,
} from '@nestjs/common';
import {
  type CreateSavedSearchBody,
  createSavedSearchBodySchema,
  idSchema,
  type MarkNotificationsReadBody,
  markNotificationsReadBodySchema,
  type MarkNotificationsReadResponse,
  markNotificationsReadResponseSchema,
  type NotificationListQuery,
  notificationListQuerySchema,
  type NotificationListResponse,
  notificationListResponseSchema,
  type SavedSearch,
  type SavedSearchListResponse,
  savedSearchListResponseSchema,
  savedSearchSchema,
  type UpdateSavedSearchBody,
  updateSavedSearchBodySchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { organizationOf } from '../member/active-organization.js';
import { NotificationsService } from './notifications.service.js';
import { SavedSearchesService } from './saved-searches.service.js';

/** A user's saved searches inside the active organization. */
@Controller('saved-searches')
@RequireOrganization()
export class SavedSearchesController {
  constructor(private readonly searches: SavedSearchesService) {}

  @Get()
  @SerializeOptions({ schema: savedSearchListResponseSchema })
  list(@CurrentPrincipal() principal: Principal): Promise<SavedSearchListResponse> {
    return this.searches.list(principal, organizationOf(principal));
  }

  @Post()
  @SerializeOptions({ schema: savedSearchSchema })
  create(
    @Body({ schema: createSavedSearchBodySchema }) body: CreateSavedSearchBody,
    @CurrentPrincipal() principal: Principal,
  ): Promise<SavedSearch> {
    return this.searches.create(principal, organizationOf(principal), body);
  }

  @Patch(':id')
  @SerializeOptions({ schema: savedSearchSchema })
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateSavedSearchBodySchema }) body: UpdateSavedSearchBody,
    @CurrentPrincipal() principal: Principal,
  ): Promise<SavedSearch> {
    return this.searches.update(principal, organizationOf(principal), id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<void> {
    return this.searches.remove(principal, organizationOf(principal), id);
  }
}

/** The signed-in user's notifications. */
@Controller('notifications')
@RequireOrganization()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @SerializeOptions({ schema: notificationListResponseSchema })
  list(
    @Query({ schema: notificationListQuerySchema }) query: NotificationListQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<NotificationListResponse> {
    return this.notifications.list(principal.userId, query);
  }

  @Post('read')
  @HttpCode(200)
  @SerializeOptions({ schema: markNotificationsReadResponseSchema })
  markRead(
    @Body({ schema: markNotificationsReadBodySchema }) body: MarkNotificationsReadBody,
    @CurrentPrincipal() principal: Principal,
  ): Promise<MarkNotificationsReadResponse> {
    return this.notifications.markRead(principal.userId, body);
  }
}
