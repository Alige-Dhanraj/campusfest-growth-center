/* CampusFest Growth Center - UI. All numbers come from engine.js over one live state (ST). */
const KEY = 'gc_state_v1';
let BASE, H, ST, TAB = 'home', charts = [];
const $ = s => document.querySelector(s);
const fmt = n => n == null || isNaN(n) ? '–' : Math.round(n).toLocaleString('en-IN');
const rs = n => n == null || isNaN(n) ? '–' : '₹' + fmt(n);
const rsk = n => n == null || isNaN(n) ? '–' : '₹' + (Math.abs(n) >= 1e5 ? (n / 1e5).toFixed(2) + 'L' : Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'K' : fmt(n));
const pct = (n, d = 0) => n == null || isNaN(n) ? '–' : (n * 100).toFixed(d) + '%';
const sgn = n => (n > 0 ? '+' : '') + fmt(n);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tw = w => 'T-' + (GC.WEEKS + 1 - w);
const dueW = d => +String(d).replace(/[^0-9]/g, '') || 0;
const overdue = () => ST.tasks.filter(t => t.status !== 'done' && dueW(t.due) > GC.WEEKS + 1 - ST.currentWeek);
const maxWeek = () => Math.max(...ST.campaigns.map(c => c.weeks.length));
const gateOf = v => v == null ? 'grey' : v <= 165 ? 'green' : v <= 200 ? 'amber' : 'red';
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2200); };
const TITLES = { home: ['Command center', 'Are we on track for 2,864 verified attendees, and what should we do this week?'], channels: ['Channels', 'Where registrations come from, what they cost, and why we are off plan'], bets: ['Experiments & bets', 'Five bets with gates agreed in advance: scale, change or stop'], execute: ['Execution', 'Tasks, owners and weekly campaign actuals. Edits update every number and the AI.'], plan: ['Plan & model', 'How the 2,864 target is built, and a budget scenario simulator'], history: ['2025 baseline', 'What actually happened last year (provided dataset, deduplicated)'] };

