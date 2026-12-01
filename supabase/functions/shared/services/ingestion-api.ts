import { format } from "date-fns";
import { FilteredIncident } from "../types/scraper-types.ts";
import {
  IApiIngestionBody,
  IApiIngestionResponse,
} from "../types/ingestion-api-types.ts";

const INGESTION_API_URL =
  "https://piurainforma.vercel.app/api/ingestion/articles";

export async function postArticles(
  posts: FilteredIncident[],
): Promise<IApiIngestionResponse> {
  const res = await fetch(INGESTION_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${Deno.env.get("INGESTION_API_TOKEN")}`,
    },
    body: JSON.stringify(
      {
        articles: posts.map((article) => ({
          id: article.id,
          data: {
            title: article.data.title,
            author: article.data.author,
            image: article.data.image,
            postUrl: article.data.postUrl,
            published: article.data.published
              ? format(
                article.data.published,
                "yyyy-MM-dd",
              )
              : null,
            leader: article.data.leader,
          },
          locations: article.locations,
          matchedCategories: article.matchedCategories,
          matchedKeywords: article.matchedKeywords,
          relevanceScore: article.relevanceScore,
        })),
      } satisfies IApiIngestionBody,
    ),
  });

  if (!res.ok) {
    const { error } = await res.json();
    throw new Error(
      `Error on ingest data: ${error} (${res.status} ${res.statusText})`,
    );
  }

  const result: IApiIngestionResponse = await res.json();

  return result;
}
