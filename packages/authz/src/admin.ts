import { withDeadline } from './client.js';
import type { PermifyTransport } from './transport.js';

const TENANT_PAGE_SIZE = 100;

/**
 * Creates the tenant unless it exists. Permify ships only `t1`; any other
 * tenant (staging, production) must be created before a schema is written.
 * Returns true when the tenant was created by this call.
 */
export async function ensureTenant(
  transport: Pick<PermifyTransport, 'tenancy'>,
  tenantId: string,
  timeoutMs: number,
): Promise<boolean> {
  let continuousToken = '';
  do {
    const token = continuousToken;
    const response = await withDeadline('listTenants', timeoutMs, (options) =>
      transport.tenancy.list({ pageSize: TENANT_PAGE_SIZE, continuousToken: token }, options),
    );
    if (response.tenants.some((tenant) => tenant.id === tenantId)) {
      return false;
    }
    continuousToken = response.continuousToken;
  } while (continuousToken !== '');

  await withDeadline('createTenant', timeoutMs, (options) =>
    transport.tenancy.create({ id: tenantId, name: tenantId }, options),
  );
  return true;
}

/** Writes a schema to the tenant and returns the new schema version. */
export async function writeSchema(
  transport: Pick<PermifyTransport, 'schema'>,
  tenantId: string,
  schema: string,
  timeoutMs: number,
): Promise<string> {
  if (schema.trim() === '') {
    throw new RangeError('Refusing to write an empty Permify schema.');
  }
  const response = await withDeadline('writeSchema', timeoutMs, (options) =>
    transport.schema.write({ tenantId, schema }, options),
  );
  return response.schemaVersion;
}
