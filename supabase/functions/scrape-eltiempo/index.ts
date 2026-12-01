import "@supabase/functions-js/edge-runtime.d.ts";

import { scrapeNews } from "../shared/adapters/scrape-news.ts";
import { elTiempoAdapter } from "../shared/adapters/modules/el-tiempo.ts";
import { runScraperPipeline } from "../shared/pipelines/scraper-pipe.ts";

Deno.serve((req) =>
  runScraperPipeline(req, "elTiempo", () => scrapeNews(elTiempoAdapter))
);
