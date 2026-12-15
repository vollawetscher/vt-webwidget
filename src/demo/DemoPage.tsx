import type { FormEvent } from "react";

const CATEGORIES = [
  {
    title: "Was ist Video.Taxi?",
    text: "Live-Übersetzung, Untertitel, Transkripte und Voice-Agents – in Echtzeit, barrierefrei, gehostet in Deutschland.",
    href: "https://support.video.taxi/hc/de/categories/360004712374-Was-ist-Video-Taxi",
  },
  {
    title: "SUMMARIES – Transkription & Zusammenfassungen mit KI",
    text: "Lasse deine Inhalte automatisch transkribieren und zusammenfassen",
    href: "https://support.video.taxi/hc/de/categories/32286407402263-SUMMARIES-Transkription-Zusammenfassungen-mit-KI",
  },
  {
    title: "SPEECH-EVENTS",
    text: "Live-Veranstaltungen in Echtzeit transkribieren, untertiteln und übersetzen.",
    href: "https://support.video.taxi/hc/de/categories/43900209242007-SPEECH-EVENTS",
  },
  {
    title: "SPEECH-MEETINGS",
    text: "Online-Meetings live in verschiedenen Sprachen transkribieren lassen.",
    href: "https://support.video.taxi/hc/de/categories/43900224185367-SPEECH-MEETINGS",
  },
  {
    title: "SPEECH-DIALOG",
    text: "Gespräche in verschiedenen Sprachen führen, ohne die gleiche Sprache zu sprechen.",
    href: "https://support.video.taxi/hc/de/categories/43900230710167-SPEECH-DIALOG",
  },
  {
    title: "SPEECH-TRANSLATOR",
    text: "Live-Dolmetschen von Online-Meetings",
    href: "https://support.video.taxi/hc/de/categories/43900276064535-SPEECH-TRANSLATOR",
  },
  {
    title: "Livestreaming",
    text: "In wenigen Schritten zum eigenen Livestream & Möglichkeiten während des Streams.",
    href: "https://support.video.taxi/hc/de/categories/360004700654-Livestreaming",
  },
  {
    title: "MEDIEN – Videos und Audios",
    text: "Verwalte deine eigenen Medieninhalte mit Video.Taxi",
    href: "https://support.video.taxi/hc/de/categories/360004712414-MEDIEN-Videos-und-Audios",
  },
  {
    title: "Untertitel, Übersetzungen & Voice-Over",
    text: "Live- und VOD-Untertitelung sowie Übersetzungen mit unserer KI",
    href: "https://support.video.taxi/hc/de/categories/360004784854-Untertitel-%C3%9Cbersetzungen-Voice-Over",
  },
  {
    title: "Player-Features von Video.Taxi",
    text: "Hier findest du verschiedene Player-Features, mit denen du den Player für deine Inhalte individuell gestalten kannst.",
    href: "https://support.video.taxi/hc/de/categories/4445953665687-Player-Features-von-Video-Taxi",
  },
  {
    title: "Mediathek",
    text: "Präsentiere deine Inhalte im Netflix-Look. Biete sie frei, gegen Email oder Geld an.",
    href: "https://support.video.taxi/hc/de/categories/4418574739607-Mediathek",
  },
  {
    title: "Pay per View – Zugangscodes",
    text: "Monetarisiere deine Livestreams und Videos",
    href: "https://support.video.taxi/hc/de/categories/360004712454-Pay-per-View-Zugangscodes",
  },
] as const;

export function DemoPage() {
  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const query = String(data.get("query") ?? "").trim();
    const url = new URL("https://support.video.taxi/hc/de/search");
    if (query) url.searchParams.set("query", query);
    window.location.href = url.toString();
  };

  return (
    <>
      <a className="hc-skip" href="#main-content">
        Zum Hauptinhalt gehen
      </a>
      <header className="hc-header">
        <a className="hc-brand" href="https://support.video.taxi/hc/de">
          <img src="/brand/logo.svg" alt="Video.Taxi Hilfe" />
        </a>
        <nav className="hc-nav" aria-label="Hilfe-Center">
          <a href="https://support.video.taxi/hc/de/requests/new">Anfrage einreichen</a>
          <a href="https://support.video.taxi/hc/de/signin?return_to=https%3A%2F%2Fsupport.video.taxi%2Fhc%2Fde">
            Anmelden
          </a>
        </nav>
      </header>
      <section className="hc-hero" aria-label="Suche">
        <div className="hc-hero-inner">
          <h1>Video.Taxi Hilfe</h1>
          <form className="hc-search" role="search" onSubmit={onSearch}>
            <label className="hc-sr" htmlFor="hc-query">
              Suche
            </label>
            <input id="hc-query" name="query" type="search" placeholder="Suchen" />
          </form>
        </div>
      </section>
      <main id="main-content" className="hc-main">
        <h2>Kategorien</h2>
        <ul className="hc-grid">
          {CATEGORIES.map((category) => (
            <li key={category.href}>
              <a href={category.href}>
                <strong>{category.title}</strong>
                <span>{category.text}</span>
              </a>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
