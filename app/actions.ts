'use server';

import { signIn } from '../auth';

/** Repasse par le consentement Google pour obtenir un nouveau refresh_token. */
export async function reconnectGoogle() {
  await signIn('google', { redirectTo: '/' });
}
