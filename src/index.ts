import { scrapeNews } from "./scrapers/scrape-news";

const posts = await scrapeNews();
console.log(posts);
