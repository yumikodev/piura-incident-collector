export function hasInternalEdgeAccess(req: Request): boolean {
  const secretHeader = req.headers.get("x-cron-secret");

  if (!secretHeader) return false;

  const cronSecret = Deno.env.get("INTERNAL_EDGE_SECRET");

  if (!cronSecret || secretHeader !== cronSecret) return false;

  return true;
}
