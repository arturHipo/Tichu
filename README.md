# Drachenstich

Kartenspiel nach Tichu-Regeln als Web-App: gegen den Computer, zu mehreren an einem iPhone oder online.

- `index.html`: Aufbau, Aussehen und Kartenbilder
- `engine.js`: Regeln und Computergegner
- `app.js`: Bedienung und Online-Tisch
- `test.js`: Regeltests, starten mit `node test.js`

Lokal starten: `python3 -m http.server`, dann `http://localhost:8000` öffnen.
Der Online-Modus nutzt den Datenspeicher von Claude und läuft nur in der dort veröffentlichten Version.
