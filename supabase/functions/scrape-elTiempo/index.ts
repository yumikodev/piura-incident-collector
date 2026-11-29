import "@supabase/functions-js/edge-runtime.d.ts";

import { scrapeNews } from "../shared/scrape-news.ts";
import { elTiempoAdapter } from "../shared/adapters/modules/el-tiempo.ts";
import { runIngestionPipeline } from "../shared/pipeline.ts";

Deno.serve((req) =>
  runIngestionPipeline(req, "elTiempo", () => scrapeNews(elTiempoAdapter))
);
