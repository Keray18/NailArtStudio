/** Removes order access tokens (and any other secret-bearing query params) from URLs before logging. */
const SENSITIVE_PARAMS = /([?&](?:token|access_token|secret)=)[^&#]*/gi;

export function redactUrl(url: string): string {
  return url.replace(SENSITIVE_PARAMS, "$1[REDACTED]");
}
