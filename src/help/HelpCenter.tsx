import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  articleIds,
  articles,
  articlesInSection,
  categories,
  categoryIds,
  categoryOfSection,
  findArticle,
  findCategory,
  findSection,
  loadArticleBodies,
  sectionsInCategory,
  type ArticleMeta,
} from "./content";
import { articlePlainText, sanitizeArticleHtml } from "./sanitize";

type Route =
  | { name: "home" }
  | { name: "category"; id: number }
  | { name: "article"; id: number }
  | { name: "search"; query: string }
  | { name: "missing" };

function parseRoute(pathname: string, search: string): Route {
  const category = pathname.match(/^\/kategorie\/(\d+)\/?$/);
  if (category) return { name: "category", id: Number(category[1]) };
  const article = pathname.match(/^\/artikel\/(\d+)\/?$/);
  if (article) return { name: "article", id: Number(article[1]) };
  if (pathname === "/suche" || pathname === "/suche/") {
    return { name: "search", query: new URLSearchParams(search).get("query")?.trim() ?? "" };
  }
  if (pathname === "/") return { name: "home" };
  return { name: "missing" };
}

function useRoute() {
  const [href, setHref] = useState(() => window.location.pathname + window.location.search);
  useEffect(() => {
    const sync = () => setHref(window.location.pathname + window.location.search);
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const url = new URL(href, window.location.origin);
  return parseRoute(url.pathname, url.search);
}

function go(href: string) {
  const next = new URL(href, window.location.origin);
  const target = next.pathname + next.search;
  if (target !== window.location.pathname + window.location.search) {
    window.history.pushState(null, "", target);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  window.scrollTo(0, 0);
}

function onDocumentClick(event: globalThis.MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const anchor = (event.target as Element | null)?.closest?.("a");
  if (!anchor) return;
  if (anchor.target && anchor.target !== "_self") return;
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#") || /^(mailto:|https?:)/i.test(href)) return;
  event.preventDefault();
  go(href);
}

function Shell({ children, searchQuery }: { children: ReactNode; searchQuery?: string }) {
  const [pending, setPending] = useState<null | "login" | "request">(null);
  const pendingText =
    pending === "login"
      ? "Anmelden muss noch gebaut werden. Eine Anmeldung gibt es hier noch nicht."
      : "Anfrage einreichen muss noch gebaut werden. Ein Formular für Anfragen gibt es hier noch nicht.";

  return (
    <>
      <a className="hc-skip" href="#main-content">
        Zum Hauptinhalt gehen
      </a>
      <header className="hc-header">
        <a className="hc-brand" href="/">
          <img src="/brand/logo.svg" alt="Video.Taxi Hilfe" />
        </a>
        <nav className="hc-nav" aria-label="Hilfe-Center">
          <a
            href="https://support.video.taxi/hc/de/requests/new"
            onClick={(event) => {
              event.preventDefault();
              setPending("request");
            }}
          >
            Anfrage einreichen
          </a>
          <a
            href="https://support.video.taxi/hc/de/signin?return_to=https%3A%2F%2Fsupport.video.taxi%2Fhc%2Fde"
            onClick={(event) => {
              event.preventDefault();
              setPending("login");
            }}
          >
            Anmelden
          </a>
        </nav>
      </header>
      {pending ? (
        <div className="hc-pending" role="status">
          <p>{pendingText}</p>
          <button type="button" onClick={() => setPending(null)}>
            Hinweis schließen
          </button>
        </div>
      ) : null}
      {searchQuery !== undefined ? (
        <div className="hc-searchbar">
          <SearchForm key={searchQuery} query={searchQuery} />
        </div>
      ) : null}
      {children}
    </>
  );
}

function SearchForm({ query, labelledBy }: { query?: string; labelledBy?: string }) {
  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = String(data.get("query") ?? "").trim();
    go(next ? `/suche?query=${encodeURIComponent(next)}` : "/suche");
  };

  return (
    <form className="hc-search" role="search" onSubmit={onSearch}>
      <label className="hc-sr" htmlFor="hc-query">
        Suche
      </label>
      <input
        id="hc-query"
        name="query"
        type="search"
        placeholder="Suchen"
        defaultValue={query ?? ""}
        aria-labelledby={labelledBy}
      />
    </form>
  );
}

function Home() {
  return (
    <Shell>
      <section className="hc-hero" aria-label="Suche">
        <div className="hc-hero-inner">
          <h1 id="hc-hero-title">Video.Taxi Hilfe</h1>
          <SearchForm labelledBy="hc-hero-title" />
        </div>
      </section>
      <main id="main-content" className="hc-main">
        <h2>Kategorien</h2>
        <ul className="hc-grid">
          {categories.map((category) => (
            <li key={category.id}>
              <a href={`/kategorie/${category.id}`}>
                <strong>{category.name}</strong>
                <span>{category.description}</span>
              </a>
            </li>
          ))}
        </ul>
      </main>
    </Shell>
  );
}

function Crumb({ current }: { current: string }) {
  return (
    <nav className="hc-crumb" aria-label="Brotkrumen">
      <a href="/">Hilfe</a>
      <span aria-hidden="true">/</span>
      <span>{current}</span>
    </nav>
  );
}

function ArticleLinkList({ items }: { items: ArticleMeta[] }) {
  if (items.length === 0) return <p>In diesem Abschnitt sind keine öffentlichen Artikel.</p>;
  return (
    <ul className="hc-articles">
      {items.map((article) => (
        <li key={article.id}>
          <a href={`/artikel/${article.id}`}>{article.title}</a>
        </li>
      ))}
    </ul>
  );
}

function CategoryPage({ id }: { id: number }) {
  const category = findCategory(id);
  if (!category) {
    return (
      <Missing
        title="Diese Kategorie gibt es nicht"
        text="Die Kategorie ist im öffentlichen Hilfe-Center nicht vorhanden."
      />
    );
  }
  const groups = sectionsInCategory(category.id)
    .map((section) => ({ section, items: articlesInSection(section.id) }))
    .filter((group) => group.items.length > 0);

  return (
    <Shell searchQuery="">
      <main id="main-content" className="hc-main hc-narrow">
        <Crumb current={category.name} />
        <h1>{category.name}</h1>
        {category.description ? <p className="hc-lead">{category.description}</p> : null}
        {groups.length === 0 ? (
          <p>In dieser Kategorie sind keine öffentlichen Artikel.</p>
        ) : (
          groups.map(({ section, items }) => (
            <section key={section.id} className="hc-section" aria-labelledby={`section-${section.id}`}>
              <h2 id={`section-${section.id}`}>{section.name}</h2>
              {section.description ? <p className="hc-lead">{section.description}</p> : null}
              <ArticleLinkList items={items} />
            </section>
          ))
        )}
      </main>
    </Shell>
  );
}

function ArticlePage({ id }: { id: number }) {
  const article = findArticle(id);
  const section = article ? findSection(article.sectionId) : undefined;
  const category = section ? categoryOfSection(section) : undefined;
  const [body, setBody] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!article) return;
    let cancelled = false;
    setBody(undefined);
    setFailed(false);
    loadArticleBodies()
      .then((all) => {
        if (cancelled) return;
        const html = all[String(article.id)];
        setBody(typeof html === "string" ? html : null);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [article]);

  const safeHtml = useMemo(() => {
    if (!body) return "";
    return sanitizeArticleHtml(body, { articles: articleIds, categories: categoryIds });
  }, [body]);

  if (!article) {
    return (
      <Missing
        title="Diesen Artikel gibt es nicht"
        text="Der Artikel ist im öffentlichen Hilfe-Center nicht vorhanden."
      />
    );
  }

  return (
    <Shell searchQuery="">
      <main id="main-content" className="hc-main hc-article">
        <nav className="hc-crumb" aria-label="Brotkrumen">
          <a href="/">Hilfe</a>
          {category ? (
            <>
              <span aria-hidden="true">/</span>
              <a href={`/kategorie/${category.id}`}>{category.name}</a>
            </>
          ) : null}
          <span aria-hidden="true">/</span>
          <span>{article.title}</span>
        </nav>
        <h1>{article.title}</h1>
        {failed ? <p>Der Artikeltext konnte nicht geladen werden.</p> : null}
        {!failed && body === undefined ? <p>Artikel wird geladen …</p> : null}
        {!failed && body === null ? <p>Für diesen Artikel liegt kein öffentlicher Text vor.</p> : null}
        {!failed && safeHtml ? (
          <div className="hc-prose" dangerouslySetInnerHTML={{ __html: safeHtml }} />
        ) : null}
      </main>
    </Shell>
  );
}

function SearchPage({ query }: { query: string }) {
  const [bodies, setBodies] = useState<Record<string, string> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadArticleBodies()
      .then((all) => {
        if (!cancelled) setBodies(all);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const matches = useMemo(() => {
    const needle = query.toLocaleLowerCase("de");
    if (!needle) return [];
    return articles.filter((article) => {
      const section = findSection(article.sectionId);
      const category = section ? categoryOfSection(section) : undefined;
      const titleHay = [article.title, section?.name, category?.name]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("de");
      if (titleHay.includes(needle)) return true;
      if (!bodies) return false;
      const html = bodies[String(article.id)];
      if (!html) return false;
      return articlePlainText(html).toLocaleLowerCase("de").includes(needle);
    });
  }, [bodies, query]);

  return (
    <Shell>
      <main id="main-content" className="hc-main hc-narrow">
        <h1>Suche</h1>
        <SearchForm key={query} query={query} />
        {!query ? <p>Gib einen Suchbegriff ein.</p> : null}
        {query && !bodies && !failed ? <p>Suche läuft …</p> : null}
        {query && failed ? (
          <p>Die Volltextsuche ist gerade nicht verfügbar. Es werden Titel durchsucht.</p>
        ) : null}
        {query && (bodies || failed) ? (
          matches.length === 0 ? (
            <p>Keine Artikel zu „{query}“.</p>
          ) : (
            <>
              <p>{matches.length} Artikel</p>
              <ul className="hc-results">
                {matches.map((article) => {
                  const section = findSection(article.sectionId);
                  const category = section ? categoryOfSection(section) : undefined;
                  return (
                    <li key={article.id}>
                      <a href={`/artikel/${article.id}`}>{article.title}</a>
                      {category ? (
                        <span>
                          {category.name}
                          {section ? ` · ${section.name}` : ""}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )
        ) : null}
      </main>
    </Shell>
  );
}

function Missing({ title, text }: { title: string; text: string }) {
  return (
    <Shell>
      <main id="main-content" className="hc-main hc-narrow">
        <h1>{title}</h1>
        <p>{text}</p>
        <p>
          <a href="/">Zur Übersicht</a>
        </p>
      </main>
    </Shell>
  );
}

export function HelpCenter() {
  const route = useRoute();

  useEffect(() => {
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, []);

  useEffect(() => {
    let title = "Video.Taxi Hilfe";
    if (route.name === "category") {
      title = `${findCategory(route.id)?.name ?? "Kategorie"} – Video.Taxi Hilfe`;
    } else if (route.name === "article") {
      title = `${findArticle(route.id)?.title ?? "Artikel"} – Video.Taxi Hilfe`;
    } else if (route.name === "search") {
      title = "Suche – Video.Taxi Hilfe";
    } else if (route.name === "missing") {
      title = "Nicht gefunden – Video.Taxi Hilfe";
    }
    document.title = title;
  }, [route]);

  if (route.name === "home") return <Home />;
  if (route.name === "category") return <CategoryPage id={route.id} />;
  if (route.name === "article") return <ArticlePage id={route.id} />;
  if (route.name === "search") return <SearchPage query={route.query} />;
  return (
    <Missing title="Diese Seite gibt es nicht" text="Die Adresse gehört nicht zum Hilfe-Center." />
  );
}
