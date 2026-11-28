/* CampusFest Growth Center - UI. All numbers come from engine.js over one live state (ST). */
const KEY = 'gc_state_v1';
let BASE, H, ST, TAB = 'home', charts = [];
const $ = s => document.querySelector(s);
const fmt = n => n == null || isNaN(n) ? '–' : Math.round(n).toLocaleString('en-IN');
const rs = n => n == null || isNaN(n) ? '–' : '₹' + fmt(n);
const rsk = n => n == null || isNaN(n) ? '–' : '₹' + (Math.abs(n) >= 1e5 ? (n / 1e5).toFixed(2) + 'L' : Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'K' : fmt(n));
const pct = (n, d = 0) => n == null || isNaN(n) ? '–' : (n * 100).toFixed(d) + '%';
const sgn = n => { const r = Math.round(n); return r === 0 ? '0' : (r > 0 ? '+' : '') + fmt(r); };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tw = w => 'T-' + (GC.WEEKS + 1 - w);
const dueW = d => +String(d).replace(/[^0-9]/g, '') || 0;
const overdue = () => ST.tasks.filter(t => t.status !== 'done' && dueW(t.due) > GC.WEEKS + 1 - ST.currentWeek);
const maxWeek = () => Math.max(...ST.campaigns.map(c => c.weeks.length));
const gateOf = v => v == null ? 'grey' : v <= 165 ? 'green' : v <= 200 ? 'amber' : 'red';
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2200); };
const TITLES = { home: ['Command center', 'Are we on track for 2,864 verified attendees, and what should we do this week?'], channels: ['Channels', 'Where registrations come from, what they cost, and why we are off plan'], bets: ['Experiments & bets', 'Five bets with gates agreed in advance: scale, change or stop'], execute: ['Execution', 'Tasks, owners and weekly campaign actuals. Edits update every number and the AI.'], plan: ['Plan & model', 'How the 2,864 target is built, and a budget scenario simulator'], history: ['2025 baseline', 'What actually happened last year, and what it changed in the 2026 plan'], gap: ['Explain the gap', 'Every registration and attendee of the shortfall, reconciled to the total'], brief: ['Monday growth briefing', 'One page: what changed, why, gate decisions, this week\'s 3 actions'] };

