# Video.Taxi Hilfe-Chat

Einbettbarer Text-Chat für das Hilfe-Center [support.video.taxi/hc/de](https://support.video.taxi/hc/de). Die Oberfläche nutzt die Farben, die Schrift und das VIDEO.TAXI-Zeichen des Hilfe-Centers. Es ist kein ElevenLabs-Standard-Widget.

Der Chat spricht nur Text, auf Deutsch, mit dem Hilfe-Agenten `agent_9001m9xj8r9wf4qvt4mthjmtqd43`. Die Verbindung läuft über die EU-Residency:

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

Produktion bauen und mit der API-Route ausliefern:

```bash
npm run build
npm start
```

`npm start` dient `dist/` und `GET /api/signed-url` auf [http://127.0.0.1:4173](http://127.0.0.1:4173). Den Port setzt du mit `PORT`.

## Umgebungsvariable

| Variable | Wo | Zweck |
| --- | --- | --- |
| `ELEVENLABS_API_KEY` | Server (`.env`, nicht `VITE_`) | EU-Schlüssel von [eu.residency.elevenlabs.io](https://eu.residency.elevenlabs.io). Wird nur gelesen, um eine signierte WebSocket-URL zu erzeugen. |

Ohne Schlüssel antwortet `/api/signed-url` mit HTTP 503. Das Widget fällt dann auf die öffentliche Agent-ID zurück. In dieser Umgebung war `ELEVENLABS_API_KEY` nicht gesetzt, eine signierte URL wurde nicht erzeugt, und die Text-Sitzung lief trotzdem über die öffentliche Agent-ID auf `wss://api.eu.residency.elevenlabs.io`. Sobald der Agent Authentifizierung verlangt, startet ohne Schlüssel keine Sitzung. Lege den Schlüssel dann in `.env` ab und starte den Server neu. Den Schlüssel nicht committen.

Damit der Chat erzwungen text-only startet, muss der Agent das Conversation-Override `textOnly` erlauben oder selbst auf Text-only stehen. Die Oberfläche fragt nie nach dem Mikrofon.

## Auf support.video.taxi einbetten

Das Widget als iframe einbinden, damit das Zendesk-CSS es nicht überschreibt. Auf dem Host, der dieses Projekt ausliefert:

```html
<script src="https://<host>/embed.js"></script>
```

Das Script hängt einen iframe auf `/embed.html` unten rechts an. Auf schmalen Bildschirmen öffnet sich der Chat über die ganze Fläche. `embed.js` ohne `defer` oder `async` einbinden, damit es das eigene Script-Element findet. Ein nachgeladenes Script wird ebenfalls erkannt.

Der iframe spricht nur mit seinem eigenen Host. Der API-Schlüssel bleibt dort. Auf der Hilfe-Seite selbst ist kein Schlüssel nötig.

Alternativ die gebaute Seite direkt verlinken: `https://<host>/` zeigt das Hilfe-Center mit demselben Chat. `https://<host>/einbinden.html` zeigt nur die Script-Einbindung.

## Skripte

- `npm run dev` – Vite mit `/api/signed-url`
- `npm run build` – Typecheck und Produktionsbuild (`index.html` und `embed.html`)
- `npm start` – statische Dateien plus Signatur-Route
- `npm run preview` – Vite-Preview, ebenfalls mit Signatur-Route
