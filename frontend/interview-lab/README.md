# Map style interview lab

A practice page for a map designer technical interview. Open `index.html` through any static server
(`python3 -m http.server` in this folder → http://localhost:8000). On GitHub Pages it is served at `/interview-lab/`.

- **Primer**: match, step, case and interpolate, with a live evaluator that highlights which branch fires.
- **15 exercises**: a broken or weak GL JS style layer, a live before/after map pair, an editor with checks,
  and coaching tabs (concept, what's wrong, say it aloud, be careful, follow-ups, model answer, prompt for Claude).
- **Where I start**: the style built bottom-up in 7 steps, with the code each step adds.
- **How I use Claude**: the six-part brief (reader, scale, data, decision, limits, proof), weak vs strong prompts with critiques, a prompt builder.
- **Mock interview**: random exercise, answers hidden, 3-minute timer.

Everything is local: MapLibre GL JS 5.24.2 (`vendor/`, BSD-3 licence), Noto Sans glyphs (embedded in `fonts.js`, OFL, from protomaps/basemaps-assets),
and a made-up town (`data.js`) whose sources and fields follow the OpenMapTiles schema used by MapTiler tiles. No API key.
