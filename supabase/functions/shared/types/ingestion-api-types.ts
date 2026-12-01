export interface IApiIngestionArticle {
  id: string;
  data: {
    title: string;
    image: string;
    published: string | null;
    author: string;
    leader: string;
    postUrl: string;
  };
  relevanceScore: number;
  matchedCategories: string[];
  matchedKeywords: string[];
  locations: string[];
}

export interface IApiIngestionBody {
  articles: IApiIngestionArticle[];
}

export interface IApiRejectedArticle {
  index: number;
  reason: string;
}

export interface IApiIngestionResponse {
  received: number;
  inserted: number;
  updated: number;
  rejected: IApiRejectedArticle[];
}
