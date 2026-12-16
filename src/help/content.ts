import catalog from "./catalog.json";

/** Snapshot of the public German help center. Article HTML lives in /help/bodies.json. */

export type Category = {
  id: number;
  name: string;
  description: string;
};

export type Section = {
  id: number;
  categoryId: number;
  name: string;
  description: string;
};

export type ArticleMeta = {
  id: number;
  sectionId: number;
  title: string;
};

export const categories = catalog.categories as Category[];
export const sections = catalog.sections as Section[];
export const articles = catalog.articles as ArticleMeta[];

const sectionById = new Map(sections.map((section) => [section.id, section]));
const categoryById = new Map(categories.map((category) => [category.id, category]));
const articleById = new Map(articles.map((article) => [article.id, article]));

export const articleIds = new Set(articles.map((article) => article.id));
export const categoryIds = new Set(categories.map((category) => category.id));

export function findCategory(id: number) {
  return categoryById.get(id);
}

export function findSection(id: number) {
  return sectionById.get(id);
}

export function findArticle(id: number) {
  return articleById.get(id);
}

export function categoryOfSection(section: Section) {
  return categoryById.get(section.categoryId);
}

export function sectionsInCategory(categoryId: number) {
  return sections.filter((section) => section.categoryId === categoryId);
}

export function articlesInSection(sectionId: number) {
  return articles.filter((article) => article.sectionId === sectionId);
}

let bodiesRequest: Promise<Record<string, string>> | null = null;

export function loadArticleBodies() {
  bodiesRequest ??= fetch("/help/bodies.json")
    .then(async (response) => {
      if (!response.ok) throw new Error(`Artikeltexte: HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Artikeltexte haben ein unerwartetes Format");
      }
      return data as Record<string, string>;
    })
    .catch((error: unknown) => {
      bodiesRequest = null;
      throw error;
    });
  return bodiesRequest;
}
