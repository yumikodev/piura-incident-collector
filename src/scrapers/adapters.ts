import type { ArticleContent, ScrapedPost } from "../types/posts";
import { elRegionalPiuraAdapter } from "./el-regional-piura";
import { elTiempoAdapter } from "./el-tiempo";

export interface ScraperAdapter {
	scrape(): Promise<ScrapedPost[]>;
	matchesUrl(url: URL): boolean;
	getPostDetails(postUrl: string): Promise<ArticleContent>;
}

export const scraperAdapters: ScraperAdapter[] = [
	elTiempoAdapter,
	elRegionalPiuraAdapter,
];