function save(note) { let before = null; try { before = LASTPROJ; } catch { } if (note) ST.log.unshift({ at: new Date().toLocaleString(), note }); ST.log = ST.log.slice(0, 200); localStorage.setItem(KEY, JSON.stringify(ST)); render(); const now = GC.forecasts(ST, H).seasonal.attendees; if (note) toast(before != null && before !== now ? `Saved · projection ${fmt(before)} → ${fmt(now)} (${sgn(now - before)}) · every view and the AI updated` : 'Saved · ' + note.slice(0, 70)); LASTPROJ = now; }
let LASTPROJ = null;
async function boot() {
  BASE = await (await fetch('data/campusfest2025.json')).json();
  H = GC.hist(BASE);
  try { ST = JSON.parse(localStorage.getItem(KEY)); } catch { ST = null; }
  if (!ST || ST.version !== 5) ST = GC.seed2026(H);
  $('#weekSel').onchange = e => { ST.currentWeek = +e.target.value; save('Data as-of week set to ' + tw(ST.currentWeek)); };
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => go(b.dataset.t));
  $('#menuBtn').onclick = e => { e.stopPropagation(); $('#menuPop').classList.toggle('open'); };
  document.addEventListener('click', () => $('#menuPop').classList.remove('open'));
  $('#resetBtn').onclick = () => { if (confirm('Reset all 2026 edits, tasks and chat back to the original data? (2025 source data never changes.)')) { ST = GC.seed2026(H); CHAT = []; VIS = []; localStorage.removeItem(KEY); save('Reset to original data'); renderChat(); } };
  $('#exportBtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(ST, null, 1)], { type: 'application/json' })); a.download = 'growth-center-state.json'; a.click(); };
  $('#importInp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.campaigns || !j.bets) throw 0; ST = j; save('Imported data file'); } catch { alert('Not a valid Growth Center export.'); } };
  $('#aiBtn').onclick = () => toggleAI(); $('#cpClose').onclick = () => toggleAI(false);
  initChat(); render(); LASTPROJ = GC.forecasts(ST, H).seasonal.attendees;
}
function go(t) { TAB = t; document.querySelectorAll('#nav button').forEach(x => x.classList.toggle('on', x.dataset.t === t)); render(); $('#main').scrollTop = 0; }
function toggleAI(open) { const c = $('#copilot'); const o = open ?? c.classList.contains('closed'); c.classList.toggle('closed', !o); setTimeout(() => charts.forEach(ch => ch.resize()), 220); }
function askAI(q) { toggleAI(true); ask(q); }

function render() {
  $('#weekSel').innerHTML = Array.from({ length: maxWeek() }, (_, i) => `<option value="${i + 1}">${tw(i + 1)} · week ${i + 1} of 10</option>`).join('');
  $('#weekSel').value = ST.currentWeek;
  $('#title').textContent = TITLES[TAB][0]; $('#subtitle').textContent = TITLES[TAB][1];
  charts.forEach(c => c.destroy()); charts = [];
  const L = GC.live(ST, H);
  $('#view').innerHTML = ({ home, channels, bets, execute, plan, history, gap, brief })[TAB](L);
  bind(L);
}

// ---------- insight engine: ranked "needs attention" items, each with an action ----------
// ---------- derived analytics used by several views ----------
const wk = w => ST.campaigns.reduce((a, c) => a + ((c.weeks[w - 1] || {}).regs || 0), 0);
function prevForecast() { if (ST.currentWeek <= 1) return null; const copy = JSON.parse(JSON.stringify(ST)); copy.currentWeek = ST.currentWeek - 1; return GC.forecasts(copy, H); }
const ownerOf = name => (GC.live(ST, H).rows.find(r => r.name === name) || {}).owner || 'Channel lead';
const BEST = L => [...L.rows].filter(r => r.recentCacVisitor && !['paid_social', 'creators'].includes(r.channel) && r.channel !== 'reactivation').sort((a, b) => a.recentCacVisitor - b.recentCacVisitor)[0];
function decisionFor(r, d) {
  const g = gateOf(r.recentCacVisitor);
  if (['paid_social', 'creators'].includes(r.channel)) return ['Cut', 'red', `planned cut; ${rs(r.recentCacVisitor)}/visitor`];
  if (r.channel === 'league') { const s = GC.betStatus(ST.bets[3], GC.live(ST, H), ST).status; return s === 'green' ? ['Scale', 'green', 'bet 4 gate green'] : s === 'red' ? ['Stop', 'red', 'bet 4 gate red'] : ['Hold', 'amber', 'bet 4 gate ' + s]; }
  if (g === 'red') return ['Cut', 'red', 'above ₹200 guardrail'];
  if (g === 'amber' || (d && d.efficiencyEffect < -15)) return ['Fix', 'amber', 'efficiency below plan'];
  if (d && d.volumeEffect < -10) return ['Spend up', 'amber', 'under-spending vs plan'];
  if (g === 'green' && d && d.gap >= 0) return ['Scale', 'green', 'cheap and on plan'];
  return ['Hold', 'grey', 'on plan'];
}
// ranked action queue: each item = issue + impact (regs/visitors recoverable) + owner + due + action buttons
function insights(L) {
  const out = [], D = GC.decompose(ST, H), due = tw(Math.min(GC.WEEKS, L.cw + 1)), best = BEST(L);
  for (const x of D.byChannel.filter(x => x.gap < -10).slice(0, 2)) {
    const r = L.rows.find(r => r.name === x.channel); const eff = Math.abs(x.efficiencyEffect) >= Math.abs(x.volumeEffect);
    out.push({ sev: 'red', impact: -x.gap, unit: 'regs', owner: r.owner, due, title: `${x.channel}: ${fmt(-x.gap)} registrations behind plan`,
      why: eff ? `Sign-ups cost ${rs(x.actualCostPerReg)} vs ${rs(x.planCostPerReg)} planned (efficiency ${sgn(x.efficiencyEffect)}).` : `Spent less than plan (volume ${sgn(x.volumeEffect)}).`,
      acts: [['Explain', `ai:Why is ${x.channel} behind plan? Use decompose_gap and get_trend, then recommend one action.`], ['Create task', `task:Recover ${x.channel} registrations (${sgn(x.gap)} vs plan)|${r.owner}|${x.channel}`]] });
  }
  for (const r of L.rows.filter(r => r.status !== 'stopped' && r.recentCacVisitor > 200 && r.budget - r.spend > 0)) {
    const s = best ? GC.simulateRealloc(ST, H, r.channel, best.channel, Math.round((r.budget - r.spend) / 1000) * 1000) : null;
    out.push({ sev: 'red', impact: s && !s.error ? Math.max(0, s.netVisitors) : 0, unit: 'visitors', owner: r.owner, due, title: `${r.name} at ${rs(r.recentCacVisitor)}/visitor: above the ₹200 guardrail`,
      why: `${rsk(r.budget - r.spend)} still unspent. Moving it to ${best ? best.name : 'a proven channel'} nets ${s && !s.error ? sgn(s.netVisitors) : '–'} visitors (scenario).`,
      acts: [['Simulate', `sim:${r.channel}`], ['Create task', `task:Move ${r.name} unspent budget to ${best ? best.name : 'proven channel'}|${r.owner}|Bet 1`]] });
  }
  const b1 = GC.betStatus(ST.bets[0], L, ST);
  if (b1.status === 'amber' && L.bet1Channel) { const r = L.rows.find(r => r.name === L.bet1Channel); out.push({ sev: 'amber', impact: Math.round(Math.abs((GC.decompose(ST, H).byChannel.find(x => x.channel === r.name) || {}).efficiencyEffect || 0)), unit: 'regs', owner: r.owner, due, title: `${r.name} marginal CAC ${rs(b1.value)}: amber gate`, why: `Plan ${rs(r.planCacVisitor)}. Pre-agreed action: refresh incentives before moving money.`, acts: [['Trend', `ai:Show the weekly trend of ${r.name} cost per registration and explain the rise.`], ['Create task', `task:Refresh ${r.name} incentives (CAC ${rs(b1.value)} amber)|${r.owner}|Bet 1`]] }); }
  for (const b of ST.bets.slice(1)) { const s = GC.betStatus(b, L, ST); if (s.status === 'red' || s.status === 'amber') out.push({ sev: s.status, impact: Math.round(b.lift * (s.status === 'red' ? 1 : .3)), unit: 'visitors at stake', owner: b.owner, due, title: `Bet ${b.id} · ${b.name}: ${s.status}`, why: s.detail, acts: [['Open bet', 'go:bets'], ['Create task', `task:${b.name}: ${s.action}|${b.owner}|Bet ${b.id}`]] }); }
  for (const t of overdue()) { const b = ST.bets.find(b => ('Bet ' + b.id) === t.link); out.push({ sev: 'red', impact: b ? Math.round(b.lift / GC.WEEKS) : 0, unit: 'visitors/week of delay', owner: t.owner, due: t.due, title: `Overdue: ${t.title}`, why: `Due ${t.due}, still “${t.status}”.${b ? ` Cost of delay ≈ ${Math.round(b.lift / GC.WEEKS)} attendees per week (bet lift ÷ 10 weeks, A).` : ''}`, acts: [['Open board', 'go:execute']] }); }
  return out.sort((a, b) => (b.sev === 'red') - (a.sev === 'red') || b.impact - a.impact).slice(0, 5);
}
const actBtn = ([label, a], i) => `<button class="${i === 0 ? 'chip-btn solid' : 'chip-btn'}" data-act="${esc(a)}">${esc(label)}</button>`;

// ---------- views ----------
function home(L) {
  const F = GC.forecasts(ST, H), P = prevForecast(), D = GC.decompose(ST, H), lo = F.linear.attendees, hi = F.seasonal.attendees, plan = 2864;
  const sev = hi >= plan ? 'green' : hi >= plan * 0.95 ? 'amber' : 'red', mv = P ? hi - P.seasonal.attendees : null;
  const peak = GC.peakOccupancy(Math.min(hi, L.cap)), gates = ST.bets.map(b => GC.betStatus(b, L, ST).status), gc = k => gates.filter(x => x === k).length;
  const ins = insights(L), neg = D.byChannel.filter(x => x.gap < 0), pos = D.byChannel.filter(x => x.gap > 0);
  return `
  <div class="card hero2">
    <div class="h-left">
      <div class="eyebrow">Outlook · ${tw(L.cw)} · ${GC.WEEKS - L.cw} weeks to the fest <span class="status ${sev}" style="margin-left:6px"><span class="dot ${sev}"></span>${sev === 'green' ? 'On track' : sev === 'amber' ? 'At risk' : 'Off track'}</span></div>
      <div class="gapnum ${sev}">${hi >= plan ? '+' + fmt(hi - plan) : '−' + fmt(plan - hi)}<span class="gaprange"> to −${fmt(plan - lo)}</span></div>
      <div class="gaplbl">attendees short of the 2,864 plan <span class="muted">· projected ${fmt(lo)}–${fmt(hi)} (pace-only to 2025-seasonality)</span></div>
      <div class="chg">${mv == null ? '' : `<span class="delta ${mv >= 0 ? 'up' : 'dn'}">${mv >= 0 ? '▲' : '▼'} ${sgn(mv)}</span> projection change since ${tw(L.cw - 1)}`}</div>
      <div class="why"><b>Why:</b> registrations ${fmt(-D.total.gap)} behind plan-to-date. ${neg.slice(0, 3).map(x => `${esc(x.channel)} ${sgn(x.gap)}`).join(', ')}${neg.length > 3 ? `, others ${sgn(neg.slice(3).reduce((a, x) => a + x.gap, 0))}` : ''}${pos.length ? `; offset by ${pos.map(x => `${esc(x.channel)} ${sgn(x.gap)}`).join(', ')}` : ''}. <span class="muted">(channels rounded individually, ±1)</span></div>
      <div class="acts" style="margin-top:12px"><button class="chip-btn solid" data-act="go:gap">Explain the gap →</button><button class="chip-btn" data-act="go:brief">Monday briefing</button><button class="chip-btn" data-act="ai:Why are we behind pace and what are the top 2 actions this week?">✦ Ask AI</button></div>
    </div>
    <div class="h-right"><div class="xs muted" style="margin-bottom:4px">Cumulative registrations vs plan · projected attendee range</div><div style="height:170px"><canvas id="burn"></canvas></div>${rangeBar(lo, hi, L.cap)}</div>
  </div>
  <div class="grid g4" style="margin-top:16px">
    ${kpi('Registrations', fmt(L.regs), `${pct(L.pacing)} of plan-to-date · this week ${fmt(wk(L.cw))} (${sgn(wk(L.cw) - wk(L.cw - 1))} WoW)`, L.pacing >= 1 ? 'up' : L.pacing >= .9 ? 'am' : 'dn', 'spReg', 'SIM')}
    ${kpi('Spend', rsk(L.spend), `${pct(L.spend / 300000)} of ₹3L · plan-to-date ${rsk(300000 * L.share)}`, 'up', 'spSpend', 'SIM')}
    ${kpi('Cost per expected visitor', rs(L.blendedCac), `plan ₹105 · 2025 ₹134`, L.blendedCac <= 105 ? 'up' : L.blendedCac <= 134 ? 'am' : 'dn', 'spCac', 'SIM')}
    ${kpi('Bet gates', `<span style="color:var(--g)">${gc('green')}</span><span class="muted"> · </span><span style="color:var(--a)">${gc('amber')}</span><span class="muted"> · </span><span style="color:var(--r)">${gc('red')}</span>`, `green · amber · red · ${gc('no data')} not started`, gc('red') ? 'dn' : gc('amber') ? 'am' : 'up', null, '')}
  </div>
  <div class="grid g-7-5" style="margin-top:16px">
    <div class="card"><div class="ch"><div><h3>Action queue</h3><div class="sub">Ranked by severity, then attendees recoverable · owner and due week pre-filled</div></div><span class="xs muted">${ins.length} items</span></div>
      <div class="inbox">${ins.map((x, i) => `<div class="ins"><div class="rank ${x.sev}">${i + 1}</div><div><div class="t">${esc(x.title)}</div><div class="w">${esc(x.why)}</div><div class="meta-row"><span class="imp">${x.impact ? (x.unit.includes('delay') ? fmt(x.impact) + ' ' + x.unit.replace('visitors/week of delay', 'attendees at risk/week') : '+' + fmt(x.impact) + ' ' + x.unit) : 'impact n/a'}</span><span>👤 ${esc(x.owner)}</span><span>⏱ ${esc(x.due)}</span><span class="acts">${x.acts.map(actBtn).join('')}</span></div></div></div>`).join('') || '<div class="muted">Nothing needs attention.</div>'}</div></div>
    <div class="card"><div class="ch"><div><h3>Funnel</h3><div class="sub">2026 to date · marker = plan-to-date</div></div></div>${funnel(L, F)}
      <div class="grid g2" style="margin-top:14px;gap:10px">${mini('Peak-day occupancy', pct(peak), peak < .95 ? 'below 95% alert' : 'above 95% alert', peak < .95)}${mini('Overdue tasks', overdue().length, overdue().length ? 'see action queue' : 'none', !overdue().length)}</div>
      <div class="xs muted" style="margin-top:8px">NPS and deposit-complaint guardrails: ${ST.guard.nps == null && ST.guard.complaintsPct == null ? 'no readings yet (collected from T-4 / event days)' : `NPS ${ST.guard.nps ?? '–'} · complaints ${ST.guard.complaintsPct ?? '–'}%`}</div></div>
  </div>
  <div class="sec"><h2>Channel scorecard</h2><button class="ghost sm" data-act="go:channels">Open channels →</button></div>
  ${scorecard(L, D)}`;
}
function scorecard(L, D) {
  const rows = [...L.rows].sort((a, b) => ((D.byChannel.find(x => x.channel === a.name) || {}).gap || 0) - ((D.byChannel.find(x => x.channel === b.name) || {}).gap || 0));
  return `<div class="card" style="padding:6px 8px"><table><thead><tr><th>Channel</th><th>Decision</th><th>Regs vs plan</th><th>Marginal CAC</th><th>vs plan</th><th>Budget used</th><th>Weekly regs</th></tr></thead><tbody>
  ${rows.map(r => { const d = D.byChannel.find(x => x.channel === r.name) || {}; const [dec, c, why] = decisionFor(r, d); const vs = r.recentCacVisitor && r.planCacVisitor ? r.recentCacVisitor / r.planCacVisitor - 1 : null;
    return `<tr><td><b>${esc(r.name)}</b><div class="xs muted">${esc(r.owner)}</div></td><td style="text-align:left"><span class="pill ${c}">${dec}</span> <span class="xs muted">${why}</span></td><td>${fmt(r.regs)} <span class="delta ${d.gap >= 0 ? 'up' : 'dn'}">${sgn(d.gap)}</span></td><td><b>${rs(r.recentCacVisitor)}</b> <span class="dot ${gateOf(r.recentCacVisitor)}"></span></td><td class="delta ${vs > 0.05 ? 'dn' : 'up'}">${vs == null ? '–' : (Math.abs(vs) < 0.005 ? '0%' : (vs > 0 ? '+' : '') + pct(vs))}</td><td><span class="mini"><b style="width:${Math.min(100, r.budgetUsed * 100)}%"></b></span> <span class="xs muted">${pct(r.budgetUsed)}</span></td><td><canvas id="tr_${r.id}" width="96" height="26" style="width:96px;height:26px"></canvas></td></tr>`; }).join('')}
  </tbody></table></div>`;
}
const kpi = (l, v, d, cls, sp, tag) => `<div class="card kpi"><div class="l"><span>${l}</span>${tag ? `<span class="tag sim">${tag}</span>` : ''}</div><div class="v">${v}</div><div class="d ${cls}">${d}</div>${sp ? `<div style="height:38px;margin-top:8px"><canvas id="${sp}"></canvas></div>` : ''}</div>`;
const mini = (l, v, d, ok) => `<div class="minibox"><div class="xs muted">${l}</div><div style="font-weight:700;font-size:17px">${v}</div><div class="xs ${ok == null ? 'muted' : ok ? 'up' : 'dn'}">${d}</div></div>`;
function rangeBar(lo, hi, cap) {
  const W = 460, x = v => 10 + v / 3800 * (W - 20);
  const tick = (v, c) => `<line x1="${x(v)}" x2="${x(v)}" y1="22" y2="46" stroke="${c}" stroke-width="2"/>`;
  const lab = (v, l, c, y, anchor) => `<text x="${x(v)}" y="${y}" text-anchor="${anchor}" font-size="10.5" fill="${c}" font-weight="600">${l}</text>`;
  return `<svg viewBox="0 0 ${W} 64" width="100%"><rect x="10" y="28" width="${W - 20}" height="12" rx="6" fill="#eef1f7"/><rect x="${x(lo)}" y="28" width="${Math.max(4, x(hi) - x(lo))}" height="12" rx="6" fill="#2348ff" opacity=".85"/>
    ${tick(2050, '#94a3b8')}${tick(2494, '#94a3b8')}${tick(2864, '#0f172a')}${tick(cap, '#12a150')}${lab(2050, '2025 · 2,050', '#94a3b8', 60, 'end')}${lab(2494, 'safe 2,494', '#94a3b8', 16, 'end')}${lab(2864, 'plan 2,864', '#0f172a', 60, 'start')}${lab(cap, 'cap 3,584', '#12a150', 16, 'middle')}</svg>`;
}
function funnel(L, F) {
  const st = [['Leads', L.leads, GC.planToDate(ST, H, L.cw) / 0.8, null], ['Registrations', L.regs, L.plan.planRegsToDate, pct(L.regs / L.leads) + ' of leads · 2025 80%'], ['Final attendees (projected)', F.seasonal.attendees, 2864, pct(F.blendedShowRate) + ' expected show · 2025 68.8% · projection, not to-date']];
  const max = Math.max(...st.map(s => Math.max(s[1], s[2])));
  return `<div class="fun">${st.map(([n, a, p, c]) => `${c ? `<div class="fconv">↓ ${c}</div>` : ''}<div class="fstep"><div class="sm">${n}</div><div class="fbar"><div class="act ${n.startsWith('Final') ? 'proj' : ''}" style="width:${a / max * 100}%"></div><div class="pl" style="left:${p / max * 100}%"></div><span>${fmt(a)}</span></div><div class="xs muted" style="text-align:right">plan ${fmt(p)}</div></div>`).join('')}</div>`;
}

function gap(L) {
  const D = GC.decompose(ST, H), F = GC.forecasts(ST, H);
  const items = [...D.byChannel].sort((a, b) => a.gap - b.gap);
  return `<div class="grid g-7-5">
    <div class="card"><h3>Registration gap: ${fmt(D.total.planRegsToDate)} planned → ${fmt(D.total.actualRegs)} actual = ${sgn(D.total.gap)}</h3><div class="xs muted">${esc(D.total.roundingNote)}</div><div class="sub">Every channel's contribution, reconciled to the total · gap = volume + efficiency (sums exactly)</div><div style="height:${items.length * 34 + 40}px"><canvas id="gapBridge"></canvas></div></div>
    <div class="card"><h3>From registrations to the attendee gap</h3><div class="sub">How the registration shortfall becomes ${fmt(2864 - F.seasonal.attendees)} attendees</div>
      <table class="wrap"><tr><td>Registrations to date</td><td><b>${fmt(L.regs)}</b> <span class="tag sim">SIM</span></td></tr>
      <tr><td>÷ share normally in by ${tw(L.cw)} (2025 curve, per campaign)</td><td>→ <b>${fmt(F.seasonal.regs)}</b> final regs <span class="tag a">A</span></td></tr>
      <tr><td>× effective show rate (channel 2025 rates + deposit uplift, league ×0.7)</td><td>${pct(F.seasonal.attendees ? (F.seasonal.attendees - 125) / F.seasonal.regs : 0, 1)}</td></tr>
      <tr><td>+ walk-ins (2025)</td><td>+125 <span class="tag s">S</span></td></tr>
      <tr><td><b>Projected attendees (best case)</b></td><td><b>${fmt(F.seasonal.attendees)}</b></td></tr>
      <tr><td>Pace-only (linear) projection</td><td>${fmt(F.linear.attendees)}</td></tr>
      <tr><td><b>Gap to 2,864 plan</b></td><td class="dn"><b>${sgn(F.seasonal.attendees - 2864)} to ${sgn(F.linear.attendees - 2864)}</b></td></tr></table>
      <div class="note"><b>Biggest recoverable levers:</b> ${items.filter(x => x.gap < 0).slice(0, 3).map(x => `${esc(x.channel)} (${Math.abs(x.efficiencyEffect) >= Math.abs(x.volumeEffect) ? 'efficiency' : 'volume'} ${sgn(Math.abs(x.efficiencyEffect) >= Math.abs(x.volumeEffect) ? x.efficiencyEffect : x.volumeEffect)})`).join(' · ')}</div>
      <div class="acts" style="margin-top:10px"><button class="chip-btn solid" data-act="go:plan">Simulate a recovery →</button><button class="chip-btn" data-act="ai:Explain the attendee gap step by step with the formulas.">✦ Ask AI to explain</button></div></div>
  </div>`;
}

function brief(L) {
  const F = GC.forecasts(ST, H), P = prevForecast(), D = GC.decompose(ST, H), ins = insights(L);
  const lastW = wk(L.cw), prevW = wk(L.cw - 1), mv = P ? F.seasonal.attendees - P.seasonal.attendees : 0;
  const gates = ST.bets.map(b => [b, GC.betStatus(b, L, ST)]);
  return `<div class="card brief" style="max-width:860px">
    <div class="eyebrow">Monday growth briefing · week ending ${tw(L.cw)} · generated from live data</div>
    <h2 style="font-size:22px;margin:6px 0 14px">${F.seasonal.attendees >= 2864 ? 'On track.' : `We are ${fmt(2864 - F.seasonal.attendees)}–${fmt(2864 - F.linear.attendees)} attendees short; fix referral efficiency and move cut-channel money this week.`}</h2>
    <div class="bsec"><b>1 · What changed</b><ul><li>Registrations this week: <b>${fmt(lastW)}</b> (${sgn(lastW - prevW)} vs last week); cumulative ${fmt(L.regs)} = ${pct(L.pacing)} of plan-to-date.</li><li>Projection ${mv >= 0 ? 'improved' : 'fell'} by <b>${sgn(mv)}</b> to ${fmt(F.seasonal.attendees)} (best case).</li><li>Spend ${rsk(L.spend)} = ${pct(L.spend / 300000)} of ₹3L; cost per expected visitor ${rs(L.blendedCac)} vs ₹105 plan.</li></ul></div>
    <div class="bsec"><b>2 · Why</b><ul>${D.byChannel.filter(x => x.gap < 0).slice(0, 3).map(x => `<li>${esc(x.channel)}: ${sgn(x.gap)} regs (volume ${sgn(x.volumeEffect)}, efficiency ${sgn(x.efficiencyEffect)}).</li>`).join('')}</ul></div>
    <div class="bsec"><b>3 · Gate decisions due</b><ul>${gates.map(([b, s]) => `<li><span class="dot ${s.status === 'no data' ? 'grey' : s.status}"></span> Bet ${b.id} ${esc(b.name)}: <b>${s.status}</b>. ${esc(s.action)}</li>`).join('')}</ul></div>
    <div class="bsec"><b>4 · This week's 3 actions</b><ol>${ins.slice(0, 3).map(x => `<li><b>${esc(x.title)}</b> · owner ${esc(x.owner)} · due ${esc(x.due)} · ${x.impact ? (x.unit.includes('delay') ? fmt(x.impact) + ' attendees at risk/week' : '+' + fmt(x.impact) + ' ' + x.unit) : ''}</li>`).join('')}</ol></div>
    <div class="bsec"><b>5 · Risks and unknowns</b><ul><li>Show rate is projected (2025 rates + deposit uplift ${pct(L.depositUplift, 1)}, ${esc(L.depositUpliftSource)}); real attendance is only observable on event days.</li><li>2026 campaign data is a simulated scenario; 2025 figures are from the provided dataset.</li></ul></div>
    <div class="acts" style="margin-top:14px"><button class="chip-btn solid" onclick="window.print()">Print / save PDF</button><button class="chip-btn" data-act="ai:Write this week's growth briefing for leadership in 5 bullets using live data, with formulas.">✦ Ask AI to rewrite for leadership</button></div>
  </div>`;
}

function channels(L) {
  const D = GC.decompose(ST, H);
  return `${scorecard(L, D)}
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Marginal CAC vs plan</h3><div class="sub">Cost per expected visitor, last 2 weeks · green ≤₹165 · amber ₹166–200 · red >₹200</div><div style="height:300px"><canvas id="cCac"></canvas></div></div>
    <div class="card"><h3>Why ${fmt(-D.total.gap)} registrations behind plan-to-date</h3><div class="sub">Volume (spend vs plan) + efficiency (sign-ups per rupee) · values labelled</div><div style="height:300px"><canvas id="cGap"></canvas></div></div>
  </div>
  <div class="card" style="margin-top:16px"><div class="ch"><div><h3>Weekly registrations</h3><div class="sub">Top movers highlighted; others greyed · click legend to toggle</div></div></div><div style="height:240px"><canvas id="cWow"></canvas></div></div>
  <div class="note">Show rates: 2025 channel actuals <span class="tag s">S</span> + deposit uplift ${pct(L.depositUplift, 1)} (${esc(L.depositUpliftSource)}). League visitors include a ×0.7 overlap haircut. Lead→registration by channel vs 2025 is available to the AI copilot.</div>`;
}

function bets(L) {
  const X = ST.exp, inp = (path, v) => `<input data-exp="${path}" type="number" value="${v ?? ''}" placeholder="–">`;
  const forms = {
    2: `<table><tr><th>Arm</th><th>n</th><th>Reconfirmed 72h</th><th>Sign-up starts</th><th>Completed</th></tr>${['treat', 'ctrl'].map(k => `<tr><td>${k === 'treat' ? 'Deposit' : 'Control'}</td>${['n', 'reconfirmed', 'signupStarts', 'signupCompleted'].map(f => `<td>${inp(`deposit.${k}.${f}`, X.deposit[k][f])}</td>`).join('')}</tr>`).join('')}</table>`,
    3: `<table><tr><th>Group</th><th>n</th><th>Registered</th></tr>${['messaged', 'holdout'].map(k => `<tr><td>${k}</td><td>${inp(`reactivation.${k}.n`, X.reactivation[k].n)}</td><td>${inp(`reactivation.${k}.registered`, X.reactivation[k].registered)}</td></tr>`).join('')}</table>`,
    4: `<div class="row">Teams ${inp('league.teamsSigned', X.league.teamsSigned)} Fan RSVPs ${inp('league.fanRsvps', X.league.fanRsvps)} Fans/team ${inp('league.fansPerTeamPlanned', X.league.fansPerTeamPlanned)}</div>`,
    5: `<div class="row">Invites ${inp('friend.invites', X.friend.invites)} Friend RSVPs ${inp('friend.friendRsvps', X.friend.friendRsvps)}</div>`,
  };
  const tags = { 1: 'DOUBLE DOWN', 2: 'DOUBLE DOWN', 3: 'TEST CHEAPLY', 4: 'PILOT', 5: 'LOW PRIORITY' };
  const stages = ['Designed', 'Launched', 'Reading', 'Decided'];
  const stageOf = (b, s) => s.status === 'no data' ? (b.id === 1 ? 1 : 0) : s.detail.includes('INCONCLUSIVE') ? 2 : s.status === 'green' || s.status === 'red' ? 3 : 2;
  const conds = (b, s) => { const g = X.league, z = X.reactivation, e = GC.depositEffect(ST);
    if (b.id === 1) return [[`Marginal CAC ≤ ₹165 (worst: ${L.bet1Channel || '–'} ${rs(L.bet1Signal)})`, L.bet1Signal != null && L.bet1Signal <= 165]];
    if (b.id === 2) return e ? [['Lift ≥ +5 pts', e.liftPts >= 5], ['Significant at 95%', e.significant], ['Completion drop < 10%', e.completionDrop == null || e.completionDrop < .1]] : [['Test launched (T-4)', false]];
    if (b.id === 3) { const t = GC.ztest(z.messaged.registered, z.messaged.n, z.holdout.registered, z.holdout.n); return t ? [[`Lift ≥ 15 pts (now ${t.liftPts})`, t.liftPts >= 15], [`Significant (z=${t.z}, n=${z.messaged.n}/${z.holdout.n})`, t.significant]] : []; }
    if (b.id === 4) { const fan = g.teamsSigned ? g.fanRsvps / (g.teamsSigned * g.fansPerTeamPlanned) : 0; return [[`≥ 10 teams (now ${g.teamsSigned})`, g.teamsSigned >= 10], [`Fan RSVP ≥ 60% (now ${pct(fan)})`, fan >= .6]]; }
    if (b.id === 5) return [['Invites ≥ 0.2 per two-day attendee', X.friend.invites != null && X.friend.invites / 725 >= .2], ['Friend RSVP ≥ 60%', X.friend.invites ? X.friend.friendRsvps / X.friend.invites >= .6 : false]];
    return []; };
  return `<div class="grid g3">${ST.bets.map(b => { const s = GC.betStatus(b, L, ST); const st = s.status === 'no data' ? 'grey' : s.status; const sg = stageOf(b, s);
    return `<div class="card bet"><div class="top"><div><div class="xs muted mono">#${b.id} · ${tags[b.id]}</div><div class="nm">${esc(b.name)}</div><div class="meta">${esc(b.owner)} · starts ${b.start} · ${rsk(b.cost)}</div></div><span class="status ${st}"><span class="dot ${st}"></span>${s.status}</span></div>
      <div class="stepper">${stages.map((x, i) => `<span class="${i <= sg ? 'on' : ''}">${x}</span>`).join('')}</div>
      <div class="next"><b>→ ${esc(s.action)}</b></div>
      <div class="conds">${conds(b, s).map(([t, ok]) => `<div><span class="${ok ? 'up' : 'dn'}">${ok ? '✓' : '✗'}</span> ${esc(t)}</div>`).join('') || '<div class="muted xs">No conditions yet</div>'}</div>
      <div class="ev"><div>Lift<b>+${b.lift}</b></div><div title="Prior: probability the bet delivers ≥50% of its lift, set at planning time">Prior conf.<b>${pct(b.conf)}</b></div><div>EV<b>${Math.round(b.lift * b.conf)}</b></div></div>
      ${forms[b.id] ? `<details><summary>Update experiment data</summary>${forms[b.id]}<div class="xs muted" style="margin-top:6px">${esc((X[{ 2: 'deposit', 3: 'reactivation', 4: 'league', 5: 'friend' }[b.id]] || {}).note || '')}</div></details>` : '<div class="xs muted">Signal computed automatically from channel marginal CAC.</div>'}
      <div class="acts"><button class="chip-btn" data-act="ai:Explain bet ${b.id} (${esc(b.name)}): evidence, sample size, gate status and what we should do.">✦ Ask AI</button><button class="chip-btn" data-act="task:${esc(b.name)}: ${esc(s.action)}|${esc(b.owner)}|Bet ${b.id}">Create task</button></div></div>`; }).join('')}
    <div class="card"><h3>Portfolio: value vs cost</h3><div class="sub">Bubble = confidence · top-left = do first</div><div style="height:230px"><canvas id="cEv"></canvas></div>
      <div class="note"><b>Rejected:</b> more paid social (12% unsubscribe, ₹274/visitor) · celebrity headliner (over budget) · more reminder emails (no effect, 69% vs 69% <span class="tag s">S</span>).</div></div>
  </div>`;
}

function execute(L) {
  const od = overdue().map(t => t.id), cols = ['todo', 'in progress', 'blocked', 'done'], cnt = s => ST.tasks.filter(t => t.status === s).length;
  const impact = t => { const b = ST.bets.find(b => ('Bet ' + b.id) === t.link); return b ? `protects Bet ${b.id}` : ''; };
  return `<div class="grid g4">${kpi('Open tasks', ST.tasks.length - cnt('done'), `${cnt('in progress')} in progress · ${cnt('blocked')} blocked`, 'am', null, '')}${kpi('Overdue', od.length, od.length ? 'cost of delay shown on card' : 'none', od.length ? 'dn' : 'up', null, '')}${kpi('Done', cnt('done'), 'of ' + ST.tasks.length + ' tasks', 'up', null, '')}${kpi('Campaign weeks logged', `${maxWeek()} / 10`, 'log the next week below', 'up', null, '')}</div>
  <div class="card" style="margin-top:16px"><div class="ch"><div><h3>Task board</h3><div class="sub">Linked to bets · EV shows what the task protects · overdue cards show cost of delay</div></div></div>
    <div class="kan">${cols.map(c => { const ts = ST.tasks.filter(t => t.status === c).sort((a, b) => od.includes(b.id) - od.includes(a.id)); return `<div class="col"><h4><span>${c.toUpperCase()}</span><span>${ts.length}</span></h4>${ts.map(t => { const i = ST.tasks.indexOf(t); const b = ST.bets.find(b => ('Bet ' + b.id) === t.link); return `<div class="tk ${od.includes(t.id) ? 'od' : ''}"><div class="tt">${esc(t.title)}</div><div class="tm"><span>👤 ${esc(t.owner)} · ⏱ ${t.due}</span><span class="imp">${impact(t)}</span></div>${od.includes(t.id) && b ? `<div class="xs dn" style="margin-top:4px">Overdue · ≈${Math.round(b.lift / GC.WEEKS)} attendees at risk per week (A)</div>` : ''}<div class="tm" style="margin-top:6px"><span class="xs">${esc(t.link || '')}</span><span><select data-t="${i}" data-f="status">${cols.map(s => `<option ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select> <button class="ghost xs" data-del="${i}" title="Delete">✕</button></span></div></div>`; }).join('')}</div>`; }).join('')}</div>
    <div class="row" style="margin-top:12px"><input id="ntTitle" placeholder="New task…" style="flex:1;min-width:220px"><select id="ntOwner">${knownOwners().map(o => `<option>${esc(o)}</option>`).join('')}</select><select id="ntDue">${Array.from({ length: 10 }, (_, k) => `<option>T-${10 - k}</option>`).join('')}</select><input id="ntLink" placeholder="Link (e.g. Bet 1)" style="width:130px"><button class="primary" id="ntAdd">Add task</button></div></div>
  <div class="card" style="margin-top:16px"><div class="ch"><div><h3>Campaigns · weekly actuals</h3><div class="sub">Spend ₹ (top) / registrations (bottom) · cells tinted red when cost per registration is &gt;20% above plan · edits update everything</div></div><button class="primary" id="nextWeek">+ Log ${tw(Math.min(GC.WEEKS, maxWeek() + 1))}</button></div>
    <div style="overflow:auto"><table class="grid-t"><thead><tr><th class="sticky">Campaign</th><th>Owner</th><th>Status</th><th>Budget</th><th>Show</th>${Array.from({ length: maxWeek() }, (_, i) => `<th>${tw(i + 1)}</th>`).join('')}</tr></thead><tbody>
    ${ST.campaigns.map((c, ci) => `<tr><td class="sticky"><b>${esc(c.name)}</b>${c.tag === 'USER' ? '<span class="tag user">USER</span>' : ''}</td><td><input data-c="${ci}" data-f="owner" value="${esc(c.owner)}" style="width:110px;text-align:left"></td><td><select data-c="${ci}" data-f="status">${['active', 'paused', 'stopped'].map(s => `<option ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td><input data-c="${ci}" data-f="budget" type="number" value="${c.budget}"></td><td><input data-c="${ci}" data-f="showRate" type="number" step="0.01" value="${c.showRate}" style="width:62px"></td>
      ${Array.from({ length: maxWeek() }, (_, i) => { const w = c.weeks[i] || { spend: 0, regs: 0 }; const bad = w.regs && w.spend / w.regs > c.planCostPerReg * 1.2; return `<td class="${bad ? 'bad' : ''}" title="${w.regs ? 'cost/reg ' + rs(w.spend / w.regs) + ' vs plan ' + rs(c.planCostPerReg) : ''}"><input data-c="${ci}" data-w="${i}" data-f="spend" type="number" value="${w.spend}" style="width:66px"><br><input data-c="${ci}" data-w="${i}" data-f="regs" type="number" value="${w.regs}" style="width:66px;margin-top:3px"></td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="row" style="margin-top:12px"><input id="ncName" placeholder="New campaign name"><input id="ncBudget" type="number" placeholder="Budget ₹" style="width:110px"><input id="ncOwner" placeholder="Owner"><button id="ncAdd">Add campaign</button></div></div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Guardrail readings</h3><div class="sub">Enter when collected · blank = no data</div><div class="row">NPS <input id="gNps" type="number" value="${ST.guard.nps ?? ''}" style="width:80px"> Deposit complaints % <input id="gCmp" type="number" step="0.1" value="${ST.guard.complaintsPct ?? ''}" style="width:80px"></div></div>
    <div class="card"><h3>Decision log</h3><div class="sub">Every change and decision, saved in this browser</div><div style="max-height:160px;overflow:auto;font-size:12px">${ST.log.map(l => `<div class="logl"><span class="muted">${esc(l.at)}</span> · ${esc(l.note)}</div>`).join('') || '<span class="muted">No changes yet.</span>'}</div></div>
  </div>`;
}

let SC = { from: 'paid_social', to: 'college_partners', amt: 0, show: 0, ref: 0 };
function plan(L) {
  const d = GC.targetDerivation();
  const steps = [['2025 actual', 2050, 'base'], ...d.levers.map(l => [l.bet, l.lift, 'lift']), ['2026 plan', 2864, 'total'], ['Venue cap', 3584, 'cap']];
  let run = 0; const max = 3700, short = n => n.replace("Bring back last year's visitors", 'Reactivation').replace('Make sign-ups turn up', 'Show-up').replace('Move money to cheaper channels', 'Reallocation').replace('Bring-a-friend day-2 pass', 'Friend pass').replace('College league pilot', 'League');
  const bars = steps.map(([n, v, t], i) => { let b, h; if (t !== 'lift') { b = 0; h = v; run = t === 'base' ? v : run; } else { b = run; h = v; run += v; } return `<div class="c" ${t === 'lift' ? `data-lev="${i - 1}" style="cursor:pointer" title="Click for the calculation"` : ''}><div class="lv">${t === 'lift' ? '+' : ''}${fmt(v)}</div><div class="b" style="height:${h / max * 170}px;margin-bottom:${b / max * 170}px;background:${t === 'lift' ? '#2348ff' : t === 'cap' ? '#c7f0d6' : t === 'total' ? '#0f172a' : '#94a3b8'}"></div><div class="lb">${esc(short(n))}</div></div>`; }).join('');
  return `<div class="card"><div class="ch"><div><h3>Scenario simulator</h3><div class="sub">Drag the levers · projection updates live · scenario estimate, not a forecast <span class="tag a">A</span></div></div><button class="ghost sm" id="scReset">Reset</button></div>
    <div class="grid" style="grid-template-columns:1.1fr 1fr;gap:24px">
      <div class="sliders">
        <label>Move budget <b id="v_amt"></b><input type="range" id="s_amt" min="0" max="20000" step="1000" value="${SC.amt}"></label>
        <div class="row">from <select id="s_from">${L.rows.map(r => `<option value="${r.channel}" ${r.channel === SC.from ? 'selected' : ''}>${r.name} (${rsk(r.budget - r.spend)} left)</option>`).join('')}</select> to <select id="s_to">${L.rows.map(r => `<option value="${r.channel}" ${r.channel === SC.to ? 'selected' : ''}>${r.name}</option>`).join('')}</select></div>
        <label>Show-rate change (e.g. deposit works better/worse) <b id="v_show"></b><input type="range" id="s_show" min="-10" max="10" step="1" value="${SC.show}"></label>
        <label>Fix referral efficiency (remaining weeks) <b id="v_ref"></b><input type="range" id="s_ref" min="0" max="40" step="5" value="${SC.ref}"></label>
      </div>
      <div><div class="xs muted">Projected attendees (best case)</div><div class="scnum" id="scNum"></div><div id="scDelta" class="sm"></div><div id="scBar" style="margin-top:6px"></div><div id="scNote" class="note"></div><div class="acts" id="scActs" style="margin-top:8px"></div></div>
    </div></div>
  <div class="grid g-7-5" style="margin-top:16px">
    <div class="card"><h3>Why 2,864? 2,050 → 2,864 (+40%)</h3><div class="sub">Net incremental attendees per bet, after overlap · click a blue bar for its calculation</div><div class="wf">${bars}</div><div id="levDetail" class="note"><b>+320 · Move money to cheaper channels</b><br>629 visitors gained in proven channels - 309 lost from cutting paid/creators <span class="tag a">S rates, A saturation</span> · click another blue bar</div></div>
    <div class="card"><h3>Targets and assumptions</h3><table><tr><td>Safe case</td><td>2,494</td></tr><tr><td><b>Plan (committed)</b></td><td><b>2,864</b></td></tr><tr><td>Stretch (venue cap)</td><td>3,584</td></tr><tr><td>Cost per attendee</td><td>₹134 → ₹105</td></tr></table>
      <h3 style="margin-top:14px">Assumption register</h3><table class="sm">${[['2025 channel show rates', 'S', 'provided data'], ['2026 timing mirrors 2025 curve', 'A', '±10% timing ≈ ±150 regs projected'], ['Deposit uplift +3 pts until test reads', 'A', '±3 pts ≈ ±85 attendees'], ['Diminishing returns (plan ÷ 2025 spend)^0.4', 'A', 'drives plan cost/reg'], ['League overlap ×0.7, friend ×0.75', 'A', 'netting vs other channels'], ['Venue cap 3,584', 'S', '2,500/day ÷ (51.5% × 1.354)']].map(([a, t, s]) => `<tr><td style="white-space:normal">${a}</td><td><span class="tag ${t === 'S' ? 's' : 'a'}">${t}</span></td><td class="xs muted" style="white-space:normal">${s}</td></tr>`).join('')}</table></div>
  </div>`;
}
function runScenario(L) {
  const F = GC.forecasts(ST, H); let tot = 0, notes = [];
  const r = SC.amt > 0 ? GC.simulateRealloc(ST, H, SC.from, SC.to, SC.amt) : null;
  if (r && r.error) notes.push('⚠ ' + r.error); else if (r) { tot += r.netVisitors; notes.push(`Budget move: ${sgn(r.netVisitors)} (lose ${r.visitorsLost} in ${r.from}, gain ${r.visitorsGained} in ${r.to})${r.warning ? ' · ' + r.warning : ''}`); }
  const showAdd = Math.round(F.seasonal.regs * SC.show / 100); if (SC.show) { tot += showAdd; notes.push(`Show rate ${SC.show > 0 ? '+' : ''}${SC.show} pts × ${fmt(F.seasonal.regs)} projected regs = ${sgn(showAdd)}`); }
  const ref = L.rows.find(x => x.channel === 'referrals'); if (SC.ref && ref) { const rem = Math.max(0, ref.projRegs - ref.regs); const add = Math.round(rem * SC.ref / 100 * ref.show); tot += add; notes.push(`Referral efficiency +${SC.ref}% on ${fmt(rem)} remaining regs × ${pct(ref.show)} show = ${sgn(add)}`); }
  const nv = Math.min(L.cap, F.seasonal.attendees + tot);
  $('#v_amt').textContent = rs(SC.amt); $('#v_show').textContent = (SC.show > 0 ? '+' : '') + SC.show + ' pts'; $('#v_ref').textContent = '+' + SC.ref + '%';
  $('#scNum').textContent = fmt(nv); $('#scNum').className = 'scnum ' + (nv >= 2864 ? 'up' : 'dn');
  $('#scDelta').innerHTML = `<b class="${tot >= 0 ? 'up' : 'dn'}">${sgn(tot)}</b> vs current projection ${fmt(F.seasonal.attendees)} · gap to plan <b>${sgn(nv - 2864)}</b>`;
  $('#scBar').innerHTML = rangeBar(Math.min(nv, F.linear.attendees + tot), nv, L.cap);
  $('#scNote').innerHTML = notes.map(esc).join('<br>') || 'Move a slider to see its effect.';
  $('#scActs').innerHTML = r && !r.error && r.netVisitors > 0 && !r.warning ? `<button class="chip-btn solid" data-act="task:Move ${rs(SC.amt)} from ${esc(r.from)} to ${esc(r.to)} (scenario ${sgn(r.netVisitors)})|${esc(ownerOf(r.from))}|Bet 1">Create task for this move</button>` : '';
  $('#scActs').querySelectorAll('[data-act]').forEach(b => b.onclick = () => runAct(b.dataset.act));
}

function history() {
  const ch = Object.values(H.channels).sort((a, b) => a.cacVisitor - b.cacVisitor);
  const L = GC.live(ST, H), F = GC.forecasts(ST, H);
  const lessons = [['875 people (31%) signed up but never came', 'Show rate 68.8% was the biggest leak', 'Bet 2: ₹49 deposit + waitlist release', 2], ['Paid social & creators: ₹274–337 per visitor, 50% show', '4–5× referrals (₹69), half the turn-up', 'Bet 1: cut to 20% of budget, move ₹1L', 1], [`Nurture emails: ${pct(H.nurture.nurturedShow, 1)} vs ${pct(H.nurture.notNurturedShow, 1)} show`, 'No measurable effect', 'Rejected: more reminder emails', 0], [`${fmt(H.bothDays)} came both days`, 'A loyal core that brings friends', 'Bet 5: bring-a-friend day-2 pass', 5]];
  return `<div class="card"><h3>What 2025 taught us → what we changed in 2026</h3><div class="sub">Every 2026 bet traces back to evidence in the provided dataset <span class="tag s">S</span></div>
    <table><thead><tr><th>Evidence (2025)</th><th style="text-align:left">So what</th><th style="text-align:left">2026 decision</th><th>Status now</th></tr></thead><tbody>${lessons.map(([e, s, d, b]) => { const st = b ? GC.betStatus(ST.bets[b - 1], L, ST).status : 'rejected'; return `<tr><td style="white-space:normal"><b>${esc(e)}</b></td><td style="text-align:left;white-space:normal">${esc(s)}</td><td style="text-align:left;white-space:normal">${esc(d)}</td><td><span class="pill ${st === 'no data' || st === 'rejected' ? 'grey' : st}">${st}</span></td></tr>`; }).join('')}</tbody></table></div>
  <div class="grid g-7-5" style="margin-top:16px">
    <div class="card"><h3>2025 actual vs 2026 plan vs 2026 projection</h3><table><thead><tr><th>Metric</th><th>2025 <span class="tag s">S</span></th><th>2026 plan <span class="tag a">A</span></th><th>2026 now <span class="tag sim">SIM</span></th></tr></thead><tbody>
      <tr><td>Verified attendees</td><td>2,050</td><td>2,864</td><td>${fmt(F.linear.attendees)}–${fmt(F.seasonal.attendees)}</td></tr>
      <tr><td>Registrations</td><td>2,800</td><td>3,430</td><td>${fmt(F.seasonal.regs)} proj.</td></tr>
      <tr><td>Show rate</td><td>68.8%</td><td>79.9%</td><td>${pct(F.blendedShowRate, 1)} exp.</td></tr>
      <tr><td>Cost per attendee</td><td>₹134</td><td>₹105</td><td>${rs(L.blendedCac)} (expected visitors)</td></tr>
      <tr><td>Paid + creators share of budget</td><td>51%</td><td>20%</td><td>${pct((L.rows.filter(r => ['paid_social', 'creators'].includes(r.channel)).reduce((a, r) => a + r.spend, 0)) / L.spend)} of spend</td></tr></tbody></table></div>
    <div class="card"><h3>Cost per verified visitor, 2025</h3><div class="sub">Bars = ₹ per visitor · dots = show rate</div><div style="height:230px"><canvas id="cHist"></canvas></div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Event-day gate flow · verified check-ins per hour</h3><div class="sub">2025 peak ${Math.max(...Object.values(BASE.hourly['12']))}/hour vs gate capacity ≈313/hour <span class="tag a">A</span> · at the 2026 plan, peak-day arrivals rise ~${pct(2864 / 2050 - 1)} → check staffing for ~${fmt(Math.max(...Object.values(BASE.hourly['12'])) * 2864 / 2050)}/hour</div><div style="height:220px"><canvas id="cHour"></canvas></div></div>`;
}

// ---------- bindings ----------
function runAct(a) {
  const [k, ...r] = a.split(':'); const v = r.join(':');
  if (k === 'ai') return askAI(v);
  if (k === 'go') return go(v);
  if (k === 'sim') { SC.from = v; SC.amt = Math.min(20000, Math.floor(Math.max(0, (GC.live(ST, H).rows.find(x => x.channel === v) || {}).budget - (GC.live(ST, H).rows.find(x => x.channel === v) || {}).spend) / 1000) * 1000) || 10000; SC.to = (BEST(GC.live(ST, H)) || {}).channel || 'college_partners'; return go('plan'); }
  if (k === 'task') { const [title, owner, link] = v.split('|'); const due = tw(Math.min(GC.WEEKS, ST.currentWeek + 1)); if (confirm(`Create task?\n\n“${title}”\nOwner: ${owner}\nDue: ${due}\nLinked: ${link}`)) { const res = addTask({ title, owner, due, link }); if (res.error) alert(res.error); } }
}
function bind(L) {
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => runAct(b.dataset.act));
  document.querySelectorAll('[data-lev]').forEach(b => b.onclick = () => { const l = GC.targetDerivation().levers[+b.dataset.lev]; $('#levDetail').innerHTML = `<b>+${l.lift} · ${esc(l.bet)}</b><br>${esc(l.calc)} <span class="tag a">${esc(l.tag)}</span>`; });
  if ($('#s_amt')) { const upd = () => { SC.amt = +$('#s_amt').value; SC.show = +$('#s_show').value; SC.ref = +$('#s_ref').value; SC.from = $('#s_from').value; SC.to = $('#s_to').value; runScenario(L); }; ['s_amt', 's_show', 's_ref', 's_from', 's_to'].forEach(id => $('#' + id).oninput = upd); $('#scReset').onclick = () => { SC = { from: 'paid_social', to: 'college_partners', amt: 0, show: 0, ref: 0 }; render(); }; runScenario(L); }
  document.querySelectorAll('[data-exp]').forEach(i => i.onchange = () => { const p = i.dataset.exp.split('.'); let o = ST.exp; for (const k of p.slice(0, -1)) o = o[k]; const old = o[p.at(-1)]; const v = i.value === '' ? null : +i.value; if (v != null && (isNaN(v) || v < 0)) { alert('Enter a non-negative number'); return render(); } o[p.at(-1)] = v; save(`USER experiment ${i.dataset.exp}: ${old ?? '–'} → ${v ?? '–'}`); });
  const gN = $('#gNps'); if (gN) { gN.onchange = () => { ST.guard.nps = gN.value === '' ? null : +gN.value; save('USER set NPS to ' + (gN.value || 'none')); }; $('#gCmp').onchange = e => { ST.guard.complaintsPct = e.target.value === '' ? null : +e.target.value; save('USER set deposit complaints % to ' + (e.target.value || 'none')); }; }
  const nw = $('#nextWeek'); if (nw) nw.onclick = () => { const w = maxWeek(); if (w >= GC.WEEKS) return alert('All 10 weeks already logged.'); ST.campaigns.forEach(c => { while (c.weeks.length < w + 1) c.weeks.push({ w: c.weeks.length + 1, spend: 0, leads: 0, regs: 0 }); }); ST.currentWeek = w + 1; save(`USER logged new week ${tw(w + 1)}: enter its spend and registrations`); };
  document.querySelectorAll('[data-c]').forEach(i => i.onchange = () => {
    const c = ST.campaigns[+i.dataset.c], f = i.dataset.f, v = ['owner', 'status'].includes(f) ? i.value : +i.value;
    if (typeof v === 'number' && (isNaN(v) || v < 0 || (f === 'showRate' && v > 1))) { alert('Invalid value'); return render(); }
    if (i.dataset.w != null) { const w = +i.dataset.w; c.weeks[w] = c.weeks[w] || { w: w + 1, spend: 0, leads: 0, regs: 0 }; const old = c.weeks[w][f]; c.weeks[w][f] = v; if (f === 'regs') c.weeks[w].leads = Math.max(c.weeks[w].leads, Math.round(v / 0.8)); c.tag = 'USER'; save(`USER ${c.name} ${tw(w + 1)} ${f}: ${old} → ${v}`); }
    else { const old = c[f]; c[f] = v; c.tag = 'USER'; save(`USER ${c.name} ${f}: ${old} → ${v}`); }
  });
  document.querySelectorAll('[data-t]').forEach(i => i.onchange = () => { const t = ST.tasks[+i.dataset.t]; const old = t[i.dataset.f]; t[i.dataset.f] = i.value; save(`Task ${t.id} ${i.dataset.f}: ${old} → ${i.value}`); });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const t = ST.tasks.splice(+b.dataset.del, 1)[0]; save(`Deleted task ${t.id} “${t.title}”`); });
  const ntAdd = $('#ntAdd'); if (ntAdd) ntAdd.onclick = () => { const r = addTask({ title: $('#ntTitle').value, owner: $('#ntOwner').value, due: $('#ntDue').value, link: $('#ntLink').value }); if (r.error) alert(r.error); };
  const ncAdd = $('#ncAdd'); if (ncAdd) ncAdd.onclick = () => { const n = $('#ncName').value.trim(), b = +$('#ncBudget').value; if (!n || !(b > 0)) return alert('Name and a positive budget are required');
    ST.campaigns.push({ id: 'K' + (ST.campaigns.length + 1), startWeek: ST.currentWeek, overlap: 1, channel: n.toLowerCase().replace(/\W+/g, '_'), name: n, owner: $('#ncOwner').value || 'Unassigned', budget: b, status: 'active', showRate: 0.75, planCostPerReg: 100, weeks: Array.from({ length: maxWeek() }, (_, i) => ({ w: i + 1, spend: 0, leads: 0, regs: 0 })), tag: 'USER' }); save(`USER added campaign ${n} (${rs(b)})`); };
  chartsFor(L);
}
function chartsFor(L) {
  Chart.defaults.font.family = 'Inter'; Chart.defaults.font.size = 11; Chart.defaults.color = '#64748b';
  const mk = (id, cfg) => { const el = document.getElementById(id); if (el) charts.push(new Chart(el, cfg)); };
  const base = { maintainAspectRatio: false, plugins: { legend: { display: false } } };
  const spark = (id, data, color = '#2348ff', plan) => mk(id, { type: 'line', data: { labels: data.map((_, i) => i), datasets: [{ data, borderColor: color, borderWidth: 2, pointRadius: 0, tension: .3, fill: { target: 'origin', above: color + '14' } }, ...(plan ? [{ data: plan, borderColor: '#94a3b8', borderDash: [3, 3], borderWidth: 1.5, pointRadius: 0 }] : [])] }, options: { ...base, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } } });
  const W = Array.from({ length: L.cw }, (_, i) => i + 1), ALLW = Array.from({ length: GC.WEEKS }, (_, i) => i + 1);
  const cum = W.map(w => ST.campaigns.reduce((a, c) => a + c.weeks.filter(x => x.w <= w).reduce((t, x) => t + x.regs, 0), 0));
  spark('spReg', cum, '#2348ff', W.map(w => Math.round(GC.planToDate(ST, H, w))));
  spark('spSpend', W.map(w => ST.campaigns.reduce((a, c) => a + c.weeks.filter(x => x.w <= w).reduce((t, x) => t + x.spend, 0), 0)), '#7c3aed');
  spark('spCac', W.map(w => { const s = ST.campaigns.reduce((a, c) => a + ((c.weeks[w - 1] || {}).spend || 0), 0), v = L.rows.reduce((a, r) => a + ((r.weeks[w - 1] || {}).regs || 0) * r.show, 0); return v ? Math.round(s / v) : null; }), '#d97706');
  const F = GC.forecasts(ST, H);
  mk('burn', { type: 'line', data: { labels: ALLW.map(tw), datasets: [
    { label: 'Actual', data: ALLW.map(w => w <= L.cw ? cum[w - 1] : null), borderColor: '#2348ff', backgroundColor: '#2348ff', borderWidth: 2.5, pointRadius: ALLW.map(w => w === L.cw ? 5 : 0), tension: .25, fill: { target: 'origin', above: '#2348ff12' } },
    { label: 'Projected', data: ALLW.map(w => w < L.cw ? null : w === L.cw ? cum[w - 1] : Math.round(cum[L.cw - 1] + (F.seasonal.regs - cum[L.cw - 1]) * (w - L.cw) / (GC.WEEKS - L.cw))), borderColor: '#2348ff', borderDash: [4, 4], borderWidth: 1.5, pointRadius: 0 },
    { label: 'Plan', data: ALLW.map(w => Math.round(GC.planToDate(ST, H, w))), borderColor: '#0f172a', borderDash: [2, 3], borderWidth: 1.5, pointRadius: 0 }] },
    options: { ...base, plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 8, boxHeight: 2 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' }, ticks: { maxTicksLimit: 5 }, suggestedMax: Math.round(Math.max(F.seasonal.regs, GC.planToDate(ST, H, GC.WEEKS)) * 1.05) } } } });
  for (const r of L.rows) mk('tr_' + r.id, { type: 'bar', data: { labels: W, datasets: [{ data: r.weeks.filter(w => w.w <= L.cw).map(w => w.regs), backgroundColor: W.map(w => w === L.cw ? '#2348ff' : '#c7d2fe'), borderRadius: 2 }] }, options: { responsive: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } } });
  const rr = L.rows.filter(x => x.recentCacVisitor).sort((a, b) => b.recentCacVisitor - a.recentCacVisitor);
  const valLbl = { id: 'vl', afterDatasetsDraw(c) { const { ctx } = c; ctx.save(); ctx.font = '600 10.5px Inter'; c.data.datasets.forEach((ds, di) => { if (ds.noLabel) return; c.getDatasetMeta(di).data.forEach((el, i) => { const v = ds.data[i]; if (v == null || v === 0 || (ds.minLbl && Math.abs(v) < ds.minLbl)) return; ctx.fillStyle = '#334155'; const hz = c.options.indexAxis === 'y'; ctx.textAlign = hz ? (v < 0 ? 'right' : 'left') : 'center'; ctx.fillText((ds.prefix || '') + v, hz ? el.x + (v < 0 ? -4 : 4) : el.x, hz ? el.y + 4 : el.y - 4); }); }); ctx.restore(); } };
  mk('cCac', { type: 'bar', plugins: [valLbl], data: { labels: rr.map(x => x.name.replace(' (new)', '')), datasets: [{ label: 'Marginal CAC', prefix: '₹', data: rr.map(x => Math.round(x.recentCacVisitor)), backgroundColor: rr.map(x => ({ green: '#12a150', amber: '#f59e0b', red: '#dc2626' })[gateOf(x.recentCacVisitor)]), borderRadius: 4 }, { label: 'Plan', noLabel: true, data: rr.map(x => Math.round(x.planCacVisitor)), backgroundColor: '#e2e8f0', borderRadius: 4 }] }, options: { ...base, indexAxis: 'y', plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { grid: { color: '#f1f5f9' }, suggestedMax: 400 }, y: { grid: { display: false } } } } });
  const D = GC.decompose(ST, H), bc = [...D.byChannel].sort((a, b) => a.gap - b.gap);
  mk('cGap', { type: 'bar', plugins: [valLbl], data: { labels: bc.map(x => x.channel.replace(' (new)', '')), datasets: [{ label: 'Volume', minLbl: 8, data: bc.map(x => x.volumeEffect), backgroundColor: '#94a3b8', borderRadius: 3 }, { label: 'Efficiency', minLbl: 8, data: bc.map(x => x.efficiencyEffect), backgroundColor: '#2348ff', borderRadius: 3 }] }, options: { ...base, indexAxis: 'y', plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { stacked: true, grid: { color: '#f1f5f9' } }, y: { stacked: true, grid: { display: false } } } } });
  mk('gapBridge', { type: 'bar', plugins: [valLbl], data: { labels: [...bc.map(x => x.channel.replace(' (new)', '')), 'TOTAL'], datasets: [{ label: 'Gap vs plan-to-date (regs)', data: [...bc.map(x => x.gap), D.total.gap], backgroundColor: [...bc.map(x => x.gap < 0 ? '#dc2626' : '#12a150'), '#0f172a'], borderRadius: 3 }] }, options: { ...base, indexAxis: 'y', scales: { x: { grid: { color: '#f1f5f9' } }, y: { grid: { display: false } } } } });
  const top = [...D.byChannel].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).slice(0, 3).map(x => x.channel);
  mk('cWow', { type: 'line', data: { labels: W.map(tw), datasets: L.rows.map(x => { const hl = top.includes(x.name); const c = hl ? ['#2348ff', '#dc2626', '#f59e0b'][top.indexOf(x.name)] : '#cbd5e1'; return { label: x.name, data: x.weeks.filter(w => w.w <= L.cw).map(w => w.regs), borderColor: c, backgroundColor: c, borderWidth: hl ? 2.5 : 1.2, pointRadius: hl ? 2.5 : 0, tension: .3, order: hl ? 0 : 1 }; }) }, options: { ...base, plugins: { legend: { display: true, position: 'right', labels: { boxWidth: 8 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' } } } } });
  mk('cEv', { type: 'bubble', data: { datasets: ST.bets.map(b => { const s = GC.betStatus(b, L, ST).status; const c = ({ green: '#12a150', amber: '#f59e0b', red: '#dc2626' })[s] || '#94a3b8'; return { label: '#' + b.id + ' ' + b.name, data: [{ x: Math.max(0.5, b.cost / 1000), y: Math.round(b.lift * b.conf), r: 6 + b.conf * 14 }], backgroundColor: c + 'cc', borderColor: c }; }) }, options: { ...base, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.dataset.label}: EV ${c.raw.y}, cost ₹${c.raw.x}K` } } }, scales: { x: { type: 'logarithmic', title: { display: true, text: 'Cost (₹K, log scale; ₹0 shown at 0.5)' }, grid: { color: '#f1f5f9' }, min: 0.3, max: 200 }, y: { title: { display: true, text: 'EV (visitors)' }, grid: { color: '#f1f5f9' }, min: 0, max: 300 } } }, plugins: [{ id: 'bl', afterDatasetsDraw(c) { const { ctx } = c; ctx.save(); ctx.font = '600 11px Inter'; ctx.fillStyle = '#334155'; c.data.datasets.forEach((ds, i) => { const el = c.getDatasetMeta(i).data[0]; ctx.fillText(ds.label.split(' ')[0], el.x + 10, el.y + 4); }); ctx.restore(); } }] });
  const ch = Object.values(H.channels).sort((a, b) => a.cacVisitor - b.cacVisitor);
  mk('cHist', { type: 'bar', plugins: [valLbl], data: { labels: ch.map(c => ({ referrals: 'Referrals', organic: 'Organic', college_partners: 'College', community: 'Community', ambassadors: 'Ambassadors', paid_social: 'Paid social', creators: 'Creators' })[c.channel]), datasets: [{ label: '₹ per visitor', prefix: '₹', data: ch.map(c => Math.round(c.cacVisitor)), backgroundColor: ch.map(c => c.cacVisitor > 200 ? '#dc2626' : '#2348ff'), borderRadius: 4, yAxisID: 'y' }, { type: 'line', noLabel: true, label: 'Show rate %', data: ch.map(c => Math.round(c.showRate * 100)), borderColor: '#12a150', backgroundColor: '#12a150', yAxisID: 'y1', pointRadius: 4, showLine: false }] }, options: { ...base, plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' }, suggestedMax: 380 }, y1: { position: 'right', min: 0, max: 100, grid: { display: false } } } } });
  if (BASE.hourly) { const hrs = [10, 11, 12, 13, 14, 15, 16, 17]; mk('cHour', { type: 'bar', data: { labels: hrs.map(h => h + ':00'), datasets: [{ label: 'Day 1', data: hrs.map(h => BASE.hourly['12'][h] || 0), backgroundColor: '#2348ff', borderRadius: 3 }, { label: 'Day 2', data: hrs.map(h => BASE.hourly['13'][h] || 0), backgroundColor: '#a5b4fc', borderRadius: 3 }, { type: 'line', label: '2026 plan peak (×1.40)', data: hrs.map(h => Math.round((BASE.hourly['12'][h] || 0) * 2864 / 2050)), borderColor: '#f59e0b', pointRadius: 0, borderWidth: 2 }, { type: 'line', label: 'Gate capacity/hour (A)', data: hrs.map(() => 313), borderColor: '#dc2626', borderDash: [5, 4], pointRadius: 0 }] }, options: { ...base, plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' } } } } }); }
}


const knownOwners = () => [...new Set([...ST.campaigns.map(c => c.owner), ...ST.bets.map(b => b.owner), ...ST.tasks.map(t => t.owner)])];
function addTask({ title, owner, due, link }) {
  title = String(title || '').trim(); owner = String(owner || '').trim();
  if (title.length < 4) return { error: 'Task title is required (min 4 characters).' };
  if (!owner) return { error: 'Owner is required.' };
  const owners = knownOwners(); if (!owners.map(o => o.toLowerCase()).includes(owner.toLowerCase())) return { error: `Unknown owner "${owner}". Valid owners: ${owners.join(', ')}` };
  if (!/^T-(10|[1-9])$/.test(due || '')) return { error: 'Due must be T-1 … T-10.' };
  const id = 'T' + (Math.max(0, ...ST.tasks.map(t => +t.id.slice(1))) + 1);
  ST.tasks.push({ id, title, owner, due, status: 'todo', link: link || '' }); save(`Task ${id} created: “${title}” (${owner}, ${due})`);
  return { ok: true, id };
}

// ---------------- AI copilot ----------------
let CHAT = [], PENDING = null;
const SYS = `You are the AI Growth Copilot inside the CampusFest 2026 Growth Center (Track A: maximise verified unique external attendees; Bengaluru; budget Rs 3L; plan 2,864, stretch 3,584 (venue cap), safe 2,494).
RULES:
1. Numbers ONLY from tool results in this conversation. Never use outside knowledge or invent figures. Call tools again if data may have changed (the user can edit data any time).
2. For any question involving data you are not sure exists, call data_coverage first. If the needed data is in notAvailable, say clearly "The data can't answer this" and name what data would be needed. Offer the closest answerable alternative.
3. Label provenance: S = 2025 dataset, A = assumption, SIM = simulated 2026 scenario (the fest hasn't happened; 2026 attendance is projected, never observed), USER = edited in app.
4. Show the formula and the inputs for every calculated number. Prefer the calculate tool for arithmetic; do not do mental math on more than two numbers.
5. Structure recommendations as: Observation (numbers) -> Interpretation (evidence vs assumption) -> Recommendation -> Confidence/what would change it. Don't claim causation without evidence.
6. Gates: use get_bets for green/amber/red status; recommend the gate's predefined action.
7. Tasks: you can only PROPOSE a task with propose_task; the user must click Confirm. Never say a task was created until the tool result says confirmed.
8. Follow-ups: reuse the previous question's entities/filters unless the user changes them. If ambiguous, ask one short clarifying question.
9. DIAGNOSIS RECIPE for any "why / what's wrong / behind" question: call decompose_gap (volume vs efficiency by channel) AND get_channels (marginal CAC vs plan, gates) AND, for the worst channel, get_trend; then explain the biggest contributors with numbers. Distinguish registration gap (observed, SIM) from attendance (projected, A). Expensive channels being cut is the PLAN, not a cause of the gap unless decompose_gap shows it.
10. If a tool returns an error saying a field is not in the data, tell the user the data cannot answer and why; NEVER present "undefined"/null groups as findings.
11. Tasks: owners must be real people/roles from get_channels/get_bets/list_tasks (e.g. the referrals campaign owner). Pick a due week that is not in the past (current week from get_overview). Link the task to the relevant bet or campaign.
12. Weeks: T-n means n weeks before the fest. The current week is in get_overview (thisWeek); 'next week' = nextWeek (e.g. now T-5 -> next week T-4, NOT T-1). Call get_overview before choosing a due week.
13. ONLY if the question is about a bet, experiment, A/B test, holdout, deposit, reactivation, league or friend invites: your FIRST line must be 'Gate: <GREEN|AMBER|RED|NO DATA> — <pre-agreed action>' copied from that bet's gate in the snapshot, THEN the stats. A significant sub-result does not make the gate green; say what else the gate needs. Do NOT add a Gate line to other questions.
14. CAC vocabulary: say 'average cost per registration (to date)' for costPerReg and 'marginal CAC per expected visitor (last 2 weeks)' for marginalCac2wk; never mix them without naming which.
15. Reallocation answers must show the math: source CAC used, receiving marginal CAC used, formula (net = amount/toMarginalCAC - amount/fromCAC), the absorption cap and the diminishing-returns assumption, and one risk.
16. Recommendations: end with 'Do:' (one action, owner, by when), 'Why:' (the number), 'Risk / what would change this:' (one line). No generic 'Interpretation/Confidence' boilerplate.
17. Follow-ups ('instead', 'that', 'only ₹2,000'): reuse the channels/amounts from the previous turn.
18. When the data cannot answer, name the missing field AND offer one concrete query it can run (e.g. registrations and show rate by channel).
19. Provenance tags: 2025 dataset facts = (S); anything 2026 (registrations, spend, CAC, tasks, gaps) = (SIM); targets, show-rate and lift estimates = (A). Never tag 2026 numbers as (S). Say each fact once; never repeat a paragraph.
21. If parts you list don't add up to a total because of rounding (e.g. volume −5 + efficiency −53 vs gap −57), add '(±1 rounding)'. When quoting 2026 channel CACs, say 'marginal, SIM' to distinguish them from 2025 averages.
20. Be concise: max ~150 words unless asked for detail.`;
const TOOLS = [
  t('get_overview', 'Live headline: registrations, spend, pacing vs plan, projected attendees (two methods), alerts, budget.', {}),
  t('get_channels', 'Per-campaign 2026 metrics (SIM): budget, spend, leads, regs, cost/reg, show rate assumption, CAC to date, marginal CAC (last 2 weeks), plan CAC, projected visitors, owner, status.', {}),
  t('get_trend', 'Week-by-week spend, regs, leads, cost/reg, CAC for one channel (or all).', { channel: { type: 'string', description: 'channel key or name, optional' } }),
  t('decompose_gap', 'Splits the registration gap vs plan-to-date into volume (spend) and efficiency (cost per reg) effects, by channel.', {}),
  t('get_forecast', 'Projected final registrations and attendees by two methods (linear, 2025-seasonality) with methods.', {}),
  t('get_bets', 'The 5 bets with lift, confidence, EV, cost, owner, live gate status computed from experiment data (deposit A/B with z-test, reactivation holdout, league teams+fan RSVPs, friend invites), and the pre-agreed action. Includes raw experiment counts.', {}),
  t('get_target_derivation', 'How the plan 2,864, stretch 3,584, safe 2,494, CAC and EV ranking were derived (deck model).', {}),
  t('get_history_2025', '2025 actual baseline (S): funnel, channel CAC/show rates, day split, nurture effect, statuses, targets, verified check-ins per hour on each event day.', {}),
  t('query_2025_people', 'Flexible count over 2025 deduplicated person records. Filters on fields: type(external|internal|staff|test), source(campaign|walk_in|internal_registration|event_access), channel(ambassadors|paid_social|creators|college_partners|referrals|organic|community), registered(true/false), status(confirmed|cancelled|waitlisted|interested), attended, day1, day2, bothDays, nurtured, optedOut, regMonth(YYYY-MM). Default type=external. Returns people, registered, attended, registeredAndAttended, showRate, bothDays.', { filter: { type: 'object', description: 'field -> value or [values]' }, groupBy: { type: 'string' } }),
  t('query_2026_campaigns', 'Flexible aggregate over 2026 SIM campaign-week rows. filter fields: channel, name, owner, status. groupBy: channel|owner|status|week|null. weeks: [from,to] week numbers 1..10 (1 = T-10). Returns spend, regs, leads, visitorsExpected, costPerReg, cacPerExpectedVisitor, leadToReg.', { filter: { type: 'object' }, groupBy: { type: 'string' }, weeks: { type: 'array', items: { type: 'number' } } }),
  t('simulate_reallocation', 'Scenario: move Rs amount from one channel to another; returns visitors lost/gained/net with diminishing-returns assumption.', { from: { type: 'string' }, to: { type: 'string' }, amount: { type: 'number' } }, ['from', 'to', 'amount']),
  t('calculate', 'Evaluate an arithmetic expression exactly (+ - * / parentheses, decimal numbers; no %).', { expression: { type: 'string' } }, ['expression']),
  t('list_tasks', 'All tasks with owner, due week, status, link, and which are overdue.', {}),
  t('propose_task', 'Propose a new task. It is NOT saved until the user clicks Confirm in the chat.', { title: { type: 'string' }, owner: { type: 'string' }, due: { type: 'string', description: 'T-1..T-10' }, link: { type: 'string' }, reason: { type: 'string' } }, ['title', 'owner', 'due']),
  t('data_coverage', 'What data exists and what does NOT (use before answering anything unusual).', {}),
];
function t(name, description, properties, required = []) { return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }; }
function runTool(name, a) {
  const L = GC.live(ST, H), r = x => typeof x === 'number' ? Math.round(x * 100) / 100 : x;
  switch (name) {
    case 'get_overview': { const F = GC.forecasts(ST, H); return { asOf: tw(L.cw), thisWeek: tw(L.cw), nextWeek: tw(Math.min(GC.WEEKS, L.cw + 1)), weekNote: 'T-n = n weeks before the fest; next week = smaller n', weekOf10: L.cw, regsToDate: L.regs, planRegsToDate: L.plan.planRegsToDate, pacingVsPlan: r(L.pacing), spendToDate: L.spend, approvedBudget: 300000, currentCampaignBudgets: L.plan.budget, budgetNote: 'approvedBudget = 2026 approved Rs 3L (A); currentCampaignBudgets = sum of campaign budgets as edited', blendedCacExpectedVisitor: r(L.blendedCac), projectedAttendees: { linear: F.linear.attendees, seasonal: F.seasonal.attendees }, plan: L.plan, cap: L.cap, alerts: GC.alertsList(ST, H), guardrailInputs: ST.guard, provenance: 'SIM (2026 scenario) + A (plan)' }; }
    case 'get_channels': return L.rows.map(x => ({ channel: x.channel, name: x.name, group: ['paid_social', 'creators'].includes(x.channel) ? 'expensive: being cut per plan (deck)' : ['league', 'reactivation'].includes(x.channel) ? 'new bet' : 'proven channel (deck)', owner: x.owner, status: x.status, budget: x.budget, spend: x.spend, budgetUsed: r(x.budgetUsed), leads: x.leads, regs: x.regs, costPerReg: r(x.costPerReg), showRateAssumed: r(x.show), cacToDate: r(x.cacVisitor), marginalCac2wk: r(x.recentCacVisitor), planCac: r(x.planCacVisitor), projectedVisitors: Math.round(x.projVisitors), provenance: x.tag }));
    case 'get_trend': return GC.trend(ST, H, a.channel, a.metric);
    case 'decompose_gap': return GC.decompose(ST, H);
    case 'get_forecast': return GC.forecasts(ST, H);
    case 'get_bets': return { bets: ST.bets.map(b => { const s = GC.betStatus(b, L, ST); return { id: b.id, name: b.name, lift: b.lift, confidence: b.conf, ev: Math.round(b.lift * b.conf), cost: b.cost, owner: b.owner, start: b.start, status: s.status, signalValue: r(s.value), signalDetail: s.detail, action: s.action, redRule: b.red }; }), experiments: ST.exp, depositUpliftUsed: L.depositUplift, depositUpliftSource: L.depositUpliftSource, provenance: 'experiment counts are SIM unless edited (USER)' };
    case 'get_target_derivation': return GC.targetDerivation();
    case 'get_history_2025': { const { curve, ...h } = H; return { ...h, hourlyCheckinsByDay: BASE.hourly, provenance: 'S' }; }
    case 'query_2025_people': return GC.queryHistory(BASE, { filter: a.filter || {}, groupBy: a.groupBy || null });
    case 'query_2026_campaigns': return GC.queryLive(ST, H, { filter: a.filter || {}, groupBy: a.groupBy === undefined ? 'channel' : a.groupBy, weeks: a.weeks });
    case 'simulate_reallocation': return GC.simulateRealloc(ST, H, a.from, a.to, +a.amount);
    case 'calculate': { const e = String(a.expression); if (!/^[\d\s+\-*/().,]+$/.test(e)) return { error: 'Only numbers and + - * / ( ) allowed (no %; write 15% as 0.15)' }; try { const v = Function('return (' + e.replace(/,/g, '') + ')')(); if (!isFinite(v)) return { error: 'Result is not finite (division by zero?)' }; return { expression: e, result: v }; } catch { return { error: 'Invalid expression' }; } }
    case 'list_tasks': { const o = overdue().map(x => x.id); return ST.tasks.map(x => ({ ...x, overdue: o.includes(x.id) })); }
    case 'propose_task': { const ow = knownOwners(); if (!ow.map(o => o.toLowerCase()).includes(String(a.owner || '').toLowerCase())) return { error: `Unknown owner "${a.owner}". Use a real owner: ${ow.join(', ')} (campaign owners are in get_channels).` }; if (!/^T-(10|[1-9])$/.test(a.due || '')) return { error: 'due must be T-1..T-10' }; if (dueW(a.due) > GC.WEEKS + 1 - ST.currentWeek) return { error: `due ${a.due} is already in the past; current week is ${tw(ST.currentWeek)}` }; PENDING = { title: a.title, owner: a.owner, due: a.due, link: a.link || '', reason: a.reason || '' }; return { status: 'awaiting user confirmation in the chat UI; not saved yet', proposal: PENDING }; }
    case 'data_coverage': return GC.coverage();
    default: return { error: 'unknown tool' };
  }
}
function initChat() {
  $('#chatForm').onsubmit = e => { e.preventDefault(); const q = $('#chatIn').value.trim(); if (q) { $('#chatIn').value = ''; ask(q); } };
  const sug = ['▶ Run guided demo (7 steps, pauses for your Confirm)', 'Why are we behind pace?', 'Which channel should we cut or scale, and why?', 'What if we move ₹5K instead?', 'Why is the target 2,864?', 'What was the 2025 show rate for referrals vs paid social?', "What's the gender split of registrants?", 'Create a task for the referrals owner to fix CAC'];
  $('#suggest').innerHTML = sug.map(s => `<button type="button">${esc(s)}</button>`).join('');
  $('#suggest').querySelectorAll('button').forEach(b => b.onclick = () => b.textContent.startsWith('▶') ? demo() : ask(b.textContent));
  renderChat();
}
let VIS = [], UINOTE = []; // UI events are attached to the next user turn so they never split a tool-call chain
function renderChat() {
  $('#chat').innerHTML = (VIS.length ? VIS : [{ r: 'a', x: 'Hi! I answer only from the live data in this app (2025 dataset + simulated 2026 scenario). Ask me to measure, diagnose, recommend, or create a task. I will tell you when the data cannot answer.' }])
    .map(m => m.r === 'apply' ? `<div><button class="chip-btn solid" data-apply='${esc(JSON.stringify(m.a))}'>Open this scenario in the simulator →</button></div>` : m.r === 'confirm' ? `<div class="confirm"><b>Proposed task</b> (not saved yet)<br>${esc(m.p.title)}<br><span class="muted">Owner ${esc(m.p.owner)} · due ${esc(m.p.due)} · ${esc(m.p.link)}</span><br>${esc(m.p.reason)}<div class="row" style="margin-top:6px">${m.done ? `<i>${esc(m.done)}</i>` : `<button data-ok="${m.i}">Confirm</button><button class="ghost" data-no="${m.i}">Cancel</button>`}</div></div>`
      : `<div class="msg ${m.r}">${esc(m.x)}</div>`).join('');
  $('#chat').scrollTop = 1e9;
  $('#chat').querySelectorAll('[data-apply]').forEach(b => b.onclick = () => { const a = JSON.parse(b.dataset.apply); const L = GC.live(ST, H); const f = L.rows.find(r => r.channel === a.from || r.name === a.from), t = L.rows.find(r => r.channel === a.to || r.name === a.to); if (f) SC.from = f.channel; if (t) SC.to = t.channel; SC.amt = Math.min(20000, +a.amount || 0); go('plan'); });
  $('#chat').querySelectorAll('[data-ok]').forEach(b => b.onclick = () => { const m = VIS[+b.dataset.ok]; const res = addTask(m.p); m.done = res.error ? 'Not saved: ' + res.error : `Confirmed: saved as ${res.id}. See 4 · Execute.`; UINOTE.push(`[UI] User clicked Confirm. Result: ${m.done}`); renderChat(); });
  $('#chat').querySelectorAll('[data-no]').forEach(b => b.onclick = () => { const m = VIS[+b.dataset.no]; m.done = 'Cancelled by user. Nothing saved.'; UINOTE.push('[UI] User clicked Cancel on the proposed task.'); renderChat(); });
}
async function demo() {
  const steps = ['Why are we behind pace? Give the top 2 drivers with numbers.', 'What if we move ₹5,000 from Paid Social to College Partnerships instead?', 'And if we only move ₹2,000?', 'Create a task for the College Partnerships owner to execute the ₹5,000 move, due next week.', 'What is open on the board now, and did creating that task change the projection?', 'Is the reactivation holdout result statistically significant? Show n and z.', "What's the gender split of registrants?"];
  for (const s of steps) {
    await ask(s); await new Promise(r => setTimeout(r, 300));
    if (VIS.some(v => v.r === 'confirm' && !v.done)) { VIS.push({ r: 't', x: '⏸ demo paused: click Confirm or Cancel on the proposed task to continue' }); renderChat(); while (VIS.some(v => v.r === 'confirm' && !v.done)) await new Promise(r => setTimeout(r, 300)); }
  }
}
// Snapshot of the live state sent with every turn, so most questions need 0-1 tool round trips (latency).
function snapshot() {
  try {
    const L = GC.live(ST, H), r = x => typeof x === 'number' ? Math.round(x * 100) / 100 : x;
    return JSON.stringify({ overview: runTool('get_overview', {}), channels: L.rows.map(x => ({ channel: x.channel, name: x.name, owner: x.owner, status: x.status, budget: x.budget, spend: x.spend, regs: x.regs, costPerReg: r(x.costPerReg), cacToDate: r(x.cacVisitor), marginalCac2wk: r(x.recentCacVisitor), planCac: r(x.planCacVisitor), projectedVisitors: Math.round(x.projVisitors) })), gap: GC.decompose(ST, H), bets: runTool('get_bets', {}).bets.map(b => ({ id: b.id, name: b.name, owner: b.owner, gate: b.status, detail: b.signalDetail, action: b.action })) });
  } catch (e) { return '{}'; }
}
// Keep old tool outputs short in history: fewer input tokens = faster first token.
function chatHistory() {
  const lastUser = CHAT.map(m => m.role).lastIndexOf('user');
  let a0 = Math.max(0, CHAT.length - 30); while (a0 > 0 && CHAT[a0].role !== 'user') a0--; // never start mid tool-call chain
  return CHAT.slice(a0).map((m, i, a) => m.role === 'tool' && (a0 + i) < lastUser ? { ...m, content: m.content.slice(0, 600) } : m);
}
async function streamTurn(onText) {
  const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: SYS + '\n\nLIVE SNAPSHOT (current, SIM/A provenance; use it directly instead of calling get_overview/get_channels/get_bets/decompose_gap unless you need more fields):\n' + snapshot() }, ...chatHistory()], tools: TOOLS }) });
  if (!res.ok || !(res.headers.get('content-type') || '').includes('event-stream')) { const j = await res.json().catch(() => ({})); throw new Error(j.error || res.status); }
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', content = '', calls = [];
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop();
    for (const ln of lines) {
      if (!ln.startsWith('data: ') || ln === 'data: [DONE]') continue;
      let d; try { d = JSON.parse(ln.slice(6)).choices?.[0]?.delta; } catch { continue; } if (!d) continue;
      if (d.content) { content += d.content; onText(content); }
      (d.tool_calls || []).forEach(tc => { const c = calls[tc.index] ||= { id: '', type: 'function', function: { name: '', arguments: '' } }; if (tc.id) c.id = tc.id; if (tc.function?.name) c.function.name += tc.function.name; if (tc.function?.arguments) c.function.arguments += tc.function.arguments; });
    }
  }
  calls = calls.filter(Boolean);
  return calls.length ? { role: 'assistant', content: content || null, tool_calls: calls } : { role: 'assistant', content };
}
const EVL = { get_overview: 'live headline (2026 SIM, as of this week)', get_channels: 'campaign metrics (2026 SIM)', get_trend: 'weekly trend (2026 SIM)', decompose_gap: 'gap bridge: volume vs efficiency (2026 SIM vs plan A)', get_forecast: 'projection, 2 methods', get_bets: 'experiment gates (SIM counts)', get_target_derivation: 'deck target model (A)', get_history_2025: '2025 dataset (S)', query_2025_people: '2025 people records (S)', query_2026_campaigns: '2026 campaign-week rows (SIM)', simulate_reallocation: 'reallocation scenario (A: diminishing returns)', calculate: 'exact calculation', list_tasks: 'execution board', propose_task: 'task proposal (needs your Confirm)', data_coverage: 'data coverage check' };
// Deterministic guardrail: questions about a bet/experiment always show the pre-agreed gate decision first.
function gateLine(q) {
  const k = [[/deposit|no.?show|a\/b/i, 2], [/reactivat|holdout|lapsed/i, 3], [/league|fan|rsvp/i, 4], [/invite|friend|plus.?one/i, 5]].find(([re]) => re.test(q));
  if (!k) return null;
  const b = ST.bets.find(x => x.id === k[1]) || ST.bets[k[1] - 1]; if (!b) return null;
  const s = GC.betStatus(b, GC.live(ST, H), ST);
  const sig = /significant/i.test(s.detail || '') && !/not significant|inconclusive/i.test(s.detail || ''); return `Gate: ${String(s.status).toUpperCase()} — ${s.action}${s.detail ? ' (' + s.detail + ')' : ''}` + (sig && /amber/i.test(s.status) ? '\nStatistically real, commercially not yet: the lift is significant but below the green threshold, so change the message/offer and re-test before scaling.' : '');
}
async function ask(q) {
  VIS.push({ r: 'u', x: q }); CHAT.push({ role: 'user', content: (UINOTE.length ? UINOTE.splice(0).join('\n') + '\n\n' : '') + q }); VIS.push({ r: 't', x: 'thinking…' }); renderChat();
  const t0 = performance.now();
  try {
    for (let step = 0; step < 6; step++) {
      let live = null;
      const m = await streamTurn(txt => { if (!live) { VIS.pop(); if (step === 0) VIS.push({ r: 't', x: '✓ evidence: live snapshot (overview, channels, gap, gates)' }); live = { r: 'a', x: '' }; VIS.push(live); renderChat(); } live.x = txt; const el = $('#chat').lastElementChild; if (el) { el.textContent = txt; $('#chat').scrollTop = 1e9; } else renderChat(); });
      CHAT.push(m);
      if (m.tool_calls) {
        if (live) { VIS.pop(); }
        if (VIS[VIS.length - 1]?.x !== 'thinking…') VIS.push({ r: 't', x: 'thinking…' });
        for (const c of m.tool_calls) {
          let args = {}; try { args = JSON.parse(c.function.arguments || '{}'); } catch { }
          const out = runTool(c.function.name, args);
          VIS.splice(VIS.length - 1, 0, { r: 't', x: `✓ evidence: ${EVL[c.function.name] || c.function.name}${Object.keys(args).length ? ' · ' + Object.entries(args).map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : v)).join(', ') : ''}` });
          CHAT.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out).slice(0, 8000) });
          if (c.function.name === 'simulate_reallocation' && out && !out.error) VIS.splice(VIS.length - 1, 0, { r: 'apply', a: args });
          if (c.function.name === 'propose_task' && PENDING) { VIS.splice(VIS.length - 1, 0, { r: 'confirm', p: PENDING, i: VIS.length - 1 }); PENDING = null; }
        }
        renderChat(); continue;
      }
      if (!live) { VIS.pop(); live = { r: 'a', x: m.content || '(no answer)' }; VIS.push(live); }
      const g = gateLine(q); if (g && !/^\s*Gate:/i.test(live.x)) live.x = g + '\n\n' + live.x; // guarantee: experiment answers always lead with the decision
      VIS.push({ r: 't', x: `answered in ${((performance.now() - t0) / 1000).toFixed(1)}s` });
      VIS.forEach((v, i) => { if (v.r === 'confirm') v.i = i; }); renderChat(); return;
    }
    VIS.pop(); VIS.push({ r: 'a', x: 'I stopped after 6 tool steps without a final answer. Please narrow the question.' });
  } catch (e) { if (VIS[VIS.length - 1]?.r === 't') VIS.pop(); VIS.push({ r: 'a', x: 'Copilot unavailable: ' + e.message + (location.protocol === 'file:' ? ' (open via the deployed site so /api/chat works)' : '') }); }
  VIS.forEach((v, i) => { if (v.r === 'confirm') v.i = i; }); renderChat();
}
boot();
