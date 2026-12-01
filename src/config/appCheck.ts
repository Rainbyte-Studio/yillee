/**
 * Firebase App Check (reCAPTCHA Enterprise) configuration.
 *
 * The site key is public by design (it is embedded in every page). Enforcement is
 * controlled in the Firebase console (App Check → APIs); until it is enforced,
 * App Check only reports verified vs. unverified traffic.
 */
export const APP_CHECK_RECAPTCHA_ENTERPRISE_SITE_KEY = '6Lea9DsuAAAAAPsj3Oo1564TBUe1eRymmBdM5hMk';

/** Hostnames registered on the reCAPTCHA Enterprise key. */
export const APP_CHECK_ALLOWED_HOSTNAMES = ['app.yillee.com', 'yille-app.ai.studio', 'localhost'];

/**
 * App Check is initialised only on hostnames registered on the key, so AI Studio
 * preview sandboxes and other origins don't produce reCAPTCHA errors.
 */
export function shouldInitializeAppCheck(hostname: string | undefined | null): boolean {
  const host = (hostname || '').trim().toLowerCase();
  return APP_CHECK_ALLOWED_HOSTNAMES.includes(host);
}
