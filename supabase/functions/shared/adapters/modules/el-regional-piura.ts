import { EL_REGIONAL_PIURA_URL } from "../../constants/resources.ts";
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
    collectFirstText(
      rewriter,
      "h1.article-title",
      (value) => details.title += value,
    );
    collectFirstText(
      rewriter,
      "aside.article-aside time",
      (value) => publishedText += value,
    );
    collectFirstText(
      rewriter,
      ".article-aside .createdby [itemprop='name']",
      (value) => details.author += value,
    );
    collectBodyBlocks(rewriter, "section.article-content", details.body);
  });
  details.title = cleanHtmlText(details.title);
  details.published = parsePublishedDate(cleanHtmlText(publishedText));
  details.author = cleanHtmlText(details.author);
  return details;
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
    type ListingRecord = {
      title: string;
      publishedText: string;
      author: string;
      leader: string;
      postUrl: string;
      image: string;
    };
    const records: ListingRecord[] = [];

    await rewritePage(EL_REGIONAL_PIURA_URL, (document) => {
      for (
        const article of document.querySelectorAll(
          "#t3-content [itemprop='blogPost'] article",
        )
      ) {
        const record: ListingRecord = {
          title: "",
          publishedText: "",
          author: "",
          leader: "",
          postUrl: "",
          image: "",
        };
        records.push(record);

        const captureText = (
          selector: string,
          key: "title" | "publishedText" | "author" | "leader",
        ) => {
          const element = article.querySelector(selector);
          if (element) record[key] = element.textContent;
        };

        const captureAttribute = (
          selector: string,
          attribute: string,
          key: "postUrl" | "image",
        ) => {
          const element = article.querySelector(selector);
          if (element) {
            record[key] = cleanHtmlText(element.getAttribute(attribute) ?? "");
          }
        };

        captureAttribute(
          "header.article-header h2.article-title a",
          "href",
          "postUrl",
        );
        captureText(
          "header.article-header h2.article-title a",
          "title",
        );
        captureText("aside.article-aside time", "publishedText");
        captureText(
          "aside.article-aside .createdby [itemprop='name']",
          "author",
        );
        captureText("section.article-intro p", "leader");
        captureAttribute(".article-intro .item-image img", "src", "image");
      }
    });

    return records.map((record) => {
      const postUrl = resolveUrl(record.postUrl, EL_REGIONAL_PIURA_URL);
      const id = postUrl.match(/\/(\d+)-[^/?#]+\/?(?:[?#].*)?$/)?.[1] ||
        postUrl;

      return createScrapedPost(id, {
        title: cleanHtmlText(record.title),
        published: parsePublishedDate(cleanHtmlText(record.publishedText)),
        author: cleanHtmlText(record.author),
        leader: cleanHtmlText(record.leader),
        image: resolveImageUrl(record.image, EL_REGIONAL_PIURA_URL),
        postUrl,
      });
    });
  },
};
