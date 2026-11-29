import { ArticleContent, ScrapedPost } from "./scraper-types.ts";

export interface ScraperAdapter {
  scrape(): Promise<ScrapedPost[]>;
  matchesUrl(url: URL): boolean;
  getPostDetails(postUrl: string): Promise<ArticleContent>;
}
