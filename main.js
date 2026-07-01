/* ==========================================================
   Claude meets Pareto — charts & interactions
   ========================================================== */

const labColor = lab => `var(--lab-${lab})`;
const byId = Object.fromEntries(MODELS.map(m => [m.id, m]));
const KEYS3 = ["intel", "cost", "latency"];

const FRONT_3D = new Set(paretoFront(MODELS, KEYS3).map(m => m.id));

/* ---------- tooltip ---------- */

const tipEl = document.getElementById("tooltip");

function showTip(d, cx, cy, extra) {
  tipEl.replaceChildren();
  const name = document.createElement("div");
  name.className = "tt-name";
  const key = document.createElement("span");
  key.className = "tt-key";
  key.style.background = labColor(d.lab);
  name.append(key, document.createTextNode(d.name));
  tipEl.append(name);
  for (const k of KEYS3) {
    const row = document.createElement("div");
    row.className = "tt-row";
    const kk = document.createElement("span");
    kk.className = "k";
    kk.textContent = METRICS[k].label;
    const vv = document.createElement("span");
    vv.className = "v";
    vv.textContent = METRICS[k].fmt(d[k]);
    row.append(kk, vv);
    tipEl.append(row);
  }
  if (extra) {
    const e = document.createElement("div");
    e.className = "tt-dom";
    e.textContent = extra;
    tipEl.append(e);
  }
  tipEl.classList.add("visible");
  const r = tipEl.getBoundingClientRect();
  let x = cx + 16, y = cy - r.height / 2;
  if (x + r.width > window.innerWidth - 8) x = cx - r.width - 16;
  y = Math.max(8, Math.min(window.innerHeight - r.height - 8, y));
  tipEl.style.left = x + "px";
  tipEl.style.top = y + "px";
}
const hideTip = () => tipEl.classList.remove("visible");

/* ---------- scales & axes ---------- */

function metricScale(key, data, range) {
  const vals = data.map(d => d[key]);
  const m = METRICS[key];
  if (m.scale === "log") {
    const lo = d3.min(vals), hi = d3.max(vals);
    return d3.scaleLog().domain([lo / 1.6, hi * 1.6]).range(range);
  }
  const lo = d3.min(vals), hi = d3.max(vals);
  const pad = (hi - lo) * 0.09;
  return d3.scaleLinear().domain([lo - pad, hi + pad]).range(range);
}

function logTicks(scale) {
  const [lo, hi] = scale.domain();
  const cands = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  return cands.filter(t => t >= lo && t <= hi);
}

function fmtTick(key) {
  return v => {
    if (key === "cost") return v >= 1 ? "$" + v : "$" + v;
    if (key === "latency") return v + "s";
    return v;
  };
}

function axisTitle(key, short) {
  const m = METRICS[key];
  const arrow = m.better === "higher" ? "higher is better →" : "← lower is better";
  if (short) return `${m.label} — ${arrow}`;
  return `${m.label} (${m.unit}) — ${arrow}`;
}

/* ---------- generic scatter ---------- */

