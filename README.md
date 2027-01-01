# Video.Taxi Hilfe

Deutsches Hilfe-Center mit dem Text-Chat unten rechts. Die Startseite ersetzt [support.video.taxi/hc/de](https://support.video.taxi/hc/de): sie zeigt dieselben Kategorien mit Titel und Kurzbeschreibung. Jede Kategorie führt zu einer Artikelliste, jeder Artikel zeigt den öffentlich lesbaren Text. Die Texte stammen aus dem öffentlichen Zendesk-Hilfe-Center (`/api/v2/help_center/de`, Stand 16. Dezember 2026) und werden mit dieser Seite ausgeliefert. Artikeltexte werden nicht erfunden.

Die Oberfläche nutzt die Farben, die Schrift und das VIDEO.TAXI-Zeichen. Die Akzentfarbe ist Orange `#EF9300`. Es ist kein ElevenLabs-Standard-Widget.

Der Chat bleibt per Text bedienbar und kann zusätzlich zuhören und sprechen, auf Deutsch, mit dem Hilfe-Agenten `agent_9001m9xj8r9wf4qvt4mthjmtqd43`. Im Widget schalten **Frau** und **Mann** die Stimme um (Rachel `21m00Tcm4TlvDq8ikWAM`, Eric `cjVigY5qzO86Huf0OWal`). Die Verbindung läuft über die EU-Residency:

- React-SDK: `serverLocation: "eu-residency"` (das SDK verbindet sich mit `wss://api.eu.residency.elevenlabs.io`)
- Signierte URL, nur auf dem Server: `GET https://api.eu.residency.elevenlabs.io/v1/convai/conversation/get-signed-url`

Im Browser liegt keine API-Schlüssel, nur die öffentliche Agent-ID.

## Lokal starten

Voraussetzungen: Node.js 22.

```bash
npm install
cp .env.example .env
npm run dev
```

Die Vorschau liegt auf [http://127.0.0.1:5173](http://127.0.0.1:5173). Der Launcher **Hilfe** sitzt unten rechts.

Produktion bauen und das Hilfe-Center ausliefern:

```bash
npm run build
npm start
```

`npm start` dient `dist/` und `GET /api/signed-url`. Der Prozess hört auf `0.0.0.0` und dem Port aus `PORT` (Standard `4173`), damit Coolify ihn per Proxy erreicht. Lokal öffnest du [http://127.0.0.1:4173](http://127.0.0.1:4173).

Ausgeliefert wird:

- `/` – Kategorien und der Chat-Launcher **Hilfe**
- `/kategorie/<id>` – Abschnitte und Artikeltitel der Kategorie
- `/artikel/<id>` – übernommener Artikeltext
- `/suche?query=` – Suche in Titeln und Artikeltexten
- `/embed.html`, `/embed.js`, `/einbinden.html` – Einbindung des Chats
- `GET /api/signed-url` – signierte WebSocket-URL

Adressen ohne Dateiendung fallen auf `index.html` zurück, damit Kategorie- und Artikelseiten direkt aufrufbar sind. Die Artikel-HTML liegt als Snapshot in `public/help/bodies.json`, die Übersicht in `src/help/catalog.json`.

## Umgebungsvariable

| Variable | Wo | Zweck |
| --- | --- | --- |
| `ELEVENLABS_API_KEY` | Server (`.env`, nicht `VITE_`) | EU-Schlüssel von [eu.residency.elevenlabs.io](https://eu.residency.elevenlabs.io). Wird nur gelesen, um eine signierte WebSocket-URL zu erzeugen. |

Ohne Schlüssel antwortet `/api/signed-url` mit HTTP 503. Das Widget fällt dann auf die öffentliche Agent-ID zurück. In dieser Umgebung war `ELEVENLABS_API_KEY` nicht gesetzt, eine signierte URL wurde nicht erzeugt, und die Text-Sitzung lief trotzdem über die öffentliche Agent-ID auf `wss://api.eu.residency.elevenlabs.io`. Sobald der Agent Authentifizierung verlangt, startet ohne Schlüssel keine Sitzung. Lege den Schlüssel dann in `.env` ab und starte den Server neu. Den Schlüssel nicht committen.

Die Sitzung startet als Text. **Stimme starten** schaltet Mikrofon und gesprochene Antworten ein; nur dieser Knopf fragt das Mikrofon ab. **Frau** und **Mann** gelten, sobald die Stimme an ist. Voreingestellt ist **Mann** (Eric). Lehnt der Browser das Mikrofon ab oder fehlt das Gerät, bleibt der Textchat nutzbar und der Hinweis „Mikrofon nicht verfügbar. Du kannst weiter schreiben.“ **Anmelden** und **Anfrage einreichen** bleiben sichtbar und erklären, dass beides noch gebaut werden muss.

Der Chat öffnet sich mit der festen Begrüßung und den Vorschlägen, ohne eine ElevenLabs-Sitzung anzulegen. Die Sitzung startet erst mit der ersten Nachricht, einem Vorschlag oder mit **Stimme starten**. Eine vor dem Verbindungsaufbau gesendete Nachricht bleibt in der Warteschlange und geht raus, sobald die Verbindung steht. Schließen beendet die Sitzung. Nach 10 Minuten ohne gesendete Nachricht, Tippen oder Antwort endet die Sitzung ebenfalls; der Verlauf bleibt sichtbar, und der Status sagt, dass das Gespräch wegen Inaktivität beendet wurde. Die nächste Nachricht oder **Stimme starten** beginnt dann eine neue Sitzung.

## Auf support.video.taxi einbetten

Das Widget als iframe einbinden, damit das Zendesk-CSS es nicht überschreibt. Auf dem Host, der dieses Projekt ausliefert:

```html
<script src="https://<host>/embed.js"></script>
```

Das Script hängt einen iframe auf `/embed.html` unten rechts an. Auf schmalen Bildschirmen öffnet sich der Chat über die ganze Fläche. `embed.js` ohne `defer` oder `async` einbinden, damit es das eigene Script-Element findet. Ein nachgeladenes Script wird ebenfalls erkannt.

Der iframe spricht nur mit seinem eigenen Host. Der API-Schlüssel bleibt dort. Auf der Hilfe-Seite selbst ist kein Schlüssel nötig.

`https://<host>/` ist das Hilfe-Center mit demselben Chat. `https://<host>/einbinden.html` zeigt nur die Script-Einbindung.

## Skripte

- `npm run dev` – Vite mit `/api/signed-url`
- `npm run build` – Typecheck und Produktionsbuild (`index.html` und `embed.html`)
- `npm start` – statische Dateien plus Signatur-Route, gebunden an `0.0.0.0` und `PORT`
- `npm run preview` – Vite-Preview, ebenfalls mit Signatur-Route
