import { ScraperAdapter } from "../types/adapter-types.ts";
import { ScrapedPost } from "../types/scraper-types.ts";

export async function scrapeNews(
  ...adapters: ScraperAdapter[]
): Promise<ScrapedPost[]> {
  const postsBySource = await Promise.all(
    adapters.map((adapter) => adapter.scrape()),
  );

  return postsBySource.flat();
}
