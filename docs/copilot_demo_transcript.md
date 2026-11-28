
**USER:** Why are we behind pace? Give the top 2 drivers with numbers.
  - ✓ evidence: decompose_gap
  - ✓ evidence: get_channels
**COPILOT:** Top 2 drivers behind pace are:

1. Student Referrals channel:
- Plan regs to date: 356
- Actual regs: 299
- Gap: -57 regs
- Volume effect (spend lower than plan): -5 regs
- Efficiency effect (higher cost per reg than plan): -53 regs
- Plan cost per reg: Rs 83
- Actual cost per reg: Rs 98
- Status: Active, budget used 53%, CAC to date Rs 120, marginal CAC last 2 weeks Rs 170 (higher than plan Rs 102)

2. Paid Social channel:
- Plan regs to date: 145
- Actual regs: 124
- Gap: -21 regs
- Volume effect (spend higher than plan): +3 regs
- Efficiency effect (higher cost per reg than plan): -24 regs
- Plan cost per reg: Rs 137
- Actual cost per reg: Rs 164
- Status: Active, budget used 55%, CAC to date Rs 309, marginal CAC last 2 weeks Rs 338 (higher than plan Rs 258)

Interpretation: Both channels have fewer registrations than planned mainly due to efficiency issues (higher cost per registration than planned). Student Referrals also has some volume shortfall.

Recommendation: Focus on improving efficiency (lower CAC) in Student Referrals and Paid Social channels. Consider reallocating budget from Paid Social (expensive channel) to more efficient proven channels.

Confidence: High, based on current spend, registrations, and CAC data. Changes in spend or CAC trends could alter this.

**USER:** What if we move ₹5,000 from Paid Social to College Partnerships instead?
  - ✓ evidence: simulate_reallocation {"from":"paid_social","to":"college_partners","amount":5000}
**[Open in simulator button]** {"from":"paid_social","to":"college_partners","amount":5000}
**COPILOT:** Moving ₹5,000 from Paid Social to College Partnerships would result in:

- Visitors lost from Paid Social: 15
- Visitors gained in College Partnerships: 51
- Net visitors gained: 36
- New projected total visitors: 2,623 (up from current projection)

Interpretation: The reallocation improves overall visitor count due to College Partnerships having a much lower marginal CAC (₹99) compared to Paid Social's high CAC (₹338). This shift leverages diminishing returns but still yields a positive net gain.

Recommendation: Proceed with reallocating ₹5,000 budget from Paid Social to College Partnerships to improve efficiency and increase projected attendance.

Confidence: Moderate, based on model assumptions of marginal CAC and diminishing returns. Actual results may vary if channel performance changes.

**USER:** Create a task for the Student Referrals owner to refresh incentives, due next week.
  - ✓ evidence: get_overview
  - ✓ evidence: propose_task {"title":"Refresh incentives for Student Referrals","owner":"Dev Malhotra","due":"T-4","reason":"Student Referrals marginal CAC is amber (Rs 170 vs plan Rs 102). Refreshing incentives can improve efficiency and registrations."}
**[CONFIRM CARD]** Refresh incentives for Student Referrals | owner Dev Malhotra | due T-4
**COPILOT:** I propose creating a task titled "Refresh incentives for Student Referrals" assigned to Dev Malhotra, due next week (T-4). This is because the Student Referrals channel's marginal CAC is amber at Rs 170, higher than the plan Rs 102, and refreshing incentives could improve efficiency and registrations.

Please confirm if you want me to create this task.

**USER:** Is the reactivation holdout result statistically significant? Show n and z.
  - ✓ evidence: get_bets
**COPILOT:** The reactivation holdout result is statistically significant.

- Messaged group: n = 1,640, registered = 207
- Holdout group: n = 410, registered = 9
- Lift in registration rate: 10.4 percentage points (12.6% messaged vs 2.2% holdout)
- Z-score: 6.15 (significant; gate green >=15, amber 8-15, red <8)

Interpretation: The lift is statistically significant with a high z-score of 6.15, indicating a strong positive effect of the reactivation messaging on registrations.

Confidence: High, based on the experiment data.

**USER:** What's the gender split of registrants?
  - ✓ evidence: query_2025_people {"filter":{"registered":true},"groupBy":"gender"}
**COPILOT:** The data can't answer this because gender is not available in the dataset. We would need gender information on registrants to provide the gender split. Would you like me to provide another demographic or segmentation breakdown instead?

**USER:** What was the 2025 show rate for referrals vs paid social?
  - ✓ evidence: query_2025_people {"filter":{"channel":["referrals","paid_social"],"registered":true,"type":"external"},"groupBy":"channel"}
**COPILOT:** In 2025, the show rates for registrants were:

- Referrals: 78.6% (275 attended out of 350 registered)
- Paid Social: 50.0% (340 attended out of 680 registered)

Interpretation: Referrals had a significantly higher show rate than Paid Social in 2025.