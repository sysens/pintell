import 'server-only';

import { siteClosed } from '@/env/site-gate';
import { isSignedIn } from '@/lib/api/server';

/**
 * True when this request sees the closed site: `SITE_CLOSED` is on and the
 * visitor has no session. The proxy has already kept such a visitor to the
 * welcome page, sign-in and the privacy notice (`anonymousRedirectFor`); the
 * layout and the home page ask this to draw those without navigation, account
 * controls or the landing page. Signed-in visitors see the site as ever.
 */
export async function closedToViewer(): Promise<boolean> {
  return siteClosed() && !(await isSignedIn());
}
