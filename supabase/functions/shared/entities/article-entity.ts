export interface IArticleEntity {
  id: string;
  title: string;
  leader: string;
  image_url: string;
  published_at: Date | null;
  author: string | null;
  status: string;
  external_id: string;
  created_at: Date;
  post_url: string;
}
