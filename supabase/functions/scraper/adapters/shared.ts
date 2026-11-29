import { decodeHTML } from "entities";
import { HTMLRewriter } from "htmlrewriter";
import { cleanText } from "../utils/text-parse.ts";
import { BodyBlock, ScrapedPost } from "../types/scraper-types.ts";

export type HtmlRewriterInstance = InstanceType<typeof HTMLRewriter>;

export interface HtmlElement {
  getAttribute(name: string): string | null;
  onEndTag(handler: () => void): void;
  tagName: string;
}

export interface HtmlText {
  text: string;
}

export function cleanHtmlText(value: string): string {
  return cleanText(decodeHTML(value));
}

export async function rewritePage(
  url: string,
  configure: (rewriter: HtmlRewriterInstance) => void,
): Promise<void> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Error al obtener ${url}: ${response.status} ${response.statusText}`,
    );
  }

  const rewriter = new HTMLRewriter();
  configure(rewriter);
  const body = rewriter.transform(response).body;

  if (!body) {
    throw new Error(`La respuesta de ${url} no contiene un cuerpo`);
  }

  const reader = body.getReader();
  try {
    while (!(await reader.read()).done) {
      // Consume el flujo para ejecutar los handlers sin acumular el HTML.
    }
  } finally {
    reader.releaseLock();
  }
}

export function collectFirstText(
  rewriter: HtmlRewriterInstance,
  selector: string,
  onText: (chunk: string) => void,
): void {
  let selected = false;
  let active = false;
  rewriter.on(selector, {
    element(element: HtmlElement) {
      if (selected) return;
      selected = true;
      active = true;
      element.onEndTag(() => {
        active = false;
      });
    },
    text(text: HtmlText) {
      if (active) onText(text.text);
    },
  });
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
  rewriter: HtmlRewriterInstance,
  containerSelector: string,
  blocks: BodyBlock[],
): void {
  const activeBlocks: BodyBlock[] = [];
  let containerSelected = false;
  let activeContainer = false;
  rewriter.on(containerSelector, {
    element(container: HtmlElement) {
      if (containerSelected) return;
      containerSelected = true;
      activeContainer = true;
      container.onEndTag(() => {
        activeContainer = false;
      });
    },
  });

  rewriter.on(
    `${containerSelector} p, ${containerSelector} h2, ${containerSelector} h3, ${containerSelector} li`,
    {
      element(element: HtmlElement) {
        if (!activeContainer) return;
        const block: BodyBlock = {
          type: ["h2", "h3"].includes(element.tagName.toLowerCase())
            ? "subtitle"
            : "text",
          value: "",
        };
        blocks.push(block);
        activeBlocks.push(block);
        element.onEndTag(() => {
          const index = activeBlocks.lastIndexOf(block);
          if (index !== -1) activeBlocks.splice(index, 1);
          block.value = cleanHtmlText(block.value);
          if (!block.value) {
            const blockIndex = blocks.indexOf(block);
            if (blockIndex !== -1) blocks.splice(blockIndex, 1);
          }
        });
      },
      text(text: HtmlText) {
        for (const block of activeBlocks) {
          block.value += text.text;
        }
      },
    },
  );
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
