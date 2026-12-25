import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/admin/approvals/admission": {
    ui: 0,
    title: "Admission Approvals", description: "Review and approve pending admissions.",
    stats: [{ label: "Pending", color: "text-amber-400", value: "14" }, { label: "Approved Today", color: "text-emerald-400", value: "45" }, { label: "Rejected", color: "text-red-400", value: "2" }],
    columns: [["Req ID", "reqid"], ["Patient", "patient"], ["Requested Dept", "requesteddept"], ["Priority", "priority"], ["Requested By", "requestedby"]],
    badge: ["Status", "status", {"Pending":"amber","Approved":"emerald","Rejected":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const pats = ['John Doe', 'Jane Smith', 'Michael Johnson', 'Emily Davis', 'Robert Wilson'];
        const depts = ['Cardiology', 'Neurology', 'Oncology', 'Surgery', 'General Med'];
        const pris = ['High', 'Normal', 'Urgent', 'Normal', 'Low'];
        const statuses = ['Pending', 'Approved', 'Pending', 'Rejected', 'Approved'];
        return { reqid: `ADM-${1001 + i}`, patient: pats[i], requesteddept: depts[i], priority: pris[i], requestedby: 'Dr. Jenkins', status: statuses[i] };
      }),
  },
  "/admin/approvals/asset": {
    ui: 0,
    title: "Asset Approvals", description: "Approve asset requisitions and write-offs.",
    stats: [{ label: "Pending Requisitions", color: "text-amber-400", value: "8" }, { label: "Pending Write-offs", color: "text-red-400", value: "3" }, { label: "Approved", color: "text-emerald-400", value: "15" }],
    columns: [["Request ID", "requestid"], ["Asset Category", "assetcategory"], ["Requested By", "requestedby"], ["Action", "action"], ["Value Impact", "valueimpact"]],
    badge: ["Status", "status", {"Pending":"amber","Under Review":"amber","Approved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const cats = ['IT Equipment', 'Medical Device', 'Furniture', 'Vehicle', 'IT Equipment'];
        const actions = ['New Request', 'Write-off', 'Repair', 'New Request', 'Upgrade'];
        const impacts = ['$1,200', '-$4,500', '$800', '$45,000', '$2,400'];
        const statuses = ['Pending', 'Under Review', 'Approved', 'Pending', 'Approved'];
        return { requestid: `REQ-${8001 + i}`, assetcategory: cats[i], requestedby: 'Dept Head', action: actions[i], valueimpact: impacts[i], status: statuses[i] };
      }),
  },
  "/admin/approvals/discharge": {
    ui: 0,
    title: "Discharge Approvals", description: "Final review and sign-off for discharges.",
    stats: [{ label: "Pending Clearances", color: "text-amber-400", value: "12" }, { label: "Ready for Exit", color: "text-emerald-400", value: "8" }, { label: "Total Today", color: "text-blue-400", value: "98" }],
    columns: [["Discharge ID", "dischargeid"], ["Patient", "patient"], ["Attending Dr", "attendingdr"], ["Clearance", "clearance"], ["Billing Status", "billingstatus"]],
    badge: ["Status", "status", {"Approved":"emerald","Pending":"amber","Action Required":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const pats = ['Bruce Wayne', 'Clark Kent', 'Diana Prince', 'Barry Allen', 'Hal Jordan'];
        const clears = ['Med & Bill', 'Med Only', 'None', 'Med & Bill', 'Bill Only'];
        const bills = ['Cleared', 'Pending', 'Pending', 'Cleared', 'Pending'];
        const statuses = ['Approved', 'Pending', 'Action Required', 'Approved', 'Pending'];
        return { dischargeid: `DIS-${3001 + i}`, patient: pats[i], attendingdr: 'Dr. House', clearance: clears[i], billingstatus: bills[i], status: statuses[i] };
      }),
  },
  "/admin/approvals/discount": {
    ui: 0,
    title: "Discount Approvals", description: "Approve billing discounts and waivers.",
    stats: [{ label: "Pending Requests", color: "text-amber-400", value: "5" }, { label: "Approved Amount", color: "text-emerald-400", value: "$12,450" }, { label: "Rejected", color: "text-red-400", value: "2" }],
    columns: [["Discount ID", "discountid"], ["Patient/Invoice", "patientinvoice"], ["Bill Amount", "billamount"], ["Requested %", "requested"], ["Requested By", "requestedby"]],
    badge: ["Status", "status", {"Pending":"amber","Approved":"emerald","Rejected":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const invoices = ['INV-1092', 'INV-1094', 'INV-1098', 'INV-1102', 'INV-1105'];
        const bills = ['$4,500', '$12,000', '$850', '$24,000', '$1,200'];
        const reqs = ['10%', '25% (Staff)', '15%', '50% (Charity)', '10%'];
        const statuses = ['Pending', 'Approved', 'Approved', 'Pending', 'Rejected'];
        return { discountid: `DSC-${4001 + i}`, patientinvoice: invoices[i], billamount: bills[i], requested: reqs[i], requestedby: 'Billing Dept', status: statuses[i] };
      }),
  },
  "/admin/approvals/leave": {
    ui: 0,
    title: "Leave Approvals", description: "Approve staff and doctor leave requests.",
    stats: [{ label: "Pending Requests", color: "text-amber-400", value: "24" }, { label: "Approved", color: "text-emerald-400", value: "18" }, { label: "Critical Shortage", color: "text-gray-400", value: "0" }],
    columns: [["Leave ID", "leaveid"], ["Employee", "employee"], ["Department", "department"], ["Leave Type", "leavetype"], ["Duration", "duration"]],
    badge: ["Status", "status", {"Pending":"amber","Approved":"emerald","Rejected":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const emps = ['Nurse Jackie', 'Dr. Strange', 'Dr. Banner', 'Peter Parker', 'Tony Stark'];
        const types = ['Annual Leave', 'Sick Leave', 'Conference', 'Annual Leave', 'Personal'];
        const durs = ['5 Days', '2 Days', '3 Days', '1 Day', '14 Days'];
        const statuses = ['Pending', 'Approved', 'Approved', 'Pending', 'Rejected'];
        return { leaveid: `LVE-${7001 + i}`, employee: emps[i], department: 'Clinical', leavetype: types[i], duration: durs[i], status: statuses[i] };
      }),
  },
  "/admin/approvals/purchase": {
    ui: 1,
    title: "Purchase Approvals", description: "Approve purchase orders for inventory and assets.",
    stats: [{ label: "Pending POs", color: "text-amber-400", value: "12" }, { label: "Value Pending", color: "text-blue-400", value: "$145,000" }, { label: "Approved Today", color: "text-emerald-400", value: "6" }],
    columns: [["PO Number", "ponumber"], ["Department", "department"], ["Vendor", "vendor"], ["Total Value", "totalvalue"], ["Priority", "priority"]],
    badge: ["Status", "status", {"Pending":"amber","Approved":"emerald","Under Review":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const depts = ['Pharmacy', 'IT', 'Surgery', 'Facilities', 'Radiology'];
        const vendors = ['PharmaCorp', 'Dell EMC', 'MedSurg Inc', 'CleanCo', 'Siemens'];
        const vals = ['$45,000', '$12,500', '$85,000', '$2,400', '$250,000'];
        const statuses = ['Pending', 'Approved', 'Pending', 'Approved', 'Under Review'];
        return { ponumber: `PO-${6001 + i}`, department: depts[i], vendor: vendors[i], totalvalue: vals[i], priority: 'High', status: statuses[i] };
      }),
  },
  "/admin/approvals/refund": {
    ui: 0,
    title: "Refund Approvals", description: "Approve refund requests for patients.",
    stats: [{ label: "Pending Refunds", color: "text-amber-400", value: "4" }, { label: "Processed Today", color: "text-emerald-400", value: "$3,200" }, { label: "Avg Processing", color: "text-blue-400", value: "1.2 Days" }],
    columns: [["Refund ID", "refundid"], ["Patient", "patient"], ["Original Amount", "originalamount"], ["Refund Amount", "refundamount"], ["Reason", "reason"]],
    badge: ["Status", "status", {"Pending":"amber","Approved":"emerald","Processed":"emerald","Rejected":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const pats = ['John Doe', 'Jane Smith', 'Bob Vance', 'Phyllis Lapin', 'Stanley Hudson'];
        const orig = ['$5,000', '$2,500', '$1,000', '$4,500', '$800'];
        const ref = ['$500', '$2,500', '$100', '$450', '$800'];
        const statuses = ['Pending', 'Approved', 'Processed', 'Pending', 'Rejected'];
        return { refundid: `REF-${5001 + i}`, patient: pats[i], originalamount: orig[i], refundamount: ref[i], reason: 'Overpayment', status: statuses[i] };
      }),
  },
  "/admin/approvals/transfer": {
    ui: 0,
    title: "Transfer Approvals", description: "Approve inter-departmental transfers.",
    stats: [{ label: "Pending Transfers", color: "text-amber-400", value: "8" }, { label: "Completed", color: "text-emerald-400", value: "22" }, { label: "On Hold", color: "text-gray-400", value: "1" }],
    columns: [["Transfer ID", "transferid"], ["Patient", "patient"], ["From Ward", "fromward"], ["To Ward", "toward"], ["Reason", "reason"]],
    badge: ["Status", "status", {"Approved":"emerald","Pending":"amber","On Hold":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const pats = ['Alex Morgan', 'David Clark', 'Sarah Lee', 'James Bond', 'Tony Stark'];
        const froms = ['ER', 'ICU', 'General Med', 'Surgery', 'ER'];
        const tos = ['ICU', 'General Med', 'Cardiology', 'Discharge', 'VIP Suite'];
        const statuses = ['Approved', 'Pending', 'On Hold', 'Approved', 'Approved'];
        return { transferid: `TRF-${2001 + i}`, patient: pats[i], fromward: froms[i], toward: tos[i], reason: 'Condition Change', status: statuses[i] };
      }),
  },
  "/admin/operations/census": {
    ui: 0,
    title: "Hospital Census", description: "Live patient population and demographic tracking.",
    stats: [{ label: "Total Census", color: "text-blue-400", value: "842" }, { label: "Net Change", color: "text-emerald-400", value: "+12" }, { label: "Capacity", color: "text-amber-400", value: "85%" }],
    columns: [["Ward/Zone", "wardzone"], ["Admitted", "admitted"], ["Discharges", "discharges"], ["Transfers In", "transfersin"], ["Transfers Out", "transfersout"]],
    badge: ["Status", "status", {"High Volume":"amber","Normal":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const zones = ['ICU Level 1', 'General Med A', 'General Surg B', 'Pediatrics', 'Maternity'];
        const adms = ['4', '15', '8', '6', '12'];
        const dis = ['2', '10', '9', '4', '14'];
        const statuses = ['High Volume', 'Normal', 'Normal', 'Normal', 'High Volume'];
        return { wardzone: zones[i], admitted: adms[i], discharges: dis[i], transfersin: '2', transfersout: '1', status: statuses[i] };
      }),
  },
  "/admin/operations/daily": {
    ui: 0,
    title: "Daily Operations", description: "Day-to-day operational overview and checklists.",
    stats: [{ label: "Tasks Today", color: "text-blue-400", value: "145" }, { label: "Completed", color: "text-emerald-400", value: "92" }, { label: "Overdue", color: "text-red-400", value: "4" }],
    columns: [["Task Name", "taskname"], ["Assigned Dept", "assigneddept"], ["Check Time", "checktime"], ["Completion", "completion"], ["Supervisor", "supervisor"]],
    badge: ["Status", "status", {"Completed":"emerald","Pending":"amber","Scheduled":"red","Overdue":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const tasks = ['Morning Ward Rounds', 'Equipment Calibration', 'Cafeteria Inspection', 'Night Shift Handover', 'Pharmacy Stock Check'];
        const depts = ['Clinical', 'Biomedical', 'Facilities', 'Nursing', 'Pharmacy'];
        const times = ['08:00 AM', '09:00 AM', '11:00 AM', '08:00 PM', '06:00 AM'];
        const statuses = ['Completed', 'Completed', 'Pending', 'Scheduled', 'Overdue'];
        return { taskname: tasks[i], assigneddept: depts[i], checktime: times[i], completion: '100%', supervisor: 'Admin', status: statuses[i] };
      }),
  },
  "/admin/operations/flow": {
    ui: 0,
    title: "Patient Flow", description: "Track patient movement from ER to Discharge.",
    stats: [{ label: "Avg ER Wait", color: "text-emerald-400", value: "14m" }, { label: "Avg LOS", color: "text-blue-400", value: "4.2 Days" }, { label: "Severe Bottlenecks", color: "text-red-400", value: "1" }],
    columns: [["Patient Route", "patientroute"], ["Avg ER Time", "avgertime"], ["Avg Wait Time", "avgwaittime"], ["Avg Length of Stay", "avglengthofstay"], ["Bottlenecks", "bottlenecks"]],
    badge: ["Status", "status", {"Delayed":"amber","Optimal":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const routes = ['ER -> ICU', 'OPD -> Ward', 'Direct Admit -> VIP', 'ER -> Surgery', 'Ward -> Discharge'];
        const ers = ['45 mins', 'N/A', 'N/A', '30 mins', 'N/A'];
        const los = ['6.5 Days', '3.2 Days', '4.0 Days', '8.5 Days', '2.1 Days'];
        const statuses = ['Delayed', 'Optimal', 'Optimal', 'Delayed', 'Optimal'];
        return { patientroute: routes[i], avgertime: ers[i], avgwaittime: '20 mins', avglengthofstay: los[i], bottlenecks: 'Bed Availability', status: statuses[i] };
      }),
  },
  "/admin/operations/occupancy": {
    ui: 0,
    title: "Bed Occupancy", description: "Detailed occupancy tracking.",
    stats: [{ label: "Total Beds", color: "text-blue-400", value: "1,250" }, { label: "Occupied", color: "text-amber-400", value: "842" }, { label: "Available", color: "text-emerald-400", value: "380" }],
    columns: [["Zone", "zone"], ["Total Beds", "totalbeds"], ["Occupied", "occupied"], ["Available", "available"], ["Cleaning", "cleaning"]],
    badge: ["Status", "status", {"Critical":"red","Normal":"emerald","High":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const zones = ['ICU Level 1', 'General Med A', 'General Surg B', 'Pediatrics', 'Maternity'];
        const totals = ['50', '200', '150', '100', '120'];
        const occs = ['48', '150', '110', '85', '115'];
        const statuses = ['Critical', 'Normal', 'Normal', 'High', 'Critical'];
        return { zone: zones[i], totalbeds: totals[i], occupied: occs[i], available: '10', cleaning: '5', status: statuses[i] };
      }),
  },
  "/admin/operations/resources": {
    ui: 0,
    title: "Operations Resources", description: "Manage operational assets like stretchers and wheelchairs.",
    stats: [{ label: "Total Assets", color: "text-blue-400", value: "450" }, { label: "Available", color: "text-emerald-400", value: "120" }, { label: "In Maintenance", color: "text-amber-400", value: "14" }],
    columns: [["Resource", "resource"], ["Total Count", "totalcount"], ["In Use", "inuse"], ["Available", "available"], ["Maintenance", "maintenance"]],
    badge: ["Status", "status", {"Normal":"emerald","High Demand":"red","Critical":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const res = ['Wheelchairs', 'Stretchers', 'IV Stands', 'Mobile Monitors', 'Oxygen Cylinders'];
        const tot = ['150', '80', '200', '45', '300'];
        const use = ['120', '65', '180', '40', '210'];
        const statuses = ['Normal', 'Normal', 'High Demand', 'Critical', 'Normal'];
        return { resource: res[i], totalcount: tot[i], inuse: use[i], available: '20', maintenance: '5', status: statuses[i] };
      }),
  },
  "/admin/policy/control": {
    ui: 0,
    title: "Document Control", description: "Manage document revisions and approvals.",
    stats: [{ label: "Pending Reviews", color: "text-amber-400", value: "8" }, { label: "Approved This Week", color: "text-emerald-400", value: "14" }, { label: "Archived", color: "text-gray-400", value: "450" }],
    columns: [["Control ID", "controlid"], ["Document Name", "documentname"], ["Author", "author"], ["Changes Made", "changesmade"], ["Reviewer", "reviewer"]],
    badge: ["Status", "status", {"Pending Review":"amber","Approved":"emerald","Archived":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const docs = ['HR Manual 2027', 'Surgical Checklist', 'Visitor Policy', 'COVID Protocol', 'Discharge Summary Tpl'];
        const changes = ['Annual Update', 'Added Item 4', 'Revised Hours', 'Archiving', 'Formatting'];
        const statuses = ['Pending Review', 'Approved', 'Pending Review', 'Archived', 'Approved'];
        return { controlid: `CTRL-${3001 + i}`, documentname: docs[i], author: 'Admin', changesmade: changes[i], reviewer: 'Compliance Comm', status: statuses[i] };
      }),
  },
  "/admin/policy/departments": {
    ui: 0,
    title: "Department Policies", description: "Policies specific to individual departments.",
    stats: [{ label: "Department Docs", color: "text-blue-400", value: "350" }, { label: "Avg Compliance", color: "text-emerald-400", value: "94%" }, { label: "Non-Compliant", color: "text-red-400", value: "2 Depts" }],
    columns: [["Doc ID", "docid"], ["Title", "title"], ["Department", "department"], ["Mandatory For", "mandatoryfor"], ["Compliance", "compliance"]],
    badge: ["Status", "status", {"Active":"emerald","Action Required":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const titles = ['Radiation Safety', 'ICU Sterilization', 'Pharmacy Dispensing', 'ER Triage Guidelines', 'Server Access Control'];
        const depts = ['Radiology', 'ICU', 'Pharmacy', 'Emergency', 'IT Services'];
        const comps = ['100%', '98%', '100%', '92%', '100%'];
        const statuses = ['Active', 'Active', 'Active', 'Action Required', 'Active'];
        return { docid: `DPOL-${2001 + i}`, title: titles[i], department: depts[i], mandatoryfor: 'All Dept Staff', compliance: comps[i], status: statuses[i] };
      }),
  },
  "/admin/policy/library": {
    ui: 0,
    title: "Policy Library", description: "Central repository for all hospital policies.",
    stats: [{ label: "Total Policies", color: "text-blue-400", value: "142" }, { label: "Recently Updated", color: "text-emerald-400", value: "12" }, { label: "Review Needed", color: "text-amber-400", value: "5" }],
    columns: [["Policy ID", "policyid"], ["Policy Title", "policytitle"], ["Category", "category"], ["Version", "version"], ["Last Updated", "lastupdated"]],
    badge: ["Status", "status", {"Active":"emerald","Review Needed":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const titles = ['Hand Hygiene Protocol', 'Data Privacy (HIPAA)', 'Fire Evacuation', 'Code Blue Response', 'Waste Management'];
        const cats = ['Clinical', 'Admin & IT', 'Safety', 'Clinical', 'Facilities'];
        const vers = ['v2.4', 'v3.1', 'v1.8', 'v4.0', 'v2.1'];
        const statuses = ['Active', 'Active', 'Review Needed', 'Active', 'Active'];
        return { policyid: `POL-${1001 + i}`, policytitle: titles[i], category: cats[i], version: vers[i], lastupdated: '12 Aug, 2026', status: statuses[i] };
      }),
  },
  "/admin/reports/administrative": {
    ui: 0,
    title: "Administrative Reports", description: "Overview of administrative activities and audits.",
    stats: [{ label: "Total Reports", color: "text-blue-400", value: "450" }, { label: "Critical Flags", color: "text-red-400", value: "12" }, { label: "Resolved", color: "text-emerald-400", value: "8" }],
    columns: [["Report ID", "reportid"], ["Report Type", "reporttype"], ["Generated By", "generatedby"], ["Date", "date"], ["Flagged Issues", "flaggedissues"]],
    badge: ["Status", "status", {"Reviewed":"emerald","Approved":"emerald","Action Required":"amber","Pending":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Monthly Compliance', 'Inventory Audit', 'Staff Attendance', 'Fire Safety Review', 'Budget Variance'];
        const users = ['Admin User', 'Inventory Mgr', 'HR Dept', 'Safety Officer', 'Finance Team'];
        const flags = ['2', '0', '14', '1', '5'];
        const statuses = ['Reviewed', 'Approved', 'Action Required', 'Reviewed', 'Pending'];
        return { reportid: 'ADM-REP-' + (1001 + i), reporttype: types[i], generatedby: users[i], date: 'Today', flaggedissues: flags[i], status: statuses[i] };
      }),
  },
  "/admin/reports/occupancy": {
    ui: 0,
    title: "Bed Occupancy Report", description: "Granular bed occupancy and turnover metrics.",
    stats: [{ label: "Avg Occupancy", color: "text-blue-400", value: "86%" }, { label: "High Demand", color: "text-amber-400", value: "ICU" }, { label: "Available Beds", color: "text-emerald-400", value: "124" }],
    columns: [["Ward", "ward"], ["Total Beds", "totalbeds"], ["Occupied", "occupied"], ["Available", "available"], ["Turnover Rate", "turnoverrate"]],
    badge: ["Status", "status", {"Critical":"red","Normal":"emerald","High":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const wards = ['Cardiac ICU', 'General Ward A', 'Maternity Wing', 'Pediatric Unit', 'Neurology ICU'];
        const total = [45, 120, 80, 60, 30];
        const occ = [42, 90, 75, 45, 29];
        const avail = [3, 30, 5, 15, 1];
        const rates = ['92%', '75%', '85%', '80%', '95%'];
        const statuses = ['Critical', 'Normal', 'High', 'Normal', 'Critical'];
        return { ward: wards[i], totalbeds: total[i], occupied: occ[i], available: avail[i], turnoverrate: rates[i], status: statuses[i] };
      }),
  },
};

export default pages;
