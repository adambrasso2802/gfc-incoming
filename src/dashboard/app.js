const state = { data: null, gaugeChart: null, pcGaugeChart: null, scenariosChart: null };

function colorFor(p) {
  if (p < 30) return getCss('--green');
  if (p < 60) return getCss('--amber');
  return getCss('--red');
}
function pillClass(p) { return p < 30 ? 'green' : p < 60 ? 'amber' : 'red'; }
function getCss(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ffb000';
}
function toast(msg, ms = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), ms);
}

function renderGauge(canvasId, labelId, value) {
  const ctx = document.getElementById(canvasId);
  const color = colorFor(value);
  const cfg = {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [value, 100 - value],
        backgroundColor: [color, '#1a2c4a'],
        borderWidth: 0,
        circumference: 270,
        rotation: 225,
        cutout: '78%'
      }]
    },
    options: {
      responsive: true,
      animation: { duration: 600 },
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    }
  };
  const key = canvasId === 'gauge' ? 'gaugeChart' : 'pcGaugeChart';
  if (state[key]) state[key].destroy();
  state[key] = new Chart(ctx, cfg);
  document.getElementById(labelId).textContent = `${value}%`;
  document.getElementById(labelId).style.color = color;
}

function renderScenarios(scenarios) {
  const ctx = document.getElementById('scenarios');
  if (state.scenariosChart) state.scenariosChart.destroy();
  const labels = scenarios.map(s => s.name);
  const data = scenarios.map(s => s.probability);
  state.scenariosChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: data.map(v => colorFor(v)),
        borderWidth: 0
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            afterLabel: (c) => scenarios[c.dataIndex].description
          }
        }
      },
      scales: {
        x: { max: 100, ticks: { color: getCss('--muted') }, grid: { color: getCss('--border') } },
        y: { ticks: { color: getCss('--text') }, grid: { display: false } }
      }
    }
  });
}

function renderTable(categories) {
  const tbody = document.getElementById('risk-body');
  tbody.innerHTML = '';
  for (const c of categories) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(c.category_name)}</td>
      <td><span class="pill ${pillClass(c.probability_score)}">${c.probability_score}</span></td>
      <td>${c.timeline_months.base_case}m</td>
      <td>${c.timeline_months.bear_case}m</td>
      <td>
        <button class="indicator-toggle">view (${c.key_indicators.length})</button>
        <ul class="indicator-list hidden">
          ${c.key_indicators.map(i => `<li>${escapeHtml(i)}</li>`).join('')}
        </ul>
      </td>
    `;
    tbody.appendChild(tr);
    const btn = tr.querySelector('.indicator-toggle');
    const list = tr.querySelector('.indicator-list');
    btn.addEventListener('click', () => list.classList.toggle('hidden'));
  }
}

function renderPrivateCredit(categories) {
  const pc = categories.find(c => c.category_id === 'private_credit');
  if (!pc) return;
  renderGauge('pc-gauge', 'pc-gauge-label', pc.probability_score);
  document.getElementById('pc-bear').textContent = pc.bear_case || pc.scenario_if_realised || '—';
  const ul = document.getElementById('pc-indicators');
  ul.innerHTML = pc.key_indicators.map(i => `<li>${escapeHtml(i)}</li>`).join('');
}

function renderSentiment(categories) {
  const grid = document.getElementById('sentiment-grid');
  grid.innerHTML = '';
  for (const c of categories) {
    const counts = c.source_counts || { institutional: 0, specialist: 0, retail: 0 };
    const total = Math.max(1, counts.institutional + counts.specialist + counts.retail);
    const pi = Math.round(counts.institutional * 100 / total);
    const ps = Math.round(counts.specialist * 100 / total);
    const pr = 100 - pi - ps;
    const card = document.createElement('div');
    card.className = 'sentiment-card';
    card.innerHTML = `
      <div class="name">${escapeHtml(c.category_name)}</div>
      <div class="sentiment-bar">
        ${pi > 0 ? `<div class="seg-i" style="width:${pi}%">${pi >= 10 ? pi + '%' : ''}</div>` : ''}
        ${ps > 0 ? `<div class="seg-s" style="width:${ps}%">${ps >= 10 ? ps + '%' : ''}</div>` : ''}
        ${pr > 0 ? `<div class="seg-r" style="width:${pr}%">${pr >= 10 ? pr + '%' : ''}</div>` : ''}
      </div>
      <div class="sentiment-legend">
        <span><span class="dot" style="background:var(--amber)"></span>Institutional ${counts.institutional}</span>
        <span><span class="dot" style="background:var(--green)"></span>Specialist ${counts.specialist}</span>
        <span><span class="dot" style="background:#4a7bd6"></span>Retail ${counts.retail}</span>
      </div>
    `;
    grid.appendChild(card);
  }
}

function renderSources(items) {
  const feed = document.getElementById('sources-feed');
  feed.innerHTML = '';
  const sorted = [...items].sort((a, b) =>
    new Date(b.published_at || b.fetched_at) - new Date(a.published_at || a.fetched_at)
  );
  for (const it of sorted) {
    const div = document.createElement('div');
    div.className = 'source-item';
    const date = it.published_at || it.fetched_at;
    div.innerHTML = `
      <div class="src-head">
        <span>${escapeHtml(it.source_name)}</span>
        <span>${new Date(date).toLocaleDateString()}</span>
      </div>
      <div class="src-title"><a href="${escapeAttr(it.url || '#')}" target="_blank" rel="noopener">${escapeHtml(it.title || '(untitled)')}</a></div>
      <div>${(it.categories || []).map(c => `<span class="cat-tag">${escapeHtml(c)}</span>`).join('')}</div>
      <div class="src-excerpt">${escapeHtml(it.excerpt || '')}</div>
    `;
    feed.appendChild(div);
  }
}

function render(data) {
  state.data = data;
  const m = data.matrix;
  document.getElementById('updated').textContent = `last update: ${new Date(data.generated_at).toLocaleString()}`;
  renderGauge('gauge', 'gauge-label', m.overall_crisis_probability_36m);
  document.getElementById('gauge-sub').textContent =
    `most likely trigger: ${m.most_likely_trigger || '—'} · base ${m.most_likely_timeline_months}m`;
  renderScenarios(m.scenarios);
  renderTable(data.categories);
  renderPrivateCredit(data.categories);
  renderSentiment(data.categories);
  renderSources(data.raw_items || []);
}

async function load() {
  try {
    const res = await fetch('/api/data');
    if (!res.ok) throw new Error(await res.text());
    render(await res.json());
  } catch (err) {
    toast(`Load failed: ${err.message}`);
  }
}

async function pollRefresh() {
  while (true) {
    await new Promise(r => setTimeout(r, 4000));
    const s = await fetch('/api/refresh/status').then(r => r.json()).catch(() => null);
    if (!s) continue;
    if (!s.refreshing) {
      await load();
      toast('Refresh complete.');
      document.getElementById('refresh').disabled = false;
      return;
    }
  }
}

document.getElementById('refresh').addEventListener('click', async () => {
  const btn = document.getElementById('refresh');
  btn.disabled = true;
  toast('Refresh started — this may take a minute…', 5000);
  const r = await fetch('/api/refresh', { method: 'POST' });
  if (!r.ok) {
    btn.disabled = false;
    toast(`Refresh rejected: ${(await r.json()).error}`);
    return;
  }
  pollRefresh();
});

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

load();
