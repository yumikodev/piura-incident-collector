import { type CheerioAPI, load } from "cheerio";
import type { BodyBlock, ScrapedPost } from "../types/posts";
import { cleanText } from "../utils/text-parse";

export async function loadPage(url: string): Promise<CheerioAPI> {
	const response = await fetch(url);

	if (!response.ok) {
		throw new Error(
			`Error al obtener ${url}: ${response.status} ${response.statusText}`,
		);
	}

	return load(await response.text());
}

export function getCleanText($: CheerioAPI, selector: string): string {
	return cleanText($(selector).first().text());
}

export function resolveUrl(value: string | undefined, baseUrl: string): string {
	return value ? new URL(value, baseUrl).href : "";
}

export function resolveImageUrl(
	value: string | undefined,
	baseUrl: string,
): string {
	return resolveUrl(value?.split("#", 1)[0], baseUrl);
}

export function extractBodyBlocks(
	$: CheerioAPI,
	containerSelector: string,
): BodyBlock[] {
	return $(containerSelector)
		.first()
		.find("p, h2, h3, li")
		.toArray()
		.map((element): BodyBlock => ({
			type: $(element).is("h2, h3") ? "subtitle" : "text",
			value: cleanText($(element).text()),
		}))
		.filter((block) => block.value.length > 0);
}

export function createScrapedPost(
	id: string,
	data: Partial<ScrapedPost["data"]>,
): ScrapedPost {
	return {
		id,
		data: {
			image: data.image ?? "",
			title: data.title ?? "",
			published: data.published ?? null,
			author: data.author ?? "",
			leader: data.leader ?? "",
			postUrl: data.postUrl ?? "",
		},
	};
}
