import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/nurse/documentation/assessment": {
    ui: 4,
    title: "Nursing Assessments", description: "Comprehensive admission and shift-based patient assessments.",
    stats: [{ label: "Assessments Logged", color: "text-blue-400", value: "34" }, { label: "Pending Review", color: "text-amber-400", value: "4" }, { label: "Signed", color: "text-emerald-400", value: "30" }],
    columns: [["Doc ID", "docid"], ["Patient Name", "patientname"], ["Assessment Type", "assessmenttype"], ["System Reviewed", "systemreviewed"], ["Authored By", "authoredby"]],
    badge: ["Status", "status", {"Signed":"emerald","Draft":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Peter Parker', 'Mary Jane', 'Harry Osborn', 'Gwen Stacy', 'Miles Morales'];
        const statuses = ['Signed', 'Signed', 'Draft', 'Signed', 'Signed'];
        return { docid: 'DOC-A-' + (1001 + i), patientname: names[i], assessmenttype: 'Initial Shift', systemreviewed: 'Neurological', authoredby: 'Nurse Joy', status: statuses[i] };
      }),
  },
  "/nurse/documentation/care-plan": {
    ui: 4,
    title: "Care Plan Updates", description: "Documentation of revisions to nursing care plans.",
    stats: [{ label: "Plans Updated", color: "text-blue-400", value: "12" }, { label: "Approved", color: "text-emerald-400", value: "10" }, { label: "Pending Approval", color: "text-amber-400", value: "2" }],
    columns: [["Update ID", "updateid"], ["Patient Name", "patientname"], ["Plan ID", "planid"], ["Change Reason", "changereason"], ["Updated By", "updatedby"]],
    badge: ["Status", "status", {"Approved":"emerald","Pending Auth":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Clark Kent', 'Bruce Wayne', 'Diana Prince', 'Barry Allen', 'Hal Jordan'];
        const statuses = ['Approved', 'Pending Auth', 'Approved', 'Approved', 'Approved'];
        return { updateid: 'CPL-' + (2001 + i), patientname: names[i], planid: 'NCP-' + (7000 + i), changereason: 'Change in condition', updatedby: 'Nurse Smith', status: statuses[i] };
      }),
  },
  "/nurse/documentation/handover": {
    ui: 4,
    title: "Handover Documentation", description: "Formal SBAR (Situation-Background-Assessment-Recommendation) records.",
    stats: [{ label: "Handovers Logged", color: "text-blue-400", value: "22" }, { label: "Acknowledged", color: "text-emerald-400", value: "20" }, { label: "Incomplete", color: "text-amber-400", value: "2" }],
    columns: [["SBAR ID", "sbarid"], ["Patient Name", "patientname"], ["To Shift", "toshift"], ["Receiving Nurse", "receivingnurse"], ["Time", "time"]],
    badge: ["Status", "status", {"Acknowledged":"emerald","Pending Ack":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Arthur Curry', 'Barry Allen', 'Victor Stone', 'Diana Prince', 'Bruce Wayne'];
        const statuses = ['Acknowledged', 'Acknowledged', 'Pending Ack', 'Acknowledged', 'Acknowledged'];
        return { sbarid: 'SBR-' + (3001 + i), patientname: names[i], toshift: 'Evening', receivingnurse: 'Nurse Chapel', time: '14:00', status: statuses[i] };
      }),
  },
  "/nurse/documentation/incident": {
    ui: 4,
    title: "Incident Reports", description: "Documentation of adverse events, falls, or medication errors.",
    stats: [{ label: "Incidents Today", color: "text-amber-400", value: "1" }, { label: "Under Investigation", color: "text-blue-400", value: "1" }, { label: "Closed", color: "text-emerald-400", value: "5 (Monthly)" }],
    columns: [["Incident ID", "incidentid"], ["Patient/Staff Involved", "patientstaffinvolved"], ["Event Type", "eventtype"], ["Severity", "severity"], ["Reported By", "reportedby"]],
    badge: ["Status", "status", {"Investigating":"amber","Closed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Michael Scott', 'Jim Halpert', 'Pam Beesly', 'Dwight Schrute', 'Stanley Hudson'];
        const types = ['Patient Fall', 'Med Error (Near Miss)', 'Equipment Failure', 'Patient Fall', 'Aggressive Behavior'];
        const statuses = ['Investigating', 'Closed', 'Closed', 'Investigating', 'Closed'];
        return { incidentid: 'INC-' + (4001 + i), patientstaffinvolved: names[i], eventtype: types[i], severity: 'Low', reportedby: 'Nurse Joy', status: statuses[i] };
      }),
  },
  "/nurse/emergency/code-blue": {
    ui: 4,
    title: "Code Blue Log", description: "Documentation of cardiac/respiratory arrest events.",
    stats: [{ label: "Codes This Month", color: "text-blue-400", value: "4" }, { label: "ROSC Achieved", color: "text-emerald-400", value: "3" }, { label: "Active Codes", color: "text-emerald-400", value: "0" }],
    columns: [["Code ID", "codeid"], ["Patient Name", "patientname"], ["Location", "location"], ["Code Start", "codestart"], ["Code End", "codeend"]],
    badge: ["Status", "status", {"ROSC":"emerald","Deceased":"gray","Active Code":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['John Doe', 'Jane Smith', 'Alice Johnson', 'Robert Brown', 'Emily Davis'];
        const locs = ['ER Resus', 'ICU-3', 'General Ward', 'ICU-1', 'ER Triage'];
        const statuses = ['ROSC', 'Deceased', 'ROSC', 'ROSC', 'Active Code'];
        return { codeid: 'CDB-' + (2001 + i), patientname: names[i], location: locs[i], codestart: '14:20', codeend: '14:45', status: statuses[i] };
      }),
  },
  "/nurse/emergency/cpr": {
    ui: 4,
    title: "CPR/Resus Records", description: "Detailed logs of compressions, shocks, and meds during a code.",
    stats: [{ label: "Records Pending Sign", color: "text-amber-400", value: "1" }, { label: "Signed", color: "text-emerald-400", value: "14" }, { label: "Audited", color: "text-blue-400", value: "10" }],
    columns: [["Record ID", "recordid"], ["Code ID", "codeid"], ["Recorder", "recorder"], ["Total Shocks", "totalshocks"], ["Epinephrine Given", "epinephrinegiven"]],
    badge: ["Status", "status", {"Signed":"emerald","Pending Sign":"gray","Audited":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Signed', 'Pending Sign', 'Signed', 'Audited', 'Signed'];
        return { recordid: 'CPR-' + (3001 + i), codeid: 'CDB-' + (2000 + i), recorder: 'Nurse Joy', totalshocks: (1 + i), epinephrinegiven: (2 + i) + ' doses', status: statuses[i] };
      }),
  },
  "/nurse/emergency/medication": {
    ui: 4,
    title: "ER Crash Cart/Meds", description: "Usage logs and inventory checks for emergency medications.",
    stats: [{ label: "Carts Checked", color: "text-emerald-400", value: "5/5" }, { label: "Restock Required", color: "text-amber-400", value: "1" }, { label: "Expired Items", color: "text-emerald-400", value: "0" }],
    columns: [["Check ID", "checkid"], ["Cart Location", "cartlocation"], ["Checked By", "checkedby"], ["Missing/Used Items", "missinguseditems"], ["Last Checked", "lastchecked"]],
    badge: ["Status", "status", {"Secure":"emerald","Restock Required":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const locs = ['ER Main', 'ER Trauma', 'ICU 1', 'ICU 2', 'Ward A'];
        const miss = ['None', 'Epinephrine (2)', 'None', 'None', 'Defib Pads'];
        const statuses = ['Secure', 'Restock Required', 'Secure', 'Secure', 'Restock Required'];
        return { checkid: 'CRT-' + (4001 + i), cartlocation: locs[i], checkedby: 'Nurse Smith', missinguseditems: miss[i], lastchecked: '07:00 AM', status: statuses[i] };
      }),
  },
  "/nurse/emergency/patients": {
    ui: 4,
    title: "ER Patients (Nurse View)", description: "Triage queue and active ER patients requiring nursing care.",
    stats: [{ label: "My ER Patients", color: "text-blue-400", value: "6" }, { label: "Critical (Red)", color: "text-red-500", value: "1" }, { label: "Waiting Triage", color: "text-amber-400", value: "3" }],
    columns: [["ER ID", "erid"], ["Patient Name", "patientname"], ["Triage Priority", "triagepriority"], ["Assigned Bed", "assignedbed"], ["Primary Complaint", "primarycomplaint"]],
    badge: ["Status", "status", {"Resuscitation":"amber","Stable":"emerald","Stabilizing":"red","Waiting":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Clark Kent', 'Bruce Wayne', 'Diana Prince', 'Barry Allen', 'Hal Jordan'];
        const pris = ['Level 1', 'Level 3', 'Level 2', 'Level 4', 'Level 3'];
        const beds = ['Resus-1', 'Bed-4', 'Bed-2', 'Waiting Room', 'Bed-6'];
        const statuses = ['Resuscitation', 'Stable', 'Stabilizing', 'Waiting', 'Stable'];
        return { erid: 'ER-' + (1001 + i), patientname: names[i], triagepriority: pris[i], assignedbed: beds[i], primarycomplaint: 'Trauma/Chest Pain', status: statuses[i] };
      }),
  },
  "/nurse/medication/blood": {
    ui: 4,
    title: "Blood Transfusions", description: "Specialized log for monitoring blood product transfusions.",
    stats: [{ label: "Active Transfusions", color: "text-blue-400", value: "2" }, { label: "Reactions", color: "text-emerald-400", value: "0" }, { label: "Completed", color: "text-emerald-400", value: "4" }],
    columns: [["Transfusion ID", "transfusionid"], ["Patient Name", "patientname"], ["Product/Group", "productgroup"], ["Start Time", "starttime"], ["Vitals Checked", "vitalschecked"]],
    badge: ["Status", "status", {"Running":"amber","Completed":"emerald","Awaiting Blood":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Alice Wonderland', 'Bob Builder', 'Charlie Brown', 'Daisy Duck', 'Eve Adams'];
        const statuses = ['Running', 'Completed', 'Awaiting Blood', 'Running', 'Completed'];
        return { transfusionid: 'BLD-' + (20001 + i), patientname: names[i], productgroup: 'PRBC / O+', starttime: '12:00 PM', vitalschecked: 'Q15M', status: statuses[i] };
      }),
  },
  "/nurse/medication/history": {
    ui: 4,
    title: "Medication History", description: "Comprehensive record of all administered medications.",
    stats: [{ label: "Logs Today", color: "text-blue-400", value: "450" }, { label: "Dispense Errors", color: "text-emerald-400", value: "0" }, { label: "PRN Total", color: "text-gray-400", value: "24" }],
    columns: [["Log ID", "logid"], ["Patient Name", "patientname"], ["Medication", "medication"], ["Dose Given", "dosegiven"], ["Time", "time"]],
    badge: ["Status", "status", {"Administered":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Tony Stark', 'Steve Rogers', 'Natasha Romanoff', 'Bruce Banner', 'Clint Barton'];
        const statuses = ['Administered', 'Administered', 'Administered', 'Administered', 'Administered'];
        return { logid: 'MHX-' + (30001 + i), patientname: names[i], medication: 'Paracetamol', dosegiven: '500mg', time: '08:00 AM', status: statuses[i] };
      }),
  },
  "/nurse/medication/injections": {
    ui: 4,
    title: "Injection Log", description: "Track IM, SC, and specialized injections.",
    stats: [{ label: "Injections Today", color: "text-blue-400", value: "32" }, { label: "Insulin", color: "text-amber-400", value: "12" }, { label: "Vaccines", color: "text-emerald-400", value: "5" }],
    columns: [["Log ID", "logid"], ["Patient Name", "patientname"], ["Injection Name", "injectionname"], ["Site", "site"], ["Administered By", "administeredby"]],
    badge: ["Status", "status", {"Given":"emerald","Scheduled":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Michael Scott', 'Jim Halpert', 'Pam Beesly', 'Dwight Schrute', 'Stanley Hudson'];
        const statuses = ['Given', 'Given', 'Scheduled', 'Given', 'Given'];
        return { logid: 'INJ-' + (10001 + i), patientname: names[i], injectionname: 'Insulin Aspart', site: 'Abdomen', administeredby: 'Nurse Joy', status: statuses[i] };
      }),
  },
  "/nurse/medication/iv-fluids": {
    ui: 4,
    title: "IV Fluids Tracking", description: "Manage IV drips, flow rates, and volume infused.",
    stats: [{ label: "Active Drips", color: "text-blue-400", value: "8" }, { label: "Completing Soon", color: "text-amber-400", value: "2" }, { label: "Completed", color: "text-emerald-400", value: "12" }],
    columns: [["IV ID", "ivid"], ["Patient Name", "patientname"], ["Fluid Type", "fluidtype"], ["Rate (ml/hr)", "ratemlhr"], ["Vol Infused", "volinfused"]],
    badge: ["Status", "status", {"Running":"amber","Completed":"emerald","Paused":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Clark Kent', 'Bruce Wayne', 'Diana Prince', 'Barry Allen', 'Hal Jordan'];
        const statuses = ['Running', 'Completed', 'Running', 'Paused', 'Running'];
        return { ivid: 'IV-' + (9001 + i), patientname: names[i], fluidtype: 'Normal Saline 0.9%', ratemlhr: '100', volinfused: '450/1000', status: statuses[i] };
      }),
  },
  "/nurse/medication/mar": {
    ui: 4,
    title: "MAR Sheet", description: "Medication Administration Record for detailed logging.",
    stats: [{ label: "Active MARs", color: "text-blue-400", value: "24" }, { label: "PRN Meds Given", color: "text-amber-400", value: "4" }, { label: "Signatures Pending", color: "text-red-400", value: "2" }],
    columns: [["MAR ID", "marid"], ["Patient Name", "patientname"], ["Drug Name", "drugname"], ["Dose/Freq", "dosefreq"], ["Last Given", "lastgiven"]],
    badge: ["Status", "status", {"Active":"emerald","Discontinued":"gray","Sign Pending":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Arthur Curry', 'Barry Allen', 'Victor Stone', 'Diana Prince', 'Bruce Wayne'];
        const statuses = ['Active', 'Active', 'Discontinued', 'Active', 'Sign Pending'];
        return { marid: 'MAR-' + (8001 + i), patientname: names[i], drugname: 'Lisinopril', dosefreq: '10mg OD', lastgiven: '08:00 AM', status: statuses[i] };
      }),
  },
  "/nurse/medication/missed": {
    ui: 4,
    title: "Missed Medications", description: "Log and review medications missed or refused by patients.",
    stats: [{ label: "Missed Today", color: "text-red-400", value: "3" }, { label: "Refused by Patient", color: "text-amber-400", value: "2" }, { label: "Doctor Notified", color: "text-emerald-400", value: "3" }],
    columns: [["Log ID", "logid"], ["Patient Name", "patientname"], ["Medication", "medication"], ["Scheduled Time", "scheduledtime"], ["Reason", "reason"]],
    badge: ["Status", "status", {"Notified":"emerald","Rescheduled":"amber","Pending Stock":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Peter Parker', 'Mary Jane', 'Harry Osborn', 'Gwen Stacy', 'Miles Morales'];
        const reasons = ['Patient Refused', 'NPO Status', 'Patient Sleeping', 'Stock Unavailable', 'Patient Refused'];
        const statuses = ['Notified', 'Notified', 'Rescheduled', 'Pending Stock', 'Notified'];
        return { logid: 'MSD-' + (40001 + i), patientname: names[i], medication: 'Vitamins', scheduledtime: '09:00 AM', reason: reasons[i], status: statuses[i] };
      }),
  },
  "/nurse/medication/schedule": {
    ui: 4,
    title: "Medication Schedule", description: "Upcoming medication rounds and timings.",
    stats: [{ label: "Meds Due Next Hour", color: "text-amber-400", value: "12" }, { label: "Administered Today", color: "text-emerald-400", value: "84" }, { label: "Overdue", color: "text-emerald-400", value: "0" }],
    columns: [["Task ID", "taskid"], ["Time Due", "timedue"], ["Patient Name", "patientname"], ["Medication", "medication"], ["Route", "route"]],
    badge: ["Status", "status", {"Due":"amber","Administered":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const names = ['Peter Parker', 'Mary Jane', 'Harry Osborn', 'Gwen Stacy', 'Miles Morales'];
        const meds = ['Amoxicillin', 'Paracetamol', 'IV Fluids', 'Insulin', 'Aspirin'];
        const statuses = ['Due', 'Administered', 'Due', 'Due', 'Administered'];
        return { taskid: 'MED-' + (7001 + i), timedue: '14:00', patientname: names[i], medication: meds[i], route: 'Oral', status: statuses[i] };
      }),
  },
};

export default pages;
