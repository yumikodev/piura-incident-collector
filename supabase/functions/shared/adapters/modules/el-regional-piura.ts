import { EL_REGIONAL_PIURA_URL } from "../../constants/resources.ts";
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
    collectFirstText(
      rewriter,
      "blockquote.article-intro p",
      (value) => details.leader += value,
    );
    collectBodyBlocks(rewriter, "section.article-content", details.body);
  });
  details.title = cleanHtmlText(details.title);
  details.published = parsePublishedDate(cleanHtmlText(publishedText));
  details.author = cleanHtmlText(details.author);
  details.leader = cleanHtmlText(details.leader);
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
      seen: Set<string>;
    };
    const records: ListingRecord[] = [];
    let current: ListingRecord | undefined;

    await rewritePage(EL_REGIONAL_PIURA_URL, (rewriter) => {
      rewriter.on("#t3-content [itemprop='blogPost'] article", {
        element(article: HtmlElement) {
          const record: ListingRecord = {
            title: "",
            publishedText: "",
            author: "",
            leader: "",
            postUrl: "",
            image: "",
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
        key: "title" | "publishedText" | "author" | "leader",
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
        key: "postUrl" | "image",
      ) => {
        rewriter.on(selector, {
          element(element: HtmlElement) {
            if (!current || current.seen.has(key)) return;
            current.seen.add(key);
            current[key] = cleanHtmlText(
              element.getAttribute(attribute) ?? "",
            );
          },
        });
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
      captureText("aside.article-aside .createdby [itemprop='name']", "author");
      captureText("section.article-intro p", "leader");
      captureAttribute(".article-intro .item-image img", "src", "image");
    });

    return records.map((record) => {
      const postUrl = resolveUrl(record.postUrl, EL_REGIONAL_PIURA_URL);
      const id = postUrl.match(/\/(\d+)-/)?.[1] || postUrl;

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
