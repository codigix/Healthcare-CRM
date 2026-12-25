import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/diagnostics/analytics/critical": {
    ui: 3,
    title: "Critical Result Analytics", description: "Analysis of life-threatening results, reporting times, and clinical impact.",
    stats: [{ label: "Total Criticals (YTD)", color: "text-red-400", value: "340" }, { label: "SLA Compliance", color: "text-emerald-400", value: "98%" }, { label: "Avg Time to Notify", color: "text-blue-400", value: "12 mins" }],
    columns: [["Month", "month"], ["Total Criticals", "totalcriticals"], ["Avg Reporting Time", "avgreportingtime"], ["Doctor Notified <30m", "doctornotified30m"], ["Missed SLAs", "missedslas"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
        return { month: months[i] + ' 2026', totalcriticals: (45 + i * 5).toString(), avgreportingtime: '1' + i + ' mins', doctornotified30m: '100%', missedslas: '0', status: 'Generated' };
      }),
  },
  "/diagnostics/analytics/pending": {
    ui: 3,
    title: "Pending Test Report", description: "Daily overview of backlog and overdue tests.",
    stats: [{ label: "Total Backlog", color: "text-amber-400", value: "12" }, { label: "Oldest Pending", color: "text-red-400", value: "72 hrs (Culture)" }, { label: "Cleared Today", color: "text-emerald-400", value: "45" }],
    columns: [["Department", "department"], ["Tests Ordered", "testsordered"], ["Pending > 24hrs", "pending24hrs"], ["Pending > 48hrs", "pending48hrs"], ["Action Plan", "actionplan"]],
    badge: ["Status", "status", {"Backlog":"amber","Clear":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const depts = ['Microbiology', 'Histopathology', 'Biochemistry', 'Hematology', 'Serology'];
        const statuses = ['Backlog', 'Backlog', 'Clear', 'Clear', 'Clear'];
        return { department: depts[i], testsordered: '500', pending24hrs: (5 - i).toString(), pending48hrs: (i === 0) ? '2' : '0', actionplan: 'Follow-up needed', status: statuses[i] };
      }),
  },
  "/diagnostics/analytics/performance": {
    ui: 3,
    title: "Department Performance", description: "KPIs for each diagnostic sub-department (Lab, Radiology, Blood Bank).",
    stats: [{ label: "Top Department", color: "text-blue-400", value: "Biochemistry" }, { label: "Overall TAT Met", color: "text-emerald-400", value: "92%" }, { label: "Overall Uptime", color: "text-emerald-400", value: "99%" }],
    columns: [["Department", "department"], ["TAT Compliance", "tatcompliance"], ["Error Rate", "errorrate"], ["Equipment Uptime", "equipmentuptime"], ["Score", "score"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const depts = ['Biochemistry', 'Hematology', 'Radiology (CT)', 'Blood Bank', 'Microbiology'];
        return { department: depts[i], tatcompliance: (90 + i) + '%', errorrate: '0.' + i + '%', equipmentuptime: '99%', score: (9.0 + i * 0.1).toFixed(1) + '/10', status: 'Active' };
      }),
  },
  "/diagnostics/analytics/revenue": {
    ui: 3,
    title: "Revenue Report", description: "Financial analytics for the diagnostics department.",
    stats: [{ label: "Revenue (MTD)", color: "text-emerald-400", value: "$145k" }, { label: "Growth", color: "text-blue-400", value: "+8%" }, { label: "Pending Dues", color: "text-amber-400", value: "$5k" }],
    columns: [["Date", "date"], ["IPD Revenue", "ipdrevenue"], ["OPD Revenue", "opdrevenue"], ["External Referrals", "externalreferrals"], ["Total", "total"]],
    badge: ["Status", "status", {"Reconciled":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { date: (10 + i) + ' Jul 2026', ipdrevenue: '$' + (5000 + i * 100), opdrevenue: '$' + (8000 + i * 100), externalreferrals: '$' + (1000 + i * 50), total: '$' + (14000 + i * 250), status: 'Reconciled' };
      }),
  },
  "/diagnostics/analytics/tat": {
    ui: 3,
    title: "TAT Report (Turn Around Time)", description: "Detailed analysis of time taken from sample collection to report release.",
    stats: [{ label: "Overall Compliance", color: "text-emerald-400", value: "94%" }, { label: "Avg TAT", color: "text-blue-400", value: "2.5 hrs" }, { label: "Breaches (Today)", color: "text-amber-400", value: "12" }],
    columns: [["Test Group", "testgroup"], ["Target TAT", "targettat"], ["Actual Avg TAT", "actualavgtat"], ["Breaches", "breaches"], ["Compliance %", "compliance"]],
    badge: ["Status", "status", {"Met Target":"emerald","Lagging":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const groups = ['Routine Chemistry', 'Routine Hematology', 'STAT Chem', 'Histopathology', 'Micro Culture'];
        const targets = ['4 hrs', '4 hrs', '1 hr', '72 hrs', '48 hrs'];
        const statuses = ['Met Target', 'Met Target', 'Met Target', 'Lagging', 'Met Target'];
        return { testgroup: groups[i], targettat: targets[i], actualavgtat: '3.5 hrs', breaches: i.toString(), compliance: (95 - i) + '%', status: statuses[i] };
      }),
  },
  "/diagnostics/analytics/technician": {
    ui: 3,
    title: "Technician Performance", description: "Metrics on individual staff throughput, errors, and processing time.",
    stats: [{ label: "Total Staff", color: "text-blue-400", value: "45" }, { label: "Avg Samples/Tech", color: "text-emerald-400", value: "120/day" }, { label: "Zero Errors (Month)", color: "text-emerald-400", value: "38 Staff" }],
    columns: [["Tech ID", "techid"], ["Name", "name"], ["Samples Processed", "samplesprocessed"], ["Avg Processing Time", "avgprocessingtime"], ["Error Count", "errorcount"]],
    badge: ["Status", "status", {"Excellent":"emerald","Good":"emerald","Average":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Excellent', 'Good', 'Average', 'Excellent', 'Good'];
        return { techid: 'TCH-' + (101 + i), name: 'Tech ' + (i + 1), samplesprocessed: (500 + i * 50).toString(), avgprocessingtime: '12 mins', errorcount: i.toString(), status: statuses[i] };
      }),
  },
  "/diagnostics/analytics/volume": {
    ui: 3,
    title: "Test Volume Report", description: "Analytics on the number of tests performed by category, machine, and day.",
    stats: [{ label: "Avg Daily Tests", color: "text-blue-400", value: "1,200" }, { label: "Highest Vol Day", color: "text-emerald-400", value: "Monday" }, { label: "Growth (MoM)", color: "text-emerald-400", value: "+5%" }],
    columns: [["Report Date", "reportdate"], ["Category", "category"], ["Total Tests", "totaltests"], ["IPD vs OPD", "ipdvsopd"], ["Revenue Gen", "revenuegen"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const cats = ['Biochemistry', 'Hematology', 'Radiology', 'Microbiology', 'Pathology'];
        return { reportdate: (10 + i) + ' Jul 2026', category: cats[i], totaltests: (300 + i * 50).toString(), ipdvsopd: '60/40', revenuegen: '$' + (3000 + i * 500), status: 'Generated' };
      }),
  },
};

export default pages;
