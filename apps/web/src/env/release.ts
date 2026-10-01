/**
 * The build's release name (the commit SHA the image was built from), read
 * without validating the rest of the configuration: the health check must
 * answer even when a variable is wrong, so the deploy readback can say which
 * release is running.
 */
export function releaseName(): string {
  const value = process.env.RELEASE?.trim();
  return value === undefined || value === '' ? 'dev' : value;
}
