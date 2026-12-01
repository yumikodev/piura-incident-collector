import { LA_HORA_URL } from "../../constants/resources.ts";
import { ScraperAdapter } from "../../types/adapter-types.ts";
import { ArticleContent } from "../../types/scraper-types.ts";
import { parsePublishedDate } from "../../utils/date-parse.ts";
import {
  cleanHtmlText,
  collectBodyBlocks,
  collectFirstText,
  createScrapedPost,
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
    collectFirstText(rewriter, "h1.lh-h1", (value) => details.title += value);
    collectFirstText(
      rewriter,
      ".et_pb_text_1_tb_body",
      (value) => publishedText += value,
    );
    collectFirstText(
      rewriter,
      ".et_pb_text_2_tb_body",
      (value) => details.author += value,
    );
    collectBodyBlocks(
      rewriter,
      ".et_pb_post_content",
      details.body,
      ".lh-prov-chips, .lh-prov-rel, .lh-autor",
    );
  });

  details.title = cleanHtmlText(details.title);
  details.published = parsePublishedDate(cleanHtmlText(publishedText));
  details.author = cleanHtmlText(details.author).replace(/^Autor:\s*/i, "");
  return details;
}

export const laHoraAdapter: ScraperAdapter = {
  matchesUrl(url) {
    return url.hostname === "lahora.pe" || url.hostname.endsWith(".lahora.pe");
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
    };
    const records: ListingRecord[] = [];

    await rewritePage(LA_HORA_URL, (document) => {
      for (
        const article of document.querySelectorAll(
          "#main-content article.et_pb_post",
        )
      ) {
        const record: ListingRecord = {
          id: article.getAttribute("id") ?? "",
          image: "",
          title: "",
          postUrl: "",
          published: "",
          leader: "",
        };
        records.push(record);

        const title = article.querySelector("h2.entry-title a");
        if (title) {
          record.title = title.textContent;
          record.postUrl = title.getAttribute("href") ?? "";
        }

        const image = article.querySelector(".et_pb_image_container img");
        if (image) {
          record.image = image.getAttribute("data-lazy-src") ??
            image.getAttribute("src") ?? "";
        }

        record.published = article.querySelector(".post-meta .published")
          ?.textContent ?? "";
        record.leader = article.querySelector(".post-content-inner")
          ?.textContent ?? "";
      }
    });

    return records.map((record) => {
      const postUrl = resolveUrl(record.postUrl, LA_HORA_URL);
      const id = record.id.match(/^post-(\d+)$/)?.[1] || postUrl;

      return createScrapedPost(id, {
        image: resolveImageUrl(record.image, LA_HORA_URL),
        title: cleanHtmlText(record.title),
        published: parsePublishedDate(cleanHtmlText(record.published)),
        leader: cleanHtmlText(record.leader),
        postUrl,
      });
    });
  },
};
