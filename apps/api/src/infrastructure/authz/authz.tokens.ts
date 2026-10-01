import { Inject } from '@nestjs/common';

/** Token of the raw Permify client (`Authz` from @pintell/authz). Prefer `PermissionsService`. */
export const AUTHZ = Symbol('AUTHZ');

export const InjectAuthz = (): PropertyDecorator & ParameterDecorator => Inject(AUTHZ);
