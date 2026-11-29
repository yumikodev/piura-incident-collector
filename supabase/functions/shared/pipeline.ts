import { FilteredIncident } from "./types/scraper-types.ts";
import {
  IApiIngestionBody,
  IApiIngestionResponse,
} from "./types/ingestion-api-types.ts";
import { format } from "date-fns";

const INGESTION_API_URL =
  "https://piurainforma.vercel.app/api/ingestion/articles";

export async function runIngestionPipeline(
  req: Request,
  sourceName: string,
  scrapeFn: () => Promise<FilteredIncident[]>,
) {
  const timeKey = `ScraperPipeline => ${sourceName}`;
  console.time(timeKey);
  try {
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({
          message: "Method Not Allowed",
        }),
        { headers: { "Content-Type": "application/json" }, status: 405 },
      );
    }
    const supabaseSource = req.headers.get("x-supabase-webhook-source");

    if (supabaseSource && supabaseSource !== "scraper-job") {
      return new Response(
        JSON.stringify({
          message: "Forbidden",
        }),
        { headers: { "Content-Type": "application/json" }, status: 403 },
      );
    }

    console.timeLog(timeKey, "Executing scrapeFn...");
    const posts = await scrapeFn();
    console.timeLog(timeKey, "Execution finished");

    if (posts.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, processed: posts.length }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      );
    }

    const res = await fetch(INGESTION_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${Deno.env.get("INGESTION_API_TOKEN")}`,
      },
      body: JSON.stringify(
        {
          articles: posts.map((article) => ({
            id: `${sourceName}:${article.id}`,
            data: {
              title: article.data.title,
              author: article.data.author,
              image: article.data.image,
              postUrl: article.data.postUrl,
              published: format(
                article.data.published || new Date(),
                "yyyy-MM-dd",
              ),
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

    console.timeLog(timeKey, result);

    return new Response(
      JSON.stringify({ ok: true, processed: posts.length }),
      { headers: { "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { headers: { "Content-Type": "application/json" }, status: 500 },
    );
  } finally {
    console.timeEnd(timeKey);
  }
}
