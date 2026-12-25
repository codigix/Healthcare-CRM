import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/records/accreditation/audit": {
    ui: 5,
    title: "Accreditation Audit", description: "Internal mock audits simulating external assessor visits.",
    stats: [{ label: "Mock Audits (YTD)", color: "text-blue-400", value: "4" }, { label: "Avg Score", color: "text-emerald-400", value: "88%" }, { label: "Total Open NCs", color: "text-amber-400", value: "15" }],
    columns: [["Audit Date", "auditdate"], ["Auditor/Assessor", "auditorassessor"], ["Chapters Covered", "chapterscovered"], ["Score Achieved", "scoreachieved"], ["NCs Raised", "ncsraised"]],
    badge: ["Status", "status", {"Report Drafting":"amber","Closed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { auditdate: '01 Jun 2026', auditorassessor: 'Internal Quality Team', chapterscovered: 'HIC, CQI', scoreachieved: (85 + i * 2) + '%', ncsraised: (2 + i).toString(), status: i === 0 ? 'Report Drafting' : 'Closed' };
      }),
  },
  "/records/accreditation/checklists": {
    ui: 5,
    title: "Department Checklists", description: "Daily/Weekly self-assessment checklists for wards and departments.",
    stats: [{ label: "Daily Submissions", color: "text-emerald-400", value: "24/24" }, { label: "Avg Score", color: "text-blue-400", value: "96%" }, { label: "Missed Checklists", color: "text-emerald-400", value: "0" }],
    columns: [["Checklist Type", "checklisttype"], ["Department", "department"], ["Frequency", "frequency"], ["Last Submitted", "lastsubmitted"], ["Score", "score"]],
    badge: ["Status", "status", {"Submitted":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { checklisttype: 'Facility Round', department: 'Ward ' + String.fromCharCode(65 + i), frequency: 'Daily', lastsubmitted: 'Today 08:00', score: (95 + i) + '%', status: 'Submitted' };
      }),
  },
  "/records/accreditation/jci": {
    ui: 5,
    title: "JCI Standards", description: "Tracking requirements for Joint Commission International (if applicable/aspiring).",
    stats: [{ label: "JCI Readiness", color: "text-amber-400", value: "75%" }, { label: "Target Assessment", color: "text-blue-400", value: "Dec 2026" }, { label: "Open Gaps", color: "text-red-400", value: "45" }],
    columns: [["Chapter", "chapter"], ["Measurable Element", "measurableelement"], ["Current Practice", "currentpractice"], ["Gap Identified", "gapidentified"], ["Action Plan", "actionplan"]],
    badge: ["Status", "status", {"In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { chapter: 'IPSG', measurableelement: 'ME ' + (1 + i), currentpractice: 'Partially Implemented', gapidentified: 'Documentation lack', actionplan: 'Training scheduled', status: 'In Progress' };
      }),
  },
  "/records/accreditation/nabh": {
    ui: 5,
    title: "NABH Standards", description: "Mapping of hospital practices against specific chapters and objective elements of NABH.",
    stats: [{ label: "Overall NABH Score", color: "text-emerald-400", value: "92%" }, { label: "Chapters 100%", color: "text-blue-400", value: "4/10" }, { label: "Major Gaps", color: "text-emerald-400", value: "0" }],
    columns: [["Chapter", "chapter"], ["Standard", "standard"], ["Objective Element", "objectiveelement"], ["Compliance %", "compliance"], ["Evidence Attached", "evidenceattached"]],
    badge: ["Status", "status", {"Compliant":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const chapters = ['AAC', 'COP', 'MOM', 'PRE', 'HIC'];
        return { chapter: chapters[i], standard: chapters[i] + '.1', objectiveelement: 'a, b, c', compliance: (85 + i * 3) + '%', evidenceattached: '3 Files', status: 'Compliant' };
      }),
  },
  "/records/accreditation/policy": {
    ui: 5,
    title: "Policy Management", description: "Centralized control for all hospital policies required by accrediting bodies.",
    stats: [{ label: "Total Policies", color: "text-blue-400", value: "124" }, { label: "Up to Date", color: "text-emerald-400", value: "120" }, { label: "Reviews Due", color: "text-amber-400", value: "4" }],
    columns: [["Policy ID", "policyid"], ["Policy Name", "policyname"], ["Chapter Reference", "chapterreference"], ["Last Updated", "lastupdated"], ["Next Review", "nextreview"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { policyid: 'POL-' + (101 + i), policyname: 'Patient Rights & Education', chapterreference: 'PRE', lastupdated: '01 Jan 2026', nextreview: '01 Jan 2027', status: 'Active' };
      }),
  },
  "/records/accreditation/sop": {
    ui: 5,
    title: "SOP Management", description: "Standard Operating Procedures library with version control and department access.",
    stats: [{ label: "Total SOPs", color: "text-blue-400", value: "345" }, { label: "Recent Updates", color: "text-emerald-400", value: "12" }, { label: "Draft SOPs", color: "text-amber-400", value: "5" }],
    columns: [["SOP ID", "sopid"], ["SOP Name", "sopname"], ["Department", "department"], ["Version", "version"], ["Approved By", "approvedby"]],
    badge: ["Status", "status", {"Published":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { sopid: 'SOP-' + (501 + i), sopname: 'Biomedical Waste Segregation', department: 'Housekeeping', version: 'v2.1', approvedby: 'Medical Director', status: 'Published' };
      }),
  },
  "/records/audit/case-sheet": {
    ui: 5,
    title: "Case Sheet Audit", description: "In-depth peer review of inpatient files to ensure adherence to clinical pathways.",
    stats: [{ label: "Files Audited", color: "text-blue-400", value: "120" }, { label: "Protocol Deviations", color: "text-amber-400", value: "5" }, { label: "Clinical Excellence", color: "text-emerald-400", value: "45" }],
    columns: [["IPD No", "ipdno"], ["Patient", "patient"], ["Primary Doctor", "primarydoctor"], ["Auditor", "auditor"], ["Pathway Adherence", "pathwayadherence"]],
    badge: ["Status", "status", {"Audited":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { ipdno: 'IPD-' + (2001 + i), patient: 'Patient ' + (1 + i), primarydoctor: 'Dr. Surgeon', auditor: 'Dr. Peer', pathwayadherence: i === 2 ? 'Minor Deviation' : '100%', status: 'Audited' };
      }),
  },
  "/records/audit/documentation": {
    ui: 5,
    title: "Documentation Audit", description: "Reviewing clinical notes for legibility, timeliness, and completeness.",
    stats: [{ label: "Avg Dept Score", color: "text-blue-400", value: "88%" }, { label: "Top Dept (Docs)", color: "text-emerald-400", value: "ICU" }, { label: "Open NCs", color: "text-amber-400", value: "12" }],
    columns: [["Audit ID", "auditid"], ["Department", "department"], ["Records Sampled", "recordssampled"], ["Compliance Score", "compliancescore"], ["Major Deficiencies", "majordeficiencies"]],
    badge: ["Status", "status", {"Compliant":"emerald","Action Needed":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const depts = ['ICU', 'Cardiology', 'Orthopedics', 'Emergency', 'Pediatrics'];
        return { auditid: 'DAUD-' + (101 + i), department: depts[i], recordssampled: '50', compliancescore: (85 + i * 2) + '%', majordeficiencies: i === 3 ? 'Delayed Notes' : 'None', status: i === 3 ? 'Action Needed' : 'Compliant' };
      }),
  },
  "/records/audit/mortality": {
    ui: 5,
    title: "Mortality Audit", description: "Clinical review of all hospital deaths to identify preventable causes.",
    stats: [{ label: "Total Reviews", color: "text-blue-400", value: "8" }, { label: "Pending Reviews", color: "text-amber-400", value: "2" }, { label: "Preventable (YTD)", color: "text-emerald-400", value: "0" }],
    columns: [["Death Record", "deathrecord"], ["Date of Death", "dateofdeath"], ["Department", "department"], ["Review Committee", "reviewcommittee"], ["Preventability", "preventability"]],
    badge: ["Status", "status", {"Under Review":"amber","Closed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { deathrecord: 'DTH-' + (4001 + i), dateofdeath: '01 Jun 2026', department: 'ICU', reviewcommittee: 'Mortality Board', preventability: 'Non-preventable', status: i === 0 ? 'Under Review' : 'Closed' };
      }),
  },
  "/records/audit/prescription": {
    ui: 5,
    title: "Prescription Audit", description: "Auditing prescriptions for legibility, generic names, allergies, and interactions.",
    stats: [{ label: "Generic Prescribing", color: "text-emerald-400", value: "92%" }, { label: "DDI Alerts Overridden", color: "text-amber-400", value: "18" }, { label: "Illegible Rx", color: "text-emerald-400", value: "0" }],
    columns: [["Rx ID", "rxid"], ["Prescriber", "prescriber"], ["No of Drugs", "noofdrugs"], ["Generics %", "generics"], ["Errors Found", "errorsfound"]],
    badge: ["Status", "status", {"Passed QA":"emerald","Feedback Sent":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { rxid: 'RX-' + (3001 + i), prescriber: 'Dr. ' + (1 + i), noofdrugs: (3 + i).toString(), generics: '100%', errorsfound: i === 1 ? 'Dose omission' : 'None', status: i === 1 ? 'Feedback Sent' : 'Passed QA' };
      }),
  },
  "/records/audit/readmission": {
    ui: 5,
    title: "Readmission Audit", description: "Tracking patients readmitted within 30 days for the same diagnosis.",
    stats: [{ label: "30-Day Readmit Rate", color: "text-emerald-400", value: "2.4%" }, { label: "High Risk Dept", color: "text-amber-400", value: "Pulmonology" }, { label: "Cases Analyzed", color: "text-blue-400", value: "15" }],
    columns: [["UHID", "uhid"], ["Patient", "patient"], ["Previous Discharge", "previousdischarge"], ["Readmission Date", "readmissiondate"], ["Root Cause", "rootcause"]],
    badge: ["Status", "status", {"Analyzed":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { uhid: 'UHID-' + (5001 + i), patient: 'Patient ' + (1 + i), previousdischarge: '15 May 2026', readmissiondate: '02 Jun 2026', rootcause: 'Non-compliance to Rx', status: 'Analyzed' };
      }),
  },
  "/records/audit/surgical": {
    ui: 5,
    title: "Surgical Audit", description: "Review of surgical outcomes, prolonged OT times, and post-op complications.",
    stats: [{ label: "Avg OT Utilization", color: "text-emerald-400", value: "85%" }, { label: "Surgical Site Infections", color: "text-emerald-400", value: "0" }, { label: "Re-explorations", color: "text-red-400", value: "1" }],
    columns: [["Surgery ID", "surgeryid"], ["Procedure", "procedure"], ["Surgeon", "surgeon"], ["Est. Time", "esttime"], ["Actual Time", "actualtime"], ["Complication", "complication"]],
    badge: ["Status", "status", {"Audited":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { surgeryid: 'SUR-' + (6001 + i), procedure: 'Appendectomy', surgeon: 'Dr. Surgeon', esttime: '60 Mins', actualtime: (55 + i * 10) + ' Mins', complication: i === 4 ? 'Prolonged Time' : 'None', status: 'Audited' };
      }),
  },
  "/records/clinical/consultation": {
    ui: 5,
    title: "Consultation Notes", description: "Cross-departmental referral notes and specialist opinions.",
    stats: [{ label: "Active Referrals", color: "text-blue-400", value: "45" }, { label: "Avg Response Time", color: "text-emerald-400", value: "2.5 Hrs" }, { label: "Overdue Consults", color: "text-red-400", value: "3" }],
    columns: [["Ref ID", "refid"], ["Patient", "patient"], ["Referring Dept", "referringdept"], ["Consulting Dept", "consultingdept"], ["Opinion Status", "opinionstatus"]],
    badge: ["Status", "status", {"Completed":"emerald","In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { refid: 'REF-' + (5001 + i), patient: 'Patient ' + (1 + i), referringdept: 'Ortho', consultingdept: 'Cardio', opinionstatus: i === 1 ? 'Pending Eval' : 'Opinion Provided', status: i === 1 ? 'In Progress' : 'Completed' };
      }),
  },
  "/records/clinical/death": {
    ui: 5,
    title: "Death Summary", description: "Detailed clinical summary and cause of death documentation.",
    stats: [{ label: "Mortality (Mo)", color: "text-gray-400", value: "8" }, { label: "Summaries Pending", color: "text-emerald-400", value: "0" }, { label: "MLC Conversions", color: "text-amber-400", value: "1" }],
    columns: [["IPD No", "ipdno"], ["Patient", "patient"], ["Date of Death", "dateofdeath"], ["Consultant", "consultant"], ["Cause Declared", "causedeclared"]],
    badge: ["Status", "status", {"Finalized":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { ipdno: 'IPD-' + (7001 + i), patient: 'Patient ' + (1 + i), dateofdeath: '01 Jun 2026', consultant: 'Dr. Smith', causedeclared: 'Cardiac Arrest', status: 'Finalized' };
      }),
  },
  "/records/clinical/discharge": {
    ui: 5,
    title: "Discharge Summary", description: "Comprehensive summary generated at the time of patient discharge.",
    stats: [{ label: "Discharges (Today)", color: "text-blue-400", value: "34" }, { label: "Summaries Pending", color: "text-amber-400", value: "4" }, { label: "Avg TAT to Patient", color: "text-emerald-400", value: "45 Mins" }],
    columns: [["IPD No", "ipdno"], ["Patient", "patient"], ["Discharge Date", "dischargedate"], ["Primary Consultant", "primaryconsultant"], ["Summary Draft", "summarydraft"]],
    badge: ["Status", "status", {"Action Required":"amber","Handed Over":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = i === 0 ? 'Draft' : 'Finalized';
        return { ipdno: 'IPD-' + (6001 + i), patient: 'Patient ' + (1 + i), dischargedate: 'Today', primaryconsultant: 'Dr. House', summarydraft: statuses, status: statuses === 'Draft' ? 'Action Required' : 'Handed Over' };
      }),
  },
  "/records/clinical/doctor": {
    ui: 5,
    title: "Doctor Notes", description: "Detailed clinical evaluations, differential diagnosis, and treatment plans.",
    stats: [{ label: "Consult Notes (Today)", color: "text-blue-400", value: "340" }, { label: "Pending Addendums", color: "text-amber-400", value: "8" }, { label: "Peer Reviewed", color: "text-emerald-400", value: "15" }],
    columns: [["Visit/IPD No", "visitipdno"], ["Patient", "patient"], ["Consultant", "consultant"], ["Note Type", "notetype"], ["Last Updated", "lastupdated"]],
    badge: ["Status", "status", {"Finalized":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Initial Eval', 'Follow-up', 'Consultation', 'Follow-up', 'Initial Eval'];
        return { visitipdno: 'OPD-' + (2001 + i), patient: 'Patient ' + (1 + i), consultant: 'Dr. Chief', notetype: types[i], lastupdated: 'Today', status: 'Finalized' };
      }),
  },
  "/records/clinical/nursing": {
    ui: 5,
    title: "Nursing Notes", description: "Nursing assessments, care plans, vital signs monitoring, and handover notes.",
    stats: [{ label: "Handover Compliance", color: "text-emerald-400", value: "98%" }, { label: "Missed Vitals", color: "text-red-400", value: "4" }, { label: "Care Plans Active", color: "text-blue-400", value: "340" }],
    columns: [["Patient", "patient"], ["Ward/Bed", "wardbed"], ["Nurse on Duty", "nurseonduty"], ["Shift", "shift"], ["Entry Type", "entrytype"]],
    badge: ["Status", "status", {"Logged":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Shift Handover', 'Vitals Charting', 'Medication Admin', 'Wound Care', 'Shift Handover'];
        return { patient: 'Patient ' + (1 + i), wardbed: 'ICU / Bed ' + (1 + i), nurseonduty: 'Nurse Alice', shift: 'Morning', entrytype: types[i], status: 'Logged' };
      }),
  },
  "/records/clinical/operative": {
    ui: 5,
    title: "Operative Notes", description: "Detailed surgical procedures documented by the primary surgeon.",
    stats: [{ label: "Surgeries Today", color: "text-blue-400", value: "24" }, { label: "Notes Pending", color: "text-amber-400", value: "2" }, { label: "Anesthesia Notes", color: "text-emerald-400", value: "24/24" }],
    columns: [["Surgery ID", "surgeryid"], ["Patient", "patient"], ["Primary Surgeon", "primarysurgeon"], ["Procedure", "procedure"], ["Date", "date"]],
    badge: ["Status", "status", {"Dictation Pending":"amber","Signed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { surgeryid: 'SUR-' + (3001 + i), patient: 'Patient ' + (1 + i), primarysurgeon: 'Dr. Cutter', procedure: 'CABG', date: 'Today', status: i === 0 ? 'Dictation Pending' : 'Signed' };
      }),
  },
  "/records/clinical/procedure": {
    ui: 5,
    title: "Procedure Notes", description: "Documentation for minor procedures (endoscopy, cath lab, dialysis).",
    stats: [{ label: "Procedures (Today)", color: "text-blue-400", value: "85" }, { label: "Complications Logged", color: "text-emerald-400", value: "0" }, { label: "Pending Notes", color: "text-amber-400", value: "5" }],
    columns: [["Proc ID", "procid"], ["Patient", "patient"], ["Performing Doctor", "performingdoctor"], ["Procedure Type", "proceduretype"], ["Date", "date"]],
    badge: ["Status", "status", {"Finalized":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Endoscopy', 'Dialysis', 'Angiography', 'Dialysis', 'Biopsy'];
        return { procid: 'PRC-' + (4001 + i), patient: 'Patient ' + (1 + i), performingdoctor: 'Dr. Specialist', proceduretype: types[i], date: 'Yesterday', status: 'Finalized' };
      }),
  },
  "/records/clinical/progress": {
    ui: 5,
    title: "Progress Notes", description: "Daily chronological records of patient status, written by the care team.",
    stats: [{ label: "Notes Logged (24H)", color: "text-blue-400", value: "1,240" }, { label: "Unsigned Notes", color: "text-amber-400", value: "45" }, { label: "Late Entries", color: "text-red-400", value: "12" }],
    columns: [["Note ID", "noteid"], ["Patient", "patient"], ["Author", "author"], ["Designation", "designation"], ["Date & Time", "datetime"]],
    badge: ["Status", "status", {"Draft":"blue","Signed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { noteid: 'PRG-' + (1001 + i), patient: 'Patient ' + (1 + i), author: 'Dr. Smith', designation: 'Resident', datetime: 'Today 09:00', status: i === 0 ? 'Draft' : 'Signed' };
      }),
  },
  "/records/coding/audit": {
    ui: 5,
    title: "Coding Audit", description: "Quality checks on assigned codes to prevent upcoding, downcoding, or rejections.",
    stats: [{ label: "Files Audited (Mo)", color: "text-blue-400", value: "350" }, { label: "Accuracy Rate", color: "text-emerald-400", value: "94%" }, { label: "Major Errors", color: "text-red-400", value: "3" }],
    columns: [["Audit ID", "auditid"], ["Encounter", "encounter"], ["Original Coder", "originalcoder"], ["Auditor", "auditor"], ["Variance Found", "variancefound"]],
    badge: ["Status", "status", {"Passed QA":"emerald","Failed QA":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const variances = i === 1 ? 'Upcoding Detected' : (i === 3 ? 'Modifier Missing' : 'None');
        return { auditid: 'AUD-' + (5001 + i), encounter: 'IPD-' + (101 + i), originalcoder: 'Coder A', auditor: 'Lead Coder', variancefound: variances, status: variances === 'None' ? 'Passed QA' : 'Failed QA' };
      }),
  },
  "/records/coding/cpt": {
    ui: 5,
    title: "CPT Coding", description: "Current Procedural Terminology coding for outpatient and surgical procedures.",
    stats: [{ label: "Procedures Coded", color: "text-blue-400", value: "85" }, { label: "Pending CPT", color: "text-amber-400", value: "12" }, { label: "Claim Ready %", color: "text-emerald-400", value: "95%" }],
    columns: [["Procedure ID", "procedureid"], ["Patient", "patient"], ["Procedure Name", "procedurename"], ["CPT Code", "cptcode"], ["Modifier", "modifier"]],
    badge: ["Status", "status", {"Coded":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { procedureid: 'PRC-' + (3001 + i), patient: 'Patient ' + (1 + i), procedurename: 'Colonoscopy', cptcode: '45378', modifier: '-', status: 'Coded' };
      }),
  },
  "/records/coding/drg": {
    ui: 5,
    title: "DRG Coding", description: "Diagnosis-Related Group assignments for inpatient insurance billing and case mix analysis.",
    stats: [{ label: "DRG Assigned (Mo)", color: "text-blue-400", value: "850" }, { label: "Case Mix Index", color: "text-emerald-400", value: "1.45" }, { label: "DRG Denials", color: "text-red-400", value: "2%" }],
    columns: [["IPD No", "ipdno"], ["Patient", "patient"], ["Primary ICD", "primaryicd"], ["Secondary ICDs", "secondaryicds"], ["Assigned DRG", "assigneddrg"]],
    badge: ["Status", "status", {"Assigned":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { ipdno: 'IPD-' + (4001 + i), patient: 'Patient ' + (1 + i), primaryicd: 'I10', secondaryicds: '2 Codes', assigneddrg: 'DRG-' + (100 + i), status: 'Assigned' };
      }),
  },
  "/records/coding/icd10": {
    ui: 5,
    title: "ICD-10 Coding", description: "Assigning International Classification of Diseases (10th Rev) codes to diagnoses.",
    stats: [{ label: "Files Coded (Today)", color: "text-blue-400", value: "145" }, { label: "Pending Coding", color: "text-amber-400", value: "34" }, { label: "Auto-Coded %", color: "text-emerald-400", value: "45%" }],
    columns: [["Encounter ID", "encounterid"], ["Patient", "patient"], ["Primary Diagnosis", "primarydiagnosis"], ["ICD-10 Code", "icd10code"], ["Coder", "coder"]],
    badge: ["Status", "status", {"Coded":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const diags = ['Essential Hypertension', 'Type 2 Diabetes', 'Acute Appendicitis', 'Pneumonia', 'Migraine'];
        const codes = ['I10', 'E11.9', 'K35.80', 'J18.9', 'G43.909'];
        return { encounterid: 'ENC-' + (1001 + i), patient: 'Patient ' + (1 + i), primarydiagnosis: diags[i], icd10code: codes[i], coder: i === 0 ? 'System' : 'Coder A', status: 'Coded' };
      }),
  },
  "/records/coding/icd11": {
    ui: 5,
    title: "ICD-11 Coding", description: "Transition and mapping to the latest ICD-11 coding standards.",
    stats: [{ label: "Transition Progress", color: "text-blue-400", value: "85%" }, { label: "Mapping Errors", color: "text-red-400", value: "12" }, { label: "Verified Codes", color: "text-emerald-400", value: "1,240" }],
    columns: [["Encounter ID", "encounterid"], ["Patient", "patient"], ["ICD-10 Code", "icd10code"], ["ICD-11 Mapping", "icd11mapping"], ["Verification", "verification"]],
    badge: ["Status", "status", {"Active":"emerald","Review Needed":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { encounterid: 'ENC-' + (2001 + i), patient: 'Patient ' + (1 + i), icd10code: 'I10', icd11mapping: 'BA00', verification: i === 1 ? 'Pending' : 'Verified', status: i === 1 ? 'Review Needed' : 'Active' };
      }),
  },
  "/records/coding/procedure": {
    ui: 5,
    title: "Procedure Coding (Internal)", description: "Hospital-specific tariff/procedure codes mapping to standard CPT/ICD.",
    stats: [{ label: "Total Internal Codes", color: "text-blue-400", value: "4,500" }, { label: "Unmapped Codes", color: "text-red-400", value: "24" }, { label: "Recent Updates", color: "text-amber-400", value: "5" }],
    columns: [["Internal Code", "internalcode"], ["Service Name", "servicename"], ["Standard Mapping", "standardmapping"], ["Charge Head", "chargehead"]],
    badge: ["Status", "status", {"Mapped":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { internalcode: 'HOSP-' + (1001 + i), servicename: 'Specialist Consult ' + (1 + i), standardmapping: '99214', chargehead: 'Consultation', status: 'Mapped' };
      }),
  },
  "/records/infection/antibiotic": {
    ui: 5,
    title: "Antibiotic Stewardship", description: "Tracking usage of restricted antibiotics and adherence to hospital formulary.",
    stats: [{ label: "Restricted Rx (Today)", color: "text-amber-400", value: "24" }, { label: "Unapproved Uses", color: "text-red-400", value: "2" }, { label: "Stewardship Compliance", color: "text-emerald-400", value: "92%" }],
    columns: [["Patient", "patient"], ["Restricted Drug", "restricteddrug"], ["Prescriber", "prescriber"], ["Days on Drug", "daysondrug"], ["Approval Code", "approvalcode"]],
    badge: ["Status", "status", {"Pending Auth":"amber","Approved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { patient: 'Patient ' + (1 + i), restricteddrug: 'Meropenem', prescriber: 'Dr. Critical', daysondrug: (2 + i).toString(), approvalcode: 'AUTH-' + (500 + i), status: i === 0 ? 'Pending Auth' : 'Approved' };
      }),
  },
  "/records/infection/audit": {
    ui: 5,
    title: "Infection Audit", description: "Hand hygiene compliance and environmental cleaning audits.",
    stats: [{ label: "Hand Hygiene Score", color: "text-amber-400", value: "88%" }, { label: "OT Swab Cultures", color: "text-emerald-400", value: "100% Sterile" }, { label: "Audits (Mo)", color: "text-blue-400", value: "45" }],
    columns: [["Audit Area", "auditarea"], ["Audit Type", "audittype"], ["Auditor", "auditor"], ["Score", "score"], ["Deficiencies", "deficiencies"]],
    badge: ["Status", "status", {"Audited":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { auditarea: 'ICU', audittype: 'Hand Hygiene', auditor: 'ICN Alice', score: (80 + i * 2) + '%', deficiencies: i === 0 ? 'Jewelry Worn' : 'None', status: 'Audited' };
      }),
  },
  "/records/infection/hai": {
    ui: 5,
    title: "HAI Surveillance", description: "Hospital-Acquired Infection tracking (VAP, CAUTI, CLABSI, SSI).",
    stats: [{ label: "Total HAI (Mo)", color: "text-amber-400", value: "12" }, { label: "SSI Rate", color: "text-emerald-400", value: "0.5%" }, { label: "Device Days", color: "text-blue-400", value: "1,240" }],
    columns: [["HAI ID", "haiid"], ["Patient", "patient"], ["Infection Type", "infectiontype"], ["Onset Date", "onsetdate"], ["Location", "location"]],
    badge: ["Status", "status", {"Monitored":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['VAP', 'CAUTI', 'CLABSI', 'SSI', 'VAP'];
        return { haiid: 'HAI-' + (1001 + i), patient: 'Patient ' + (1 + i), infectiontype: types[i], onsetdate: '01 Jul 2026', location: 'ICU', status: 'Monitored' };
      }),
  },
  "/records/infection/isolation": {
    ui: 5,
    title: "Isolation Monitoring", description: "Log of patients placed in contact, droplet, or airborne isolation.",
    stats: [{ label: "Active Isolations", color: "text-amber-400", value: "8" }, { label: "Negative Pressure Rooms", color: "text-blue-400", value: "4/5 Full" }, { label: "Isolation Breaches", color: "text-emerald-400", value: "0" }],
    columns: [["Patient", "patient"], ["Isolation Type", "isolationtype"], ["Ward/Room", "wardroom"], ["Start Date", "startdate"], ["End Date", "enddate"]],
    badge: ["Status", "status", {"Active":"emerald","Cleared":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Contact', 'Airborne', 'Droplet', 'Contact', 'Airborne'];
        return { patient: 'Patient ' + (1 + i), isolationtype: types[i], wardroom: 'Iso Ward ' + (1 + i), startdate: '01 Jul 2026', enddate: i < 2 ? '-' : '05 Jul 2026', status: i < 2 ? 'Active' : 'Cleared' };
      }),
  },
  "/records/infection/reporting": {
    ui: 5,
    title: "Infection Reporting", description: "Mandatory reporting of notifiable diseases (e.g., TB, COVID, Dengue) to authorities.",
    stats: [{ label: "Notifiable Diseases (YTD)", color: "text-amber-400", value: "45" }, { label: "Reports Filed", color: "text-emerald-400", value: "45/45" }, { label: "Pending Dispatches", color: "text-emerald-400", value: "0" }],
    columns: [["Report ID", "reportid"], ["Disease Name", "diseasename"], ["Patient", "patient"], ["Reported To", "reportedto"], ["Date", "date"]],
    badge: ["Status", "status", {"Reported":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reportid: 'NTR-' + (2001 + i), diseasename: 'Tuberculosis', patient: 'Patient ' + (1 + i), reportedto: 'Local Health Authority', date: 'Yesterday', status: 'Reported' };
      }),
  },
  "/records/infection/trends": {
    ui: 5,
    title: "Infection Trends", description: "Antibiogram data showing local antibiotic resistance patterns.",
    stats: [{ label: "Total Cultures Done", color: "text-blue-400", value: "850" }, { label: "MDR Organisms", color: "text-red-400", value: "12%" }, { label: "Data Updated", color: "text-emerald-400", value: "Last Month" }],
    columns: [["Organism", "organism"], ["Sample Source", "samplesource"], ["Resistant Drug 1", "resistantdrug1"], ["Resistant Drug 2", "resistantdrug2"], ["Sensitivity Trend", "sensitivitytrend"]],
    badge: ["Status", "status", {"Analyzed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const organisms = ['K. pneumoniae', 'MRSA', 'E. coli', 'Acinetobacter', 'P. aeruginosa'];
        return { organism: organisms[i], samplesource: 'Blood/Urine', resistantdrug1: 'Ceftriaxone', resistantdrug2: 'Ciprofloxacin', sensitivitytrend: 'Decreasing', status: 'Analyzed' };
      }),
  },
  "/records/legal/consent": {
    ui: 5,
    title: "Consent Management", description: "Centralized repository of all signed informed consents (Surgical, Anesthesia, High-Risk).",
    stats: [{ label: "Consents Signed (24H)", color: "text-blue-400", value: "124" }, { label: "Missing Consents", color: "text-emerald-400", value: "0" }, { label: "Digital Consents", color: "text-blue-400", value: "85%" }],
    columns: [["Consent ID", "consentid"], ["Patient", "patient"], ["Consent Type", "consenttype"], ["Procedure", "procedure"], ["Signed By", "signedby"]],
    badge: ["Status", "status", {"Valid":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { consentid: 'CON-' + (1001 + i), patient: 'Patient ' + (1 + i), consenttype: 'Surgical Consent', procedure: 'Appendectomy', signedby: 'Patient & Witness', status: 'Valid' };
      }),
  },
  "/records/legal/court": {
    ui: 5,
    title: "Court Cases", description: "Tracking ongoing litigation, hearings, and required hospital representations.",
    stats: [{ label: "Active Litigation", color: "text-red-400", value: "3" }, { label: "Upcoming Hearings", color: "text-amber-400", value: "1" }, { label: "Favorable Judgments", color: "text-emerald-400", value: "5" }],
    columns: [["Case No", "caseno"], ["Court Name", "courtname"], ["Hearing Date", "hearingdate"], ["Hospital Rep.", "hospitalrep"], ["Case Type", "casetype"]],
    badge: ["Status", "status", {"Ongoing":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { caseno: 'CC-' + (2025001 + i), courtname: 'District Court', hearingdate: '20 Jul 2026', hospitalrep: 'Dr. Medical Supt', casetype: 'Consumer Forum', status: 'Ongoing' };
      }),
  },
  "/records/legal/mlc": {
    ui: 5,
    title: "Medico-Legal Cases (MLC)", description: "Specialized registry for accidents, assaults, or poisonings requiring police intimation.",
    stats: [{ label: "Active MLCs", color: "text-red-400", value: "15" }, { label: "Intimations Pending", color: "text-amber-400", value: "1" }, { label: "Closed MLCs", color: "text-blue-400", value: "145" }],
    columns: [["MLC No", "mlcno"], ["Patient", "patient"], ["Incident Type", "incidenttype"], ["Intimation Sent", "intimationsent"], ["Police Station", "policestation"]],
    badge: ["Status", "status", {"Action Required":"amber","Intimated":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { mlcno: 'MLC-' + (2026001 + i), patient: 'Patient ' + (1 + i), incidenttype: 'RTA', intimationsent: i === 0 ? 'No' : 'Yes', policestation: 'City Center PS', status: i === 0 ? 'Action Required' : 'Intimated' };
      }),
  },
  "/records/legal/police": {
    ui: 5,
    title: "Police Requests", description: "Responses to police inquiries, requisition of clinical notes or CCTV footage.",
    stats: [{ label: "Pending Inquiries", color: "text-amber-400", value: "2" }, { label: "Replies Sent", color: "text-blue-400", value: "45" }, { label: "Avg Response Time", color: "text-emerald-400", value: "48 Hrs" }],
    columns: [["Req ID", "reqid"], ["Police Station", "policestation"], ["IO Name", "ioname"], ["Information Requested", "informationrequested"], ["Date Received", "datereceived"]],
    badge: ["Status", "status", {"Drafting Reply":"amber","Sent":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reqid: 'POL-' + (4001 + i), policestation: 'North PS', ioname: 'Inspector John', informationrequested: 'Treatment Dates', datereceived: 'Yesterday', status: i === 0 ? 'Drafting Reply' : 'Sent' };
      }),
  },
  "/records/legal/release": {
    ui: 5,
    title: "Record Release Approval", description: "Final Medical Superintendent/Legal approval before handing any record to a third party.",
    stats: [{ label: "Pending Approvals", color: "text-amber-400", value: "5" }, { label: "Approved (Today)", color: "text-emerald-400", value: "12" }, { label: "Rejected", color: "text-red-400", value: "2" }],
    columns: [["Approval ID", "approvalid"], ["Patient", "patient"], ["Requesting Party", "requestingparty"], ["Documents Included", "documentsincluded"], ["Approver", "approver"]],
    badge: ["Status", "status", {"Pending Auth":"amber","Approved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { approvalid: 'REL-' + (5001 + i), patient: 'Patient ' + (1 + i), requestingparty: 'Insurance TPA', documentsincluded: 'Discharge, Labs', approver: 'MS Office', status: i < 2 ? 'Pending Auth' : 'Approved' };
      }),
  },
  "/records/legal/requests": {
    ui: 5,
    title: "Legal Requests", description: "Managing subpoenas and formal requests from lawyers or courts for patient records.",
    stats: [{ label: "Open Subpoenas", color: "text-amber-400", value: "4" }, { label: "Records Sent (YTD)", color: "text-blue-400", value: "24" }, { label: "Overdue Replies", color: "text-emerald-400", value: "0" }],
    columns: [["Req ID", "reqid"], ["Requestor", "requestor"], ["Patient", "patient"], ["Deadline", "deadline"], ["Lawyer Assigned", "lawyerassigned"]],
    badge: ["Status", "status", {"Pending Preparation":"gray","Dispatched":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reqid: 'LGL-' + (3001 + i), requestor: 'Advocate Smith', patient: 'Patient ' + (1 + i), deadline: '15 Jul 2026', lawyerassigned: 'Hospital Counsel', status: i === 0 ? 'Pending Preparation' : 'Dispatched' };
      }),
  },
  "/records/medical/archived": {
    ui: 5,
    title: "Archived Records", description: "Historical patient files securely stored as per statutory retention policies.",
    stats: [{ label: "Total Archived", color: "text-blue-400", value: "45,200" }, { label: "Due for Destruction", color: "text-amber-400", value: "120" }, { label: "Digitized %", color: "text-emerald-400", value: "85%" }],
    columns: [["Archive ID", "archiveid"], ["UHID", "uhid"], ["Patient", "patient"], ["Archived Date", "archiveddate"], ["Retention Till", "retentiontill"]],
    badge: ["Status", "status", {"Securely Archived":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { archiveid: 'ARC-' + (5001 + i), uhid: 'UHID-' + (500 + i), patient: 'Patient ' + (1 + i), archivedate: '01 Jan 2020', retentiontill: '01 Jan 2030', status: 'Securely Archived' };
      }),
  },
  "/records/medical/emergency": {
    ui: 5,
    title: "Emergency Records", description: "Rapid documentation and triage logs for emergency department cases.",
    stats: [{ label: "ER Cases (24H)", color: "text-red-400", value: "85" }, { label: "Admitted from ER", color: "text-amber-400", value: "24" }, { label: "MLC Cases", color: "text-red-400", value: "5" }],
    columns: [["ER No", "erno"], ["Patient", "patient"], ["Triage Level", "triagelevel"], ["Arrival Time", "arrivaltime"], ["Disposition", "disposition"]],
    badge: ["Status", "status", {"Stabilized":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const levels = ['Red (Resuscitation)', 'Yellow (Emergent)', 'Green (Urgent)', 'Yellow', 'Green'];
        const dispositions = ['Admitted to ICU', 'Under Observation', 'Discharged', 'Admitted to Ward', 'Discharged'];
        return { erno: 'ER-' + (4001 + i), patient: 'Patient ' + (1 + i), triagelevel: levels[i], arrivaltime: 'Today 10:' + (10 + i * 5), disposition: dispositions[i], status: 'Stabilized' };
      }),
  },
  "/records/medical/ipd": {
    ui: 5,
    title: "IPD Records", description: "Comprehensive inpatient case sheets from admission to discharge.",
    stats: [{ label: "Active IPD Cases", color: "text-blue-400", value: "340" }, { label: "Discharged (Mo)", color: "text-emerald-400", value: "850" }, { label: "Files Pending Closure", color: "text-amber-400", value: "45" }],
    columns: [["IPD No", "ipdno"], ["Patient", "patient"], ["Ward/Bed", "wardbed"], ["Admission Date", "admissiondate"], ["Discharge Date", "dischargedate"]],
    badge: ["Status", "status", {"Admitted":"gray","Discharged (File Open)":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = i === 1 ? 'Discharged (File Open)' : 'Admitted';
        return { ipdno: 'IPD-' + (3001 + i), patient: 'Patient ' + (1 + i), wardbed: 'Ward A / Bed ' + (10 + i), admissiondate: '01 Jul 2026', dischargedate: statuses === 'Admitted' ? '-' : '05 Jul 2026', status: statuses };
      }),
  },
  "/records/medical/opd": {
    ui: 5,
    title: "OPD Records", description: "Outpatient consultation notes, prescriptions, and follow-up data.",
    stats: [{ label: "OPD Visits (Mo)", color: "text-blue-400", value: "4,500" }, { label: "Prescriptions Gen", color: "text-emerald-400", value: "4,200" }, { label: "Follow-ups Due", color: "text-amber-400", value: "150" }],
    columns: [["Visit ID", "visitid"], ["UHID", "uhid"], ["Patient", "patient"], ["Consulting Dept", "consultingdept"], ["Date", "date"]],
    badge: ["Status", "status", {"Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { visitid: 'OPD-' + (2001 + i), uhid: 'UHID-' + (10001 + i), patient: 'Patient ' + (1 + i), consultingdept: 'Cardiology', date: 'Today', status: 'Completed' };
      }),
  },
  "/records/medical/patient": {
    ui: 5,
    title: "Patient Medical Records", description: "Central repository of all longitudinal patient health records (EMR).",
    stats: [{ label: "Total Active Records", color: "text-blue-400", value: "124,500" }, { label: "Updated Today", color: "text-emerald-400", value: "450" }, { label: "Missing Data", color: "text-red-400", value: "12" }],
    columns: [["UHID", "uhid"], ["Patient Name", "patientname"], ["Last Visit", "lastvisit"], ["Primary Doctor", "primarydoctor"], ["Record Status", "recordstatus"]],
    badge: ["Status", "status", {"Active":"emerald","Review":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Complete', 'Pending Updates', 'Complete', 'Archived', 'Complete'];
        return { uhid: 'UHID-' + (10001 + i), patientname: 'Patient ' + (i + 1), lastvisit: '01 Jul 2026', primarydoctor: 'Dr. Smith', recordstatus: statuses[i], status: statuses[i] === 'Complete' ? 'Active' : 'Review' };
      }),
  },
  "/records/medical/requests": {
    ui: 5,
    title: "Record Requests", description: "Internal requests from doctors or departments for physical file retrieval.",
    stats: [{ label: "Pending Requests", color: "text-amber-400", value: "12" }, { label: "Fulfilled Today", color: "text-emerald-400", value: "34" }, { label: "Avg TAT", color: "text-blue-400", value: "15 Mins" }],
    columns: [["Req ID", "reqid"], ["Requested By", "requestedby"], ["UHID", "uhid"], ["Purpose", "purpose"], ["Date", "date"]],
    badge: ["Status", "status", {"Pending Auth":"amber","Dispatched":"emerald","Returned":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Pending Auth', 'Dispatched', 'Pending Auth', 'Returned', 'Dispatched'];
        return { reqid: 'REQ-' + (6001 + i), requestedby: 'Dr. Jones', uhid: 'UHID-' + (100 + i), purpose: 'Surgical Planning', date: 'Today', status: statuses[i] };
      }),
  },
  "/records/medical/tracking": {
    ui: 5,
    title: "Record Tracking", description: "Barcode/RFID tracking system for movement of physical medical files.",
    stats: [{ label: "Files in Circulation", color: "text-blue-400", value: "145" }, { label: "Overdue Returns", color: "text-red-400", value: "8" }, { label: "Lost Files", color: "text-emerald-400", value: "0" }],
    columns: [["File No", "fileno"], ["UHID", "uhid"], ["Current Location", "currentlocation"], ["Issued To", "issuedto"], ["Issued On", "issuedon"]],
    badge: ["Status", "status", {"Checked Out":"blue","Overdue":"red","In Transit":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = i === 1 ? 'Overdue' : (i === 3 ? 'In Transit' : 'Checked Out');
        return { fileno: 'FIL-' + (7001 + i), uhid: 'UHID-' + (200 + i), currentlocation: i === 3 ? 'Transport Staff' : 'Ward A', issuedto: 'Nurse Mary', issuedon: 'Yesterday', status: statuses };
      }),
  },
  "/records/reports/audit": {
    ui: 5,
    title: "Audit Reports", description: "Output of clinical and documentation audits for department heads.",
    stats: [{ label: "Audits Completed (YTD)", color: "text-blue-400", value: "124" }, { label: "Action Items Open", color: "text-red-400", value: "15" }, { label: "Continuous Improv.", color: "text-emerald-400", value: "+4%" }],
    columns: [["Audit Topic", "audittopic"], ["Department", "department"], ["Audit Period", "auditperiod"], ["Overall Score", "overallscore"], ["Auditor", "auditor"]],
    badge: ["Status", "status", {"Published":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { audittopic: 'Prescription Quality', department: 'Cardiology', auditperiod: 'Q2 2026', overallscore: (88 + i) + '%', auditor: 'Clinical Pharmacy', status: 'Published' };
      }),
  },
  "/records/reports/coding": {
    ui: 5,
    title: "Coding Reports", description: "Summary of ICD/CPT codes assigned and frequency of specific diseases.",
    stats: [{ label: "Top ICD-10 Code", color: "text-blue-400", value: "I10 (Hypertension)" }, { label: "Uncoded Cases", color: "text-amber-400", value: "24" }, { label: "Coding TAT", color: "text-emerald-400", value: "24 Hrs" }],
    columns: [["Report Name", "reportname"], ["Department", "department"], ["Top Diagnosis", "topdiagnosis"], ["Case Count", "casecount"], ["Exported On", "exportedon"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reportname: 'Morbidity Profile', department: 'Medicine', topdiagnosis: 'Essential Hypertension', casecount: '450', exportedon: '01 Jul 2026', status: 'Generated' };
      }),
  },
  "/records/reports/completion": {
    ui: 5,
    title: "Record Completion Reports", description: "Tracking which doctors have the highest number of incomplete patient files.",
    stats: [{ label: "Total Deficient Files", color: "text-amber-400", value: "45" }, { label: "Avg Delay", color: "text-blue-400", value: "3 Days" }, { label: "Privileges Suspended", color: "text-emerald-400", value: "0" }],
    columns: [["Doctor Name", "doctorname"], ["Department", "department"], ["Incomplete Files", "incompletefiles"], ["Avg Delay", "avgdelay"], ["Action Taken", "actiontaken"]],
    badge: ["Status", "status", {"Action Required":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { doctorname: 'Dr. ' + (1 + i), department: 'Surgery', incompletefiles: (5 - i).toString(), avgdelay: (4 - i) + ' Days', actiontaken: i === 0 ? 'Warning Sent' : 'Reminded', status: 'Action Required' };
      }),
  },
  "/records/reports/compliance": {
    ui: 5,
    title: "Compliance Reports", description: "Summary of statutory reporting (MLCs, Births, Deaths, Notifiable diseases).",
    stats: [{ label: "Filings Due This Week", color: "text-amber-400", value: "2" }, { label: "Late Filings", color: "text-emerald-400", value: "0" }, { label: "Total Compliance", color: "text-emerald-400", value: "100%" }],
    columns: [["Compliance Area", "compliancearea"], ["Report Frequency", "reportfrequency"], ["Last Submitted", "lastsubmitted"], ["Authority", "authority"], ["Filing Ref", "filingref"]],
    badge: ["Status", "status", {"Filed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const areas = ['Birth Register', 'Death Register', 'MLC Register', 'Biomedical Waste', 'Notifiable Diseases'];
        return { compliancearea: areas[i], reportfrequency: 'Monthly', lastsubmitted: '01 Jul 2026', authority: 'Municipal Corp', filingref: 'REF-2026-' + (10 + i), status: 'Filed' };
      }),
  },
  "/records/reports/infection": {
    ui: 5,
    title: "Infection Reports", description: "Epidemiological data, HAI rates, and antibiograms for the Infection Control Committee.",
    stats: [{ label: "HAI Rate (Overall)", color: "text-emerald-400", value: "1.2%" }, { label: "SSI Rate (Surgeries)", color: "text-emerald-400", value: "0.4%" }, { label: "Committee Meetings", color: "text-blue-400", value: "Monthly" }],
    columns: [["Report Focus", "reportfocus"], ["Date Range", "daterange"], ["Key Finding", "keyfinding"], ["Reported To", "reportedto"], ["Format", "format"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reportfocus: 'ICU Device Days & VAP', daterange: 'Last Month', keyfinding: 'No VAP reported', reportedto: 'ICC Board', format: 'Excel/PDF', status: 'Generated' };
      }),
  },
  "/records/reports/medical": {
    ui: 5,
    title: "Medical Record Reports", description: "Statistics on records created, accessed, and archived.",
    stats: [{ label: "Reports Generated (Mo)", color: "text-blue-400", value: "45" }, { label: "Auto-Scheduled", color: "text-emerald-400", value: "8" }, { label: "Avg Generation Time", color: "text-blue-400", value: "4s" }],
    columns: [["Report Type", "reporttype"], ["Date Range", "daterange"], ["Generated On", "generatedon"], ["Generated By", "generatedby"], ["Format", "format"]],
    badge: ["Status", "status", {"Ready":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reporttype: 'New IPD Files Summary', daterange: 'Last 7 Days', generatedon: 'Today', generatedby: 'System', format: 'PDF', status: 'Ready' };
      }),
  },
  "/records/reports/nabh": {
    ui: 5,
    title: "NABH Reports", description: "Structured reports formatted exactly as required for NABH submission.",
    stats: [{ label: "Mandatory Reports", color: "text-blue-400", value: "24" }, { label: "Data Completeness", color: "text-emerald-400", value: "100%" }, { label: "Pending Sign-off", color: "text-amber-400", value: "2" }],
    columns: [["Report Title", "reporttitle"], ["NABH Chapter", "nabhchapter"], ["Reporting Month", "reportingmonth"], ["Data Points", "datapoints"], ["Validation", "validation"]],
    badge: ["Status", "status", {"Drafting":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reporttitle: 'Quality Indicators CQI', nabhchapter: 'CQI', reportingmonth: 'June 2026', datapoints: '64 KPIs', validation: 'Pending MS Sign-off', status: 'Drafting' };
      }),
  },
  "/records/roi/corporate": {
    ui: 5,
    title: "Corporate Requests", description: "Pre-employment or annual health check reports sent to corporate HR partners.",
    stats: [{ label: "Pending Dispatches", color: "text-amber-400", value: "2" }, { label: "Batches Sent (Mo)", color: "text-blue-400", value: "15" }, { label: "Total Emp Covered", color: "text-emerald-400", value: "850" }],
    columns: [["Batch ID", "batchid"], ["Corporate Name", "corporatename"], ["Employee Count", "employeecount"], ["Assessment Type", "assessmenttype"], ["Sent Date", "sentdate"]],
    badge: ["Status", "status", {"Compiling":"amber","Sent":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { batchid: 'CORP-' + (3001 + i), corporatename: 'Tech Corp Ltd', employeecount: '45', assessmenttype: 'Pre-Employment', sentdate: i === 0 ? '-' : '01 Jul 2026', status: i === 0 ? 'Compiling' : 'Sent' };
      }),
  },
  "/records/roi/government": {
    ui: 5,
    title: "Government Requests", description: "Requests from health ministries or municipal bodies (e.g., birth/death stats).",
    stats: [{ label: "Statutory Reports", color: "text-amber-400", value: "4 Due" }, { label: "Compliance", color: "text-emerald-400", value: "100%" }, { label: "Last Submitted", color: "text-emerald-400", value: "Today" }],
    columns: [["Req ID", "reqid"], ["Govt Department", "govtdepartment"], ["Data Requested", "datarequested"], ["Filing Frequency", "filingfrequency"], ["Deadline", "deadline"]],
    badge: ["Status", "status", {"Compiled":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reqid: 'GOV-' + (4001 + i), govtdepartment: 'Municipal Corp', datarequested: 'Birth Register (June)', filingfrequency: 'Monthly', deadline: '05 Jul 2026', status: 'Compiled' };
      }),
  },
  "/records/roi/insurance": {
    ui: 5,
    title: "Insurance Requests", description: "Requests from TPA/Insurance companies for claims verification.",
    stats: [{ label: "Open Queries", color: "text-amber-400", value: "34" }, { label: "Sent (Today)", color: "text-emerald-400", value: "45" }, { label: "Denials due to Docs", color: "text-emerald-400", value: "0" }],
    columns: [["Req ID", "reqid"], ["TPA Name", "tpaname"], ["Patient (Claim ID)", "patientclaimid"], ["Requested Docs", "requesteddocs"], ["Due Date", "duedate"]],
    badge: ["Status", "status", {"Pending Upload":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reqid: 'TPA-' + (2001 + i), tpaname: 'Star Health', patient: 'Patient ' + (1 + i), requesteddocs: 'Indoor Case Papers', duedate: 'Tomorrow', status: 'Pending Upload' };
      }),
  },
  "/records/roi/legal": {
    ui: 5,
    title: "Legal Requests", description: "Subpoenas and court orders for medical records (overlaps with Legal but focused on fulfillment).",
    stats: [{ label: "Pending Prep", color: "text-red-400", value: "3" }, { label: "Awaiting Auth", color: "text-amber-400", value: "1" }, { label: "Dispatched (YTD)", color: "text-blue-400", value: "24" }],
    columns: [["Req ID", "reqid"], ["Requestor", "requestor"], ["Patient", "patient"], ["Documents Prepared", "documentsprepared"], ["Verification", "verification"]],
    badge: ["Status", "status", {"Ready for Dispatch":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reqid: 'LGL-ROI-' + (5001 + i), requestor: 'City Court', patient: 'Patient ' + (1 + i), documentsprepared: 'Yes', verification: 'Legal Head Signed', status: 'Ready for Dispatch' };
      }),
  },
  "/records/roi/patient": {
    ui: 5,
    title: "Patient Requests", description: "Requests directly from patients for copies of their own medical records.",
    stats: [{ label: "Pending Requests", color: "text-amber-400", value: "12" }, { label: "Fulfilled (YTD)", color: "text-blue-400", value: "1,240" }, { label: "Avg Processing Time", color: "text-emerald-400", value: "24 Hrs" }],
    columns: [["Request ID", "requestid"], ["Patient", "patient"], ["Purpose", "purpose"], ["Date Received", "datereceived"], ["Expected TAT", "expectedtat"]],
    badge: ["Status", "status", {"Processing":"amber","Dispatched":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { requestid: 'ROI-' + (1001 + i), patient: 'Patient ' + (1 + i), purpose: 'Personal Keep', datereceived: 'Yesterday', expectedtat: '48 Hrs', status: i === 0 ? 'Processing' : 'Dispatched' };
      }),
  },
  "/records/roi/workflow": {
    ui: 5,
    title: "Approval Workflow", description: "Internal queue for Medical Records Dept head to authorize outgoing information.",
    stats: [{ label: "Pending My Auth", color: "text-amber-400", value: "18" }, { label: "Approved (Today)", color: "text-emerald-400", value: "45" }, { label: "Revenue from ROI", color: "text-blue-400", value: "$450" }],
    columns: [["Auth ID", "authid"], ["Request Source", "requestsource"], ["Patient", "patient"], ["Information Type", "informationtype"], ["Fee Collected", "feecollected"]],
    badge: ["Status", "status", {"Pending Auth":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { authid: 'AUTH-' + (6001 + i), requestsource: 'Patient', patient: 'Patient ' + (1 + i), informationtype: 'Full Medical Record', feecollected: 'Paid ($10)', status: 'Pending Auth' };
      }),
  },
};

export default pages;
