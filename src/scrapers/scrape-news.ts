import type { FilteredIncident } from "../types/posts";
import {
	filterDisasterPosts,
	matchPostLocations,
	sortPostsByNewest,
} from "../utils/data-filters";
import { scraperAdapters } from "./adapters";
import { fetchPostDetails } from "./post-details";

export async function scrapeNews(): Promise<FilteredIncident[]> {
	const postsBySource = await Promise.all(
		scraperAdapters.map((adapter) => adapter.scrape()),
	);
	const filteredPosts = filterDisasterPosts(postsBySource.flat());
	const incidents: FilteredIncident[] = [];

	for (const post of filteredPosts) {
		if (!post.data.postUrl) {
			incidents.push(post);
			continue;
		}

		const details = await fetchPostDetails(post);
		incidents.push({
			...post,
			locations: matchPostLocations(post, details.data.body),
		});
	}

	return sortPostsByNewest(incidents);
}
