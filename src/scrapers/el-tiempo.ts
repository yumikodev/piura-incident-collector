import { EL_TIEMPO_URL } from "../constants/resources";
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
		title: getCleanText($, "h1"),
		published: parsePublishedDate(
			getCleanText(
				$,
				"div.et_pb_module.et_pb_text.et_pb_text_1_tb_body.et_pb_text_align_left.et_pb_bg_layout_light > div",
			),
		),
		author: getCleanText(
			$,
			"div.et_pb_module.et_pb_text.et_pb_text_2_tb_body.et_clickable.et_pb_text_align_left.et_pb_bg_layout_light > div",
		).replace(/^Autor:\s*/, ""),
		leader: getCleanText($, ".et_pb_post_content p"),
		body: extractBodyBlocks($, ".et_pb_post_content"),
	};
}

export const elTiempoAdapter: ScraperAdapter = {
	matchesUrl(url) {
		return url.hostname === "eltiempo.pe" ||
			url.hostname.endsWith(".eltiempo.pe");
	},
	getPostDetails: scrapeArticle,
	async scrape() {
		const $ = await loadPage(EL_TIEMPO_URL);
		const articles = $("div#main-content div[data-columns]")
			.find("article")
			.toArray();

		return articles.map((element, index) => {
			const item = $(element);
			const listingData = item.extract({
				image: {
					selector: ".et_pb_image_container a img",
					value: "data-lazy-src",
				},
				title: {
					selector: ".entry-title",
					value: (el) => cleanText($(el).text()),
				},
				postUrl: {
					selector: ".entry-title a",
					value: "href",
				},
				published: "p.post-meta",
				leader: {
					selector: ".post-content-inner",
					value: (el) => cleanText($(el).text()),
				},
			});

			return createScrapedPost(
				item.attr("id") || index.toString(),
				{
					image: resolveImageUrl(listingData.image, EL_TIEMPO_URL),
					title: listingData.title,
					published: parsePublishedDate(listingData.published || ""),
					leader: listingData.leader,
					postUrl: resolveUrl(listingData.postUrl, EL_TIEMPO_URL),
				},
			);
		});
	},
};
