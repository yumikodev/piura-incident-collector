import { compareDesc } from "date-fns";
import AhoCorasick from "modern-ahocorasick";
import {
  KEYWORD_RULES,
  NEGATIVE_KEYWORDS,
  PIURA_LOCATIONS,
} from "../constants/keywords.ts";
import {
  BodyBlock,
  DetailedScrapedPost,
  FilteredIncident,
  ScrapedPost,
} from "../types/scraper-types.ts";
import { normalize } from "./text-parse.ts";

type KeywordEntry =
  | {
    kind: "positive";
    keyword: string;
    pattern: string;
    category: string;
    weight: number;
  }
  | {
    kind: "negative";
    keyword: string;
    pattern: string;
  };

const KEYWORD_ENTRIES: KeywordEntry[] = [
  ...Object.entries(KEYWORD_RULES).flatMap(([category, rule]) =>
    rule.patterns.map((keyword) => ({
      kind: "positive" as const,
      keyword,
      pattern: normalize(keyword),
      category,
      weight: rule.weight,
    }))
  ),
  ...NEGATIVE_KEYWORDS.map((keyword) => ({
    kind: "negative" as const,
    keyword,
    pattern: normalize(keyword),
  })),
];

function isAsciiWordCharacterAt(text: string, index: number): boolean {
  if (index < 0 || index >= text.length) return false;
  const code = text.charCodeAt(index);
  return (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95;
}

function hasWordBoundaries(text: string, start: number, end: number): boolean {
  return isAsciiWordCharacterAt(text, start - 1) !==
      isAsciiWordCharacterAt(text, start) &&
    isAsciiWordCharacterAt(text, end - 1) !==
      isAsciiWordCharacterAt(text, end);
}

const KEYWORD_MATCHER = new AhoCorasick(
  KEYWORD_ENTRIES.map(({ pattern }) => pattern),
);

function normalizeLocationText(text: string): string {
  return normalize(text).replace(/[^a-z0-9]+/g, " ").trim();
}

const NORMALIZED_PIURA_LOCATIONS = PIURA_LOCATIONS.map(normalizeLocationText);
const PIURA_LOCATION_MATCHER = new AhoCorasick(NORMALIZED_PIURA_LOCATIONS);

export function filterDisasterPosts(
  posts: DetailedScrapedPost[],
  minScore = 3,
): FilteredIncident[] {
  const results: FilteredIncident[] = [];

  for (const post of posts) {
    const titleText = normalize(post.data.title);
    const headlineText = normalize(
      `${post.data.title} ${post.data.leader}`,
    );
    const fullText = normalize(
      `${headlineText} - ${post.data.body.map((b) => b.value).join(" ")}`,
    );

    let score = 0;
    let headlineScore = 0;
    let hasHeadlineDisasterSignal = false;
    let hasTitleElNinoSignal = false;
    const matchedCategories = new Set<string>();
    const matchedKeywords = new Set<string>();

    const matchedTitlePatterns = new Uint8Array(KEYWORD_ENTRIES.length);
    for (const match of KEYWORD_MATCHER.iterate(titleText)) {
      if (hasWordBoundaries(titleText, match.start, match.end)) {
        matchedTitlePatterns[match.patternIndex] = 1;
      }
    }

    const matchedHeadlinePatterns = new Uint8Array(KEYWORD_ENTRIES.length);
    for (const match of KEYWORD_MATCHER.iterate(headlineText)) {
      if (hasWordBoundaries(headlineText, match.start, match.end)) {
        matchedHeadlinePatterns[match.patternIndex] = 1;
      }
    }

    const matchedPatterns = new Uint8Array(KEYWORD_ENTRIES.length);
    for (const match of KEYWORD_MATCHER.iterate(fullText)) {
      if (hasWordBoundaries(fullText, match.start, match.end)) {
        matchedPatterns[match.patternIndex] = 1;
      }
    }

    for (let index = 0; index < matchedPatterns.length; index++) {
      if (matchedPatterns[index] === 0) continue;

      const entry = KEYWORD_ENTRIES[index];
      if (entry.kind === "negative") {
        score -= 5;
        if (matchedHeadlinePatterns[index] === 1) headlineScore -= 5;
      } else {
        score += entry.weight;
        if (matchedHeadlinePatterns[index] === 1) {
          headlineScore += entry.weight;
          if (entry.category !== "FENOMENO_NINO") {
            hasHeadlineDisasterSignal = true;
          }
        }
        if (
          entry.category === "FENOMENO_NINO" &&
          matchedTitlePatterns[index] === 1
        ) {
          hasTitleElNinoSignal = true;
        }
        matchedCategories.add(entry.category);
        matchedKeywords.add(entry.keyword);
      }
    }

    if (
      score >= minScore &&
      headlineScore >= minScore &&
      (hasHeadlineDisasterSignal || hasTitleElNinoSignal)
    ) {
      const { body, ...data } = post.data;

      results.push({
        id: post.id,
        data,
        relevanceScore: score,
        matchedCategories: Array.from(matchedCategories),
        matchedKeywords: Array.from(matchedKeywords),
        locations: matchPostLocations(post, body),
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
  const matchedLocations = new Uint8Array(PIURA_LOCATIONS.length);

  for (const match of PIURA_LOCATION_MATCHER.iterate(searchableText)) {
    if (
      searchableText[match.start - 1] === " " &&
      searchableText[match.end] === " "
    ) {
      matchedLocations[match.patternIndex] = 1;
    }
  }

  const locations = [
    ...new Set(
      PIURA_LOCATIONS.filter((_, index) => matchedLocations[index] === 1),
    ),
  ];

  return locations.length > 0 ? locations : ["piura"];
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
