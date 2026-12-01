import { scraperAdapters } from "./adapters.ts";

export async function fetchPostDetails(
  postUrl: string,
) {
  const url = new URL(postUrl);
  const adapter = scraperAdapters.find((candidate) =>
    candidate.matchesUrl(url)
  );

  if (!adapter) {
    throw new Error(`Adapter not found for ${url.hostname}`);
  }

  const details = await adapter.getPostDetails(postUrl);

  return details;
}
