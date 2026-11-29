import { compareDesc } from "date-fns";
import {
  KEYWORD_RULES,
  NEGATIVE_KEYWORDS,
  PIURA_LOCATIONS,
} from "../constants/keywords.ts";
import {
  BodyBlock,
  FilteredIncident,
  ScrapedPost,
} from "../types/scraper-types.ts";
import { normalize } from "./text-parse.ts";

export function filterDisasterPosts(
  posts: ScrapedPost[],
  minScore = 3,
): FilteredIncident[] {
  const results: FilteredIncident[] = [];

  for (const post of posts) {
    // Analizamos tanto el título como la bajada (leader)
    const fullText = normalize(`${post.data.title} ${post.data.leader}`);

    let score = 0;
    const matchedCategories = new Set<string>();
    const matchedKeywords = new Set<string>();

    // Evaluar coincidencias positivas usando límites de palabra (\b) para evitar falsos positivos
    for (const [category, rule] of Object.entries(KEYWORD_RULES)) {
      for (const kw of rule.patterns) {
        const regex = new RegExp(`\\b${kw}\\b`, "i");
        if (regex.test(fullText)) {
          score += rule.weight;
          matchedCategories.add(category);
          matchedKeywords.add(kw);
        }
      }
    }

    // Penalizar ruido evidente
    for (const negKw of NEGATIVE_KEYWORDS) {
      const regex = new RegExp(`\\b${negKw}\\b`, "i");
      if (regex.test(fullText)) {
        score -= 5;
      }
    }

    if (score >= minScore) {
      results.push({
        ...post,
        relevanceScore: score,
        matchedCategories: Array.from(matchedCategories),
        matchedKeywords: Array.from(matchedKeywords),
        locations: matchPostLocations(post),
      });
    }
  }

  // Ordenar de mayor a menor criticidad/relevancia
  return results.sort((a, b) => b.relevanceScore - a.relevanceScore);
}

export function matchPostLocations(
  post: ScrapedPost,
  body: BodyBlock[] = [],
): string[] {
  const locationText = normalizeLocationText(
    [
      post.data.title,
      post.data.leader,
      ...body.map((block) => block.value),
    ].join(" "),
  );
  const searchableText = ` ${locationText} `;

  const locations = [
    ...new Set(
      PIURA_LOCATIONS.filter((location) => {
        const normalizedLocation = normalizeLocationText(location);
        return searchableText.includes(` ${normalizedLocation} `);
      }),
    ),
  ];

  return locations.length > 0 ? locations : ["piura"];
}

function normalizeLocationText(text: string): string {
  return normalize(text).replace(/[^a-z0-9]+/g, " ").trim();
}

export function sortPostsByNewest<T extends FilteredIncident>(posts: T[]): T[] {
  return [...posts].sort((a, b) => {
    const dateA = a.data.published ?? new Date(0);
    const dateB = b.data.published ?? new Date(0);

    const dateComparison = compareDesc(dateA, dateB);
    if (dateComparison !== 0) {
      return dateComparison;
    }

    // Desempate por ID numérico del post si son del mismo día
    const idNumA = parseInt(a.id.replace(/\D/g, ""), 10) || 0;
    const idNumB = parseInt(b.id.replace(/\D/g, ""), 10) || 0;
    return idNumB - idNumA;
  });
}