function drawScatter(container, data, opts) {
  const el = typeof container === "string" ? document.querySelector(container) : container;
  el.replaceChildren();
  const width = el.clientWidth || 700;
  const height = opts.height || Math.min(460, Math.max(340, width * 0.58));
  const margin = { top: 14, right: 30, bottom: 46, left: 52 };
  const iw = width - margin.left - margin.right;
  const ih = height - margin.top - margin.bottom;

  const xKey = opts.x, yKey = opts.y;
  const x = metricScale(xKey, opts.domainData || data, [0, iw]);
  const y = metricScale(yKey, opts.domainData || data, [ih, 0]);

  const svg = d3.select(el).append("svg")
    .attr("width", width).attr("height", height)
    .attr("viewBox", [0, 0, width, height])
    .attr("role", "img")
    .attr("aria-label", opts.ariaLabel || `Scatter plot of ${METRICS[yKey].label} against ${METRICS[xKey].label}`);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const xTicks = METRICS[xKey].scale === "log" ? logTicks(x) : x.ticks(6);
  const yTicks = METRICS[yKey].scale === "log" ? logTicks(y) : y.ticks(6);

  // gridlines — hairline, solid, recessive
  g.append("g").selectAll("line").data(yTicks).join("line")
    .attr("class", "gridline")
    .attr("x1", 0).attr("x2", iw)
    .attr("y1", d => y(d)).attr("y2", d => y(d));
  g.append("g").selectAll("line").data(xTicks).join("line")
    .attr("class", "gridline")
    .attr("y1", 0).attr("y2", ih)
    .attr("x1", d => x(d)).attr("x2", d => x(d));

  // axes
  g.append("g").attr("class", "axis")
    .attr("transform", `translate(0,${ih})`)
    .call(d3.axisBottom(x).tickValues(xTicks).tickFormat(fmtTick(xKey)).tickSize(4))
    .call(a => a.select(".domain").remove());
  g.append("g").attr("class", "axis")
    .call(d3.axisLeft(y).tickValues(yTicks).tickFormat(fmtTick(yKey)).tickSize(4))
    .call(a => a.select(".domain").remove());

  const short = height < 360;
  svg.append("text").attr("class", "axis-title")
    .attr("x", margin.left + iw / 2).attr("y", height - 8)
    .attr("text-anchor", "middle")
    .text(axisTitle(xKey, short));
  svg.append("text").attr("class", "axis-title")
    .attr("transform", `translate(13,${margin.top + ih / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .text(axisTitle(yKey, short));

  // layers (order: region, front line, dots, labels)
  const regionLayer = g.append("g");
  const frontLayer = g.append("g");
  const dotLayer = g.append("g");
  const labelLayer = g.append("g");

  const dots = dotLayer.selectAll("circle").data(data, d => d.id).join("circle")
    .attr("cx", d => x(d[xKey]))
    .attr("cy", d => y(d[yKey]))
    .attr("r", opts.r || 6)
    .style("fill", d => labColor(d.lab))
    .style("stroke", "var(--surface-1)")
    .style("stroke-width", 2);

  // nearest-point hover layer (never make the reader hit an 8px dot)
  const delaunay = d3.Delaunay.from(data, d => x(d[xKey]), d => y(d[yKey]));
  let hovered = null;
  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", iw).attr("height", ih)
    .attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const [px, py] = d3.pointer(ev, g.node());
      const i = delaunay.find(px, py);
      const d = data[i];
      const dist = Math.hypot(px - x(d[xKey]), py - y(d[yKey]));
      if (dist > 46) { hover(null); return; }
      hover(d, ev.clientX, ev.clientY);
    })
    .on("pointerleave", () => hover(null));

  function hover(d, cx, cy) {
    if (d === hovered && d !== null) {
      showTip(d, cx, cy, opts.tipExtra && opts.tipExtra(d));
      return;
    }
    hovered = d;
    dots.attr("r", p => (p === d ? (opts.r || 6) + 2.5 : (opts.r || 6)));
    if (d) showTip(d, cx, cy, opts.tipExtra && opts.tipExtra(d));
    else hideTip();
  }

  function labelFor(items) {
    labelLayer.selectAll("*").remove();
    labelLayer.selectAll("text").data(items, d => d.d.id).join("text")
      .attr("class", "pt-label")
      .attr("x", d => x(d.d[xKey]) + (d.dx ?? 0))
      .attr("y", d => y(d.d[yKey]) + (d.dy ?? -11))
      .attr("text-anchor", d => d.anchor || "middle")
      .text(d => d.text || d.d.name);
  }

  function frontLine(frontPoints) {
    frontLayer.selectAll("*").remove();
    if (!frontPoints || !frontPoints.length) return;
    const sorted = [...frontPoints].sort((a, b) => a[xKey] - b[xKey]);
    const xBetterHigh = METRICS[xKey].better === "higher";
    const yBetterHigh = METRICS[yKey].better === "higher";
    // staircase: step so the line bounds the dominated side
    const curve = (xBetterHigh === yBetterHigh) ? d3.curveStepBefore
      : d3.curveStepAfter;
    frontLayer.append("path")
      .attr("class", "front-path")
      .attr("d", d3.line().x(d => x(d[xKey])).y(d => y(d[yKey])).curve(curve)(sorted));
  }

  return { svg, g, x, y, dots, regionLayer, frontLayer, labelLayer, labelFor, frontLine, iw, ih };
}

/* ==========================================================
   1. Hero counters
   ========================================================== */

(function counters() {
  const els = document.querySelectorAll(".build-count");
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const target = +e.target.dataset.count;
      const t0 = performance.now();
      const dur = 900;
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        e.target.textContent = target === 1 && p === 1 ? "?" : Math.round(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, { threshold: 0.6 });
  els.forEach(el => io.observe(el));
})();

/* ==========================================================
   2. Inline model chips
   ========================================================== */

document.querySelectorAll(".chip[data-model]").forEach(chip => {
  const m = byId[chip.dataset.model];
  if (!m) return;
  const dot = document.createElement("span");
  dot.className = "chip-dot";
  dot.style.background = labColor(m.lab);
  chip.replaceChildren(dot, document.createTextNode(m.name));
  chip.addEventListener("pointerenter", () => scrollyChart && scrollyChart.peek(m.id));
  chip.addEventListener("pointerleave", () => scrollyChart && scrollyChart.unpeek());
});

/* ==========================================================
   3. Rank chart — one objective
   ========================================================== */

function renderRank() {
  const el = document.getElementById("chart-rank");
  el.replaceChildren();
  const sorted = [...MODELS].sort((a, b) => b.intel - a.intel);
  const width = el.clientWidth || 700;
  const rowH = 21, barH = 13;
  const margin = { top: 4, right: 56, bottom: 26, left: 150 };
  const height = margin.top + sorted.length * rowH + margin.bottom;
  const iw = width - margin.left - margin.right;

  const x = d3.scaleLinear().domain([0, 65]).range([0, iw]);

  const svg = d3.select(el).append("svg")
    .attr("width", width).attr("height", height)
    .attr("role", "img")
    .attr("aria-label", "Bar chart ranking all models by intelligence index");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  g.selectAll("line.gridline").data(x.ticks(5)).join("line")
    .attr("class", "gridline")
    .attr("x1", d => x(d)).attr("x2", d => x(d))
    .attr("y1", 0).attr("y2", sorted.length * rowH);

  const rows = g.selectAll("g.row").data(sorted).join("g")
    .attr("class", "row")
    .attr("transform", (d, i) => `translate(0,${i * rowH})`);

  // rounded data-end, square baseline
  const rr = (w, h, r) => `M0,0 H${Math.max(0, w - r)} a${r},${r} 0 0 1 ${r},${r} V${h - r} a${r},${r} 0 0 1 -${r},${r} H0 Z`;

  rows.append("path")
    .attr("transform", `translate(0,${(rowH - barH) / 2})`)
    .attr("d", d => rr(Math.max(4, x(d.intel)), barH, 4))
    .style("fill", d => d === sorted[0] ? "var(--accent)" : "var(--dominated)")
    .on("pointermove", (ev, d) => showTip(d, ev.clientX, ev.clientY))
    .on("pointerleave", hideTip);

  rows.append("text")
    .attr("class", "bar-label")
    .attr("x", -8).attr("y", rowH / 2 + 4)
    .attr("text-anchor", "end")
    .style("fill", d => d === sorted[0] ? "var(--text-primary)" : "var(--text-secondary)")
    .style("font-weight", d => d === sorted[0] ? 700 : 400)
    .text(d => d.name);

  rows.append("text")
    .attr("class", "bar-label")
    .attr("x", d => x(d.intel) + 6).attr("y", rowH / 2 + 4)
    .style("font-weight", d => d === sorted[0] ? 700 : 400)
    .text(d => d.intel);

  g.append("g").attr("class", "axis")
    .attr("transform", `translate(0,${sorted.length * rowH})`)
    .call(d3.axisBottom(x).ticks(5).tickSize(4))
    .call(a => a.select(".domain").remove());
}

/* ==========================================================
   4. Legends
   ========================================================== */

function renderLegend(sel) {
  const el = document.querySelector(sel);
  el.replaceChildren();
  for (const [key, lab] of Object.entries(LABS)) {
    const item = document.createElement("span");
    item.className = "legend-item";
    const sw = document.createElement("span");
    sw.className = "legend-swatch";
    sw.style.background = labColor(key);
    item.append(sw, document.createTextNode(lab.name));
    el.append(item);
  }
}

/* ==========================================================
   5. Explorer — pick your two objectives
   ========================================================== */

const explorer = { x: "cost", y: "intel", front: false };

function renderExplorer() {
  const front = paretoFront(MODELS, [explorer.x, explorer.y]);
  const frontIds = new Set(front.map(m => m.id));
  const c = drawScatter("#chart-explorer", MODELS, {
    x: explorer.x, y: explorer.y,
    ariaLabel: `Scatter of ${METRICS[explorer.y].label} against ${METRICS[explorer.x].label} for all flagship models`,
    tipExtra: d => explorer.front
      ? (frontIds.has(d.id) ? "On the Pareto front for these two objectives" : "Dominated on these two objectives")
      : null,
  });
  if (explorer.front) {
    c.dots.style("fill", d => frontIds.has(d.id) ? labColor(d.lab) : "var(--dominated)");
    c.frontLine(front);
    // label front extremes only
    const sorted = [...front].sort((a, b) => a[explorer.x] - b[explorer.x]);
    c.labelFor([{ d: sorted[0] }, { d: sorted[sorted.length - 1] }]);
  } else {
    // selective labels: extremes of each axis
    const maxY = METRICS[explorer.y].better === "higher"
      ? MODELS.reduce((a, b) => a[explorer.y] > b[explorer.y] ? a : b)
      : MODELS.reduce((a, b) => a[explorer.y] < b[explorer.y] ? a : b);
    const minX = METRICS[explorer.x].better === "lower"
      ? MODELS.reduce((a, b) => a[explorer.x] < b[explorer.x] ? a : b)
      : MODELS.reduce((a, b) => a[explorer.x] > b[explorer.x] ? a : b);
    const labels = [{ d: maxY, dx: -6, anchor: "end" }];
    if (minX !== maxY) labels.push({ d: minX, dx: 10, dy: 4, anchor: "start" });
    c.labelFor(labels);
  }
}

(function wireExplorer() {
  const buttons = document.querySelectorAll("#explorer-controls .seg");
  buttons.forEach(btn => btn.addEventListener("click", () => {
    const axis = btn.dataset.axis, metric = btn.dataset.metric;
    const other = axis === "x" ? "y" : "x";
    if (explorer[other] === metric) explorer[other] = explorer[axis]; // swap
    explorer[axis] = metric;
    syncExplorerButtons();
    renderExplorer();
  }));
  document.getElementById("explorer-front").addEventListener("change", (e) => {
    explorer.front = e.target.checked;
    renderExplorer();
  });
  document.getElementById("explorer-reset").addEventListener("click", () => {
    explorer.x = "cost"; explorer.y = "intel"; explorer.front = false;
    document.getElementById("explorer-front").checked = false;
    syncExplorerButtons();
    renderExplorer();
  });
  function syncExplorerButtons() {
    buttons.forEach(b => b.setAttribute("aria-pressed", String(explorer[b.dataset.axis] === b.dataset.metric)));
  }
  syncExplorerButtons();
})();

/* ==========================================================
   6. Scrolly — dominance & the Pareto front
   ========================================================== */

let scrollyChart = null;
const FRONT_2D = paretoFront(MODELS, ["cost", "intel"]);
const FRONT_2D_IDS = new Set(FRONT_2D.map(m => m.id));

function renderScrolly() {
  const c = drawScatter("#chart-scrolly", MODELS, {
    x: "cost", y: "intel", height: Math.min(480, window.innerHeight * 0.62),
    ariaLabel: "Scatter of performance against price used to explain dominance and the Pareto front",
    tipExtra: d => FRONT_2D_IDS.has(d.id) ? "On the performance × price Pareto front" : "Dominated on performance × price",
  });

  let step = 0;

  function apply(s, peekId) {
    step = s;
    c.regionLayer.selectAll("*").remove();
    const hi = new Set(peekId ? [peekId] : []);

    if (s === 0) {
      c.dots.style("fill", d => (hi.size && !hi.has(d.id)) ? "var(--dominated)" : labColor(d.lab)).attr("r", d => hi.has(d.id) ? 8 : 6);
      c.frontLine(null);
      c.labelFor(peekId ? [{ d: byId[peekId] }] : []);
    } else if (s === 1) {
      const focus = new Set(["opus47", ...hi]);
      c.dots.style("fill", d => focus.has(d.id) ? labColor(d.lab) : "var(--dominated)")
        .attr("r", d => focus.has(d.id) ? 8 : 5);
      c.frontLine(null);
      c.labelFor([...focus].map(id => ({ d: byId[id] })));
    } else if (s === 2) {
      const focus = new Set(["opus47", "opus48", "gem31pro", ...hi]);
      c.dots.style("fill", d => focus.has(d.id) ? labColor(d.lab) : "var(--dominated)")
        .attr("r", d => focus.has(d.id) ? 8 : 5);
      // shade the region that dominates opus47: cheaper-or-equal AND smarter-or-equal
      const o = byId["opus47"];
      c.regionLayer.append("rect")
        .attr("class", "dom-region")
        .attr("x", 0).attr("y", 0)
        .attr("width", c.x(o.cost)).attr("height", c.y(o.intel));
      c.regionLayer.append("text")
        .attr("class", "annot")
        .attr("x", 8).attr("y", 16)
        .text("anything in here beats Opus 4.7");
      c.frontLine(null);
      c.labelFor([
        { d: byId["opus47"], dy: 20 },
        { d: byId["opus48"], dy: -11 },
        { d: byId["gem31pro"], dy: -11 },
        ...(peekId && !focus.has(peekId) ? [{ d: byId[peekId] }] : []),
      ]);
    } else {
      c.dots.style("fill", d => (FRONT_2D_IDS.has(d.id) || hi.has(d.id)) ? labColor(d.lab) : "var(--dominated)")
        .attr("r", d => FRONT_2D_IDS.has(d.id) || hi.has(d.id) ? 7 : 5);
      c.frontLine(FRONT_2D);
      if (s === 4) {
        c.labelFor([
          { d: byId["qwen35s"], dy: -12, anchor: "start" },
          { d: byId["fable5"], dx: -8, dy: 22, anchor: "end" },
          { d: byId["dsv4"], dy: -12 },
          { d: byId["gem31pro"], dy: -12 },
          ...(peekId && !FRONT_2D_IDS.has(peekId) ? [{ d: byId[peekId] }] : []),
        ]);
      } else {
        c.labelFor(peekId ? [{ d: byId[peekId] }] : []);
      }
    }
  }

  apply(step);

  return {
    apply,
    get step() { return step; },
    peek(id) { apply(step, id); },
    unpeek() { apply(step); },
  };
}

(function wireScrolly() {
  const steps = document.querySelectorAll(".scrolly .step");
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      steps.forEach(s => s.classList.toggle("active", s === e.target));
      if (scrollyChart) scrollyChart.apply(+e.target.dataset.step);
    }
  }, { rootMargin: "-40% 0px -40% 0px" });
  steps.forEach(s => io.observe(s));
})();

/* ==========================================================
   7. Preference tool
   ========================================================== */

function normalizers() {
  const n = {};
  for (const k of KEYS3) {
    const m = METRICS[k];
    const vals = MODELS.map(d => m.scale === "log" ? Math.log(d[k]) : d[k]);
    const lo = d3.min(vals), hi = d3.max(vals);
    n[k] = d => {
      const v = m.scale === "log" ? Math.log(d[k]) : d[k];
      const t = (v - lo) / (hi - lo);
      return m.better === "higher" ? t : 1 - t;
    };
  }
  return n;
}
const NORM = normalizers();

function score(d, w) {
  const total = w.intel + w.cost + w.latency || 1;
  return (w.intel * NORM.intel(d) + w.cost * NORM.cost(d) + w.latency * NORM.latency(d)) / total;
}

function renderPref() {
  const w = {
    intel: +document.getElementById("w-intel").value,
    cost: +document.getElementById("w-cost").value,
    latency: +document.getElementById("w-latency").value,
  };
  for (const k of KEYS3) document.getElementById("wv-" + k).textContent = w[k];

  const ranked = [...MODELS].sort((a, b) => score(b, w) - score(a, w));
  const best = ranked[0], runner = ranked[1];

  const bestEl = document.getElementById("pref-best");
  bestEl.replaceChildren();
  const dot = document.createElement("span");
  dot.className = "chip-dot";
  dot.style.background = labColor(best.lab);
  bestEl.append(dot, document.createTextNode(best.name));
  document.getElementById("pref-runner").textContent =
    `runner-up: ${runner.name} · score ${(score(runner, w) * 100).toFixed(0)} vs ${(score(best, w) * 100).toFixed(0)}`;

  const c = drawScatter("#chart-pref", MODELS, {
    x: "cost", y: "intel", height: 330,
    ariaLabel: "Scatter of performance against price, highlighting the best model for the chosen weights",
    tipExtra: d => `weighted score ${(score(d, w) * 100).toFixed(0)} / 100 · ` +
      (FRONT_3D.has(d.id) ? "on the 3-objective front" : "dominated"),
  });
  c.dots
    .style("fill", d => FRONT_3D.has(d.id) ? labColor(d.lab) : "var(--dominated)")
    .attr("r", d => d.id === best.id ? 9 : 5.5)
    .style("stroke-width", d => d.id === best.id ? 2.5 : 2);
  c.labelFor([{ d: best, text: "★ " + best.name }]);
}

["w-intel", "w-cost", "w-latency"].forEach(id =>
  document.getElementById(id).addEventListener("input", renderPref));

/* ==========================================================
   8. Full landscape — every configuration
   ========================================================== */

function renderAll() {
  const front = paretoFront(VARIANTS, ["cost", "intel"]);
  const frontIds = new Set(front.map(v => v.id));
  const c = drawScatter("#chart-all", VARIANTS, {
    x: "cost", y: "intel", r: 5,
    ariaLabel: "Scatter of every model and effort configuration on performance against price, with the Pareto front highlighted",
    tipExtra: d => frontIds.has(d.id) ? "On the performance × price Pareto front" : "Dominated on performance × price",
  });
  c.dots
    .style("fill", d => frontIds.has(d.id) ? labColor(d.lab) : "var(--dominated)")
    .attr("r", d => frontIds.has(d.id) ? 6.5 : 4.5);
  c.frontLine(front);
  const sorted = [...front].sort((a, b) => a.cost - b.cost);
  c.labelFor([
    { d: sorted[0], anchor: "start", dy: -12 },
    { d: sorted[sorted.length - 1], anchor: "end", dx: -10, dy: -12 },
  ]);
  document.getElementById("all-note").textContent =
    `${VARIANTS.length} deployable configurations; only ${front.length} sit on the performance × price front. ` +
    `The other ${VARIANTS.length - front.length} are dominated — a cheaper configuration exists that performs at least as well.`;
}

/* ==========================================================
   9. Data table (the accessibility twin)
   ========================================================== */

function renderTable() {
  const tbody = document.querySelector("#data-table tbody");
  tbody.replaceChildren();
  const sorted = [...MODELS].sort((a, b) => b.intel - a.intel);
  for (const m of sorted) {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    const wrap = document.createElement("span");
    wrap.className = "cell-model";
    const dot = document.createElement("span");
    dot.className = "chip-dot";
    dot.style.background = labColor(m.lab);
    wrap.append(dot, document.createTextNode(m.name));
    tdName.append(wrap);
    const tdLab = document.createElement("td");
    tdLab.textContent = LABS[m.lab].name;
    const cells = [m.intel.toFixed(0), METRICS.cost.fmt(m.cost), METRICS.latency.fmt(m.latency),
      FRONT_3D.has(m.id) ? "✓ front" : "dominated"];
    tr.append(tdName, tdLab);
    for (const c of cells) {
      const td = document.createElement("td");
      td.className = "num";
      td.textContent = c;
      tr.append(td);
    }
    tbody.append(tr);
  }
}

/* ==========================================================
   Boot & resize
   ========================================================== */

function renderCharts() {
  renderRank();
  renderExplorer();
  const prevStep = scrollyChart ? scrollyChart.step : 0;
  scrollyChart = renderScrolly();
  scrollyChart.apply(prevStep);
  renderPref();
  renderAll();
}

renderLegend("#explorer-legend");
renderLegend("#all-legend");
renderTable();
renderCharts();

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(renderCharts, 160);
});
