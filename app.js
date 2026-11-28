/* CampusFest Growth Center - UI + AI copilot. All numbers come from engine.js over one live state. */
const KEY = 'gc_state_v1';
let BASE, H, ST, TAB = 'overview', charts = [];
const $ = s => document.querySelector(s);
const fmt = n => n == null || isNaN(n) ? '–' : Math.round(n).toLocaleString('en-IN');
const rs = n => n == null || isNaN(n) ? '–' : '₹' + fmt(n);
const pct = (n, d = 0) => n == null || isNaN(n) ? '–' : (n * 100).toFixed(d) + '%';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tw = w => 'T-' + (GC.WEEKS + 1 - w);

function save(note) { if (note) ST.log.unshift({ at: new Date().toLocaleString(), note }); ST.log = ST.log.slice(0, 200); localStorage.setItem(KEY, JSON.stringify(ST)); render(); }
async function boot() {
  BASE = await (await fetch('data/campusfest2025.json')).json();
  H = GC.hist(BASE);
  try { ST = JSON.parse(localStorage.getItem(KEY)); } catch { ST = null; }
  if (!ST || ST.version !== 2) ST = GC.seed2026(H);
  $('#weekSel').innerHTML = Array.from({ length: 6 }, (_, i) => `<option value="${i + 1}">${tw(i + 1)} (week ${i + 1} of 10)</option>`).join('');
  $('#weekSel').onchange = e => { ST.currentWeek = +e.target.value; save('Data as-of week set to ' + tw(ST.currentWeek)); };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { TAB = b.dataset.t; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); render(); });
  $('#resetBtn').onclick = () => { if (confirm('Reset all 2026 edits, tasks and chat back to the original seeded data? (2025 source data is never changed.)')) { ST = GC.seed2026(H); CHAT = []; localStorage.removeItem(KEY); save('Reset to original data'); renderChat(); } };
  $('#exportBtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(ST, null, 1)], { type: 'application/json' })); a.download = 'growth-center-state.json'; a.click(); };
  $('#importInp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.campaigns || !j.bets) throw 0; ST = j; save('Imported data file'); } catch { alert('Not a valid Growth Center export.'); } };
  initChat(); render();
}

// ---------------- views ----------------
function render() {
  $('#weekSel').value = ST.currentWeek;
  charts.forEach(c => c.destroy()); charts = [];
  const L = GC.live(ST, H);
  $('#view').innerHTML = ({ overview, channels, bets, execute, history, about })[TAB](L);
  bind(L);
}
const banner = () => `<div class="alert warn small"><b>2026 = simulated demo scenario (SIM).</b> 2025 numbers are from the provided dataset (S). Plan numbers are assumptions (A). Anything you edit is tagged USER. Use <b>Reset</b> to restore the original data.</div>`;

function alerts(L) {
  const a = [], F = GC.forecasts(ST, H);
  const off = L.pacing - 1;
  // 2-week pacing rule from deck: flag >10% off pace for 2 consecutive weeks
  const share = w => H.curve[w - 1];
  const cumRegs = w => ST.campaigns.reduce((s, c) => s + c.weeks.filter(x => x.w <= w).reduce((t, x) => t + x.regs, 0), 0);
  const offW = w => w >= 1 ? cumRegs(w) / (3430 * share(w)) - 1 : 0;
  const twoWeeks = L.cw >= 2 && offW(L.cw) < -0.10 && offW(L.cw - 1) < -0.10;
  a.push(twoWeeks ? ['', `Pacing: ${pct(-offW(L.cw))} and ${pct(-offW(L.cw - 1))} behind plan for 2 weeks running (rule: >10% for 2 weeks). Diagnose before T-4.`]
    : off < -0.10 ? ['warn', `Pacing ${pct(-off)} behind plan this week (one week only; rule fires at 2 weeks).`]
      : off < 0 ? ['warn', `Pacing ${pct(-off)} behind plan (within the 10% tolerance).`] : ['ok', `Pacing ${pct(off)} ahead of plan.`]);
  if (F.seasonal.attendees < 2864) a.push(['warn', `Projected ${fmt(F.linear.attendees)}–${fmt(F.seasonal.attendees)} attendees vs plan 2,864: gap ${fmt(2864 - F.seasonal.attendees)} on the optimistic method.`]);
  L.rows.filter(r => r.recentCacVisitor > 200 && r.status !== 'stopped').forEach(r => a.push(['', `${r.name}: marginal CAC ${rs(r.recentCacVisitor)} > ₹200 guardrail (last 2 weeks).`]));
  L.rows.filter(r => r.recentCacVisitor > 165 && r.recentCacVisitor <= 200).forEach(r => a.push(['warn', `${r.name}: marginal CAC ${rs(r.recentCacVisitor)} is amber (₹166–200) vs plan ${rs(r.planCacVisitor)}. Action: refresh incentives.`]));
  L.rows.filter(r => r.budgetUsed > 1).forEach(r => a.push(['', `${r.name} is over budget: ${rs(r.spend)} of ${rs(r.budget)}.`]));
  overdue().forEach(t => a.push(['', `Overdue task: “${t.title}” (${t.owner}, due ${t.due}).`]));
  return a.map(([c, t]) => `<div class="alert ${c}">${esc(t)}</div>`).join('');
}
const dueW = d => +String(d).replace(/[^0-9]/g, '') || 0;               // 'T-6' -> 6
const overdue = () => ST.tasks.filter(t => t.status !== 'done' && dueW(t.due) > GC.WEEKS + 1 - ST.currentWeek); // due week already passed

function overview(L) {
  const F = GC.forecasts(ST, H);
  const seatDays = Math.round(Math.min(F.seasonal.attendees, L.cap) * 1.354);
  const st = r => r;
  return `${banner()}
  <h2>Are we on track for 2,864 verified unique attendees?</h2><p class="sub">Data as of ${tw(L.cw)} (week ${L.cw} of 10). North-star: each external person once, admitted + verified at the gate.</p>
  <div class="grid g4">
    ${kpi('Projected attendees', `${fmt(F.linear.attendees)}–${fmt(F.seasonal.attendees)}`, `plan 2,864 · stretch 3,584 · safe 2,494`, F.seasonal.attendees >= 2864)}
    ${kpi('Registrations to date', fmt(L.regs), `plan-to-date ${fmt(L.plan.planRegsToDate)} (${pct(L.pacing)} of pace)`, L.pacing >= 1)}
    ${kpi('Spend to date', rs(L.spend), `${pct(L.spend / 300000)} of ₹3L · plan-to-date ${rs(300000 * L.share)}`, true)}
    ${kpi('Blended CAC (expected visitors)', rs(L.blendedCac), `plan ₹105 · 2025 ₹134 (S)`, L.blendedCac <= 105)}
  </div>
  <h3>Alerts (auto, from the deck's rules)</h3>${alerts(L)}
  <div class="grid g2">
    <div class="card"><h3>Funnel · 2026 to date vs plan vs 2025 (S)</h3>${funnel(L)}</div>
    <div class="card"><h3>North-star pacing · cumulative registrations</h3><canvas id="cPace"></canvas><div class="small muted">Plan line = 3,430 × 2025 cumulative registration share by week (S) = 2025 curve × 1.40 in attendee terms.</div></div>
  </div>
  <h3>Forecast · two methods (shown together on purpose)</h3>
  <div class="grid g2">
    <div class="card small"><b>Linear pace: ${fmt(F.linear.attendees)}</b> attendees (${fmt(F.linear.regs)} regs)<br>${esc(F.linear.method)}</div>
    <div class="card small"><b>2025 seasonality: ${fmt(F.seasonal.attendees)}</b> attendees (${fmt(F.seasonal.regs)} regs)<br>${esc(F.seasonal.method)}</div>
  </div>
  <h3>Guardrail metrics · alert limits (deck slide 3)</h3>
  <div class="grid g4">
    ${guard('Capacity use', pct(seatDays / 5000), `${fmt(seatDays)} of 5,000 seat-days projected · alert at 95%`, seatDays / 5000 < .95)}
    ${guard('Worst marginal CAC', rs(Math.max(...L.rows.filter(r => r.recentCacVisitor && r.status !== 'stopped').map(r => r.recentCacVisitor))), 'last 2 weeks, per channel · alert above ₹200', Math.max(...L.rows.filter(r => r.recentCacVisitor && r.status !== 'stopped').map(r => r.recentCacVisitor)) <= 200)}
    ${guard('NPS (would-recommend)', 'no data yet', 'collected at the gate on event days · alert below +30', null)}
    ${guard('Deposit complaints', 'no data yet', 'deposit test starts T-4 · alert above 2%', null)}
  </div>
  <h3>Why 2,864? (target derivation, from the deck)</h3><div class="card small">${derivationHtml()}</div>`;
}
const kpi = (l, v, d, good) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d ${good ? 'up' : 'dn'}">${d}</div></div>`;
const guard = (l, v, d, ok) => `<div class="card kpi"><div class="l">${l}</div><div class="v" style="font-size:20px">${v}</div><div class="d">${ok == null ? '<span class="pill grey">no data</span>' : ok ? '<span class="pill green">OK</span>' : '<span class="pill red">ALERT</span>'} <span class="muted">${d}</span></div></div>`;
function funnel(L) {
  const F = GC.forecasts(ST, H);
  const stages = [['Leads', L.leads, 4290, 3500], ['Registrations', L.regs, 3430, 2800], ['Attendees (projected)', F.seasonal.attendees, 2864, 2050]];
  const max = 4290;
  return `<div class="funnel">${stages.map(([n, a, p, h], i) => `<div class="st"><div style="width:150px" class="small">${n}</div><div style="flex:1"><div class="bar" style="width:${Math.max(8, a / max * 100)}%">${fmt(a)}</div><div class="ghostbar" style="width:${p / max * 100}%"></div></div><div class="small muted" style="width:150px">plan ${fmt(p)} · 2025 ${fmt(h)}</div></div>`).join('')}
  <div class="small muted">Conversion to date: lead→reg ${pct(L.regs / L.leads)} (plan 80%, 2025 ${pct(2800 / 3500)}) · expected show rate ${pct(GC.forecasts(ST, H).blendedShowRate, 1)} (plan 79.9%, 2025 68.75% S). Thin bar = full plan; reach (impressions) is not tracked in the 2026 scenario.</div></div>`;
}
function derivationHtml() {
  const d = GC.targetDerivation();
  return `<b>${esc(d.formula)}</b><ul>${d.levers.map(l => `<li><b>+${l.lift}</b> ${esc(l.bet)}: ${esc(l.calc)} <span class="mono muted">${l.tag}</span></li>`).join('')}</ul>
  Funnel: ${esc(d.funnel)}<br>Stretch: ${esc(d.stretch)}<br>Cap: ${esc(d.cap)}<br>Safe: ${esc(d.safe)}<br>CAC: ${esc(d.cac)}<br>Prioritisation: ${esc(d.ev)}<br>Rejected: ${esc(d.rejected)}`;
}

function channels(L) {
  const D = GC.decompose(ST, H);
  return `${banner()}<h2>Which campaigns are working, and where is the bottleneck?</h2><p class="sub">Marginal CAC = last 2 weeks' spend ÷ (registrations × assumed show rate). Plan CAC uses 2025 cost per registration (S) with diminishing returns where spend grows past 2025 (A).</p>
  <table><tr><th>Campaign</th><th>Owner</th><th>Status</th><th>Budget</th><th>Spent</th><th>Used</th><th>Leads</th><th>Regs</th><th>Lead→reg</th><th>Cost/reg</th><th>Show (A/S)</th><th>CAC to date</th><th>Marginal CAC (2 wk)</th><th>Plan CAC</th><th>Gate</th><th>Proj. visitors</th></tr>
  ${L.rows.map(r => { const g = r.recentCacVisitor == null ? 'grey' : r.recentCacVisitor <= 165 ? 'green' : r.recentCacVisitor <= 200 ? 'amber' : 'red';
    return `<tr><td>${esc(r.name)} <span class="mono muted small">${esc(r.tag)}</span></td><td>${esc(r.owner)}</td><td>${esc(r.status)}</td><td>${rs(r.budget)}</td><td>${rs(r.spend)}</td><td>${pct(r.budgetUsed)}</td><td>${fmt(r.leads)}</td><td>${fmt(r.regs)}</td><td>${pct(r.regs / r.leads)}</td><td>${rs(r.costPerReg)}</td><td>${pct(r.show)}</td><td>${rs(r.cacVisitor)}</td><td><b>${rs(r.recentCacVisitor)}</b></td><td>${rs(r.planCacVisitor)}</td><td><span class="pill ${g}">${g === 'grey' ? 'n/a' : g}</span></td><td>${fmt(r.projVisitors)}</td></tr>`; }).join('')}
  </table>
  <div class="grid g2" style="margin-top:12px">
    <div class="card"><h3>Marginal CAC vs plan, by channel</h3><canvas id="cCac"></canvas></div>
    <div class="card"><h3>Registration gap vs plan-to-date: why?</h3>
      <div class="small">Total gap <b>${fmt(D.total.gap)}</b> regs = volume (spent more/less than plan) <b>${fmt(D.total.volumeEffect)}</b> + efficiency (cost per reg vs plan) <b>${fmt(D.total.efficiencyEffect)}</b></div>
      <table class="small"><tr><th>Channel</th><th>Plan</th><th>Actual</th><th>Gap</th><th>Volume</th><th>Efficiency</th></tr>${D.byChannel.map(x => `<tr><td>${esc(x.channel)}</td><td>${fmt(x.planRegsToDate)}</td><td>${fmt(x.actualRegs)}</td><td>${fmt(x.gap)}</td><td>${fmt(x.volumeEffect)}</td><td>${fmt(x.efficiencyEffect)}</td></tr>`).join('')}</table>
      <div class="small muted">${esc(D.formula)}. ${esc(D.showRateNote)}</div></div>
  </div>
  <h3>Week-over-week registrations by channel</h3><div class="card"><canvas id="cWow"></canvas></div>`;
}

function bets(L) {
  return `${banner()}<h2>What do we scale, change or stop?</h2><p class="sub">Each bet's gate is agreed in advance (deck slide 3). Status updates automatically from the signal; edit a signal to see the decision change. Ranked by EV = net incremental visitors × confidence.</p>
  <table><tr><th>#</th><th>Bet</th><th>Lift</th><th>Conf.</th><th>EV</th><th>Cost</th><th>Owner · start</th><th>Early signal</th><th>Value</th><th>Status</th><th>Decision / next action</th></tr>
  ${ST.bets.map(b => { const s = GC.betStatus(b, L); return `<tr><td>${b.id}</td><td>${esc(b.name)}</td><td>+${b.lift}</td><td>${pct(b.conf)}</td><td>${Math.round(b.lift * b.conf)}</td><td>${rs(b.cost)}</td><td>${esc(b.owner)} · ${b.start}</td><td class="small" style="text-align:left">${esc(b.signal)}<br><span class="muted">green: ${esc(b.green.replace('value', ''))} · amber: ${esc(b.amber.replace('value', ''))} ${esc(b.unit)}</span></td>
    <td>${b.id === 1 ? rs(s.value) : `<input data-bet="${b.id}" value="${b.metric ?? ''}" placeholder="none">`}</td><td><span class="pill ${s.status === 'no data' ? 'grey' : s.status}">${s.status}</span></td><td class="small" style="text-align:left">${esc(s.action)}</td></tr>`; }).join('')}</table>
  <div class="grid g2" style="margin-top:12px">
    <div class="card"><h3>Budget scenario simulator (estimate, not a forecast)</h3>
      <div class="row">Move <input id="simAmt" type="number" value="10000" style="width:90px"> from <select id="simFrom">${L.rows.map(r => `<option value="${r.channel}" ${r.channel === 'referrals' ? 'selected' : ''}>${r.name}</option>`)}</select> to <select id="simTo">${L.rows.map(r => `<option value="${r.channel}" ${r.channel === 'college_partners' ? 'selected' : ''}>${r.name}</option>`)}</select> <button id="simGo">Simulate</button></div>
      <div id="simOut" class="small" style="margin-top:8px"></div></div>
    <div class="card small"><h3>Rejected / deprioritised (deck slide 2)</h3>More paid social: 12% unsubscribe, ₹274 per visitor · Celebrity headliner: over budget · More reminder emails: no effect (69% vs 69%, S) · Bet 5 runs only if day-2 capacity is spare.
      <h3>Constraints</h3>Venue cap 2,500/day · bets 2 & 3 share the CRM lead · bet 4 needs sponsor prizes · league netted −30%, friend pass −25% for overlap.</div>
  </div>`;
}

function execute(L) {
  const od = overdue().map(t => t.id);
  return `${banner()}<h2>Campaigns & tasks</h2><p class="sub">Edit any number: analytics, alerts, gates and the AI copilot update instantly and the change is saved in this browser.</p>
  <h3>Campaigns · weekly actuals (spend ₹ / registrations)</h3>
  <table><tr><th>Campaign</th><th>Owner</th><th>Status</th><th>Budget</th><th>Show rate</th>${Array.from({ length: L.cw }, (_, i) => `<th>${tw(i + 1)}</th>`).join('')}</tr>
  ${ST.campaigns.map((c, ci) => `<tr><td>${esc(c.name)}</td><td><input data-c="${ci}" data-f="owner" value="${esc(c.owner)}" style="width:110px;text-align:left"></td>
    <td><select data-c="${ci}" data-f="status">${['active', 'paused', 'stopped'].map(s => `<option ${c.status === s ? 'selected' : ''}>${s}</option>`)}</select></td>
    <td><input data-c="${ci}" data-f="budget" type="number" value="${c.budget}"></td><td><input data-c="${ci}" data-f="showRate" type="number" step="0.01" value="${c.showRate}" style="width:60px"></td>
    ${Array.from({ length: L.cw }, (_, i) => { const w = c.weeks[i] || { spend: 0, regs: 0 }; return `<td><input data-c="${ci}" data-w="${i}" data-f="spend" type="number" value="${w.spend}" style="width:62px"><br><input data-c="${ci}" data-w="${i}" data-f="regs" type="number" value="${w.regs}" style="width:62px"></td>`; }).join('')}</tr>`).join('')}
  </table>
  <div class="row" style="margin:8px 0"><input id="ncName" placeholder="New campaign name"><input id="ncBudget" type="number" placeholder="Budget ₹" style="width:100px"><input id="ncOwner" placeholder="Owner"><button id="ncAdd">Add campaign</button><span class="muted small">New campaigns are tagged USER; show rate defaults to 75% (A).</span></div>
  <h3>Tasks & action items</h3>
  <table><tr><th>ID</th><th>Task</th><th>Owner</th><th>Due</th><th>Status</th><th>Linked to</th><th></th></tr>
  ${ST.tasks.map((t, i) => `<tr style="${od.includes(t.id) ? 'background:#fff5f5' : ''}"><td>${t.id}</td><td><input data-t="${i}" data-f="title" value="${esc(t.title)}" style="width:300px;text-align:left"></td><td><input data-t="${i}" data-f="owner" value="${esc(t.owner)}" style="width:110px;text-align:left"></td>
   <td><select data-t="${i}" data-f="due">${Array.from({ length: 10 }, (_, k) => `T-${10 - k}`).map(d => `<option ${t.due === d ? 'selected' : ''}>${d}</option>`)}</select>${od.includes(t.id) ? ' <span class="pill red">overdue</span>' : ''}</td>
   <td><select data-t="${i}" data-f="status">${['todo', 'in progress', 'blocked', 'done'].map(s => `<option ${t.status === s ? 'selected' : ''}>${s}</option>`)}</select></td><td>${esc(t.link || '')}</td><td><button class="ghost" data-del="${i}">✕</button></td></tr>`).join('')}
  </table>
  <div class="row" style="margin:8px 0"><input id="ntTitle" placeholder="New task" style="width:280px"><input id="ntOwner" placeholder="Owner"><select id="ntDue">${Array.from({ length: 10 }, (_, k) => `<option>T-${10 - k}</option>`)}</select><input id="ntLink" placeholder="Link (e.g. Bet 1)"><button id="ntAdd">Add task</button></div>
  <h3>Change log (audit trail)</h3><div class="card small" style="max-height:180px;overflow:auto">${ST.log.map(l => `<div><span class="muted">${esc(l.at)}</span> · ${esc(l.note)}</div>`).join('') || '<span class="muted">No changes yet.</span>'}</div>`;
}

function history() {
  const ch = Object.values(H.channels).sort((a, b) => a.cacVisitor - b.cacVisitor);
  return `<h2>2025 baseline · from the provided dataset (S)</h2><p class="sub">Cleaning rules: visitor = external person with an admitted + verified check-in, deduplicated by person ID; channel = acquisition campaign on the registration; spend net of vendor credits (−₹6.5K); staff/test/internal excluded.</p>
  <div class="grid g4">${kpi('Verified unique visitors', fmt(H.visitors), `goal 2,200 → −150 (−6.8%)`, false)}${kpi('Registrations', fmt(H.registrations), `goal 3,200 · show rate ${pct(H.showRate, 2)}`, false)}${kpi('Net spend', rs(H.spend), 'of ₹3L budget', true)}${kpi('Day 1 / Day 2 / both', `${fmt(H.day1)} / ${fmt(H.day2)} / ${fmt(H.bothDays)}`, `${fmt(H.walkins)} walk-ins without registration`, true)}</div>
  <h3>Channels, cheapest cost per visitor first</h3>
  <table><tr><th>Channel</th><th>Spend</th><th>Impressions</th><th>Leads</th><th>Regs</th><th>Visitors</th><th>Show rate</th><th>Cost/reg</th><th>CAC/visitor</th></tr>${ch.map(c => `<tr><td>${c.name}</td><td>${rs(c.spend)}</td><td>${fmt(c.impressions)}</td><td>${fmt(c.leads)}</td><td>${fmt(c.regs)}</td><td>${fmt(c.visitors)}</td><td>${pct(c.showRate)}</td><td>${rs(c.costPerReg)}</td><td><b>${rs(c.cacVisitor)}</b></td></tr>`).join('')}</table>
  <div class="grid g2" style="margin-top:12px"><div class="card small"><h3>Nurture emails had no effect</h3>Nurtured: ${pct(H.nurture.nurturedShow, 1)} show rate (n=${H.nurture.nurtured}) vs not nurtured ${pct(H.nurture.notNurturedShow, 1)} (n=${H.nurture.notNurtured}). Opted out: ${H.optedOut}.</div>
  <div class="card small"><h3>Final registration status</h3>${Object.entries(H.statuses).map(([k, v]) => `${k}: ${fmt(v)}`).join(' · ')}. ${H.waitlistedOrInterestedNoShow} waitlisted/interested never attended → bet 2 waitlist release.</div></div>`;
}

function about() {
  return `<h2>How this works</h2><div class="card small" style="max-width:900px">
  <p><b>One data engine, four jobs.</b> Measure (funnel, pacing, forecasts, guardrails) → Diagnose (CAC by channel, gap split into volume vs efficiency, week-on-week trends) → Decide (bet gates set in advance, budget simulator) → Execute (campaigns, tasks, owners, deadlines, audit log). Every screen and the AI read the same live data, so an edit anywhere updates everything.</p>
  <p><b>AI copilot.</b> OpenAI model with tool calling. It cannot see numbers unless it calls a tool; every tool is deterministic JavaScript over the current data. It must check data coverage before answering unfamiliar questions, label S/A/SIM, show formulas, and it can only <i>propose</i> tasks; you confirm before anything is saved.</p>
  <p><b>Provenance.</b> S = from the 2025 dataset · A = planning assumption · SIM = simulated 2026 campaign data (the fest has not happened) · USER = edited in the app.</p>
  <p><b>Known limitations.</b> Saved per browser (export/import to move it) · 2026 attendance can't be observed before event days, so attendee numbers are projections · show rates for new bets are assumptions · the simulator is a scenario model with a diminishing-returns assumption.</p></div>`;
}

// ---------------- bindings ----------------
function bind(L) {
  document.querySelectorAll('[data-bet]').forEach(i => i.onchange = () => { const b = ST.bets.find(x => x.id == i.dataset.bet); b.metric = i.value === '' ? null : +i.value; save(`USER set bet ${b.id} signal to ${i.value || 'none'}`); });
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
    ST.campaigns.push({ id: 'K' + (ST.campaigns.length + 1), channel: n.toLowerCase().replace(/\W+/g, '_'), name: n, owner: $('#ncOwner').value || 'Unassigned', budget: b, status: 'active', showRate: 0.75, planCostPerReg: 100, weeks: [], tag: 'USER' }); save(`USER added campaign ${n} (${rs(b)})`); };
  const sg = $('#simGo'); if (sg) sg.onclick = () => { const r = GC.simulateRealloc(ST, H, $('#simFrom').value, $('#simTo').value, +$('#simAmt').value);
    $('#simOut').innerHTML = r.error ? esc(r.error) : `Lose <b>${r.visitorsLost}</b> visitors from ${esc(r.from)} (at ${rs(r.fromCacVisitor)}), gain <b>${r.visitorsGained}</b> in ${esc(r.to)} (marginal ${rs(r.toMarginalCacVisitor)}) → net <b>${r.netVisitors > 0 ? '+' : ''}${r.netVisitors}</b>; projection ${fmt(r.newProjected)}.<br><span class="muted">${esc(r.type)}. ${esc(r.assumption)}.</span>`; };
  chartsFor(L);
}
function chartsFor(L) {
  const mk = (id, cfg) => { const el = document.getElementById(id); if (el) charts.push(new Chart(el, cfg)); };
  const weeks = Array.from({ length: GC.WEEKS }, (_, i) => tw(i + 1));
  const cum = []; let s = 0; for (let w = 1; w <= GC.WEEKS; w++) { if (w <= L.cw) { s += ST.campaigns.reduce((a, c) => a + ((c.weeks[w - 1] || {}).regs || 0), 0); cum.push(s); } else cum.push(null); }
  mk('cPace', { type: 'line', data: { labels: weeks, datasets: [{ label: 'Actual (SIM)', data: cum, borderColor: '#1f4fff', tension: .2 }, { label: 'Plan (3,430 × 2025 curve)', data: H.curve.map(c => Math.round(3430 * c)), borderColor: '#9ca3af', borderDash: [5, 4] }, { label: '2025 actual (S)', data: H.curve.map(c => Math.round(2800 * c)), borderColor: '#d1d5db' }] }, options: { plugins: { legend: { labels: { boxWidth: 10 } } } } });
  const r = L.rows.filter(x => x.recentCacVisitor);
  mk('cCac', { type: 'bar', data: { labels: r.map(x => x.name.replace(' (new)', '')), datasets: [{ label: 'Marginal CAC (2 wk)', data: r.map(x => Math.round(x.recentCacVisitor)), backgroundColor: r.map(x => x.recentCacVisitor > 200 ? '#dc2626' : x.recentCacVisitor > 165 ? '#d97706' : '#1f4fff') }, { label: 'Plan CAC', data: r.map(x => Math.round(x.planCacVisitor)), backgroundColor: '#d1d5db' }] }, options: { indexAxis: 'y', plugins: { legend: { labels: { boxWidth: 10 } } } } });
  mk('cWow', { type: 'line', data: { labels: weeks.slice(0, L.cw), datasets: L.rows.map((x, i) => ({ label: x.name, data: x.weeks.filter(w => w.w <= L.cw).map(w => w.regs), borderColor: ['#1f4fff', '#dc2626', '#f59e0b', '#16a34a', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#6b7280'][i % 9] })) }, options: { plugins: { legend: { labels: { boxWidth: 10 } } } } });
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
  t('get_bets', 'The 5 bets with lift, confidence, EV, cost, owner, signal value, green/amber/red status and the pre-agreed action.', {}),
  t('get_target_derivation', 'How the plan 2,864, stretch 3,584, safe 2,494, CAC and EV ranking were derived (deck model).', {}),
  t('get_history_2025', '2025 actual baseline (S): funnel, channel CAC/show rates, day split, nurture effect, statuses, targets.', {}),
  t('query_2025_people', 'Flexible count over 2025 deduplicated person records. Filters on fields: type(external|internal|staff|test), source(campaign|walk_in|internal_registration|event_access), channel(ambassadors|paid_social|creators|college_partners|referrals|organic|community), registered(true/false), status(confirmed|cancelled|waitlisted|interested), attended, day1, day2, bothDays, nurtured, optedOut, regMonth(YYYY-MM). Default type=external. Returns people, registered, attended, registeredAndAttended, showRate, bothDays.', { filter: { type: 'object', description: 'field -> value or [values]' }, groupBy: { type: 'string' } }),
  t('query_2026_campaigns', 'Flexible aggregate over 2026 SIM campaign-week rows. filter fields: channel, name, owner, status. groupBy: channel|owner|status|week|null. weeks: [from,to] week numbers 1..10 (1 = T-10). Returns spend, regs, leads, visitorsExpected, costPerReg, cacPerExpectedVisitor, leadToReg.', { filter: { type: 'object' }, groupBy: { type: 'string' }, weeks: { type: 'array', items: { type: 'number' } } }),
  t('simulate_reallocation', 'Scenario: move Rs amount from one channel to another; returns visitors lost/gained/net with diminishing-returns assumption.', { from: { type: 'string' }, to: { type: 'string' }, amount: { type: 'number' } }, ['from', 'to', 'amount']),
  t('calculate', 'Evaluate an arithmetic expression exactly (+ - * / parentheses, numbers).', { expression: { type: 'string' } }, ['expression']),
  t('list_tasks', 'All tasks with owner, due week, status, link, and which are overdue.', {}),
  t('propose_task', 'Propose a new task. It is NOT saved until the user clicks Confirm in the chat.', { title: { type: 'string' }, owner: { type: 'string' }, due: { type: 'string', description: 'T-1..T-10' }, link: { type: 'string' }, reason: { type: 'string' } }, ['title', 'owner', 'due']),
  t('data_coverage', 'What data exists and what does NOT (use before answering anything unusual).', {}),
];
function t(name, description, properties, required = []) { return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }; }
function runTool(name, a) {
  const L = GC.live(ST, H), r = x => typeof x === 'number' ? Math.round(x * 100) / 100 : x;
  switch (name) {
    case 'get_overview': { const F = GC.forecasts(ST, H); return { asOf: tw(L.cw), weekOf10: L.cw, regsToDate: L.regs, planRegsToDate: L.plan.planRegsToDate, pacingVsPlan: r(L.pacing), spendToDate: L.spend, budget: 300000, budgetPlannedAcrossCampaigns: L.budgetPlanned, blendedCacExpectedVisitor: r(L.blendedCac), projectedAttendees: { linear: F.linear.attendees, seasonal: F.seasonal.attendees }, plan: L.plan, cap: L.cap, alerts: [...document.createRange().createContextualFragment(alerts(L)).querySelectorAll('.alert')].map(x => x.textContent), provenance: 'SIM (2026 scenario) + A (plan)' }; }
    case 'get_channels': return L.rows.map(x => ({ channel: x.channel, name: x.name, owner: x.owner, status: x.status, budget: x.budget, spend: x.spend, budgetUsed: r(x.budgetUsed), leads: x.leads, regs: x.regs, costPerReg: r(x.costPerReg), showRateAssumed: r(x.show), cacToDate: r(x.cacVisitor), marginalCac2wk: r(x.recentCacVisitor), planCac: r(x.planCacVisitor), projectedVisitors: Math.round(x.projVisitors), provenance: x.tag }));
    case 'get_trend': return GC.trend(ST, H, a.channel, a.metric);
    case 'decompose_gap': return GC.decompose(ST, H);
    case 'get_forecast': return GC.forecasts(ST, H);
    case 'get_bets': return ST.bets.map(b => { const s = GC.betStatus(b, L); return { id: b.id, name: b.name, lift: b.lift, confidence: b.conf, ev: Math.round(b.lift * b.conf), cost: b.cost, owner: b.owner, start: b.start, signal: b.signal, value: r(s.value), unit: b.unit, green: b.green, amber: b.amber, red: b.red, status: s.status, action: s.action }; });
    case 'get_target_derivation': return GC.targetDerivation();
    case 'get_history_2025': { const { curve, ...h } = H; return { ...h, provenance: 'S' }; }
    case 'query_2025_people': return GC.queryHistory(BASE, { filter: a.filter || {}, groupBy: a.groupBy || null });
    case 'query_2026_campaigns': return GC.queryLive(ST, H, { filter: a.filter || {}, groupBy: a.groupBy === undefined ? 'channel' : a.groupBy, weeks: a.weeks });
    case 'simulate_reallocation': return GC.simulateRealloc(ST, H, a.from, a.to, +a.amount);
    case 'calculate': { const e = String(a.expression); if (!/^[\d\s+\-*/().,%]+$/.test(e)) return { error: 'Only numbers and + - * / ( ) allowed' }; try { return { expression: e, result: Function('return (' + e.replace(/,/g, '') + ')')() }; } catch { return { error: 'Invalid expression' }; } }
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
