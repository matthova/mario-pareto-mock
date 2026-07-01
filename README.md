# Claude meets Pareto

An interactive introduction to Pareto fronts, using the **performance**, **price**, and
**latency** of AI models — a mock of
[“Mario meets Pareto”](https://www.mayerowitz.io/blog/mario-meets-pareto) by Antoine Mayerowitz,
with the karts swapped for LLMs.

## Run it locally

The site is fully static (HTML + CSS + JS, D3 from a CDN). Any static file server works.

**With Node (no dependencies to install):**

```sh
npm start          # or: node serve.js
```

Serves on <http://localhost:8613> (set `PORT` to override; if 8613 is busy it
picks the next free port automatically).

**With Python:**

```sh
python3 -m http.server 8613
```

Then open <http://localhost:8613>.

## Files

| File | What it is |
|---|---|
| `index.html` | The article: prose, chart containers, controls |
| `styles.css` | Typography, chart chrome, light/dark palettes |
| `data.js` | The model dataset (23 models, 91 configurations) + Pareto helpers |
| `main.js` | All charts and interactions (D3) |
| `serve.js` | Zero-dependency local static server |

## Data

Numbers are **illustrative** — rounded composites in the style of public leaderboards
(blended $/1M tokens at 3:1 input:output; latency = seconds to first answer token,
including thinking), frozen at a July 2026 snapshot. Effort-ladder variants are modeled,
not measured. Edit `data.js` to refresh them; every chart, front, and the table re-derive
from it.