function save(note) { if (note) ST.log.unshift({ at: new Date().toLocaleString(), note }); ST.log = ST.log.slice(0, 200); localStorage.setItem(KEY, JSON.stringify(ST)); render(); if (note) toast('Saved · ' + note.slice(0, 60)); }
async function boot() {
  BASE = await (await fetch('data/campusfest2025.json')).json();
  H = GC.hist(BASE);
  try { ST = JSON.parse(localStorage.getItem(KEY)); } catch { ST = null; }
  if (!ST || ST.version !== 4) ST = GC.seed2026(H);
  $('#weekSel').onchange = e => { ST.currentWeek = +e.target.value; save('Data as-of week set to ' + tw(ST.currentWeek)); };
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => go(b.dataset.t));
  $('#menuBtn').onclick = e => { e.stopPropagation(); $('#menuPop').classList.toggle('open'); };
  document.addEventListener('click', () => $('#menuPop').classList.remove('open'));
  $('#resetBtn').onclick = () => { if (confirm('Reset all 2026 edits, tasks and chat back to the original data? (2025 source data never changes.)')) { ST = GC.seed2026(H); CHAT = []; VIS = []; localStorage.removeItem(KEY); save('Reset to original data'); renderChat(); } };
  $('#exportBtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(ST, null, 1)], { type: 'application/json' })); a.download = 'growth-center-state.json'; a.click(); };
  $('#importInp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.campaigns || !j.bets) throw 0; ST = j; save('Imported data file'); } catch { alert('Not a valid Growth Center export.'); } };
  $('#aiBtn').onclick = () => toggleAI(); $('#cpClose').onclick = () => toggleAI(false);
  initChat(); render();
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
  $('#view').innerHTML = ({ home, channels, bets, execute, plan, history })[TAB](L);
  bind(L);
}

// ---------- insight engine: ranked "needs attention" items, each with an action ----------
function insights(L) {
  const out = [], D = GC.decompose(ST, H), F = GC.forecasts(ST, H);
  const worst = D.byChannel[0];
  if (worst && worst.gap < -10) {
    const eff = Math.abs(worst.efficiencyEffect) >= Math.abs(worst.volumeEffect);
    out.push({ sev: 'red', score: Math.abs(worst.gap) * 3, title: `${worst.channel} is ${fmt(-worst.gap)} registrations behind plan`, why: eff ? `Each rupee buys fewer sign-ups: cost per registration ${rs(worst.actualCostPerReg)} vs plan ${rs(worst.planCostPerReg)} (efficiency ${sgn(worst.efficiencyEffect)}). It is the biggest single contributor to the ${fmt(-D.total.gap)}-registration gap.` : `It has spent less than planned (volume ${sgn(worst.volumeEffect)}). It is the biggest single contributor to the ${fmt(-D.total.gap)}-registration gap.`,
      acts: [['Simulate a fix', `sim:${L.rows.find(r => r.name === worst.channel)?.channel}`], ['Ask AI why', `ai:Why is ${worst.channel} behind plan? Use decompose_gap and get_trend and recommend an action.`]] });
  }
  for (const r of L.rows.filter(r => r.status !== 'stopped' && r.recentCacVisitor > 200)) out.push({ sev: 'red', score: 60 + r.spend / 1000, title: `${r.name}: ${rs(r.recentCacVisitor)} per visitor, above the ₹200 guardrail`, why: `Planned to be cut (deck). It still has ${rsk(r.budget - r.spend)} unspent; moving it to a proven channel buys more visitors.`, acts: [['Simulate move', `sim:${r.channel}`], ['Create task', `task:Wind down ${r.name} and move remaining budget|${r.owner}|Bet 1`]] });
  const b1 = GC.betStatus(ST.bets[0], L, ST);
  if (b1.status === 'amber') out.push({ sev: 'amber', score: 70, title: `${L.bet1Channel} marginal CAC is ${rs(b1.value)}: amber (₹166–200)`, why: `Plan was ${rs(L.rows.find(r => r.name === L.bet1Channel)?.planCacVisitor)}. Pre-agreed action: refresh incentives before moving money.`, acts: [['Create task', `task:Refresh ${L.bet1Channel} incentives (CAC ${rs(b1.value)} amber)|${L.rows.find(r => r.name === L.bet1Channel)?.owner}|Bet 1`], ['Ask AI', `ai:Why has ${L.bet1Channel} CAC risen? Show the weekly trend.`]] });
  for (const b of ST.bets.slice(1)) { const s = GC.betStatus(b, L, ST); if (s.status === 'amber' || s.status === 'red') out.push({ sev: s.status, score: s.status === 'red' ? 65 : 40, title: `Bet ${b.id} · ${b.name}: ${s.status}`, why: s.detail, acts: [['Open experiment', 'go:bets'], ['Create task', `task:${b.name}: ${s.action}|${b.owner}|Bet ${b.id}`]] }); }
  const od = overdue(); if (od.length) out.push({ sev: 'red', score: 45, title: `${od.length} overdue task${od.length > 1 ? 's' : ''}`, why: od.map(t => `“${t.title}” (${t.owner}, due ${t.due})`).join('; '), acts: [['Open board', 'go:execute']] });
  const g = ST.guard; if (g.nps != null && g.nps < 30) out.push({ sev: 'red', score: 55, title: `NPS ${g.nps} below +30`, why: 'Guardrail breached.', acts: [['Ask AI', 'ai:NPS is below the guardrail. What should we check?']] });
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}
const actBtn = ([label, a]) => `<button class="chip-btn" data-act="${esc(a)}">${esc(label)}</button>`;

// ---------- views ----------
const wk = w => ST.campaigns.reduce((a, c) => a + ((c.weeks[w - 1] || {}).regs || 0), 0);
function home(L) {
  const F = GC.forecasts(ST, H), D = GC.decompose(ST, H), lo = F.linear.attendees, hi = F.seasonal.attendees, plan = 2864;
  const short = plan - hi, sev = hi >= plan ? 'green' : hi >= plan * 0.95 ? 'amber' : 'red';
  const top2 = D.byChannel.filter(x => x.gap < 0).slice(0, 2);
  const peak = GC.peakOccupancy(Math.min(hi, L.cap));
  const gates = ST.bets.map(b => GC.betStatus(b, L, ST).status), gc = k => gates.filter(x => x === k).length;
  const ins = insights(L);
  const rows = [...L.rows].sort((a, b) => (b.recentCacVisitor || 0) - (a.recentCacVisitor || 0));
  return `
  <div class="card hero">
    <div>
      <div class="eyebrow">Outlook · ${tw(L.cw)} · ${GC.WEEKS - L.cw} weeks to go</div>
      <div class="big">${hi >= plan ? `On track: projected <strong>${fmt(lo)}–${fmt(hi)}</strong> verified attendees vs the 2,864 plan.` : `Projected <strong>${fmt(lo)}–${fmt(hi)}</strong> verified attendees: <em>${fmt(short)}–${fmt(plan - lo)} short</em> of the 2,864 plan.`}</div>
      <div class="why">${top2.length ? `Main drivers: ${top2.map(x => `<b>${esc(x.channel)}</b> (${sgn(x.gap)} regs, ${Math.abs(x.efficiencyEffect) >= Math.abs(x.volumeEffect) ? 'costlier sign-ups' : 'under-spend'})`).join(' and ')}. Registrations are at ${pct(L.pacing)} of plan-to-date.` : 'All channels at or above plan-to-date.'}</div>
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><span class="status ${sev}"><span class="dot ${sev}"></span>${sev === 'green' ? 'On track' : sev === 'amber' ? 'At risk' : 'Off track'}</span><button class="chip-btn" data-act="ai:Why are we behind pace and what are the top 2 actions this week?">✦ Ask AI: why, and what to do</button></div>
    </div>
    <div>${rangeBar(lo, hi, L.cap)}</div>
  </div>
  <div class="grid g-7-5" style="margin-top:16px">
    <div class="card"><div class="ch"><div><h3>Needs attention</h3><div class="sub">Ranked by impact on the 2,864 target · each comes with the pre-agreed action</div></div></div>
      <div class="inbox">${ins.map((x, i) => `<div class="ins"><div class="rank ${x.sev}">${i + 1}</div><div><div class="t">${esc(x.title)}</div><div class="w">${esc(x.why)}</div><div class="acts">${x.acts.map(actBtn).join('')}</div></div></div>`).join('') || '<div class="muted">Nothing needs attention. 🎉</div>'}</div></div>
    <div class="card"><div class="ch"><div><h3>Funnel</h3><div class="sub">2026 to date vs plan-to-date (marker) · conversion vs 2025</div></div></div>${funnel(L, F)}
      <div class="grid g2" style="margin-top:16px;gap:10px">${mini('Peak-day occupancy', pct(peak), peak < .95 ? 'within cap' : 'above 95% alert', peak < .95)}${mini('Overdue tasks', overdue().length, 'on the board', !overdue().length)}${mini('NPS', ST.guard.nps ?? 'no data', 'alert below +30', ST.guard.nps == null ? null : ST.guard.nps >= 30)}${mini('Deposit complaints', ST.guard.complaintsPct == null ? 'no data' : ST.guard.complaintsPct + '%', 'alert above 2%', ST.guard.complaintsPct == null ? null : ST.guard.complaintsPct <= 2)}</div></div>
  </div>
  <div class="grid g4" style="margin-top:16px">
    ${kpi('Registrations to date', fmt(L.regs), `${pct(L.pacing)} of plan-to-date (${fmt(L.plan.planRegsToDate)}) · this week ${fmt(wk(L.cw))} (${sgn(wk(L.cw) - wk(L.cw - 1))} vs last)`, L.pacing >= 1 ? 'up' : L.pacing >= .9 ? 'am' : 'dn', 'spReg', 'SIM')}
    ${kpi('Spend to date', rsk(L.spend), `${pct(L.spend / 300000)} of ₹3L · plan-to-date ${rsk(300000 * L.share)}`, L.spend <= 300000 * L.share * 1.05 ? 'up' : 'am', 'spSpend', 'SIM')}
    ${kpi('Cost per expected visitor', rs(L.blendedCac), `plan ₹105 · 2025 ₹134`, L.blendedCac <= 105 ? 'up' : L.blendedCac <= 134 ? 'am' : 'dn', 'spCac', 'SIM')}
    ${kpi('Bet gates', `<span style="color:var(--g)">${gc('green')}</span> · <span style="color:var(--a)">${gc('amber')}</span> · <span style="color:var(--r)">${gc('red')}</span>`, `green · amber · red · ${gc('no data')} not started`, gc('red') ? 'dn' : gc('amber') ? 'am' : 'up', null, '')}
  </div>
  <div class="sec"><h2>Channel scorecard</h2><button class="ghost sm" data-act="go:channels">Open channels →</button></div>
  <div class="card" style="padding:6px 8px"><table><thead><tr><th>Channel</th><th>Budget used</th><th>Regs vs plan-to-date</th><th>Marginal CAC (2 wk)</th><th>vs plan</th><th>Gate</th><th>Trend</th></tr></thead><tbody>
  ${rows.map(r => { const d = D.byChannel.find(x => x.channel === r.name) || {}; const g = gateOf(r.recentCacVisitor); const vs = r.recentCacVisitor && r.planCacVisitor ? r.recentCacVisitor / r.planCacVisitor - 1 : null;
    return `<tr><td><b>${esc(r.name)}</b> <span class="muted xs">${esc(r.owner)}</span></td><td><span class="mini"><b style="width:${Math.min(100, r.budgetUsed * 100)}%"></b></span> <span class="xs muted">${pct(r.budgetUsed)}</span></td><td>${fmt(r.regs)} <span class="delta ${d.gap >= 0 ? 'up' : 'dn'}">${sgn(d.gap)}</span></td><td><b>${rs(r.recentCacVisitor)}</b></td><td class="delta ${vs > 0.05 ? 'dn' : 'up'}">${vs == null ? '–' : (vs > 0 ? '+' : '') + pct(vs)}</td><td><span class="pill ${g}"><span class="dot ${g}"></span>${g === 'grey' ? 'n/a' : g}</span></td><td><canvas id="tr_${r.id}" width="90" height="26" style="width:90px;height:26px"></canvas></td></tr>`; }).join('')}
  </tbody></table></div>`;
}
const kpi = (l, v, d, cls, sp, tag) => `<div class="card kpi"><div class="l"><span>${l}</span>${tag ? `<span class="tag sim">${tag}</span>` : ''}</div><div class="v">${v}</div><div class="d ${cls}">${d}</div>${sp ? `<canvas id="${sp}"></canvas>` : ''}</div>`;
const mini = (l, v, d, ok) => `<div style="background:var(--bg);border-radius:10px;padding:10px 12px"><div class="xs muted">${l}</div><div style="font-weight:700;font-size:17px">${v}</div><div class="xs ${ok == null ? 'muted' : ok ? 'up' : 'dn'}">${d}</div></div>`;
function rangeBar(lo, hi, cap) {
  const W = 460, x = v => 10 + v / 3800 * (W - 20);
  const tick = (v, c) => `<line x1="${x(v)}" x2="${x(v)}" y1="30" y2="62" stroke="${c}" stroke-width="2"/>`;
  const lab = (v, l, c, y, anchor) => `<text x="${x(v)}" y="${y}" text-anchor="${anchor}" font-size="11" fill="${c}" font-weight="600">${l}</text>`;
  return `<svg viewBox="0 0 ${W} 92" width="100%" style="max-width:520px">
    <rect x="10" y="38" width="${W - 20}" height="16" rx="8" fill="#eef1f7"/>
    <rect x="${x(lo)}" y="38" width="${Math.max(4, x(hi) - x(lo))}" height="16" rx="8" fill="#2348ff" opacity=".85"/>
    ${tick(2050, '#94a3b8')}${tick(2494, '#94a3b8')}${tick(2864, '#0f172a')}${tick(cap, '#12a150')}
    ${lab(2050, '2025 · 2,050', '#94a3b8', 78, 'end')}${lab(2494, 'safe 2,494', '#94a3b8', 22, 'end')}${lab(2864, 'plan 2,864', '#0f172a', 78, 'start')}${lab(cap, 'cap 3,584', '#12a150', 22, 'middle')}
  </svg>
  <div style="display:flex;gap:14px;font-size:12px;margin-top:2px"><span><span class="dot" style="background:#2348ff"></span> <b>Projected ${fmt(lo)}–${fmt(hi)}</b></span><span class="muted">gap to plan ${fmt(2864 - hi)}–${fmt(2864 - lo)}</span></div>
  <div class="xs muted" style="margin-top:4px">Low = linear pace · high = 2025 seasonality · attendees = registrations × expected show rate + 125 walk-ins <span class="tag a">A</span></div>`;
}
function funnel(L, F) {
  const st = [['Leads', L.leads, GC.planToDate(ST, H, L.cw) / 0.8], ['Registrations', L.regs, L.plan.planRegsToDate], ['Attendees (proj.)', F.seasonal.attendees, 2864]];
  const max = Math.max(...st.map(s => Math.max(s[1], s[2])));
  return `<div class="fun">${st.map(([n, a, p]) => `<div class="fstep"><div class="sm">${n}</div><div class="fbar"><div class="act" style="width:${a / max * 100}%"></div><div class="pl" style="left:${p / max * 100}%"></div><span>${fmt(a)}</span></div><div class="xs muted" style="text-align:right">plan ${fmt(p)}</div></div>`).join('')}
  <div class="xs muted">Lead → registration <b>${pct(L.regs / L.leads)}</b> (2025: 80%) · registration → attendance <b>${pct(F.blendedShowRate)}</b> expected (2025: 68.8%). Attendance is projected until event days.</div></div>`;
}

function channels(L) {
  const D = GC.decompose(ST, H);
  return `<div class="grid g2">
    <div class="card"><h3>Marginal CAC vs plan</h3><div class="sub">Cost per expected visitor, last 2 weeks · green ≤₹165 · amber ₹166–200 · red >₹200</div><canvas id="cCac" height="230"></canvas></div>
    <div class="card"><h3>Why we are ${fmt(-D.total.gap)} registrations behind plan-to-date</h3><div class="sub">Gap = volume (spent more/less than plan) + efficiency (sign-ups per rupee vs plan) · sums exactly</div><canvas id="cGap" height="230"></canvas></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Weekly registrations by channel</h3><div class="sub">Spot slowdowns early · click legend items to isolate</div><div style="height:260px"><canvas id="cWow"></canvas></div></div>
  <div class="sec"><h2>Channel detail</h2></div>
  <div class="card" style="padding:6px 8px;overflow:auto"><table><thead><tr><th>Channel</th><th>Group</th><th>Budget</th><th>Spent</th><th>Leads</th><th>Regs</th><th>Lead→reg (2025)</th><th>Cost/reg (plan)</th><th>Show rate</th><th>CAC to date</th><th>Marginal CAC</th><th>Proj. visitors</th></tr></thead><tbody>
  ${L.rows.map(r => { const h = H.channels[r.channel]; return `<tr><td><b>${esc(r.name)}</b></td><td class="xs muted">${['paid_social', 'creators'].includes(r.channel) ? 'being cut' : ['league', 'reactivation'].includes(r.channel) ? 'new bet' : 'proven'}</td><td>${rsk(r.budget)}</td><td>${rsk(r.spend)}</td><td>${fmt(r.leads)}</td><td>${fmt(r.regs)}</td><td>${pct(r.regs / r.leads)} <span class="xs muted">(${h ? pct(h.regs / h.leads) : 'new'})</span></td><td>${rs(r.costPerReg)} <span class="xs muted">(${rs(r.planCostPerReg)})</span></td><td>${pct(r.show)}</td><td>${rs(r.cacVisitor)}</td><td><b class="${gateOf(r.recentCacVisitor) === 'red' ? 'dn' : gateOf(r.recentCacVisitor) === 'amber' ? 'am' : ''}">${rs(r.recentCacVisitor)}</b></td><td>${fmt(r.projVisitors)}</td></tr>`; }).join('')}
  </tbody></table></div><div class="note">Show rates: 2025 channel actuals <span class="tag s">S</span> + deposit uplift ${pct(L.depositUplift, 1)} (${esc(L.depositUpliftSource)}). League visitors include a ×0.7 overlap haircut.</div>`;
}

function bets(L) {
  const X = ST.exp;
  const inp = (path, v, ph = '–') => `<input data-exp="${path}" type="number" value="${v ?? ''}" placeholder="${ph}">`;
  const forms = {
    2: `<table><tr><th>Arm</th><th>n</th><th>Reconfirmed 72h</th><th>Sign-up starts</th><th>Completed</th></tr>${['treat', 'ctrl'].map(k => `<tr><td>${k === 'treat' ? 'Deposit' : 'Control'}</td>${['n', 'reconfirmed', 'signupStarts', 'signupCompleted'].map(f => `<td>${inp(`deposit.${k}.${f}`, X.deposit[k][f])}</td>`).join('')}</tr>`).join('')}</table>`,
    3: `<table><tr><th>Group</th><th>n</th><th>Registered</th></tr>${['messaged', 'holdout'].map(k => `<tr><td>${k}</td><td>${inp(`reactivation.${k}.n`, X.reactivation[k].n)}</td><td>${inp(`reactivation.${k}.registered`, X.reactivation[k].registered)}</td></tr>`).join('')}</table>`,
    4: `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">Teams ${inp('league.teamsSigned', X.league.teamsSigned)} Fan RSVPs ${inp('league.fanRsvps', X.league.fanRsvps)} Fans/team ${inp('league.fansPerTeamPlanned', X.league.fansPerTeamPlanned)}</div>`,
    5: `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">Invites ${inp('friend.invites', X.friend.invites)} Friend RSVPs ${inp('friend.friendRsvps', X.friend.friendRsvps)}</div>`,
  };
  const tags = { 1: 'DOUBLE DOWN', 2: 'DOUBLE DOWN', 3: 'TEST CHEAPLY', 4: 'PILOT', 5: 'LOW PRIORITY' };
  return `<div class="grid g3">${ST.bets.map(b => { const s = GC.betStatus(b, L, ST); const st = s.status === 'no data' ? 'grey' : s.status;
    return `<div class="card bet"><div class="top"><div><div class="xs muted mono">#${b.id} · ${tags[b.id]}</div><div class="nm">${esc(b.name)}</div><div class="meta">${esc(b.owner)} · starts ${b.start} · ${rsk(b.cost)}</div></div><span class="status ${st}"><span class="dot ${st}"></span>${s.status}</span></div>
      <div class="ev"><div>Lift<b>+${b.lift}</b></div><div>Confidence<b>${pct(b.conf)}</b></div><div>EV<b>${Math.round(b.lift * b.conf)}</b></div></div>
      <div class="sig"><b>Live signal:</b> ${esc(s.detail)}</div>
      <div class="next">→ ${esc(s.action)}</div>
      ${forms[b.id] ? `<details ${s.status === 'no data' ? '' : ''}><summary>Update experiment data</summary>${forms[b.id]}<div class="xs muted" style="margin-top:6px">${esc((X[{ 2: 'deposit', 3: 'reactivation', 4: 'league', 5: 'friend' }[b.id]] || {}).note || '')}</div></details>` : '<div class="xs muted">Signal computed automatically from channel marginal CAC.</div>'}
      <div class="acts" style="display:flex;gap:6px"><button class="chip-btn" data-act="ai:Explain bet ${b.id} (${esc(b.name)}): evidence, gate status and what we should do.">✦ Ask AI</button><button class="chip-btn" data-act="task:${esc(b.name)}: ${esc(s.action)}|${esc(b.owner)}|Bet ${b.id}">Create task</button></div></div>`; }).join('')}
    <div class="card"><h3>Prioritisation</h3><div class="sub">EV = net incremental visitors × confidence</div>
      <canvas id="cEv" height="170"></canvas>
      <div class="note"><b>Rejected:</b> more paid social (12% unsubscribe, ₹274/visitor) · celebrity headliner (over budget) · more reminder emails (no effect, 69% vs 69% <span class="tag s">S</span>).<br><b>Constraints:</b> venue 2,500/day · bets 2 &amp; 3 share the CRM lead · bet 4 needs sponsor prizes.</div></div>
  </div>`;
}

function execute(L) {
  const od = overdue().map(t => t.id), cols = ['todo', 'in progress', 'blocked', 'done'];
  return `<div class="card"><div class="ch"><div><h3>Task board</h3><div class="sub">Change status with the dropdown · overdue tasks are outlined red · AI-proposed tasks land here after you confirm</div></div></div>
    <div class="kan">${cols.map(c => { const ts = ST.tasks.filter(t => t.status === c); return `<div class="col"><h4><span>${c.toUpperCase()}</span><span>${ts.length}</span></h4>${ts.map(t => { const i = ST.tasks.indexOf(t); return `<div class="tk ${od.includes(t.id) ? 'od' : ''}"><div class="tt">${esc(t.title)}</div><div class="tm"><span>${esc(t.owner)} · due ${t.due}${od.includes(t.id) ? ' · <b class="dn">overdue</b>' : ''}</span></div><div class="tm" style="margin-top:6px"><span class="xs">${esc(t.link || '')}</span><span><select data-t="${i}" data-f="status">${cols.map(s => `<option ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select> <button class="ghost xs" data-del="${i}" title="Delete">✕</button></span></div></div>`; }).join('')}</div>`; }).join('')}</div>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><input id="ntTitle" placeholder="New task…" style="flex:1;min-width:220px"><select id="ntOwner">${knownOwners().map(o => `<option>${esc(o)}</option>`).join('')}</select><select id="ntDue">${Array.from({ length: 10 }, (_, k) => `<option>T-${10 - k}</option>`).join('')}</select><input id="ntLink" placeholder="Link (e.g. Bet 1)" style="width:130px"><button class="primary" id="ntAdd">Add task</button></div></div>
  <div class="card" style="margin-top:16px"><div class="ch"><div><h3>Campaigns · weekly actuals</h3><div class="sub">Each cell: spend ₹ (top) and registrations (bottom). Edit any number: every chart, gate, forecast and AI answer updates.</div></div><button class="primary" id="nextWeek">+ Log ${tw(Math.min(GC.WEEKS, maxWeek() + 1))}</button></div>
    <div style="overflow:auto"><table><thead><tr><th>Campaign</th><th>Owner</th><th>Status</th><th>Budget</th><th>Show</th>${Array.from({ length: maxWeek() }, (_, i) => `<th>${tw(i + 1)}</th>`).join('')}</tr></thead><tbody>
    ${ST.campaigns.map((c, ci) => `<tr><td><b>${esc(c.name)}</b>${c.tag === 'USER' ? '<span class="tag user">USER</span>' : ''}</td><td><input data-c="${ci}" data-f="owner" value="${esc(c.owner)}" style="width:110px;text-align:left"></td><td><select data-c="${ci}" data-f="status">${['active', 'paused', 'stopped'].map(s => `<option ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td><input data-c="${ci}" data-f="budget" type="number" value="${c.budget}"></td><td><input data-c="${ci}" data-f="showRate" type="number" step="0.01" value="${c.showRate}" style="width:62px"></td>
      ${Array.from({ length: maxWeek() }, (_, i) => { const w = c.weeks[i] || { spend: 0, regs: 0 }; return `<td><input data-c="${ci}" data-w="${i}" data-f="spend" type="number" value="${w.spend}" style="width:66px"><br><input data-c="${ci}" data-w="${i}" data-f="regs" type="number" value="${w.regs}" style="width:66px;margin-top:3px"></td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><input id="ncName" placeholder="New campaign name"><input id="ncBudget" type="number" placeholder="Budget ₹" style="width:110px"><input id="ncOwner" placeholder="Owner"><button id="ncAdd">Add campaign</button></div></div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Guardrail readings</h3><div class="sub">Enter when collected · blank = no data</div>NPS <input id="gNps" type="number" value="${ST.guard.nps ?? ''}" style="width:80px"> &nbsp; Deposit complaints % <input id="gCmp" type="number" step="0.1" value="${ST.guard.complaintsPct ?? ''}" style="width:80px"></div>
    <div class="card"><h3>Change log</h3><div class="sub">Every edit is recorded and saved in this browser</div><div style="max-height:150px;overflow:auto;font-size:12px">${ST.log.map(l => `<div><span class="muted">${esc(l.at)}</span> · ${esc(l.note)}</div>`).join('') || '<span class="muted">No changes yet.</span>'}</div></div>
  </div>`;
}

function plan(L) {
  const d = GC.targetDerivation();
  const steps = [['2025 actual', 2050, 'base'], ...d.levers.map(l => [l.bet, l.lift, 'lift']), ['2026 plan', 2864, 'total'], ['Venue cap', 3584, 'cap']];
  let run = 0; const max = 3700;
  const bars = steps.map(([n, v, t]) => { let b, h; if (t === 'base' || t === 'total' || t === 'cap') { b = 0; h = v; run = t === 'base' ? v : run; } else { b = run; h = v; run += v; } return `<div class="c"><div class="lv">${t === 'lift' ? '+' : ''}${fmt(v)}</div><div class="b" style="height:${h / max * 170}px;margin-bottom:${b / max * 170}px;background:${t === 'lift' ? '#2348ff' : t === 'cap' ? '#c7f0d6' : t === 'total' ? '#0f172a' : '#94a3b8'}"></div><div class="lb">${esc(n.replace("Bring back last year's visitors", 'Reactivation').replace('Make sign-ups turn up', 'Show-up (deposit)').replace('Move money to cheaper channels', 'Reallocation').replace('Bring-a-friend day-2 pass', 'Friend pass').replace('College league pilot', 'League pilot'))}</div></div>`; }).join('');
  return `<div class="grid g-7-5">
    <div class="card"><h3>Why 2,864? 2,050 → 2,864 (+40%)</h3><div class="sub">Net incremental attendees per bet, after overlap</div><div class="wf">${bars}</div>
      <table style="margin-top:14px">${d.levers.map(l => `<tr><td>${esc(l.bet)}</td><td style="text-align:left;white-space:normal" class="sm muted">${esc(l.calc)}</td><td><span class="tag a">${esc(l.tag)}</span></td><td><b>+${l.lift}</b></td></tr>`).join('')}</table></div>
    <div class="card"><h3>Budget scenario simulator</h3><div class="sub">Scenario estimate, not a forecast · diminishing returns on the receiving channel <span class="tag a">A</span></div>
      <div style="display:grid;gap:8px">Move <input id="simAmt" type="number" value="10000"><label class="xs muted">from</label><select id="simFrom">${L.rows.map(r => `<option value="${r.channel}" ${r.channel === (SIMFROM || 'referrals') ? 'selected' : ''}>${r.name} (${rsk(r.budget - r.spend)} unspent)</option>`).join('')}</select><label class="xs muted">to</label><select id="simTo">${L.rows.map(r => `<option value="${r.channel}" ${r.channel === 'college_partners' ? 'selected' : ''}>${r.name}</option>`).join('')}</select><button class="primary" id="simGo">Run scenario</button></div>
      <div id="simOut" style="margin-top:12px"></div>
      <h3 style="margin-top:18px">Targets</h3><table><tr><td>Safe case</td><td>2,494</td></tr><tr><td>Plan (committed)</td><td><b>2,864</b></td></tr><tr><td>Stretch (venue cap)</td><td>3,584</td></tr><tr><td>Cost per attendee</td><td>₹134 → ₹105</td></tr></table>
      <div class="note">${esc(d.registrationBridge)}<br>${esc(d.cap)}</div></div>
  </div>`;
}

function history() {
  const ch = Object.values(H.channels).sort((a, b) => a.cacVisitor - b.cacVisitor);
  return `<div class="grid g4">${kpi('Verified unique visitors', fmt(H.visitors), 'goal 2,200 · −150 (−6.8%)', 'dn', null, '')}${kpi('Registrations', fmt(H.registrations), `goal 3,200 · show rate ${pct(H.showRate, 1)}`, 'dn', null, '')}${kpi('Net spend', rsk(H.spend), 'of ₹3L budget · ₹134 per visitor', 'am', null, '')}${kpi('Day 1 · Day 2 · both', `${fmt(H.day1)} · ${fmt(H.day2)} · ${fmt(H.bothDays)}`, `${H.walkins} walk-ins without sign-up`, 'up', null, '')}</div>
  <div class="grid g-7-5" style="margin-top:16px">
    <div class="card"><h3>Cost per verified visitor by channel</h3><div class="sub">Cheap channels also had the best show rates: the core insight behind the plan</div><canvas id="cHist" height="200"></canvas></div>
    <div class="card"><h3>What 2025 tells us</h3><div class="inbox">
      <div class="ins"><div class="rank red">1</div><div><div class="t">875 people (31%) signed up but never came</div><div class="w">Show rate 68.8%: the biggest leak → bet 2 (deposit + waitlist release).</div></div></div>
      <div class="ins"><div class="rank red">2</div><div><div class="t">Paid social and creators cost ₹274–337 per visitor</div><div class="w">4–5× referrals (₹69), and only 50% turned up → cut (bet 1).</div></div></div>
      <div class="ins"><div class="rank amber">3</div><div><div class="t">Nurture emails had no effect</div><div class="w">${pct(H.nurture.nurturedShow, 1)} vs ${pct(H.nurture.notNurturedShow, 1)} show rate (n=${H.nurture.nurtured} vs ${H.nurture.notNurtured}).</div></div></div>
      <div class="ins"><div class="rank green">4</div><div><div class="t">${fmt(H.bothDays)} came both days</div><div class="w">A loyal core to seed referrals and the day-2 friend pass (bet 5).</div></div></div>
    </div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Event-day gate flow · verified check-ins per hour</h3><div class="sub">2025 actuals <span class="tag s">S</span> · template for the 2026 hourly gate dashboard · capacity line ≈ 313/hour <span class="tag a">A</span></div><canvas id="cHour" height="80"></canvas></div>
  <div class="card" style="margin-top:16px;padding:6px 8px"><table><thead><tr><th>Channel</th><th>Spend</th><th>Impressions</th><th>Leads</th><th>Regs</th><th>Visitors</th><th>Show rate</th><th>Cost/reg</th><th>Cost/visitor</th></tr></thead><tbody>${ch.map(c => `<tr><td><b>${c.name}</b></td><td>${rsk(c.spend)}</td><td>${fmt(c.impressions)}</td><td>${fmt(c.leads)}</td><td>${fmt(c.regs)}</td><td>${fmt(c.visitors)}</td><td>${pct(c.showRate)}</td><td>${rs(c.costPerReg)}</td><td><b>${rs(c.cacVisitor)}</b></td></tr>`).join('')}</tbody></table></div>
  <div class="note">Cleaning: visitor = external person, admitted + verified check-in, deduplicated by person ID · spend net of vendor credits (−₹6.5K) · staff/test/internal excluded.</div>`;
}

// ---------- bindings ----------
let SIMFROM = null;
function runAct(a) {
  const [k, ...r] = a.split(':'); const v = r.join(':');
  if (k === 'ai') return askAI(v);
  if (k === 'go') return go(v);
  if (k === 'sim') { SIMFROM = v; go('plan'); setTimeout(() => $('#simGo') && $('#simGo').click(), 50); return; }
  if (k === 'task') { const [title, owner, link] = v.split('|'); const L = GC.live(ST, H); const due = tw(Math.min(GC.WEEKS, L.cw + 1)); if (confirm(`Create task?\n\n“${title}”\nOwner: ${owner}\nDue: ${due}\nLinked: ${link}`)) { const res = addTask({ title, owner, due, link }); if (res.error) alert(res.error); } }
}
function bind(L) {
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => runAct(b.dataset.act));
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
  const sg = $('#simGo'); if (sg) sg.onclick = () => { const r = GC.simulateRealloc(ST, H, $('#simFrom').value, $('#simTo').value, +$('#simAmt').value);
    $('#simOut').innerHTML = r.error ? `<div class="pill red">${esc(r.error)}</div>` : `<div class="grid g3" style="gap:8px">${mini('Lose', '−' + r.visitorsLost, esc(r.from), false)}${mini('Gain', '+' + r.visitorsGained, esc(r.to), true)}${mini('Net', (r.netVisitors > 0 ? '+' : '') + r.netVisitors, 'projected ' + fmt(r.newProjected), r.netVisitors > 0)}</div>${r.warning ? `<div class="note dn">${esc(r.warning)}</div>` : ''}<div class="note">${esc(r.formula)} · ${esc(r.assumption)}</div>${r.netVisitors > 0 && !r.warning ? `<button class="chip-btn" style="margin-top:8px" data-act="task:Move ${rs(r.amount)} from ${esc(r.from)} to ${esc(r.to)} (net +${r.netVisitors})|${esc(L.rows.find(x => x.name === r.from).owner)}|Bet 1">Create task for this move</button>` : ''}`;
    $('#simOut').querySelectorAll('[data-act]').forEach(b => b.onclick = () => runAct(b.dataset.act)); };
  chartsFor(L);
}
function chartsFor(L) {
  Chart.defaults.font.family = 'Inter'; Chart.defaults.font.size = 11; Chart.defaults.color = '#64748b';
  const mk = (id, cfg) => { const el = document.getElementById(id); if (el) charts.push(new Chart(el, cfg)); };
  const spark = (id, data, color = '#2348ff', plan) => mk(id, { type: 'line', data: { labels: data.map((_, i) => i), datasets: [{ data, borderColor: color, borderWidth: 2, pointRadius: 0, tension: .3, fill: { target: 'origin', above: color + '14' } }, ...(plan ? [{ data: plan, borderColor: '#94a3b8', borderDash: [3, 3], borderWidth: 1.5, pointRadius: 0 }] : [])] }, options: { plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } }, maintainAspectRatio: false } });
  const W = Array.from({ length: L.cw }, (_, i) => i + 1);
  const cum = W.map(w => ST.campaigns.reduce((a, c) => a + c.weeks.filter(x => x.w <= w).reduce((t, x) => t + x.regs, 0), 0));
  spark('spReg', cum, '#2348ff', W.map(w => Math.round(GC.planToDate(ST, H, w))));
  spark('spSpend', W.map(w => ST.campaigns.reduce((a, c) => a + c.weeks.filter(x => x.w <= w).reduce((t, x) => t + x.spend, 0), 0)), '#7c3aed');
  spark('spCac', W.map(w => { const s = ST.campaigns.reduce((a, c) => a + ((c.weeks[w - 1] || {}).spend || 0), 0), v = L.rows.reduce((a, r) => a + ((r.weeks[w - 1] || {}).regs || 0) * r.show, 0); return v ? Math.round(s / v) : null; }), '#d97706');
  for (const r of L.rows) mk('tr_' + r.id, { type: 'line', data: { labels: W, datasets: [{ data: r.weeks.filter(w => w.w <= L.cw).map(w => w.regs), borderColor: '#2348ff', borderWidth: 1.5, pointRadius: 0, tension: .3 }] }, options: { responsive: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } } });
  const rr = L.rows.filter(x => x.recentCacVisitor);
  mk('cCac', { type: 'bar', data: { labels: rr.map(x => x.name.replace(' (new)', '')), datasets: [{ label: 'Marginal CAC', data: rr.map(x => Math.round(x.recentCacVisitor)), backgroundColor: rr.map(x => ({ green: '#12a150', amber: '#f59e0b', red: '#dc2626' })[gateOf(x.recentCacVisitor)]), borderRadius: 4 }, { label: 'Plan', data: rr.map(x => Math.round(x.planCacVisitor)), backgroundColor: '#e2e8f0', borderRadius: 4 }] }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { grid: { color: '#f1f5f9' } }, y: { grid: { display: false } } } } });
  const D = GC.decompose(ST, H);
  mk('cGap', { type: 'bar', data: { labels: D.byChannel.map(x => x.channel.replace(' (new)', '')), datasets: [{ label: 'Volume', data: D.byChannel.map(x => x.volumeEffect), backgroundColor: '#94a3b8', borderRadius: 3 }, { label: 'Efficiency', data: D.byChannel.map(x => x.efficiencyEffect), backgroundColor: '#2348ff', borderRadius: 3 }] }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { stacked: true, grid: { color: '#f1f5f9' } }, y: { stacked: true, grid: { display: false } } } } });
  const pal = ['#2348ff', '#dc2626', '#f59e0b', '#12a150', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#64748b'];
  mk('cWow', { type: 'line', data: { labels: W.map(tw), datasets: L.rows.map((x, i) => ({ label: x.name, data: x.weeks.filter(w => w.w <= L.cw).map(w => w.regs), borderColor: pal[i % 9], backgroundColor: pal[i % 9], borderWidth: 2, pointRadius: 2, tension: .3 })) }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { boxWidth: 8 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' } } } } });
  mk('cEv', { type: 'bar', data: { labels: ST.bets.map(b => '#' + b.id), datasets: [{ data: ST.bets.map(b => Math.round(b.lift * b.conf)), backgroundColor: ST.bets.map(b => ({ green: '#12a150', amber: '#f59e0b', red: '#dc2626' })[GC.betStatus(b, L, ST).status] || '#cbd5e1'), borderRadius: 4 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' } } } } });
  const ch = Object.values(H.channels).sort((a, b) => a.cacVisitor - b.cacVisitor);
  mk('cHist', { type: 'bar', data: { labels: ch.map(c => c.name), datasets: [{ label: 'Cost per visitor ₹', data: ch.map(c => Math.round(c.cacVisitor)), backgroundColor: ch.map(c => c.cacVisitor > 200 ? '#dc2626' : '#2348ff'), borderRadius: 4, yAxisID: 'y' }, { type: 'line', label: 'Show rate %', data: ch.map(c => Math.round(c.showRate * 100)), borderColor: '#12a150', backgroundColor: '#12a150', yAxisID: 'y1', pointRadius: 4 }] }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' } }, y1: { position: 'right', min: 0, max: 100, grid: { display: false } } } } });
  if (BASE.hourly) { const hrs = [10, 11, 12, 13, 14, 15, 16, 17]; mk('cHour', { type: 'bar', data: { labels: hrs.map(h => h + ':00'), datasets: [{ label: 'Day 1', data: hrs.map(h => BASE.hourly['12'][h] || 0), backgroundColor: '#2348ff', borderRadius: 3 }, { label: 'Day 2', data: hrs.map(h => BASE.hourly['13'][h] || 0), backgroundColor: '#a5b4fc', borderRadius: 3 }, { type: 'line', label: 'Gate capacity/hour (A)', data: hrs.map(() => 313), borderColor: '#dc2626', borderDash: [5, 4], pointRadius: 0 }] }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f5f9' } } } } }); }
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
12. Be concise: short paragraphs or bullets, max ~180 words unless asked for detail.`;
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
    case 'get_overview': { const F = GC.forecasts(ST, H); return { asOf: tw(L.cw), weekOf10: L.cw, regsToDate: L.regs, planRegsToDate: L.plan.planRegsToDate, pacingVsPlan: r(L.pacing), spendToDate: L.spend, approvedBudget: 300000, currentCampaignBudgets: L.plan.budget, budgetNote: 'approvedBudget = 2026 approved Rs 3L (A); currentCampaignBudgets = sum of campaign budgets as edited', blendedCacExpectedVisitor: r(L.blendedCac), projectedAttendees: { linear: F.linear.attendees, seasonal: F.seasonal.attendees }, plan: L.plan, cap: L.cap, alerts: GC.alertsList(ST, H), guardrailInputs: ST.guard, provenance: 'SIM (2026 scenario) + A (plan)' }; }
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
  const sug = ['Why are we behind pace?', 'Which channel should we cut or scale, and why?', 'What if we move ₹5K instead?', 'Why is the target 2,864?', 'What was the 2025 show rate for referrals vs paid social?', "What's the gender split of registrants?", 'Create a task for the referrals owner to fix CAC'];
  $('#suggest').innerHTML = sug.map(s => `<button type="button">${esc(s)}</button>`).join('');
  $('#suggest').querySelectorAll('button').forEach(b => b.onclick = () => ask(b.textContent));
  renderChat();
}
let VIS = [];
function renderChat() {
  $('#chat').innerHTML = (VIS.length ? VIS : [{ r: 'a', x: 'Hi! I answer only from the live data in this app (2025 dataset + simulated 2026 scenario). Ask me to measure, diagnose, recommend, or create a task. I will tell you when the data cannot answer.' }])
    .map(m => m.r === 'confirm' ? `<div class="confirm"><b>Proposed task</b> (not saved yet)<br>${esc(m.p.title)}<br><span class="muted">Owner ${esc(m.p.owner)} · due ${esc(m.p.due)} · ${esc(m.p.link)}</span><br>${esc(m.p.reason)}<div class="row" style="margin-top:6px">${m.done ? `<i>${esc(m.done)}</i>` : `<button data-ok="${m.i}">Confirm</button><button class="ghost" data-no="${m.i}">Cancel</button>`}</div></div>`
      : `<div class="msg ${m.r}">${esc(m.x)}</div>`).join('');
  $('#chat').scrollTop = 1e9;
  $('#chat').querySelectorAll('[data-ok]').forEach(b => b.onclick = () => { const m = VIS[+b.dataset.ok]; const res = addTask(m.p); m.done = res.error ? 'Not saved: ' + res.error : `Confirmed: saved as ${res.id}. See 4 · Execute.`; CHAT.push({ role: 'user', content: `[UI] User clicked Confirm. Result: ${m.done}` }); renderChat(); });
  $('#chat').querySelectorAll('[data-no]').forEach(b => b.onclick = () => { const m = VIS[+b.dataset.no]; m.done = 'Cancelled by user. Nothing saved.'; CHAT.push({ role: 'user', content: '[UI] User clicked Cancel on the proposed task.' }); renderChat(); });
}
async function ask(q) {
  VIS.push({ r: 'u', x: q }); CHAT.push({ role: 'user', content: q }); VIS.push({ r: 't', x: 'thinking…' }); renderChat();
  try {
    for (let step = 0; step < 8; step++) {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: SYS }, ...CHAT.slice(-40)], tools: TOOLS }) });
      const j = await res.json(); if (!res.ok) throw new Error(j.error || res.status);
      const m = j.message; CHAT.push(m);
      if (m.tool_calls && m.tool_calls.length) {
        for (const c of m.tool_calls) {
          let args = {}; try { args = JSON.parse(c.function.arguments || '{}'); } catch { }
          const out = runTool(c.function.name, args);
          VIS.splice(VIS.length - 1, 0, { r: 't', x: `🔧 ${c.function.name}(${Object.keys(args).length ? JSON.stringify(args) : ''})` });
          CHAT.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out).slice(0, 12000) });
          if (c.function.name === 'propose_task' && PENDING) { VIS.splice(VIS.length - 1, 0, { r: 'confirm', p: PENDING, i: VIS.length - 1 }); PENDING = null; }
        }
        renderChat(); continue;
      }
      VIS.pop(); VIS.push({ r: 'a', x: m.content || '(no answer)' });
      VIS.forEach((v, i) => { if (v.r === 'confirm') v.i = i; }); renderChat(); return;
    }
    VIS.pop(); VIS.push({ r: 'a', x: 'I stopped after 8 tool steps without a final answer. Please narrow the question.' });
  } catch (e) { VIS.pop(); VIS.push({ r: 'a', x: 'Copilot unavailable: ' + e.message + (location.protocol === 'file:' ? ' (open via the deployed site so /api/chat works)' : '') }); }
  VIS.forEach((v, i) => { if (v.r === 'confirm') v.i = i; }); renderChat();
}
boot();
