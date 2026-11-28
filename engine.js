/* CampusFest Growth Center - data engine.
   Pure functions over one state object. Every view and every AI tool reads from here,
   so any edit to the data immediately changes analytics and AI answers.
   Tags: S = computed from the provided 2025 dataset; A = planning assumption. */
(function (G) {
  const WEEKS = 10;           // 2026 campaign runs T-10 .. T-1 (weeks before fest)
  const WALKINS = 125;        // S: 2025 walk-ins (no registration), assumed flat in 2026 (A)
  const SEATS_PER_DAY = 2500; // A/S: venue capacity
  const PEAK_SHARE = 0.515, VISIT_DAYS = 1.354; // S: 2025 day-1 share of visits, visit-days per visitor
  const CAP = 3584; // = 2,500 / (0.515 x 1.354) = 3,585.2, deck rounds to 3,584
  const CH_LABEL = { ambassadors: 'Campus Ambassadors', paid_social: 'Paid Social', creators: 'Creator Partners', college_partners: 'College Partnerships', referrals: 'Student Referrals', organic: 'Organic Search', community: 'Community Groups', league: 'College League (new)', reactivation: 'Reactivation (new)' };

  // ---------- 2025 history (read-only, from Attendee_Dataset.xlsx) ----------
  function hist(base) {
    const ext = base.people.filter(p => p.t === 'external');
    const camp = Object.fromEntries(base.campaigns.map(c => [c.campaign_id, c.channel]));
    const spend = {}, impr = {}, clicks = {}, sessions = {}, starts = {};
    for (const r of base.daily) { const ch = camp[r[0]]; impr[ch] = (impr[ch] || 0) + r[2]; clicks[ch] = (clicks[ch] || 0) + r[3]; sessions[ch] = (sessions[ch] || 0) + r[5]; starts[ch] = (starts[ch] || 0) + r[6]; spend[ch] = (spend[ch] || 0) + r[7]; }
    const ch = {};
    for (const c of Object.keys(spend)) {
      const regs = ext.filter(p => p.reg && p.ch === c), vis = regs.filter(p => p.d.length);
      const leads = ext.filter(p => p.src === 'campaign' && p.ch === c).length;
      ch[c] = { channel: c, name: CH_LABEL[c], spend: spend[c], impressions: impr[c], clicks: clicks[c], sessions: sessions[c], regStarts: starts[c], leads, regs: regs.length, visitors: vis.length,
        showRate: vis.length / regs.length, costPerReg: spend[c] / regs.length, cacVisitor: spend[c] / vis.length };
    }
    const regsAll = ext.filter(p => p.reg), vis = ext.filter(p => p.d.length);
    const walk = vis.filter(p => !p.reg).length;
    // registration curve: share of registrations by weeks-before-event (S)
    const ev = new Date('2025-04-12');
    const byW = Array(WEEKS + 1).fill(0);
    for (const p of regsAll) { let w = Math.ceil((ev - new Date(p.reg)) / 864e5 / 7); w = Math.max(1, Math.min(WEEKS, w)); byW[w]++; }
    const curve = []; let cum = 0; for (let w = WEEKS; w >= 1; w--) { cum += byW[w]; curve.push(cum / regsAll.length); } // curve[i] = cum share after week T-(10-i)
    const nurtured = regsAll.filter(p => p.nurt), notN = regsAll.filter(p => !p.nurt);
    return {
      impressions: Object.values(impr).reduce((a, b) => a + b, 0),
      leads: ext.filter(p => p.src === 'campaign').length,
      registrations: regsAll.length, visitors: vis.length, walkins: walk,
      registeredVisitors: vis.length - walk,
      showRate: (vis.length - walk) / regsAll.length,
      day1: vis.filter(p => p.d.includes(12)).length, day2: vis.filter(p => p.d.includes(13)).length, bothDays: vis.filter(p => p.d.length === 2).length,
      spend: Object.values(spend).reduce((a, b) => a + b, 0),
      statuses: count(regsAll.map(p => p.st)),
      waitlistedOrInterestedNoShow: regsAll.filter(p => (p.st === 'waitlisted' || p.st === 'interested') && !p.d.length).length,
      nurture: { nurtured: nurtured.length, nurturedShow: nurtured.length ? nurtured.filter(p => p.d.length).length / nurtured.length : null, notNurtured: notN.length, notNurturedShow: notN.length ? notN.filter(p => p.d.length).length / notN.length : null },
      optedOut: ext.filter(p => p.opt).length,
      channels: ch, curve, targets: base.targets,
    };
  }
  const count = a => a.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {});

  // ---------- 2026 plan + seeded live data (A, editable) ----------
  function seed2026(H) {
    const plan = { ambassadors: 62000, paid_social: 37000, creators: 24000, college_partners: 67000, referrals: 55000, organic: 14000, community: 26000, league: 10000, reactivation: 5000 };
    const owners = { ambassadors: 'Meera Iyer', paid_social: 'Arjun Verma', creators: 'Nisha Rao', college_partners: 'Meera Iyer', referrals: 'Dev Malhotra', organic: 'Arjun Verma', community: 'Nisha Rao', league: 'Kabir Shah', reactivation: 'Ananya Das' };
    // per-week performance multipliers on cost per registration (A: simulated live scenario)
    const drift = { referrals: [1, 1, 1, 1.35, 1.6, 1.75], paid_social: [1.1, 1.15, 1.2, 1.25, 1.3, 1.3], college_partners: [1, .95, .95, .9, .9, .9] };
    let s = 7;
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const campaigns = Object.keys(plan).map((c, i) => {
      const h = H.channels[c];
      const sat = h ? Math.pow(Math.max(1, plan[c] / h.spend), 0.4) : 1; // A: diminishing returns when a channel is scaled past 2025 spend
      const cpr = h ? h.costPerReg * sat : c === 'league' ? 10000 / 240 : 5000 / 154 * 0.85; // A for new bets
      const show = h ? h.showRate : c === 'league' ? 0.775 : 0.85;              // A for new bets
      const weeks = [];
      const startW = c === 'league' ? 1 : c === 'reactivation' ? 5 : 1;
      for (let w = 1; w <= 6; w++) {
        if (w < startW) { weeks.push({ w, spend: 0, leads: 0, regs: 0 }); continue; }
        const share = (H.curve[w - 1] - (w > 1 ? H.curve[w - 2] : 0)) || 0.08;
        const spend = Math.round(plan[c] * share * (0.9 + rnd() * 0.2) / 100) * 100;
        const regs = Math.round(spend / (cpr * ((drift[c] || [])[w - 1] || 1)));
        weeks.push({ w, spend, leads: Math.round(regs / 0.8 * (0.95 + rnd() * 0.1)), regs });
      }
      return { id: 'K' + (i + 1), startWeek: startW, overlap: c === 'league' ? 0.7 : 1, channel: c, name: CH_LABEL[c], owner: owners[c], budget: plan[c], status: 'active', showRate: +show.toFixed(3), planCostPerReg: +cpr.toFixed(1), weeks, tag: h ? 'S rates, A plan' : 'A' };
    });
    const bets = [
      { id: 1, name: 'Move money to cheaper channels', lift: 320, conf: .8, cost: 102000, owner: 'Meera Iyer', start: 'T-10', signal: 'auto: worst marginal CAC per verified visitor among proven channels, last 2 weeks (per-channel gate)', metric: null, green: 'value <= 165', amber: 'value <= 200', unit: 'Rs per visitor', red: '> Rs 200: move next Rs 10K to next-cheapest channel', amberAct: 'refresh incentives', greenAct: 'scale' },
      { id: 2, name: 'Make sign-ups turn up (Rs 49 deposit, waitlist release)', lift: 134, conf: .6, cost: 0, owner: 'Ananya Das', start: 'T-4', signal: 'show-rate lift, deposit vs no-deposit arm (pts)', metric: 3.1, green: 'value >= 5', amber: 'value > 0', unit: 'pts', red: 'no lift or sign-up completion drop >25%: remove deposit', amberAct: 'extend test or lower deposit', greenAct: 'scale to all channels' },
      { id: 3, name: "Bring back last year's visitors", lift: 154, conf: .5, cost: 5000, owner: 'Ananya Das', start: 'T-6', signal: 'return-rate lift vs 20% holdout (pts)', metric: 11, green: 'value >= 15', amber: 'value >= 8', unit: 'pts', red: '< 8 pts: stop, free CRM time', amberAct: 'change message and offer', greenAct: 'extend to 2024 list' },
      { id: 4, name: 'College league pilot, 10 teams', lift: 130, conf: .4, cost: 10000, owner: 'Kabir Shah', start: 'T-10', signal: 'teams signed by T-6', metric: 12, green: 'value >= 10', amber: 'value >= 6', unit: 'teams', red: '< 6 teams or fan turn-up < 40%: Rs 10K back to referrals', amberAct: 'club bounties', greenAct: 'scale to 40 teams' },
      { id: 5, name: 'Bring-a-friend day-2 pass', lift: 76, conf: .5, cost: 0, owner: 'Rohan Pillai', start: 'T-2', signal: 'invites per two-day attendee at T-2', metric: null, green: 'value >= 0.2', amber: 'value >= 0.1', unit: 'invites', red: '< 0.1: stop', amberAct: 'add a perk', greenAct: 'keep' },
    ];
    const tasks = [
      { id: 'T1', title: 'Sign 10 league teams', owner: 'Kabir Shah', due: 'T-6', status: 'done', link: 'Bet 4' },
      { id: 'T2', title: 'Launch Rs 49 deposit A/B (50/50)', owner: 'Ananya Das', due: 'T-4', status: 'todo', link: 'Bet 2' },
      { id: 'T3', title: 'Send reactivation message to 2025 visitors (80% arm)', owner: 'Ananya Das', due: 'T-6', status: 'done', link: 'Bet 3' },
      { id: 'T4', title: 'Weekly channel CAC review', owner: 'Meera Iyer', due: 'T-5', status: 'todo', link: 'Bet 1' },
      { id: 'T6', title: 'Brief creators on cut: wind down creator spend', owner: 'Nisha Rao', due: 'T-7', status: 'in progress', link: 'Bet 1' },
      { id: 'T5', title: 'Confirm day-2 capacity with venue', owner: 'Rohan Pillai', due: 'T-3', status: 'todo', link: 'Bet 5' },
    ];
    const exp = {
      deposit: { started: null, treat: { n: null, reconfirmed: null, signupStarts: null, signupCompleted: null }, ctrl: { n: null, reconfirmed: null, signupStarts: null, signupCompleted: null }, note: 'Starts T-4 (deck). Early proxy = 72-hr reconfirmation rate; final = show rate on event days.' },
      reactivation: { messaged: { n: 1640, registered: 207 }, holdout: { n: 410, registered: 9 }, note: 'Started T-6: 2,050 past visitors split 80/20. Early signal = registration rate, messaged vs holdout (SIM).' },
      league: { teamsSigned: 12, fansPerTeamPlanned: 12, fanRsvps: 101, note: 'Gate at T-6. Fan turn-up is unobservable before the event; early proxy = fan RSVP rate = RSVPs / (teams x 12) (SIM).' },
      friend: { invites: null, twoDayAttendeesBase: 725, friendRsvps: null, note: 'Starts T-2 (deck); runs only if day-2 capacity is spare.' } };
    return { version: 5, currentWeek: 6, campaigns, bets, tasks, exp, depositUpliftPlan: 0.03, guard: { nps: null, complaintsPct: null }, log: [] };
  }

  // share of a campaign's final registrations normally in by week cw, given its start week (S curve, rescaled)
  function cShare(H, c, cw) { const s0 = (c.startWeek || 1) > 1 ? H.curve[c.startWeek - 2] : 0; return Math.max(0.05, (H.curve[cw - 1] - s0) / (1 - s0)); }
  const planRegsC = c => c.budget / c.planCostPerReg;
  function planToDate(st, H, w) { return st.campaigns.reduce((a, c) => a + ((c.startWeek || 1) <= w ? planRegsC(c) * cShare(H, c, w) : 0), 0); }
  // two-proportion z-test (pooled), returns {liftPts, z, significant(95%)}
  function ztest(x1, n1, x2, n2) { if (!(n1 > 0 && n2 > 0) || x1 == null || x2 == null) return null; const p1 = x1 / n1, p2 = x2 / n2, p = (x1 + x2) / (n1 + n2); const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); const z = se ? (p1 - p2) / se : 0; return { p1, p2, liftPts: +((p1 - p2) * 100).toFixed(1), z: +z.toFixed(2), significant: Math.abs(z) >= 1.96 }; }
  function depositEffect(st) { const d = st.exp && st.exp.deposit; if (!d) return null; const t = ztest(d.treat.reconfirmed, d.treat.n, d.ctrl.reconfirmed, d.ctrl.n); if (!t) return null;
    const ct = d.treat.signupStarts ? d.treat.signupCompleted / d.treat.signupStarts : null, cc = d.ctrl.signupStarts ? d.ctrl.signupCompleted / d.ctrl.signupStarts : null;
    return { ...t, completionDrop: ct != null && cc ? +(1 - ct / cc).toFixed(3) : null }; }
  // ---------- live 2026 metrics ----------
  function live(st, H) {
    const cw = st.currentWeek;
    const de = depositEffect(st);
    const dePass = de && de.significant && de.liftPts > 0 && (de.completionDrop == null || de.completionDrop <= 0.25);
    const deFail = de && ((de.significant && de.liftPts <= 0) || (de.completionDrop != null && de.completionDrop > 0.25));
    const uplift = dePass ? de.liftPts / 100 : deFail ? 0 : (st.depositUpliftPlan ?? 0.03);
    const upliftSrc = dePass ? 'measured 72-hr reconfirmation lift applied to show rate (A: proxy for event-day attendance)' : deFail ? 'deposit test failed its gate: no uplift applied' : 'A: plan assumption +3 pts until the deposit test reads (not yet significant/started)';
    const share = H.curve[cw - 1] || 1;                 // S: share of final registrations normally in by now
    const rows = st.campaigns.map(c => {
      const ws = c.weeks.filter(x => x.w <= cw);
      const spend = sum(ws, 'spend'), regs = sum(ws, 'regs'), leads = sum(ws, 'leads');
      const last2 = ws.slice(-2), l2s = sum(last2, 'spend'), l2r = sum(last2, 'regs');
      const show = Math.min(0.98, c.showRate + (c.channel === 'league' || c.channel === 'reactivation' ? 0 : uplift));
      const sh = cShare(H, c, cw);
      const projRegs = c.status === 'stopped' ? regs : regs / sh;
      const projSpend = c.status === 'stopped' ? spend : Math.min(c.budget, spend / sh);
      return { ...c, spend, regs, leads, show, projRegs, projSpend,
        costPerReg: regs ? spend / regs : null, cacVisitor: regs ? spend / (regs * show * (c.overlap ?? 1)) : null,
        recentCacVisitor: l2r ? l2s / (l2r * show * (c.overlap ?? 1)) : null,
        planCacVisitor: c.planCostPerReg / (show * (c.overlap ?? 1)), budgetUsed: spend / c.budget, // incremental-visitor CAC (league x0.7 overlap)
        grossVisitors: projRegs * show, projVisitors: projRegs * show * (c.overlap ?? 1) };
    });
    const regs = sum(rows, 'regs'), spend = sum(rows, 'spend'), leads = sum(rows, 'leads');
    const projRegs = sum(rows, 'projRegs'), projReg_vis = sum(rows, 'projVisitors');
    const projected = Math.min(CAP, Math.round(projReg_vis + WALKINS));
    const planRegsToDate = Math.round(planToDate(st, H, cw)); // same per-campaign formula as decompose()
    const proven = rows.filter(r => ['ambassadors', 'college_partners', 'referrals', 'community', 'organic'].includes(r.channel));
    const pl2s = proven.reduce((a, r) => a + sum(r.weeks.filter(x => x.w <= cw).slice(-2), 'spend'), 0);
    const pl2v = proven.reduce((a, r) => a + sum(r.weeks.filter(x => x.w <= cw).slice(-2), 'regs') * r.show, 0);
    const provenLive = proven.filter(r => r.recentCacVisitor && r.status !== 'stopped').sort((a, b) => b.recentCacVisitor - a.recentCacVisitor);
    const bet1 = provenLive.length ? provenLive[0].recentCacVisitor : null, bet1Channel = provenLive.length ? provenLive[0].name : null;
    return { cw, share, rows, regs, spend, leads, projRegs: Math.round(projRegs), projected, cap: CAP, walkins: WALKINS,
      plan: { base: 2864, stretch: 3584, safe: 2494, goal2025: 2200, regs: 3430, planRegsFromCampaignBudgets: Math.round(st.campaigns.reduce((a, c) => a + planRegsC(c), 0)), leads: 4290, budget: sum(st.campaigns, 'budget'), approvedBudget: 300000, planRegsToDate, note: 'base/stretch/regs are the deck targets (A); budget = sum of current campaign budgets' },
      pacing: regs / planRegsToDate, budgetPlanned: sum(st.campaigns, 'budget'), bet1Signal: bet1, bet1Channel,
      blendedCac: spend / Math.max(1, sum(rows.map(r => ({ v: r.regs * r.show })), 'v')),
      projCac: sum(rows, 'projSpend') / Math.max(1, projReg_vis), // campaign spend / campaign-attributed visitors (walk-ins excluded)
      depositUplift: uplift, depositUpliftSource: upliftSrc, planRegsTotal: Math.round(st.campaigns.reduce((a, c) => a + planRegsC(c), 0)) };
  }
  const sum = (a, k) => a.reduce((s, x) => s + (+x[k] || 0), 0);

  function betStatus(b, L, st) {
    const X = (st && st.exp) || {};
    const res = (status, value, detail, action) => ({ status, value, detail, action });
    if (b.id === 1) { const v = L.bet1Signal; if (v == null) return res('no data', null, 'no spend yet', 'not started');
      const d = `worst proven channel: ${L.bet1Channel}, marginal CAC Rs ${Math.round(v)} (green <=165, amber 166-200, red >200)`;
      return v <= 165 ? res('green', v, d, 'scale') : v <= 200 ? res('amber', v, d, 'refresh incentives for ' + L.bet1Channel) : res('red', v, d, 'move next Rs 10K from ' + L.bet1Channel + ' to the next-cheapest channel'); }
    if (b.id === 2) { const e = depositEffect(st); if (!e) return res('no data', null, 'deposit test not started (starts T-4); enter arm counts on 3 · Decide', 'launch 50/50 test at T-4');
      const d = `reconfirmation ${(e.p1 * 100).toFixed(1)}% deposit vs ${(e.p2 * 100).toFixed(1)}% control = ${e.liftPts} pts (z=${e.z}, ${e.significant ? 'significant' : 'not significant'} at 95%); sign-up completion drop ${e.completionDrop == null ? 'n/a' : (e.completionDrop * 100).toFixed(1) + '%'}`;
      if ((e.significant && e.liftPts < 0) || (e.completionDrop != null && e.completionDrop > 0.25)) return res('red', e.liftPts, d, 'remove deposit');
      if (e.significant && e.liftPts >= 5 && (e.completionDrop == null || e.completionDrop < 0.10)) return res('green', e.liftPts, d, 'scale deposit to all channels');
      return res('amber', e.liftPts, d, 'extend test or lower deposit'); }
    if (b.id === 3) { const r = X.reactivation; const z = r && ztest(r.messaged.registered, r.messaged.n, r.holdout.registered, r.holdout.n); if (!z) return res('no data', null, 'no holdout data', 'not started');
      const d = `registration rate ${(z.p1 * 100).toFixed(1)}% messaged vs ${(z.p2 * 100).toFixed(1)}% holdout = ${z.liftPts} pts (z=${z.z}, ${z.significant ? 'significant' : 'not significant'}); gate green >=15, amber 8-15, red <8`;
      if (!z.significant) return res('amber', z.liftPts, d + ' -> INCONCLUSIVE (not significant)', 'keep running / grow sample before deciding');
      return z.liftPts >= 15 ? res('green', z.liftPts, d, 'extend to the 2024 list') : z.liftPts >= 8 ? res('amber', z.liftPts, d, 'change message and offer') : res('red', z.liftPts, d, 'stop, free CRM time'); }
    if (b.id === 4) { const g = X.league; if (!g || g.teamsSigned == null) return res('no data', null, 'no sign-ups yet', 'recruit teams');
      const fan = g.fanRsvps != null && g.teamsSigned ? g.fanRsvps / (g.teamsSigned * (g.fansPerTeamPlanned || 12)) : null;
      const d = `${g.teamsSigned} teams signed; fan RSVP rate ${fan == null ? 'n/a' : (fan * 100).toFixed(0) + '%'} (proxy for fan turn-up); gate green 10+ teams AND fans 60%+, red <6 teams OR fans <40%`;
      if (g.teamsSigned < 6 || (fan != null && fan < 0.4)) return res('red', g.teamsSigned, d, 'Rs 10K back to referrals');
      if (g.teamsSigned >= 10 && fan != null && fan >= 0.6) return res('green', g.teamsSigned, d, 'scale toward 40 teams (stretch)');
      return res('amber', g.teamsSigned, d, 'club bounties'); }
    if (b.id === 5) { const f = X.friend; if (!f || f.invites == null) return res('no data', null, 'starts T-2; runs only if day-2 capacity is spare', 'wait');
      const ipa = f.invites / f.twoDayAttendeesBase, fr = f.friendRsvps != null && f.invites ? f.friendRsvps / f.invites : null;
      const d = `${ipa.toFixed(2)} invites per two-day attendee; friend RSVP ${fr == null ? 'n/a' : (fr * 100).toFixed(0) + '%'}; gate green 0.2+ AND 60%+, red <0.1`;
      if (ipa < 0.1) return res('red', ipa, d, 'stop'); if (ipa >= 0.2 && fr != null && fr >= 0.6) return res('green', ipa, d, 'keep'); return res('amber', ipa, d, 'add a perk'); }
    return res('no data', null, '', '');
  }

  function bottleneck(L, H) {
    // stage with the largest shortfall vs 2025 conversion, plus channels whose recent CAC beats plan worst
    const worst = L.rows.filter(r => r.recentCacVisitor).map(r => ({ name: r.name, recent: r.recentCacVisitor, plan: r.planCacVisitor, gap: r.recentCacVisitor / r.planCacVisitor - 1 })).sort((a, b) => b.gap - a.gap);
    return worst;
  }

  function simulateRealloc(st, H, from, to, amount) {
    const L = live(st, H);
    const f = L.rows.find(r => r.channel === from || r.name === from), t = L.rows.find(r => r.channel === to || r.name === to);
    if (!f || !t) return { error: 'Unknown channel. Valid: ' + L.rows.map(r => r.channel).join(', ') };
    if (f === t) return { error: 'From and to must be different channels.' };
    if (!(t.budget > 0)) return { error: `${t.name} has no budget; set a budget before moving money into it.` };
    if (!(amount > 0)) return { error: 'Amount must be a positive number of rupees.' };
    const remaining = f.budget - f.spend;
    if (amount > remaining) return { error: `Only Rs ${Math.round(remaining)} of ${f.name}'s budget is unspent (budget Rs ${f.budget} - spent Rs ${f.spend}); you can't move more than that.` };
    let fc = f.recentCacVisitor || f.cacVisitor || f.planCacVisitor, base_t = (t.recentCacVisitor || t.cacVisitor || t.planCacVisitor), sat = Math.sqrt(1 + amount / Math.max(1, t.budget)), tc = base_t * sat; // A: marginal CAC rises with sqrt(1 + extra/budget)
    tc = Math.max(tc, t.planCacVisitor * 0.9);                           // A: never assume cheaper than ~plan CAC
    const headroom = Math.max(0, t.budget * 2 - t.budget);              // A: a channel can absorb at most +100% of its budget
    const usable = Math.min(amount, headroom);
    const lost = amount / fc, gained = usable / tc;
    return { from: f.name, to: t.name, amount, absorbedByReceivingChannel: usable, fromCacVisitor: Math.round(fc), toMarginalCacVisitor: Math.round(tc), visitorsLost: Math.round(lost), visitorsGained: Math.round(gained), netVisitors: Math.round(gained - lost),
      newProjected: Math.min(L.cap, L.projected + Math.round(gained - lost)), warning: usable < amount ? `${t.name} can only absorb Rs ${Math.round(usable)} of the Rs ${amount} (cap: +100% of its Rs ${t.budget} budget); the rest still leaves the source channel and is counted as lost, so this move is NOT recommended at this size.` : null, type: 'SCENARIO estimate, not a forecast', assumption: 'A: receiving channel marginal CAC = recent CAC x sqrt(1 + amount/budget) (diminishing returns), floored at 90% of plan CAC; receiving channel can absorb at most +100% of its budget; source channel loses visitors at its recent CAC', formula: 'net = amount / toMarginalCAC - amount / fromCAC' };
  }


  const peakOccupancy = att => att * VISIT_DAYS * PEAK_SHARE / SEATS_PER_DAY; // peak-day seats used / 2,500
  function alertsList(st, H) {
    const L = live(st, H), F = forecasts(st, H), out = [];
    const cum = w => st.campaigns.reduce((s, c) => s + c.weeks.filter(x => x.w <= w).reduce((t, x) => t + x.regs, 0), 0);
    const off = w => cum(w) / planToDate(st, H, w) - 1;
    const o1 = off(L.cw), o0 = L.cw > 1 ? off(L.cw - 1) : 0;
    if (o1 < -0.10 && o0 < -0.10) out.push({ level: 'red', type: 'pacing', text: `Pacing ${Math.round(-o1 * 100)}% and ${Math.round(-o0 * 100)}% behind plan for 2 weeks running (rule: >10% for 2 weeks).` });
    else if (o1 < -0.10) out.push({ level: 'amber', type: 'pacing', text: `Pacing ${Math.round(-o1 * 100)}% behind plan this week (rule fires after 2 weeks).` });
    else if (o1 < 0) out.push({ level: 'amber', type: 'pacing', text: `Pacing ${Math.round(-o1 * 100)}% behind plan (within the 10% tolerance).` });
    else out.push({ level: 'green', type: 'pacing', text: `Pacing ${Math.round(o1 * 100)}% ahead of plan.` });
    if (F.seasonal.attendees < 2864) out.push({ level: 'amber', type: 'forecast', text: `Projected ${F.linear.attendees.toLocaleString('en-IN')}-${F.seasonal.attendees.toLocaleString('en-IN')} attendees vs plan 2,864.` });
    for (const r of L.rows) if (r.status !== 'stopped' && r.recentCacVisitor) {
      if (r.recentCacVisitor > 200) out.push({ level: 'red', type: 'cac', channel: r.name, text: `${r.name}: marginal CAC Rs ${Math.round(r.recentCacVisitor)} > Rs 200 guardrail (last 2 weeks).` });
      else if (r.recentCacVisitor > 165) out.push({ level: 'amber', type: 'cac', channel: r.name, text: `${r.name}: marginal CAC Rs ${Math.round(r.recentCacVisitor)} is amber (Rs 166-200) vs plan Rs ${Math.round(r.planCacVisitor)}. Action: refresh incentives.` });
      if (r.budgetUsed > 1) out.push({ level: 'red', type: 'budget', channel: r.name, text: `${r.name} is over budget: Rs ${r.spend} of Rs ${r.budget}.` });
    }
    const g = st.guard || {};
    if (g.nps != null && g.nps < 30) out.push({ level: 'red', type: 'nps', text: `NPS ${g.nps} is below the +30 alert limit.` });
    if (g.complaintsPct != null && g.complaintsPct > 2) out.push({ level: 'red', type: 'complaints', text: `Deposit complaints ${g.complaintsPct}% exceed the 2% alert limit.` });
    const seat = peakOccupancy(F.seasonal.attendees);
    if (seat >= 0.95) out.push({ level: 'red', type: 'capacity', text: `Projected peak-day occupancy ${Math.round(seat * 100)}% of 2,500 seats >= 95% alert.` });
    for (const t of st.tasks) if (t.status !== 'done' && (+String(t.due).replace(/\D/g, '') || 0) > WEEKS + 1 - st.currentWeek) out.push({ level: 'red', type: 'task', text: `Overdue task: "${t.title}" (${t.owner}, due ${t.due}).` });
    return out;
  }

  // ---------- forecasts (two methods, both shown) ----------
  function forecasts(st, H) {
    const L = live(st, H), cw = L.cw;
    const runRate = L.regs / cw;                                  // linear: avg weekly regs so far
    const linRegs = Math.round(L.regs + runRate * (WEEKS - cw));
    const seasRegs = L.projRegs;                                  // seasonality: regs / 2025 cumulative share at this week (S)
    const show = L.regs ? L.rows.reduce((a, r) => a + r.regs * r.show, 0) / L.regs : 0.799;
    const projV = L.rows.reduce((a, r) => a + r.projVisitors, 0), effShow = L.projRegs ? projV / L.projRegs : show; // incl. league overlap haircut
    const toAtt = r => Math.min(CAP, Math.round(r * effShow + WALKINS));
    return { weeksElapsed: cw, weeksLeft: WEEKS - cw, regsToDate: L.regs, blendedShowRate: +show.toFixed(3),
      linear: { regs: linRegs, attendees: toAtt(linRegs), method: 'regs to date + (avg weekly regs x weeks left). Ignores the late-registration surge, so it UNDER-states.' },
      seasonal: { regs: seasRegs, attendees: toAtt(seasRegs), method: `per campaign: regs to date / share of 2025 registrations normally in by this week (overall ${(L.share * 100).toFixed(0)}% at this week, S; rescaled for campaigns that start later). Assumes 2026 timing mirrors 2025 (A).` },
      plan: 2864, cap: CAP, note: 'Range = linear (low) to seasonal (high). Attendees = regs x effective show rate (channel show rates incl. deposit uplift, league x0.7 overlap) + 125 walk-ins, capped at 3,584.' };
  }

  // ---------- diagnosis ----------
  function decompose(st, H) {
    // registration gap vs plan-to-date split into spend (volume) effect and efficiency (cost per reg) effect, per channel
    const L = live(st, H), share = L.share;
    const out = L.rows.map(r => {
      const planSpend = r.budget * cShare(H, r, L.cw), planRegs = planSpend / r.planCostPerReg;
      const volumeEffect = (r.spend - planSpend) / r.planCostPerReg;           // regs gained/lost from spending more/less than plan
      const efficiencyEffect = r.regs - r.spend / r.planCostPerReg;            // regs gained/lost from cost per reg vs plan
      return { channel: r.name, planRegsToDate: Math.round(planRegs), actualRegs: r.regs, gap: Math.round(r.regs - planRegs), volumeEffect: Math.round(volumeEffect), efficiencyEffect: Math.round(efficiencyEffect),
        planCostPerReg: Math.round(r.planCostPerReg), actualCostPerReg: r.costPerReg ? Math.round(r.costPerReg) : null };
    });
    const tot = k => out.reduce((a, x) => a + x[k], 0);
    return { formula: 'gap = volume effect [(spend - plan spend) / plan cost per reg: regs lost/gained by spending less/more than plan] + efficiency effect [actual regs - spend / plan cost per reg: regs lost/gained because each rupee bought fewer/more regs than plan]. The two sum exactly to the gap.', byChannel: out.sort((a, b) => a.gap - b.gap),
      total: { planRegsToDate: Math.round(L.plan.planRegsToDate), actualRegs: L.regs, gap: L.regs - Math.round(L.plan.planRegsToDate), roundingNote: 'channel values are rounded individually and may differ from the total by ±1', volumeEffect: tot('volumeEffect'), efficiencyEffect: tot('efficiencyEffect') },
      stage: L.rows.filter(r => H.channels[r.channel] && r.leads).map(r => ({ channel: r.name, leadToReg2026: +(r.regs / r.leads).toFixed(3), leadToReg2025: +(H.channels[r.channel].regs / H.channels[r.channel].leads).toFixed(3) })),
      stageNote: 'Lead->registration conversion vs 2025 by channel (2026 SIM). Registration->attendance is unobservable before event days.',
      showRateNote: 'Show rate cannot be observed until event days; projections use 2025 channel show rates (S) + deposit uplift (A).' };
  }
  function trend(st, H, channel, metric) {
    const L = live(st, H);
    const rows = L.rows.filter(r => !channel || r.channel === channel || r.name.toLowerCase().includes(String(channel).toLowerCase()));
    if (!rows.length) return { error: 'Unknown channel. Valid: ' + L.rows.map(r => r.channel).join(', ') };
    return rows.map(r => ({ channel: r.name, weeks: r.weeks.filter(w => w.w <= L.cw).map(w => ({ week: 'T-' + (WEEKS + 1 - w.w), spend: w.spend, regs: w.regs, leads: w.leads,
      costPerReg: w.regs ? Math.round(w.spend / w.regs) : null, cacPerVisitor: w.regs ? Math.round(w.spend / (w.regs * r.show)) : null })) }));
  }

  function targetDerivation() {
    return { base: 2864, formula: '2,050 (2025 actual) + 320 reallocation + 134 show-up (deposit+waitlist) + 154 reactivation + 130 league pilot + 76 friend pass',
      levers: [
        { bet: 'Move money to cheaper channels', lift: 320, calc: '629 visitors gained in proven channels - 309 lost from cutting paid/creators', tag: 'S rates, A saturation' },
        { bet: 'Make sign-ups turn up', lift: 134, calc: '3 pts x 2,961 channel regs (=89) + 117 waitlist/interested no-shows x 50% released x 77% (=45)', tag: 'A lift, S base' },
        { bet: "Bring back last year's visitors", lift: 154, calc: '2,050 x 50% still eligible x 15% incremental return', tag: 'A' },
        { bet: 'College league pilot', lift: 130, calc: '(120 players x 95% + 120 fans x 60%) x 0.7 overlap haircut', tag: 'A' },
        { bet: 'Bring-a-friend day-2 pass', lift: 76, calc: '725 two-day visitors x 20% invite x 70% turn up x 0.75 overlap haircut', tag: 'S base, A rates' } ],
      funnel: '~1.1M impressions x 0.39% = 4,290 leads x 80% = 3,432 (deck rounds to 3,430) regs x 79.9% = 2,739 + 125 walk-ins = 2,864',
      registrationBridge: '3,430 regs = 2,964 channel (campaign plans: budget / plan cost per reg) + 240 league players&fans + 181 reactivation + ~45 friend-pass (A: planning assumption, not derived from the friend experiment; starts T-2, not yet a campaign). These are REGISTRATIONS; the waterfall lifts (+320, +134 ...) are net incremental ATTENDEES after overlap, so they do not add up to registrations one-for-one. League: 240 regs x 77.5% = 186 gross visitors x 0.7 overlap = 130 incremental.',
      stretch: 'plan 2,864 + 1,000 lever upside (70% paid cut, 40-team league, 25% reactivation) = 3,864, capped at 3,584 by venue',
      cap: '2,500 seats/day / (51.5% of visits on peak day x 1.354 visit-days per attendee) = 3,584 (S ratios)',
      safe: '2,494 = weaker lifts + new-channel CAC 2.5x', cac: 'Rs 2.74L / 2,050 = Rs 134 (2025) -> Rs 3L / 2,864 = Rs 105 (plan)',
      ev: 'EV = net incremental visitors x confidence: 320x0.8=256, 134x0.6=80, 154x0.5=77, 130x0.4=52, 76x0.5=38',
      rejected: 'more paid social (12% unsubscribe, Rs 274/visitor), celebrity headliner (over budget), more reminder emails (no effect: 69% vs 69%)' };
  }

  function coverage() {
    return {
      available2025: ['people (external/internal/staff/test), first-touch source & campaign, first-seen date', 'registrations with final status (confirmed/cancelled/waitlisted/interested) and date', 'verified admitted check-ins by day (12 & 13 Apr 2025)', 'daily marketing by campaign: impressions, clicks, reach, sessions, registration starts, net spend', 'nurture emails sent / opted out', 'targets and budget versions', '2025 verified check-ins per hour, both event days (gate-flow template)'],
      available2026: ['SIMULATED demo scenario: weekly spend, leads, registrations per campaign (T-10..current week)', 'plan budgets, owners, status, assumed show rates', 'bet signals and green/amber/red thresholds', 'tasks (owner, due, status, link)'],
      notAvailable: ['demographics (gender, age, year of study, college name of each person)', 'actual 2026 attendance / show rate (event not happened)', 'NPS and deposit complaints until someone enters them on the Measure screen (guardrail inputs, USER)', '2026 event-day hourly gate data (only 2025 hourly check-ins exist, S)', 'competitor fests, weather, ticket prices, revenue/sponsorship cash (Track B not chosen)', 'per-college saturation data', 'creative-level or ad-level performance', 'internal-student registrations in 2026 (2026 data is campaign-level only)'],
      rule: 'If a question needs a notAvailable item, say the data cannot answer it and name the data needed.' };
  }

  // flexible queries: filter + group + aggregate
  function queryLive(st, H, { filter = {}, groupBy = 'channel', metrics = ['spend', 'regs'], weeks } = {}) {
    const L = live(st, H);
    const VALID = ['channel', 'name', 'owner', 'status', 'week'];
    const bad = [...Object.keys(filter), ...(groupBy ? [groupBy] : [])].filter(k => !VALID.includes(k));
    if (bad.length) return { error: `Field(s) not in the 2026 data: ${bad.join(', ')}. The data cannot answer questions that need them.`, validFields: VALID };
    const [w0, w1] = weeks || [1, L.cw];
    let rows = [];
    for (const r of L.rows) for (const w of r.weeks) if (w.w >= w0 && w.w <= Math.min(w1, L.cw)) rows.push({ channel: r.channel, name: r.name, owner: r.owner, status: r.status, week: 'T-' + (WEEKS + 1 - w.w), spend: w.spend, regs: w.regs, leads: w.leads, show: r.show, visitorsExpected: w.regs * r.show });
    for (const [k, v] of Object.entries(filter)) rows = rows.filter(x => Array.isArray(v) ? v.includes(x[k]) : String(x[k]).toLowerCase() === String(v).toLowerCase());
    const g = {};
    for (const x of rows) { const key = groupBy ? x[groupBy] : 'all'; (g[key] = g[key] || { spend: 0, regs: 0, leads: 0, visitorsExpected: 0 }); g[key].spend += x.spend; g[key].regs += x.regs; g[key].leads += x.leads; g[key].visitorsExpected += x.visitorsExpected; }
    for (const v of Object.values(g)) { v.costPerReg = v.regs ? Math.round(v.spend / v.regs) : null; v.cacPerExpectedVisitor = v.visitorsExpected ? Math.round(v.spend / v.visitorsExpected) : null; v.leadToReg = v.leads ? +(v.regs / v.leads).toFixed(3) : null; v.visitorsExpected = Math.round(v.visitorsExpected); }
    return { scope: `2026 SIMULATED campaign weeks T-${WEEKS + 1 - w0}..T-${WEEKS + 1 - Math.min(w1, L.cw)}`, groups: g, note: 'visitorsExpected = regs x assumed show rate (A); 2026 attendance is not observed yet.' };
  }
  function queryHistory(base, { filter = {}, groupBy = null } = {}) {
    // 2025 person-level records. fields: type, source, channel, registered(bool), status, attended(bool), day1, day2, bothDays, nurtured, optedOut
    const VALID = ['type', 'source', 'channel', 'registered', 'status', 'attended', 'day1', 'day2', 'bothDays', 'nurtured', 'optedOut', 'regMonth'];
    const bad = [...Object.keys(filter), ...(groupBy ? [groupBy] : [])].filter(k => !VALID.includes(k));
    if (bad.length) return { error: `Field(s) not in the data: ${bad.join(', ')}. The data cannot answer questions that need them.`, validFields: VALID };
    let ppl = base.people.map(p => ({ type: p.t, source: p.src, channel: p.ch, registered: !!p.reg, status: p.st, attended: p.d.length > 0, day1: p.d.includes(12), day2: p.d.includes(13), bothDays: p.d.length === 2, nurtured: !!p.nurt, optedOut: !!p.opt, regMonth: p.reg ? p.reg.slice(0, 7) : null }));
    if (!('type' in filter)) filter = { ...filter, type: 'external' };
    for (const [k, v] of Object.entries(filter)) ppl = ppl.filter(x => Array.isArray(v) ? v.map(String).includes(String(x[k])) : String(x[k]) === String(v));
    const agg = a => ({ people: a.length, registered: a.filter(x => x.registered).length, attended: a.filter(x => x.attended).length, registeredAndAttended: a.filter(x => x.registered && x.attended).length,
      showRate: a.filter(x => x.registered).length ? +(a.filter(x => x.registered && x.attended).length / a.filter(x => x.registered).length).toFixed(4) : null, bothDays: a.filter(x => x.bothDays).length });
    if (!groupBy) return { scope: '2025 actual (S), deduplicated people', filter, result: agg(ppl) };
    const g = {}; for (const x of ppl) (g[x[groupBy]] = g[x[groupBy]] || []).push(x);
    return { scope: '2025 actual (S), deduplicated people', filter, groupBy, groups: Object.fromEntries(Object.entries(g).map(([k, v]) => [k, agg(v)])) };
  }

  G.GC = { peakOccupancy, planToDate, ztest, depositEffect, alertsList, forecasts, decompose, trend, targetDerivation, coverage, queryLive, queryHistory,  WEEKS, CAP, WALKINS, CH_LABEL, hist, seed2026, live, betStatus, bottleneck, simulateRealloc, sum, count };
})(typeof window !== 'undefined' ? window : globalThis);
