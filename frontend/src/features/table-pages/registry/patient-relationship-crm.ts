import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/crm/analytics/campaign": {
    ui: 5,
    title: "Campaign Analytics", description: "A/B testing results and multi-channel attribution for marketing efforts.",
    stats: [{ label: "Best Channel", color: "text-emerald-400", value: "Google Ads" }, { label: "Avg CPA", color: "text-blue-400", value: "$45" }, { label: "Budget Utilization", color: "text-amber-400", value: "85%" }],
    columns: [["Campaign Group", "campaigngroup"], ["Channel Mix", "channelmix"], ["Spend", "spend"], ["Conversions", "conversions"], ["Cost Per Acquisition", "costperacquisition"]],
    badge: ["Status", "status", {"Analyzed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { campaigngroup: 'Q2 Health Checks', channelmix: 'SMS + FB Ads', spend: '$' + (5000 - i * 500), conversions: (120 - i * 10).toString(), costperacquisition: '$' + (41 + i), status: 'Analyzed' };
      }),
  },
};

export default pages;
