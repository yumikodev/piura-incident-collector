import "@supabase/functions-js/edge-runtime.d.ts";
import { runScraperPipeline } from "../shared/pipelines/scraper-pipe.ts";
import { scrapeNews } from "../shared/adapters/scrape-news.ts";
import { laHoraAdapter } from "../shared/adapters/modules/la-hora.ts";

Deno.serve((req) =>
  runScraperPipeline(req, "laHora", () => scrapeNews(laHoraAdapter))
);
