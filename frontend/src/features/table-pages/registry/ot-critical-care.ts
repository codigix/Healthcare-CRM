import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/ot/anesthesia/assessment": {
    ui: 5,
    title: "Intra-Op Anesthesia Assessment", description: "Continuous logging of patient condition and depth of anesthesia.",
    stats: [{ label: "General Anesthesia", color: "text-blue-400", value: "12" }, { label: "Regional/Spinal", color: "text-emerald-400", value: "4" }, { label: "MAC/Sedation", color: "text-amber-400", value: "2" }],
    columns: [["Log ID", "logid"], ["Surgery ID", "surgeryid"], ["Anesthesia Type", "anesthesiatype"], ["Airway Device", "airwaydevice"], ["BIS Index", "bisindex"]],
    badge: ["Status", "status", {"Active":"amber","Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['General (GA)', 'Spinal', 'Epidural', 'GA', 'MAC'];
        const statuses = ['Active', 'Completed', 'Active', 'Completed', 'Active'];
        return { logid: 'ANE-' + (1001 + i), surgeryid: 'SUR-' + (1000 + i), anesthesiatype: types[i], airwaydevice: 'Endotracheal Tube', bisindex: '45-60', status: statuses[i] };
      }),
  },
  "/ot/anesthesia/medication": {
    ui: 5,
    title: "Anesthesia Medication Log", description: "Exact timestamps and dosages of anesthetics and emergency drugs given.",
    stats: [{ label: "Total Drugs Logged", color: "text-blue-400", value: "145" }, { label: "Narcotics Checked", color: "text-emerald-400", value: "100%" }, { label: "Emergency Drugs Used", color: "text-red-400", value: "1" }],
    columns: [["Med Log ID", "medlogid"], ["Surgery ID", "surgeryid"], ["Drug Name", "drugname"], ["Dose", "dose"], ["Time Administered", "timeadministered"]],
    badge: ["Status", "status", {"Administered":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const drugs = ['Propofol', 'Rocuronium', 'Fentanyl', 'Ephedrine', 'Neostigmine'];
        return { medlogid: 'AML-' + (3001 + i), surgeryid: 'SUR-1001', drugname: drugs[i], dose: (10 * (i + 1)) + ' mg', timeadministered: '08:' + (15 + i * 10) + ' AM', status: 'Administered' };
      }),
  },
  "/ot/anesthesia/monitoring": {
    ui: 5,
    title: "Intraoperative Monitoring", description: "Automated vitals data capture (HR, BP, SpO2, EtCO2) from monitors.",
    stats: [{ label: "Connected Monitors", color: "text-emerald-400", value: "8/8" }, { label: "Alarms Triggered", color: "text-red-400", value: "2" }, { label: "Data Integrity", color: "text-blue-400", value: "99.9%" }],
    columns: [["Monitor ID", "monitorid"], ["OT Room", "otroom"], ["Avg HR", "avghr"], ["Avg MAP", "avgmap"], ["EtCO2 Range", "etco2range"]],
    badge: ["Status", "status", {"Stable":"emerald","Alarm (BP Drop)":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Stable', 'Stable', 'Alarm (BP Drop)', 'Stable', 'Stable'];
        return { monitorid: 'MON-' + (4001 + i), otroom: 'OT ' + (1 + i), avghr: '75 bpm', avgmap: '85 mmHg', etco2range: '35-40 mmHg', status: statuses[i] };
      }),
  },
  "/ot/anesthesia/plan": {
    ui: 5,
    title: "Anesthesia Plan", description: "Pre-defined protocols for drug administration and pain management.",
    stats: [{ label: "Plans Created", color: "text-blue-400", value: "18" }, { label: "Approved", color: "text-emerald-400", value: "18" }, { label: "Deviations", color: "text-emerald-400", value: "0" }],
    columns: [["Plan ID", "planid"], ["Patient Name", "patientname"], ["Induction Agents", "inductionagents"], ["Maintenance", "maintenance"], ["Analgesia Plan", "analgesiaplan"]],
    badge: ["Status", "status", {"Approved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { planid: 'APL-' + (2001 + i), patientname: 'Patient ' + (i + 1), inductionagents: 'Propofol, Fentanyl', maintenance: 'Desflurane', analgesiaplan: 'IV Paracetamol, Morphine', status: 'Approved' };
      }),
  },
  "/ot/anesthesia/recovery": {
    ui: 5,
    title: "Extubation & Handover", description: "Reversal of anesthesia, extubation notes, and handover to PACU.",
    stats: [{ label: "Handovers Today", color: "text-blue-400", value: "10" }, { label: "Delayed Emergence", color: "text-emerald-400", value: "0" }, { label: "Re-intubations", color: "text-emerald-400", value: "0" }],
    columns: [["Handover ID", "handoverid"], ["Patient Name", "patientname"], ["Extubation Time", "extubationtime"], ["Aldrete Score", "aldretescore"], ["Handover To", "handoverto"]],
    badge: ["Status", "status", {"Completed":"emerald","In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Completed', 'Completed', 'In Progress', 'Completed', 'Completed'];
        return { handoverid: 'HND-' + (5001 + i), patientname: 'Patient ' + (i + 1), extubationtime: '12:30 PM', aldretescore: '8/10', handoverto: 'PACU Nurse', status: statuses[i] };
      }),
  },
  "/ot/blood/cross-match": {
    ui: 5,
    title: "Cross Match Status", description: "Live view of cross-matching progress for reserved units.",
    stats: [{ label: "Samples in Lab", color: "text-amber-400", value: "4" }, { label: "Matches Found", color: "text-emerald-400", value: "6" }, { label: "Antibody Screen Pos", color: "text-emerald-400", value: "0" }],
    columns: [["Patient ID", "patientid"], ["Patient Name", "patientname"], ["Blood Group", "bloodgroup"], ["Sample Status", "samplestatus"], ["Cross-match Result", "crossmatchresult"]],
    badge: ["Status", "status", {"In Progress":"amber","Compatible":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['In Progress', 'Compatible', 'Compatible', 'In Progress', 'Compatible'];
        return { patientid: 'PAT-' + (2001 + i), patientname: 'Patient ' + (i + 1), bloodgroup: 'A+', samplestatus: 'Received', crossmatchresult: statuses[i] === 'Compatible' ? 'Match Found' : 'Pending', status: statuses[i] };
      }),
  },
  "/ot/blood/issue": {
    ui: 5,
    title: "Blood Issue Log", description: "Units received in the OT/ICU fridge and ready for transfusion.",
    stats: [{ label: "Units in Fridge", color: "text-blue-400", value: "10" }, { label: "Used Today", color: "text-emerald-400", value: "12" }, { label: "Returned to BB", color: "text-amber-400", value: "1" }],
    columns: [["Unit ID", "unitid"], ["Patient Name", "patientname"], ["Component", "component"], ["Received By", "receivedby"], ["Expiry Date", "expirydate"]],
    badge: ["Status", "status", {"In Fridge":"blue","Transfusing":"amber","Transfused":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['In Fridge', 'Transfusing', 'Transfused', 'In Fridge', 'Transfused'];
        return { unitid: 'UNT-' + (3001 + i), patientname: 'Patient ' + (i + 1), component: 'PRBC', receivedby: 'Nurse Lisa', expirydate: '31 Jul 2026', status: statuses[i] };
      }),
  },
  "/ot/blood/requests": {
    ui: 5,
    title: "Blood Requests Tracking", description: "Monitor the status of blood requests made to the blood bank.",
    stats: [{ label: "Active Requests", color: "text-blue-400", value: "8" }, { label: "STAT/Emergency", color: "text-red-400", value: "2" }, { label: "Fulfilled", color: "text-emerald-400", value: "15" }],
    columns: [["Req ID", "reqid"], ["Patient Name", "patientname"], ["Component", "component"], ["Urgency", "urgency"], ["Time Requested", "timerequested"]],
    badge: ["Status", "status", {"Processing":"amber","Reserved":"amber","Issued":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const urgencies = ['Routine', 'STAT', 'Routine', 'Urgent', 'Routine'];
        const statuses = ['Processing', 'Processing', 'Reserved', 'Issued', 'Processing'];
        return { reqid: 'REQ-' + (1001 + i), patientname: 'Patient ' + (i + 1), component: 'PRBC', urgency: urgencies[i], timerequested: '10:00 AM', status: statuses[i] };
      }),
  },
  "/ot/blood/transfusion": {
    ui: 5,
    title: "Transfusion Monitoring", description: "Logging of transfusion vitals, double checks, and adverse reactions.",
    stats: [{ label: "Active Transfusions", color: "text-amber-400", value: "3" }, { label: "Completed", color: "text-emerald-400", value: "8" }, { label: "Reactions", color: "text-emerald-400", value: "0" }],
    columns: [["Transfusion ID", "transfusionid"], ["Patient Name", "patientname"], ["Unit ID", "unitid"], ["Start Time", "starttime"], ["15-min Check", "15mincheck"]],
    badge: ["Status", "status", {"In Progress":"amber","Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['In Progress', 'Completed', 'In Progress', 'Completed', 'Completed'];
        return { transfusionid: 'TRN-' + (4001 + i), patientname: 'Patient ' + (i + 1), unitid: 'UNT-' + (3001 + i), starttime: '11:00 AM', '15mincheck': 'Stable (BP 120/80)', status: statuses[i] };
      }),
  },
  "/ot/cssd/autoclave": {
    ui: 5,
    title: "Autoclave Cycle Log", description: "Validation logs (Bowie-Dick, Biological indicators) for sterilizers.",
    stats: [{ label: "Cycles Today", color: "text-blue-400", value: "8" }, { label: "Passed", color: "text-emerald-400", value: "8" }, { label: "Failed/Aborted", color: "text-emerald-400", value: "0" }],
    columns: [["Cycle ID", "cycleid"], ["Machine", "machine"], ["Load Type", "loadtype"], ["Temp/Pressure", "temppressure"], ["Validation Test", "validationtest"]],
    badge: ["Status", "status", {"Completed (Passed)":"emerald","Running":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Completed (Passed)', 'Running', 'Completed (Passed)', 'Completed (Passed)', 'Running'];
        return { cycleid: 'CYC-' + (4001 + i), machine: 'Autoclave ' + (i % 2 + 1), loadtype: 'Mixed Instruments', temppressure: '134°C / 2.1 bar', validationtest: 'Bowie-Dick Pass', status: statuses[i] };
      }),
  },
  "/ot/cssd/inventory": {
    ui: 5,
    title: "Instrument Inventory", description: "Master inventory of surgical instruments and their condition.",
    stats: [{ label: "Total Instruments", color: "text-blue-400", value: "2,500" }, { label: "Sent for Repair", color: "text-amber-400", value: "15" }, { label: "Condemned", color: "text-red-400", value: "5" }],
    columns: [["Instrument ID", "instrumentid"], ["Name", "name"], ["Category", "category"], ["Quantity", "quantity"], ["Condition", "condition"]],
    badge: ["Status", "status", {"Available":"blue","In Use":"blue","In CSSD":"gray","Repair":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Available', 'In Use', 'In CSSD', 'Repair', 'Available'];
        return { instrumentid: 'INS-' + (2001 + i), name: 'Scalpel Handle #3', category: 'General', quantity: '50', condition: statuses[i] === 'Repair' ? 'Blunt/Damaged' : 'Good', status: statuses[i] };
      }),
  },
  "/ot/cssd/packs": {
    ui: 5,
    title: "Sterile Packs Management", description: "Assembly and tracking of sterile trays and linen packs.",
    stats: [{ label: "Sterile Packs Ready", color: "text-emerald-400", value: "120" }, { label: "Expiring Soon", color: "text-amber-400", value: "10" }, { label: "Expired", color: "text-emerald-400", value: "0" }],
    columns: [["Pack ID", "packid"], ["Pack Type", "packtype"], ["Assembly Date", "assemblydate"], ["Expiry Date", "expirydate"], ["Location", "location"]],
    badge: ["Status", "status", {"Available (Sterile)":"blue","Expiring Soon":"amber","In Use":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['C-Section Tray', 'Orthopedic Tray', 'Linen Pack (Large)', 'Basic Dressing Pack', 'Craniotomy Set'];
        const statuses = ['Available (Sterile)', 'Available (Sterile)', 'Expiring Soon', 'In Use', 'Available (Sterile)'];
        return { packid: 'PCK-' + (3001 + i), packtype: types[i], assemblydate: '01 Jul 2026', expirydate: '30 Jul 2026', location: 'CSSD Store', status: statuses[i] };
      }),
  },
  "/ot/cssd/sterilization": {
    ui: 5,
    title: "Instrument Sterilization", description: "Central Sterile Services Department (CSSD) processing and decontamination.",
    stats: [{ label: "Sets in Process", color: "text-amber-400", value: "14" }, { label: "Sterilized Today", color: "text-emerald-400", value: "45" }, { label: "Rejected/Damaged", color: "text-red-400", value: "1" }],
    columns: [["Batch ID", "batchid"], ["Instrument Set", "instrumentset"], ["Received From", "receivedfrom"], ["Cleaning Method", "cleaningmethod"], ["Technician", "technician"]],
    badge: ["Status", "status", {"Washing":"amber","Ultrasonic Cleaning":"amber","Packing":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Washing', 'Ultrasonic Cleaning', 'Packing', 'Washing', 'Packing'];
        return { batchid: 'CSSD-' + (1001 + i), instrumentset: 'General Surgery Tray', receivedfrom: 'OT ' + (1 + i), cleaningmethod: 'Automated Washer', technician: 'Tech Mark', status: statuses[i] };
      }),
  },
  "/ot/cssd/tracking": {
    ui: 5,
    title: "OT Instrument Tracking", description: "Barcode/RFID tracking of instruments from CSSD to OT and back.",
    stats: [{ label: "Sets in OT", color: "text-amber-400", value: "12" }, { label: "Returned to CSSD", color: "text-blue-400", value: "18" }, { label: "Missing Items", color: "text-emerald-400", value: "0" }],
    columns: [["Set ID", "setid"], ["Set Name", "setname"], ["Checked Out To", "checkedoutto"], ["Time Out", "timeout"], ["Time In", "timein"]],
    badge: ["Status", "status", {"In OT":"amber","Returned":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['In OT', 'Returned', 'In OT', 'Returned', 'Returned'];
        return { setid: 'SET-' + (5001 + i), setname: 'CABG Tray', checkedoutto: 'OT ' + (1 + i), timeout: '08:00 AM', timein: statuses[i] === 'Returned' ? '14:00 PM' : '-', status: statuses[i] };
      }),
  },
  "/ot/discharge/critical": {
    ui: 5,
    title: "Critical Care Summary", description: "Comprehensive medical summary detailing ICU stay, interventions, and outcomes.",
    stats: [{ label: "Summaries Generated", color: "text-blue-400", value: "45" }, { label: "Pending Sign-off", color: "text-amber-400", value: "4" }, { label: "Sent to Records", color: "text-emerald-400", value: "41" }],
    columns: [["Summary ID", "summaryid"], ["Patient Name", "patientname"], ["Admission Date", "admissiondate"], ["Discharge Date", "dischargedate"], ["Author", "author"]],
    badge: ["Status", "status", {"Signed & Sent":"emerald","Draft":"amber","Pending Sign-off":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Signed & Sent', 'Draft', 'Signed & Sent', 'Pending Sign-off', 'Signed & Sent'];
        return { summaryid: 'CCS-' + (3001 + i), patientname: 'Patient ' + (i + 1), admissiondate: '01 Jul 2026', dischargedate: '05 Jul 2026', author: 'Dr. Resident', status: statuses[i] };
      }),
  },
  "/ot/discharge/icu": {
    ui: 5,
    title: "ICU Discharge", description: "Medical clearance and final summaries for leaving the intensive care unit.",
    stats: [{ label: "Discharges Today", color: "text-blue-400", value: "5" }, { label: "Pending Summaries", color: "text-amber-400", value: "2" }, { label: "Mortality (Month)", color: "text-gray-400", value: "2" }],
    columns: [["Discharge ID", "dischargeid"], ["Patient Name", "patientname"], ["LOS (Days)", "losdays"], ["Discharging Doctor", "dischargingdoctor"], ["Destination", "destination"]],
    badge: ["Status", "status", {"Discharged":"emerald","Summary Pending":"amber","Closed":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const destinations = ['General Ward', 'Home', 'Rehab Facility', 'General Ward', 'Expired'];
        const statuses = ['Discharged', 'Summary Pending', 'Discharged', 'Discharged', 'Closed'];
        return { dischargeid: 'ICD-' + (1001 + i), patientname: 'Patient ' + (i + 1), losdays: (4 + i).toString(), dischargingdoctor: 'Dr. House', destination: destinations[i], status: statuses[i] };
      }),
  },
  "/ot/discharge/instructions": {
    ui: 5,
    title: "Follow-up Instructions", description: "Post-op wound care, medications, and follow-up appointment schedules.",
    stats: [{ label: "Instructions Issued", color: "text-blue-400", value: "15" }, { label: "Appointments Booked", color: "text-emerald-400", value: "15" }, { label: "Translations Used", color: "text-gray-400", value: "2" }],
    columns: [["Patient Name", "patientname"], ["Procedure/ICU", "procedureicu"], ["Medications Prescribed", "medicationsprescribed"], ["Follow-up Date", "followupdate"], ["Dietary Advice", "dietaryadvice"]],
    badge: ["Status", "status", {"Issued":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { patientname: 'Patient ' + (i + 1), procedureicu: 'Appendectomy', medicationsprescribed: 'Antibiotics, Analgesics', followupdate: '15 Jul 2026', dietaryadvice: 'Soft Diet', status: 'Issued' };
      }),
  },
  "/ot/discharge/ot": {
    ui: 5,
    title: "Day Care Surgery Discharge", description: "Discharge summaries for ambulatory/day care surgical patients.",
    stats: [{ label: "Day Care Surgeries", color: "text-blue-400", value: "12" }, { label: "Discharged", color: "text-emerald-400", value: "10" }, { label: "Admitted (Complication)", color: "text-emerald-400", value: "0" }],
    columns: [["Discharge ID", "dischargeid"], ["Patient Name", "patientname"], ["Procedure", "procedure"], ["Recovery Score", "recoveryscore"], ["Companion Verified", "companionverified"]],
    badge: ["Status", "status", {"Discharged":"emerald","Pending Vitals":"amber","Pending Companion":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Discharged', 'Pending Vitals', 'Discharged', 'Discharged', 'Pending Companion'];
        return { dischargeid: 'OTD-' + (2001 + i), patientname: 'Patient ' + (i + 1), procedure: 'Cataract Surgery', recoveryscore: '9/10', companionverified: 'Yes (Spouse)', status: statuses[i] };
      }),
  },
  "/ot/icu/ccu-patients": {
    ui: 5,
    title: "Coronary Care Unit (CCU)", description: "Dashboard for cardiac emergencies, MIs, and post-CABG patients.",
    stats: [{ label: "Occupied Beds", color: "text-amber-400", value: "8/10" }, { label: "Cath Lab Transfers", color: "text-blue-400", value: "2" }, { label: "Arrhythmia Alerts", color: "text-red-400", value: "1" }],
    columns: [["Bed ID", "bedid"], ["Patient Name", "patientname"], ["Cardiac Event", "cardiacevent"], ["Intervention", "intervention"], ["Rhythm", "rhythm"]],
    badge: ["Status", "status", {"Critical":"red","Stable":"emerald","Improving":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const events = ['STEMI', 'NSTEMI', 'Post-CABG', 'Heart Failure', 'Arrhythmia'];
        const statuses = ['Critical', 'Stable', 'Stable', 'Critical', 'Improving'];
        return { bedid: 'CCU-' + (1 + i), patientname: 'Patient ' + (10 + i), cardiacevent: events[i], intervention: 'PCI to LAD', rhythm: 'Sinus Tachycardia', status: statuses[i] };
      }),
  },
  "/ot/icu/hdu-patients": {
    ui: 5,
    title: "High Dependency Unit (HDU)", description: "Step-down unit for patients requiring close monitoring but not ICU level care.",
    stats: [{ label: "Occupied Beds", color: "text-blue-400", value: "10/12" }, { label: "Ready for Ward", color: "text-emerald-400", value: "5" }, { label: "Deteriorating", color: "text-emerald-400", value: "0" }],
    columns: [["Bed ID", "bedid"], ["Patient Name", "patientname"], ["Transferred From", "transferredfrom"], ["Monitoring Level", "monitoringlevel"], ["Expected Ward Transfer", "expectedwardtransfer"]],
    badge: ["Status", "status", {"Ready for Ward":"emerald","Monitoring":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Ready for Ward', 'Monitoring', 'Monitoring', 'Ready for Ward', 'Monitoring'];
        return { bedid: 'HDU-' + (1 + i), patientname: 'Patient ' + (40 + i), transferredfrom: 'ICU', monitoringlevel: 'Continuous Vitals', expectedwardtransfer: 'Today', status: statuses[i] };
      }),
  },
  "/ot/icu/micu-patients": {
    ui: 5,
    title: "Medical ICU (MICU)", description: "Dashboard for severe medical conditions (sepsis, ARDS, DKA).",
    stats: [{ label: "Occupied Beds", color: "text-red-400", value: "14/15" }, { label: "Septic Shock", color: "text-red-400", value: "4" }, { label: "Improving", color: "text-emerald-400", value: "6" }],
    columns: [["Bed ID", "bedid"], ["Patient Name", "patientname"], ["Primary System", "primarysystem"], ["SOFA Score", "sofascore"], ["Inotropes", "inotropes"]],
    badge: ["Status", "status", {"Critical":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const systems = ['Respiratory', 'Renal', 'Neurological', 'Cardiovascular', 'Hepatic'];
        return { bedid: 'MICU-' + (1 + i), patientname: 'Patient ' + (30 + i), primarysystem: systems[i], sofascore: (4 + i).toString(), inotropes: i % 2 === 0 ? 'Noradrenaline' : 'None', status: 'Critical' };
      }),
  },
  "/ot/icu/nicu-patients": {
    ui: 5,
    title: "Neonatal ICU (NICU)", description: "Monitoring for premature and critically ill newborns.",
    stats: [{ label: "Neonates", color: "text-blue-400", value: "12" }, { label: "On Ventilator", color: "text-amber-400", value: "4" }, { label: "Ready to Step-down", color: "text-emerald-400", value: "2" }],
    columns: [["Incubator ID", "incubatorid"], ["Neonate Name", "neonatename"], ["Gestational Age", "gestationalage"], ["Birth Weight", "birthweight"], ["Respiratory Support", "respiratorysupport"]],
    badge: ["Status", "status", {"Stable":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const supports = ['CPAP', 'Mechanical Vent', 'Room Air', 'High Flow O2', 'CPAP'];
        return { incubatorid: 'NICU-' + (1 + i), neonatename: 'Baby of Smith', gestationalage: '32 Weeks', birthweight: '1.5 kg', respiratorysupport: supports[i], status: 'Stable' };
      }),
  },
  "/ot/icu/picu-patients": {
    ui: 5,
    title: "Pediatric ICU (PICU)", description: "Intensive care dashboard for critically ill children.",
    stats: [{ label: "Occupied Beds", color: "text-amber-400", value: "6/8" }, { label: "High PEWS Alerts", color: "text-red-400", value: "1" }, { label: "Stable", color: "text-emerald-400", value: "5" }],
    columns: [["Bed ID", "bedid"], ["Patient Name", "patientname"], ["Age", "age"], ["Diagnosis", "diagnosis"], ["PEWS Score", "pewsscore"]],
    badge: ["Status", "status", {"Stable":"emerald","Deteriorating":"red","Improving":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Stable', 'Stable', 'Deteriorating', 'Improving', 'Stable'];
        return { bedid: 'PICU-' + (1 + i), patientname: 'Child ' + (i + 1), age: (2 + i) + ' Years', diagnosis: 'Pneumonia', pewsscore: statuses[i] === 'Deteriorating' ? '6' : '2', status: statuses[i] };
      }),
  },
  "/ot/icu/sicu-patients": {
    ui: 5,
    title: "Surgical ICU (SICU)", description: "Post-operative critical care and trauma recovery monitoring.",
    stats: [{ label: "Occupied Beds", color: "text-blue-400", value: "10/12" }, { label: "Ventilated", color: "text-amber-400", value: "3" }, { label: "Discharge Planned", color: "text-emerald-400", value: "4" }],
    columns: [["Bed ID", "bedid"], ["Patient Name", "patientname"], ["Surgical Procedure", "surgicalprocedure"], ["Post-Op Day", "postopday"], ["Drain Output", "drainoutput"]],
    badge: ["Status", "status", {"Stable":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { bedid: 'SICU-' + (1 + i), patientname: 'Patient ' + (20 + i), surgicalprocedure: 'Whipple Procedure', postopday: 'POD ' + (1 + i), drainoutput: (50 + i * 20) + ' ml', status: 'Stable' };
      }),
  },
  "/ot/operation-theatre/active": {
    ui: 5,
    title: "Active Surgeries Dashboard", description: "Real-time monitoring of currently ongoing operations and their phases.",
    stats: [{ label: "Active Rooms", color: "text-blue-400", value: "5/8" }, { label: "Overtime Surgeries", color: "text-red-400", value: "1" }, { label: "Closing Phase", color: "text-emerald-400", value: "2" }],
    columns: [["OT Room", "otroom"], ["Surgery Phase", "surgeryphase"], ["Time Elapsed", "timeelapsed"], ["Surgeon", "surgeon"], ["Anesthetist", "anesthetist"]],
    badge: ["Status", "status", {"Ongoing":"amber","Prolonged":"red","Finishing":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const phases = ['Induction', 'Incision', 'Main Procedure', 'Closure', 'Extubation'];
        const statuses = ['Ongoing', 'Ongoing', 'Prolonged', 'Ongoing', 'Finishing'];
        return { otroom: 'OT ' + (1 + i), surgeryphase: phases[i], timeelapsed: (30 + i * 45) + ' mins', surgeon: 'Dr. Grey', anesthetist: 'Dr. Sleep', status: statuses[i] };
      }),
  },
  "/ot/operation-theatre/allocation": {
    ui: 5,
    title: "OT Allocation & Staffing", description: "Assignment of nurses, scrub techs, and support staff to specific rooms.",
    stats: [{ label: "Staff on Duty", color: "text-blue-400", value: "24" }, { label: "Rooms Fully Staffed", color: "text-emerald-400", value: "8/8" }, { label: "Relief Needed", color: "text-amber-400", value: "2" }],
    columns: [["OT Room", "otroom"], ["Scrub Nurse", "scrubnurse"], ["Circulating Nurse", "circulatingnurse"], ["Technician", "technician"], ["Shift", "shift"]],
    badge: ["Status", "status", {"Assigned":"emerald","Relief Req":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Assigned', 'Assigned', 'Relief Req', 'Assigned', 'Assigned'];
        return { otroom: 'OT ' + (1 + i), scrubnurse: 'Nurse ' + (i + 1), circulatingnurse: 'Nurse ' + (i + 6), technician: 'Tech ' + (i + 1), shift: 'Morning', status: statuses[i] };
      }),
  },
  "/ot/operation-theatre/checklist": {
    ui: 5,
    title: "WHO Surgical Safety Checklist", description: "Sign In, Time Out, and Sign Out verification logs.",
    stats: [{ label: "Compliance Rate", color: "text-emerald-400", value: "100%" }, { label: "Pending Time Out", color: "text-amber-400", value: "1" }, { label: "Completed Today", color: "text-blue-400", value: "10" }],
    columns: [["Surgery ID", "surgeryid"], ["Patient Name", "patientname"], ["Sign In", "signin"], ["Time Out", "timeout"], ["Sign Out", "signout"]],
    badge: ["Status", "status", {"Complete":"emerald","Time Out Done":"amber","Sign In Done":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Complete', 'Time Out Done', 'Sign In Done', 'Complete', 'Complete'];
        return { surgeryid: 'SUR-' + (1001 + i), patientname: 'Patient ' + (i + 1), signin: 'Verified', timeout: statuses[i] !== 'Sign In Done' ? 'Verified' : '-', signout: statuses[i] === 'Complete' ? 'Verified' : '-', status: statuses[i] };
      }),
  },
  "/ot/operation-theatre/implants": {
    ui: 5,
    title: "Implants & Consumables", description: "Tracking of surgical implants, meshes, and high-value consumables used.",
    stats: [{ label: "Implants Used", color: "text-blue-400", value: "4" }, { label: "Cost Tracked", color: "text-emerald-400", value: "$12,500" }, { label: "Wastage", color: "text-emerald-400", value: "0" }],
    columns: [["Log ID", "logid"], ["Surgery ID", "surgeryid"], ["Item Name", "itemname"], ["Lot/Serial No", "lotserialno"], ["Quantity Used", "quantityused"]],
    badge: ["Status", "status", {"Logged":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const items = ['Knee Prosthesis (Titanium)', 'Prolene Mesh 15x15', 'Bone Screws (x4)', 'Surgical Stapler', 'Pacemaker Lead'];
        const statuses = ['Logged', 'Logged', 'Logged', 'Logged', 'Logged'];
        return { logid: 'IMP-' + (2001 + i), surgeryid: 'SUR-' + (1000 + i), itemname: items[i], lotserialno: 'LOT-' + (9876 + i), quantityused: '1', status: statuses[i] };
      }),
  },
  "/ot/operation-theatre/notes": {
    ui: 5,
    title: "Intraoperative Notes", description: "Circulating nurse documentation of events, tourniquet times, and counts.",
    stats: [{ label: "Count Discrepancies", color: "text-emerald-400", value: "0" }, { label: "Notes Finalized", color: "text-blue-400", value: "8" }, { label: "Draft Notes", color: "text-amber-400", value: "3" }],
    columns: [["Note ID", "noteid"], ["Surgery ID", "surgeryid"], ["Sponge Count", "spongecount"], ["Sharp Count", "sharpcount"], ["Tourniquet Time", "tourniquettime"]],
    badge: ["Status", "status", {"Finalized":"emerald","Draft":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Finalized', 'Finalized', 'Draft', 'Finalized', 'Draft'];
        return { noteid: 'NOT-' + (3001 + i), surgeryid: 'SUR-' + (1000 + i), spongecount: 'Correct (30/30)', sharpcount: 'Correct (15/15)', tourniquettime: '45 mins', status: statuses[i] };
      }),
  },
  "/ot/operation-theatre/team": {
    ui: 5,
    title: "Surgical Team Logs", description: "Check-in and scrub times for the surgical and anesthesia teams.",
    stats: [{ label: "Active Surgeons", color: "text-blue-400", value: "6" }, { label: "Active Anesthetists", color: "text-emerald-400", value: "5" }, { label: "Total Team Hours", color: "text-gray-400", value: "142 hrs" }],
    columns: [["Team Member", "teammember"], ["Role", "role"], ["OT Room", "otroom"], ["Scrub In Time", "scrubintime"], ["Scrub Out Time", "scrubouttime"]],
    badge: ["Status", "status", {"Scrubbed In":"blue","Scrubbed Out":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const roles = ['Lead Surgeon', 'Assistant Surgeon', 'Anesthetist', 'Scrub Nurse', 'Perfusionist'];
        const statuses = ['Scrubbed In', 'Scrubbed In', 'Scrubbed Out', 'Scrubbed In', 'Scrubbed In'];
        return { teammember: 'Dr. Person ' + (i + 1), role: roles[i], otroom: 'OT 1', scrubintime: '08:15 AM', scrubouttime: statuses[i] === 'Scrubbed Out' ? '12:00 PM' : '-', status: statuses[i] };
      }),
  },
  "/ot/operation-theatre/today": {
    ui: 5,
    title: "Today's Surgeries", description: "Live view of all surgeries scheduled, ongoing, and completed today.",
    stats: [{ label: "Total Surgeries", color: "text-blue-400", value: "18" }, { label: "Completed", color: "text-emerald-400", value: "10" }, { label: "Ongoing", color: "text-amber-400", value: "5" }],
    columns: [["OT Room", "otroom"], ["Patient Name", "patientname"], ["Procedure", "procedure"], ["Surgeon", "surgeon"], ["Start Time", "starttime"]],
    badge: ["Status", "status", {"In Progress":"amber","Completed":"emerald","Next Up":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['In Progress', 'Completed', 'Next Up', 'In Progress', 'Completed'];
        return { otroom: 'OT ' + (1 + i), patientname: 'Patient ' + (i + 1), procedure: 'Craniotomy', surgeon: 'Dr. Shepherd', starttime: '08:00 AM', status: statuses[i] };
      }),
  },
  "/ot/pre-operative/assessment": {
    ui: 5,
    title: "Surgery Assessment", description: "Pre-admission screening and surgical risk assessments.",
    stats: [{ label: "Pending Assessments", color: "text-amber-400", value: "14" }, { label: "Cleared for Surgery", color: "text-emerald-400", value: "30" }, { label: "High Risk Cases", color: "text-red-400", value: "5" }],
    columns: [["Assessment ID", "assessmentid"], ["Patient Name", "patientname"], ["Procedure", "procedure"], ["ASA Grade", "asagrade"], ["Assessed By", "assessedby"]],
    badge: ["Status", "status", {"Cleared":"emerald","Pending":"amber","High Risk":"red","Pending Labs":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Cleared', 'Pending', 'High Risk', 'Cleared', 'Pending Labs'];
        return { assessmentid: 'PRE-' + (1001 + i), patientname: 'Patient ' + (i + 1), procedure: 'Cholecystectomy', asagrade: 'ASA II', assessedby: 'Dr. Smith', status: statuses[i] };
      }),
  },
  "/ot/pre-operative/checklist": {
    ui: 5,
    title: "Pre-Op Ward Checklist", description: "Ward nurse checklist before transferring patient to the OT (NPO status, site marking, etc).",
    stats: [{ label: "Transfers Today", color: "text-blue-400", value: "12" }, { label: "Ready to Transfer", color: "text-emerald-400", value: "3" }, { label: "Incomplete Prep", color: "text-amber-400", value: "2" }],
    columns: [["Checklist ID", "checklistid"], ["Patient Name", "patientname"], ["Ward", "ward"], ["NPO Confirmed", "npoconfirmed"], ["Site Marked", "sitemarked"]],
    badge: ["Status", "status", {"Ready":"emerald","Incomplete":"amber","Transferred":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Ready', 'Ready', 'Incomplete', 'Transferred', 'Incomplete'];
        return { checklistid: 'CHK-' + (4001 + i), patientname: 'Patient ' + (i + 1), ward: 'Surgical Ward A', npoconfirmed: 'Yes (>8h)', sitemarked: 'Yes', status: statuses[i] };
      }),
  },
  "/ot/pre-operative/consent": {
    ui: 5,
    title: "Consent Verification", description: "Digital tracking of informed consents for surgery and anesthesia.",
    stats: [{ label: "Consents Pending", color: "text-amber-400", value: "5" }, { label: "Fully Executed", color: "text-emerald-400", value: "40" }, { label: "Refusals", color: "text-gray-400", value: "0" }],
    columns: [["Form ID", "formid"], ["Patient Name", "patientname"], ["Procedure", "procedure"], ["Patient Signed", "patientsigned"], ["Doctor Signed", "doctorsigned"]],
    badge: ["Status", "status", {"Complete":"emerald","Pending Patient":"amber","Pending Doctor":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Complete', 'Complete', 'Pending Patient', 'Complete', 'Pending Doctor'];
        return { formid: 'CON-' + (3001 + i), patientname: 'Patient ' + (i + 1), procedure: 'Knee Replacement', patientsigned: 'Yes', doctorsigned: statuses[i] === 'Complete' ? 'Yes' : '-', status: statuses[i] };
      }),
  },
  "/ot/pre-operative/pac": {
    ui: 5,
    title: "Pre-Anesthesia Checkup (PAC)", description: "Anesthesiologist clearance and airway assessment records.",
    stats: [{ label: "PACs Today", color: "text-blue-400", value: "22" }, { label: "Cleared", color: "text-emerald-400", value: "18" }, { label: "Unfit for Anesthesia", color: "text-red-400", value: "1" }],
    columns: [["PAC ID", "pacid"], ["Patient Name", "patientname"], ["Airway Class (Mallampati)", "airwayclassmallampati"], ["Allergies", "allergies"], ["Anesthetist", "anesthetist"]],
    badge: ["Status", "status", {"Fit":"gray","Pending":"amber","Unfit (Cardio consult)":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Fit', 'Fit', 'Pending', 'Unfit (Cardio consult)', 'Fit'];
        return { pacid: 'PAC-' + (2001 + i), patientname: 'Patient ' + (i + 1), airwayclassmallampati: 'Class II', allergies: 'Penicillin', anesthetist: 'Dr. Sleep', status: statuses[i] };
      }),
  },
  "/ot/pre-operative/preparation": {
    ui: 5,
    title: "Patient Preparation", description: "Holding area notes, IV line insertion, and pre-medication tracking.",
    stats: [{ label: "Patients in Holding", color: "text-blue-400", value: "4" }, { label: "Fully Prepped", color: "text-emerald-400", value: "2" }, { label: "Delayed", color: "text-gray-400", value: "0" }],
    columns: [["Prep ID", "prepid"], ["Patient Name", "patientname"], ["Holding Bay", "holdingbay"], ["IV Access", "ivaccess"], ["Pre-Meds Given", "premedsgiven"]],
    badge: ["Status", "status", {"Prepped":"emerald","Prepping":"amber","Waiting":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Prepped', 'Prepping', 'Waiting', 'Prepped', 'Prepping'];
        return { prepid: 'PRP-' + (5001 + i), patientname: 'Patient ' + (i + 1), holdingbay: 'Bay ' + (1 + i), ivaccess: '18G Right Hand', premedsgiven: 'Midazolam 2mg', status: statuses[i] };
      }),
  },
  "/ot/recovery/discharge": {
    ui: 5,
    title: "Discharge from PACU", description: "Final clearance criteria evaluation before transferring to Ward or ICU.",
    stats: [{ label: "Discharged Today", color: "text-blue-400", value: "8" }, { label: "Pending Clearance", color: "text-amber-400", value: "4" }, { label: "Transferred to ICU", color: "text-emerald-400", value: "2" }],
    columns: [["Patient Name", "patientname"], ["Discharge Criteria Met", "dischargecriteriamet"], ["Destination", "destination"], ["Cleared By", "clearedby"], ["Time", "time"]],
    badge: ["Status", "status", {"Cleared":"emerald","Pending":"amber","Pending Review":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Cleared', 'Pending', 'Cleared', 'Cleared', 'Pending Review'];
        return { patientname: 'Patient ' + (i + 1), dischargecriteriamet: statuses[i] === 'Cleared' ? 'Yes (Score 10/10)' : 'No', destination: 'Surgical Ward', clearedby: 'Dr. Anesthesiologist', time: '14:00', status: statuses[i] };
      }),
  },
  "/ot/recovery/monitoring": {
    ui: 5,
    title: "PACU Monitoring Dashboard", description: "Post-Anesthesia Care Unit patient tracking and vitals monitoring.",
    stats: [{ label: "Occupied Beds", color: "text-amber-400", value: "6/10" }, { label: "Ready for Ward", color: "text-emerald-400", value: "3" }, { label: "Critical (Keep in PACU)", color: "text-red-400", value: "1" }],
    columns: [["Bed ID", "bedid"], ["Patient Name", "patientname"], ["Surgery Type", "surgerytype"], ["Time in PACU", "timeinpacu"], ["Aldrete Score", "aldretescore"]],
    badge: ["Status", "status", {"Recovering":"emerald","Ready for Ward":"emerald","Extended Observation":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Recovering', 'Ready for Ward', 'Recovering', 'Ready for Ward', 'Extended Observation'];
        return { bedid: 'PACU-' + (1 + i), patientname: 'Patient ' + (i + 1), surgerytype: 'General', timeinpacu: (45 + i * 15) + ' mins', aldretescore: (7 + i % 3) + '/10', status: statuses[i] };
      }),
  },
  "/ot/recovery/notes": {
    ui: 5,
    title: "PACU Nursing Notes", description: "Documentation of patient awakening, airway patency, and hemodynamic stability.",
    stats: [{ label: "Notes Logged", color: "text-blue-400", value: "24" }, { label: "Airway Interventions", color: "text-emerald-400", value: "0" }, { label: "Pending Notes", color: "text-amber-400", value: "2" }],
    columns: [["Note ID", "noteid"], ["Patient Name", "patientname"], ["Airway Status", "airwaystatus"], ["Consciousness Level", "consciousnesslevel"], ["Nurse", "nurse"]],
    badge: ["Status", "status", {"Draft":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { noteid: 'PACN-' + (1001 + i), patientname: 'Patient ' + (i + 1), airwaystatus: 'Maintaining own airway', consciousnesslevel: 'Arousable to voice', nurse: 'Nurse Jane', status: 'Draft' };
      }),
  },
  "/ot/reports/critical": {
    ui: 5,
    title: "Critical Care Metrics (APACHE/SOFA)", description: "Analysis of patient severity scores and predicted vs actual outcomes.",
    stats: [{ label: "Avg APACHE II", color: "text-amber-400", value: "18" }, { label: "SMR (Standardized Mortality Ratio)", color: "text-emerald-400", value: "0.85" }, { label: "Data Completeness", color: "text-blue-400", value: "99%" }],
    columns: [["Month", "month"], ["Avg APACHE II", "avgapacheii"], ["Avg SOFA", "avgsofa"], ["Predicted Mortality", "predictedmortality"], ["Actual Mortality", "actualmortality"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
        return { month: months[i] + ' 2026', avgapacheii: (16 + i).toString(), avgsofa: (6 + i * 0.5).toString(), predictedmortality: (15 + i) + '%', actualmortality: (12 + i) + '%', status: 'Generated' };
      }),
  },
  "/ot/reports/infection": {
    ui: 5,
    title: "Infection Control Report", description: "Tracking Surgical Site Infections (SSI), CLABSI, and CAUTI in critical care.",
    stats: [{ label: "SSI Rate", color: "text-emerald-400", value: "0.8%" }, { label: "CLABSI (per 1k days)", color: "text-emerald-400", value: "0.5" }, { label: "Hand Hygiene", color: "text-emerald-400", value: "95%" }],
    columns: [["Month", "month"], ["SSI Rate", "ssirate"], ["CLABSI Rate", "clabsirate"], ["CAUTI Rate", "cautirate"], ["Hand Hygiene Compliance", "handhygienecompliance"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
        return { month: months[i] + ' 2026', ssirate: '0.' + (5 + i) + '%', clabsirate: '0.' + i, cautirate: '1.' + i, handhygienecompliance: (92 + i) + '%', status: 'Generated' };
      }),
  },
  "/ot/reports/mortality": {
    ui: 5,
    title: "Mortality & Morbidity (M&M)", description: "Confidential reporting for M&M conferences and clinical governance.",
    stats: [{ label: "Mortality Rate (ICU)", color: "text-blue-400", value: "4.5%" }, { label: "M&M Meetings Held", color: "text-gray-400", value: "2 (Month)" }, { label: "Action Items Open", color: "text-amber-400", value: "1" }],
    columns: [["Report ID", "reportid"], ["Case Type", "casetype"], ["Date of Event", "dateofevent"], ["Primary Cause", "primarycause"], ["Reviewed By", "reviewedby"]],
    badge: ["Status", "status", {"Reviewed":"gray","Pending Review":"gray","Under Investigation":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Surgical Complication', 'ICU Mortality', 'ICU Mortality', 'Surgical Complication', 'Unexpected Arrest'];
        const statuses = ['Reviewed', 'Pending Review', 'Reviewed', 'Reviewed', 'Under Investigation'];
        return { reportid: 'MM-' + (1001 + i), casetype: types[i], dateofevent: '0' + (1 + i) + ' Jul 2026', primarycause: 'Septic Shock', reviewedby: 'M&M Committee', status: statuses[i] };
      }),
  },
  "/ot/reports/occupancy": {
    ui: 5,
    title: "ICU Occupancy Report", description: "Bed occupancy rates, average length of stay (ALOS), and admission trends.",
    stats: [{ label: "Overall ICU Occupancy", color: "text-amber-400", value: "85%" }, { label: "Avg LOS", color: "text-blue-400", value: "4.2 Days" }, { label: "Bed Turnovers", color: "text-emerald-400", value: "145" }],
    columns: [["Unit", "unit"], ["Total Beds", "totalbeds"], ["Occupancy Rate", "occupancyrate"], ["ALOS (Days)", "alosdays"], ["Admissions", "admissions"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const units = ['General ICU', 'SICU', 'MICU', 'CCU', 'NICU'];
        return { unit: units[i], totalbeds: (10 + i * 2).toString(), occupancyrate: (80 + i * 2) + '%', alosdays: (3 + i * 0.5).toFixed(1), admissions: (30 + i * 5).toString(), status: 'Generated' };
      }),
  },
  "/ot/reports/surgery": {
    ui: 5,
    title: "Surgery Statistics", description: "Breakdown of surgeries by specialty, surgeon, and complexity.",
    stats: [{ label: "Total Surgeries (MTD)", color: "text-blue-400", value: "345" }, { label: "Major Cases", color: "text-amber-400", value: "120" }, { label: "Overall Success Rate", color: "text-emerald-400", value: "99.1%" }],
    columns: [["Specialty", "specialty"], ["Total Surgeries", "totalsurgeries"], ["Major Surgeries", "majorsurgeries"], ["Minor Surgeries", "minorsurgeries"], ["Complication Rate", "complicationrate"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const specialties = ['General Surgery', 'Orthopedics', 'Cardiothoracic', 'Neurosurgery', 'Gynecology'];
        return { specialty: specialties[i], totalsurgeries: (50 + i * 10).toString(), majorsurgeries: (20 + i * 5).toString(), minorsurgeries: (30 + i * 5).toString(), complicationrate: '0.' + i + '%', status: 'Generated' };
      }),
  },
  "/ot/reports/utilization": {
    ui: 5,
    title: "OT Utilization Report", description: "Metrics on theater usage, turnaround times, and delays.",
    stats: [{ label: "Overall Utilization", color: "text-blue-400", value: "78%" }, { label: "Avg Turnaround", color: "text-emerald-400", value: "28 mins" }, { label: "Total Delay (Month)", color: "text-amber-400", value: "14 hrs" }],
    columns: [["OT Room", "otroom"], ["Total Surgeries", "totalsurgeries"], ["Utilization %", "utilization"], ["Avg Turnaround Time", "avgturnaroundtime"], ["Delay Hours", "delayhours"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { otroom: 'OT ' + (1 + i), totalsurgeries: (20 + i * 5).toString(), utilization: (70 + i * 5) + '%', avgturnaroundtime: (25 + i) + ' mins', delayhours: (1 + i).toString() + ' hrs', status: 'Generated' };
      }),
  },
  "/ot/reports/ventilator": {
    ui: 5,
    title: "Ventilator Usage Report", description: "Statistics on mechanical ventilation days and VAP (Ventilator-Associated Pneumonia) rates.",
    stats: [{ label: "Total Vent Days (YTD)", color: "text-blue-400", value: "850" }, { label: "VAP Rate (per 1000 days)", color: "text-emerald-400", value: "1.2" }, { label: "Successful Weans", color: "text-emerald-400", value: "92%" }],
    columns: [["Month", "month"], ["Ventilator Days", "ventilatordays"], ["Total Patients", "totalpatients"], ["Avg Vent Days/Patient", "avgventdayspatient"], ["VAP Cases", "vapcases"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
        return { month: months[i] + ' 2026', ventilatordays: (120 + i * 10).toString(), totalpatients: (40 + i * 2).toString(), avgventdayspatient: '3.' + i, vapcases: (i === 0) ? '1' : '0', status: 'Generated' };
      }),
  },
  "/ot/transfers/bed-transfer": {
    ui: 5,
    title: "Internal Bed Transfers", description: "Reallocating beds within the same critical care unit.",
    stats: [{ label: "Bed Swaps Today", color: "text-blue-400", value: "2" }, { label: "Completed", color: "text-emerald-400", value: "2" }, { label: "Pending Cleaning", color: "text-gray-400", value: "0" }],
    columns: [["Transfer ID", "transferid"], ["Patient Name", "patientname"], ["Unit", "unit"], ["From Bed", "frombed"], ["To Bed", "tobed"]],
    badge: ["Status", "status", {"Completed":"emerald","Pending Cleaning":"amber","Scheduled":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Completed', 'Completed', 'Pending Cleaning', 'Scheduled', 'Completed'];
        return { transferid: 'IBT-' + (5001 + i), patientname: 'Patient ' + (i + 1), unit: 'ICU', frombed: 'Bed ' + (1 + i), tobed: 'Bed ' + (5 + i), status: statuses[i] };
      }),
  },
  "/ot/transfers/icu-admission": {
    ui: 5,
    title: "ICU Admissions", description: "Incoming patients from ER, Wards, or other hospitals to ICU.",
    stats: [{ label: "Admissions Today", color: "text-blue-400", value: "5" }, { label: "Pending Bed Allocation", color: "text-amber-400", value: "1" }, { label: "Expected Arrivals", color: "text-gray-400", value: "2" }],
    columns: [["Admission ID", "admissionid"], ["Patient Name", "patientname"], ["Source", "source"], ["Diagnosis", "diagnosis"], ["Assigned Bed", "assignedbed"]],
    badge: ["Status", "status", {"Admitted":"emerald","Pending Bed":"amber","Expected":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const sources = ['ER', 'Surgical Ward', 'External Hospital', 'ER', 'OT'];
        const statuses = ['Admitted', 'Pending Bed', 'Expected', 'Admitted', 'Admitted'];
        return { admissionid: 'ADM-' + (1001 + i), patientname: 'Patient ' + (i + 1), source: sources[i], diagnosis: 'Sepsis', assignedbed: statuses[i] === 'Pending Bed' ? '-' : 'ICU-' + (i + 1), status: statuses[i] };
      }),
  },
  "/ot/transfers/icu-transfer": {
    ui: 5,
    title: "ICU to ICU Transfers", description: "Moving patients between critical care units (e.g., SICU to Step-down).",
    stats: [{ label: "Transfers Today", color: "text-blue-400", value: "3" }, { label: "Completed", color: "text-emerald-400", value: "2" }, { label: "In Progress", color: "text-amber-400", value: "1" }],
    columns: [["Transfer ID", "transferid"], ["Patient Name", "patientname"], ["From Unit", "fromunit"], ["To Unit", "tounit"], ["Reason", "reason"]],
    badge: ["Status", "status", {"Completed":"emerald","In Progress":"amber","Scheduled":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Completed', 'In Progress', 'Scheduled', 'Completed', 'Completed'];
        return { transferid: 'TRF-' + (2001 + i), patientname: 'Patient ' + (i + 1), fromunit: 'SICU', tounit: 'HDU', reason: 'Improving (Step-down)', status: statuses[i] };
      }),
  },
  "/ot/transfers/ot-transfer": {
    ui: 5,
    title: "OT to ICU Transfers", description: "Direct handovers from Operation Theatre to Critical Care.",
    stats: [{ label: "OT to ICU Today", color: "text-blue-400", value: "4" }, { label: "Pending Handovers", color: "text-amber-400", value: "1" }, { label: "Delayed", color: "text-emerald-400", value: "0" }],
    columns: [["Transfer ID", "transferid"], ["Patient Name", "patientname"], ["Surgery", "surgery"], ["Anesthetist", "anesthetist"], ["Receiving ICU", "receivingicu"]],
    badge: ["Status", "status", {"Transferred":"emerald","En Route":"amber","Pending Handover":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Transferred', 'En Route', 'Pending Handover', 'Transferred', 'Transferred'];
        return { transferid: 'OTI-' + (3001 + i), patientname: 'Patient ' + (i + 1), surgery: 'CABG', anesthetist: 'Dr. Sleep', receivingicu: 'CTVS ICU', status: statuses[i] };
      }),
  },
  "/ot/transfers/ward-transfer": {
    ui: 5,
    title: "ICU to Ward Transfers", description: "Discharging stabilized patients from ICU to general wards.",
    stats: [{ label: "Step-downs Today", color: "text-blue-400", value: "6" }, { label: "Pending Ward Beds", color: "text-amber-400", value: "2" }, { label: "Completed", color: "text-emerald-400", value: "4" }],
    columns: [["Transfer ID", "transferid"], ["Patient Name", "patientname"], ["From ICU", "fromicu"], ["To Ward", "toward"], ["Ward Nurse Notified", "wardnursenotified"]],
    badge: ["Status", "status", {"Completed":"emerald","Waiting for Bed":"amber","In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const statuses = ['Completed', 'Waiting for Bed', 'In Progress', 'Completed', 'Completed'];
        return { transferid: 'I2W-' + (4001 + i), patientname: 'Patient ' + (i + 1), fromicu: 'MICU', toward: 'Medical Ward B', wardnursenotified: 'Yes', status: statuses[i] };
      }),
  },
};

export default pages;
