export function hasEdgeAccess(req: Request): boolean {
  const secretHeader = req.headers.get("x-cron-secret");

  if (!secretHeader) return false;

  const cronSecret = Deno.env.get("CRON_SCRAPER_SECRET");

  if (!cronSecret || secretHeader !== cronSecret) return false;

  return true;
}
