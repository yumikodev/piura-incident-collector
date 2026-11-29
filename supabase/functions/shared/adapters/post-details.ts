import { DetailedScrapedPost, ScrapedPost } from "../types/scraper-types.ts";
import { scraperAdapters } from "./adapters.ts";

export async function fetchPostDetails(
  post: ScrapedPost,
): Promise<DetailedScrapedPost> {
  if (!post.data.postUrl) {
    throw new Error(`La noticia ${post.id} no tiene una URL`);
  }

  const url = new URL(post.data.postUrl);
  const adapter = scraperAdapters.find((candidate) =>
    candidate.matchesUrl(url)
  );

  if (!adapter) {
    throw new Error(`No hay un adaptador para ${url.hostname}`);
  }

  const details = await adapter.getPostDetails(post.data.postUrl);

  return {
    ...post,
    data: {
      ...post.data,
      title: details.title || post.data.title,
      published: details.published ?? post.data.published,
      author: details.author || post.data.author,
      leader: details.leader || post.data.leader,
      body: details.body,
    },
  };
}
