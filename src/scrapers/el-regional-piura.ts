import { EL_REGIONAL_PIURA_URL } from "../constants/resources";
import type { ArticleContent } from "../types/posts";
import { parsePublishedDate } from "../utils/date-parse";
import { cleanText } from "../utils/text-parse";
import type { ScraperAdapter } from "./adapters";
import {
	createScrapedPost,
	extractBodyBlocks,
	getCleanText,
	loadPage,
	resolveImageUrl,
	resolveUrl,
} from "./shared";

async function scrapeArticle(postUrl: string): Promise<ArticleContent> {
	const $ = await loadPage(postUrl);

	return {
		title: getCleanText($, "h1.article-title"),
		published: parsePublishedDate(getCleanText($, "aside.article-aside time")),
		author: getCleanText($, ".article-aside .createdby [itemprop='name']"),
		leader: getCleanText($, "blockquote.article-intro p"),
		body: extractBodyBlocks($, "section.article-content"),
	};
}

export const elRegionalPiuraAdapter: ScraperAdapter = {
	matchesUrl(url) {
		return (
			url.hostname === "elregionalpiura.com.pe" ||
			url.hostname.endsWith(".elregionalpiura.com.pe")
		);
	},
	getPostDetails: scrapeArticle,
	async scrape() {
		const $ = await loadPage(EL_REGIONAL_PIURA_URL);
		const articles = $("#t3-content [itemprop='blogPost'] article").toArray();

		return articles.map((element) => {
			const article = $(element);
			const postUrl = resolveUrl(
				article.find("header.article-header h2.article-title a").attr("href"),
				EL_REGIONAL_PIURA_URL,
			);
			const listedData = {
				title: cleanText(
					article
						.find("header.article-header h2.article-title a")
						.first()
						.text(),
				),
				published: parsePublishedDate(
					cleanText(article.find("aside.article-aside time").first().text()),
				),
				author: cleanText(
					article
						.find("aside.article-aside .createdby [itemprop='name']")
						.first()
						.text(),
				),
				leader: cleanText(
					article.find("section.article-intro p").first().text(),
				),
				image: resolveImageUrl(
					article.find(".article-intro .item-image img").attr("src"),
					EL_REGIONAL_PIURA_URL,
				),
			};
			const id = postUrl.match(/\/(\d+)-/)?.[1] || postUrl;

			return createScrapedPost(id, {
				...listedData,
				postUrl,
			});
		});
	},
};
