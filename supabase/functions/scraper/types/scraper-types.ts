export interface BodyBlock {
  type: "text" | "subtitle";
  value: string;
}

export interface ScrapedPost {
  id: string;
  data: {
    image: string;
    title: string;
    published: Date | null;
    author: string;
    leader: string;
    postUrl: string;
  };
}

export interface ArticleContent {
  title: string;
  published: Date | null;
  author: string;
  leader: string;
  body: BodyBlock[];
}

export interface FilteredIncident extends ScrapedPost {
  relevanceScore: number;
  matchedCategories: string[];
  matchedKeywords: string[];
  locations: string[];
}

export interface DetailedScrapedPost extends ScrapedPost {
  data: ScrapedPost["data"] & Pick<ArticleContent, "body">;
}
