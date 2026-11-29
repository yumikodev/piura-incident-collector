import { EL_TIEMPO_URL } from "../../constants/resources.ts";
import { ScraperAdapter } from "../../types/adapter-types.ts";
import { ArticleContent } from "../../types/scraper-types.ts";
import { parsePublishedDate } from "../../utils/date-parse.ts";
import {
  cleanHtmlText,
  collectBodyBlocks,
  collectFirstText,
  createScrapedPost,
  HtmlElement,
  HtmlText,
  resolveImageUrl,
  resolveUrl,
  rewritePage,
} from "../shared.ts";

async function scrapeArticle(postUrl: string): Promise<ArticleContent> {
  const details: ArticleContent = {
    title: "",
    published: null,
    author: "",
    leader: "",
    body: [],
  };
  let publishedText = "";
  await rewritePage(postUrl, (rewriter) => {
    collectFirstText(rewriter, "h1", (value) => details.title += value);
    collectFirstText(
      rewriter,
      "div.et_pb_module.et_pb_text.et_pb_text_1_tb_body.et_pb_text_align_left.et_pb_bg_layout_light > div",
      (value) => publishedText += value,
    );
    collectFirstText(
      rewriter,
      "div.et_pb_module.et_pb_text.et_pb_text_2_tb_body.et_clickable.et_pb_text_align_left.et_pb_bg_layout_light > div",
      (value) => details.author += value,
    );
    collectFirstText(
      rewriter,
      ".et_pb_post_content p",
      (value) => details.leader += value,
    );
    collectBodyBlocks(rewriter, ".et_pb_post_content", details.body);
  });
  details.title = cleanHtmlText(details.title);
  details.published = parsePublishedDate(cleanHtmlText(publishedText));
  details.author = cleanHtmlText(details.author).replace(/^Autor:\s*/, "");
  details.leader = cleanHtmlText(details.leader);
  return details;
}

export const elTiempoAdapter: ScraperAdapter = {
  matchesUrl(url) {
    return url.hostname === "eltiempo.pe" ||
      url.hostname.endsWith(".eltiempo.pe");
  },
  getPostDetails: scrapeArticle,
  async scrape() {
    type ListingRecord = {
      id: string;
      image: string;
      title: string;
      postUrl: string;
      published: string;
      leader: string;
      seen: Set<string>;
    };
    const records: ListingRecord[] = [];
    let current: ListingRecord | undefined;

    await rewritePage(EL_TIEMPO_URL, (rewriter) => {
      rewriter.on("div#main-content div[data-columns] article", {
        element(article: HtmlElement) {
          const record: ListingRecord = {
            id: article.getAttribute("id") || records.length.toString(),
            image: "",
            title: "",
            postUrl: "",
            published: "",
            leader: "",
            seen: new Set(),
          };
          records.push(record);
          current = record;
          article.onEndTag(() => {
            if (current === record) current = undefined;
          });
        },
      });

      const captureText = (
        selector: string,
        key: "title" | "published" | "leader",
      ) => {
        let active: ListingRecord | undefined;
        rewriter.on(selector, {
          element(element: HtmlElement) {
            const record = current;
            if (!record || record.seen.has(key)) return;
            record.seen.add(key);
            active = record;
            element.onEndTag(() => {
              if (active === record) active = undefined;
            });
          },
          text(text: HtmlText) {
            if (active) active[key] += text.text;
          },
        });
      };

      const captureAttribute = (
        selector: string,
        attribute: string,
        key: "image" | "postUrl",
      ) => {
        rewriter.on(selector, {
          element(element: HtmlElement) {
            if (!current || current.seen.has(key)) return;
            current.seen.add(key);
            current[key] = cleanHtmlText(element.getAttribute(attribute) ?? "");
          },
        });
      };

      captureAttribute(
        ".et_pb_image_container a img",
        "data-lazy-src",
        "image",
      );
      captureText(".entry-title", "title");
      captureAttribute(".entry-title a", "href", "postUrl");
      captureText("p.post-meta", "published");
      captureText(".post-content-inner", "leader");
    });

    return records.map((record) =>
      createScrapedPost(record.id, {
        image: resolveImageUrl(record.image, EL_TIEMPO_URL),
        title: cleanHtmlText(record.title),
        published: parsePublishedDate(cleanHtmlText(record.published)),
        leader: cleanHtmlText(record.leader),
        postUrl: resolveUrl(record.postUrl, EL_TIEMPO_URL),
      })
    );
  },
};
