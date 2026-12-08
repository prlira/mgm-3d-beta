// =============================================================
// env.example.js  —  template, safe to commit
// Copy this file to js/env.js and paste your own keys there.
// Get a Mapy.com key at https://developer.mapy.com
// =============================================================

export const MAPY_API_KEY = 'PASTE_YOUR_MAPY_API_KEY_HERE';

// MapTiler Cloud key (basemap + 3D terrain). Get one at
// https://cloud.maptiler.com/account/keys/ and limit it to your
// site's address there ("Allowed HTTP origins").
// Leave the placeholder to run without MapTiler (flat Positron map).
export const MAPTILER_API_KEY = 'PASTE_YOUR_MAPTILER_API_KEY_HERE';

// Base URL of our backend (backend/, FastAPI) for Ask AI.
// Leave empty to turn Ask AI answers off.
export const AGENT_API_URL = 'http://127.0.0.1:8000';
