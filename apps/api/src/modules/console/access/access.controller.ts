import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  SerializeOptions,
} from '@nestjs/common';
import {
  type AddRoleMemberBody,
  addRoleMemberBodySchema,
  type AuditListQuery,
  auditListQuerySchema,
  type AuditListResponse,
  auditListResponseSchema,
  type ConsoleRole,
  type ConsoleRoleListResponse,
  consoleRoleListResponseSchema,
  consoleRoleSchema,
  type ConsoleUser,
  type ConsoleUserListQuery,
  consoleUserListQuerySchema,
  type ConsoleUserListResponse,
  consoleUserListResponseSchema,
  consoleUserSchema,
  type CreateConsoleRoleBody,
  createConsoleRoleBodySchema,
  idSchema,
  type UpdateConsoleRoleBody,
  updateConsoleRoleBodySchema,
} from '@pintell/contracts';

import {
  RequireConsoleModule,
  RequirePlatformAdmin,
} from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { uuidSchema } from '../shared/ids.js';
import { AuditLogService } from './audit-log.service.js';
import { ConsoleUserAdminService } from './console-user-admin.service.js';
import { ConsoleUsersService } from './console-users.service.js';
import { RolesService } from './roles.service.js';

/**
 * Console access (L-43). No console module grants these screens: handing out
 * access stays with platform super-admins, so no role can escalate itself.
 */
@Controller('console/access')
@RequirePlatformAdmin()
export class AccessController {
  constructor(
    private readonly roles: RolesService,
    private readonly users: ConsoleUsersService,
    private readonly userAdmin: ConsoleUserAdminService,
  ) {}

  @Get('roles')
  @SerializeOptions({ schema: consoleRoleListResponseSchema })
  listRoles(): Promise<ConsoleRoleListResponse> {
    return this.roles.list();
  }

  @Post('roles')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleRoleSchema })
  createRole(
    @Body({ schema: createConsoleRoleBodySchema }) body: CreateConsoleRoleBody,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleRole> {
    return this.roles.create(body, actor);
  }

  @Patch('roles/:id')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleRoleSchema })
  updateRole(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateConsoleRoleBodySchema }) body: UpdateConsoleRoleBody,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleRole> {
    return this.roles.update(id, body, actor);
  }

  @Delete('roles/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('console-actions')
  removeRole(
    @Param('id', { schema: uuidSchema }) id: string,
    @Actor() actor: ConsoleActor,
  ): Promise<void> {
    return this.roles.remove(id, actor);
  }

  @Post('roles/:id/members')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleRoleSchema })
  addMember(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: addRoleMemberBodySchema }) body: AddRoleMemberBody,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleRole> {
    return this.roles.addMember(id, body.userId, actor);
  }

  @Delete('roles/:id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('console-actions')
  removeMember(
    @Param('id', { schema: uuidSchema }) id: string,
    @Param('userId', { schema: idSchema }) userId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<void> {
    return this.roles.removeMember(id, userId, actor);
  }

  @Get('users')
  @SerializeOptions({ schema: consoleUserListResponseSchema })
  listUsers(
    @Query({ schema: consoleUserListQuerySchema }) query: ConsoleUserListQuery,
  ): Promise<ConsoleUserListResponse> {
    return this.users.list(query);
  }

  @Post('users/:userId/super-admin')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleUserSchema })
  grantSuperAdmin(
    @Param('userId', { schema: idSchema }) userId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleUser> {
    return this.userAdmin.grantSuperAdmin(userId, actor);
  }

  @Delete('users/:userId/super-admin')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleUserSchema })
  revokeSuperAdmin(
    @Param('userId', { schema: idSchema }) userId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleUser> {
    return this.userAdmin.revokeSuperAdmin(userId, actor);
  }

  @Post('users/:userId/deactivate')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleUserSchema })
  deactivate(
    @Param('userId', { schema: idSchema }) userId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleUser> {
    return this.userAdmin.deactivate(userId, actor);
  }

  @Post('users/:userId/reactivate')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleUserSchema })
  reactivate(
    @Param('userId', { schema: idSchema }) userId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleUser> {
    return this.userAdmin.reactivate(userId, actor);
  }
}

/** The audit trail of every console mutation (and of other privileged writers). */
@Controller('console')
@RequireConsoleModule('audit')
export class AuditController {
  constructor(private readonly auditLog: AuditLogService) {}

  @Get('audit')
  @SerializeOptions({ schema: auditListResponseSchema })
  list(@Query({ schema: auditListQuerySchema }) query: AuditListQuery): Promise<AuditListResponse> {
    return this.auditLog.list(query);
  }
}
