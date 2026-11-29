import { fetchPostDetails } from "./adapters/post-details.ts";
import { ScraperAdapter } from "./types/adapter-types.ts";
import { FilteredIncident } from "./types/scraper-types.ts";
import {
  filterDisasterPosts,
  matchPostLocations,
  sortPostsByNewest,
} from "./utils/data-filters.ts";

export async function scrapeNews(
  ...adapters: ScraperAdapter[]
): Promise<FilteredIncident[]> {
  const postsBySource = await Promise.all(
    adapters.map((adapter) => adapter.scrape()),
  );
  const filteredPosts = filterDisasterPosts(postsBySource.flat());
  const incidents: FilteredIncident[] = [];

  for (const post of filteredPosts) {
    if (!post.data.postUrl) {
      incidents.push(post);
      continue;
    }

    const details = await fetchPostDetails(post);
    const detailData = {
      ...post.data,
      title: details.data.title,
      published: details.data.published,
      author: details.data.author,
      leader: details.data.leader,
    };
    const enrichedPost: FilteredIncident = {
      ...post,
      data: detailData,
      locations: matchPostLocations(
        { ...post, data: detailData },
        details.data.body,
      ),
    };
    incidents.push(enrichedPost);
  }

  return sortPostsByNewest(incidents);
}
