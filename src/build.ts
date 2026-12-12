const CLIENT_MARK = "Valve Steam Client";

/**
 * The client build a user agent names: the last segment after the client's marker, inside the
 * agent's parentheses. A context another party recreated names build 0, which is no build.
 * @category Client build and button codes
 */
export function clientBuildOf(userAgent: string): string | null {
  const at = userAgent.indexOf(CLIENT_MARK);
  if (at < 0) return null;
  const segment = userAgent.slice(at + CLIENT_MARK.length).split(")")[0] ?? "";
  const build = segment.slice(segment.lastIndexOf("/") + 1).trim();
  return /^[1-9]\d*$/.test(build) ? build : null;
}
