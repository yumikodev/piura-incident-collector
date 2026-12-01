import { parse } from "node-html-parser";
import { cleanText } from "../utils/text-parse.ts";
import { BodyBlock, ScrapedPost } from "../types/scraper-types.ts";

export type HtmlDocument = ReturnType<typeof parse>;

export function cleanHtmlText(value: string): string {
  // El extracto de El Tiempo a veces conserva el final de la etiqueta, pero no "<".
  return cleanText(value.replace(/^\s*(?:strong|b|em|i|u|span)\s*>/i, ""));
}

export async function rewritePage(
  url: string,
  configure: (document: HtmlDocument) => void,
): Promise<void> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Error al obtener ${url}: ${response.status} ${response.statusText}`,
    );
  }

  if (!response.body) {
    throw new Error(`La respuesta de ${url} no contiene un cuerpo`);
  }

  const document = parse(await response.text());
  configure(document);
}

export function collectFirstText(
  document: HtmlDocument,
  selector: string,
  onText: (chunk: string) => void,
): void {
  const element = document.querySelector(selector);
  if (element) onText(element.textContent);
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

export function collectBodyBlocks(
  document: HtmlDocument,
  containerSelector: string,
  blocks: BodyBlock[],
  excludedSelector?: string,
): void {
  const container = document.querySelector(containerSelector);
  if (!container) return;

  const excludedElements = excludedSelector
    ? new Set(document.querySelectorAll(excludedSelector))
    : undefined;
  const selector =
    `${containerSelector} p, ${containerSelector} h2, ${containerSelector} h3, ${containerSelector} li`;
  for (const element of document.querySelectorAll(selector)) {
    if (excludedElements?.has(element)) continue;

    let parent = element.parentNode;
    let isExcluded = false;
    while (parent && parent !== container) {
      if (excludedElements?.has(parent)) {
        isExcluded = true;
        break;
      }
      parent = parent.parentNode;
    }
    if (parent !== container || isExcluded) continue;

    const value = cleanHtmlText(element.textContent);
    if (!value) continue;

    blocks.push({
      type: ["h2", "h3"].includes(element.tagName.toLowerCase())
        ? "subtitle"
        : "text",
      value,
    });
  }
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
