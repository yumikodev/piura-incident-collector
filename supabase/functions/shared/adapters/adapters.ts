import { ScraperAdapter } from "../types/adapter-types.ts";
import { elRegionalPiuraAdapter } from "./modules/el-regional-piura.ts";
import { elTiempoAdapter } from "./modules/el-tiempo.ts";
import { laHoraAdapter } from "./modules/la-hora.ts";

export const scraperAdapters: ScraperAdapter[] = [
  elRegionalPiuraAdapter,
  elTiempoAdapter,
  laHoraAdapter,
];
