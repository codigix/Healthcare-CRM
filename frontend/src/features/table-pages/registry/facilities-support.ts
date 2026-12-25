import type { TablePageRegistry } from '../types';

// Generated from the original page files. One entry per URL.
const pages: TablePageRegistry = {
  "/facilities/ambulance/billing": {
    ui: 5,
    title: "Ambulance Billing", description: "Integration with HIS for charging patients based on distance or zones.",
    stats: [{ label: "Revenue (Mo)", color: "text-blue-400", value: "$12,500" }, { label: "Free Trips (Camps)", color: "text-amber-400", value: "5" }, { label: "Pending Billing", color: "text-red-400", value: "2" }],
    columns: [["Billing ID", "billingid"], ["Linked Trip", "linkedtrip"], ["Patient", "patient"], ["Distance", "distance"], ["Amount Charged", "amountcharged"]],
    badge: ["Status", "status", {"Pending":"amber","Billed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { billingid: 'ABL-' + (4001 + i), linkedtrip: 'TRP-' + (3001 + i), patient: 'Patient ' + (1 + i), distance: '15 Km', amountcharged: '$' + (50 + i * 10), status: i === 0 ? 'Pending' : 'Billed' };
      }),
  },
  "/facilities/ambulance/booking": {
    ui: 5,
    title: "Ambulance Booking", description: "Logging requests for patient pickup or discharge drops.",
    stats: [{ label: "Bookings Today", color: "text-blue-400", value: "24" }, { label: "Pending Dispatch", color: "text-amber-400", value: "2" }, { label: "Completed Trips", color: "text-emerald-400", value: "18" }],
    columns: [["Booking ID", "bookingid"], ["Patient/Caller", "patientcaller"], ["Pickup Location", "pickuplocation"], ["Drop Location", "droplocation"], ["Requested Time", "requestedtime"]],
    badge: ["Status", "status", {"Pending Dispatch":"amber","Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { bookingid: 'AMB-' + (1001 + i), patientcaller: 'Caller ' + (1 + i), pickuplocation: i === 0 ? 'Home (Sector 4)' : 'Hospital', droplocation: i === 0 ? 'Hospital' : 'Home', requestedtime: 'Today 10:00', status: i === 0 ? 'Pending Dispatch' : 'Completed' };
      }),
  },
  "/facilities/ambulance/dashboard": {
    ui: 5,
    title: "Ambulance Dashboard", description: "Live map view and metric summary of fleet location and status.",
    stats: [{ label: "Total Ambulances", color: "text-blue-400", value: "12" }, { label: "Currently Active", color: "text-emerald-400", value: "5" }, { label: "Under Maintenance", color: "text-amber-400", value: "1" }],
    columns: [["Metric", "metric"], ["Value", "value"], ["Target", "target"], ["Variance", "variance"], ["Trend", "trend"]],
    badge: ["Status", "status", {"On Track":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const metrics = ['Avg Response Time', 'Fleet Utilization', 'Trips Today', 'Fuel Efficiency', 'Patient Safely Dropped'];
        return { metric: metrics[i], value: '15 Mins', target: '< 20 Mins', variance: '-5 Mins', trend: 'Improving', status: 'On Track' };
      }),
  },
  "/facilities/ambulance/dispatch": {
    ui: 5,
    title: "Emergency Dispatch", description: "Assigning the nearest available ambulance and EMT crew to a booking.",
    stats: [{ label: "Active Dispatches", color: "text-emerald-400", value: "5" }, { label: "Avg Dispatch Time", color: "text-blue-400", value: "2 Mins" }, { label: "Crews Available", color: "text-emerald-400", value: "3" }],
    columns: [["Dispatch ID", "dispatchid"], ["Ambulance Reg No", "ambulanceregno"], ["Driver Assigned", "driverassigned"], ["EMT Assigned", "emtassigned"], ["Dispatched At", "dispatchedat"]],
    badge: ["Status", "status", {"En Route to Patient":"amber","Available":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { dispatchid: 'DSP-' + (2001 + i), ambulanceregno: 'MH12 AB ' + (1000 + i), driverassigned: 'Driver Bob', emtassigned: 'EMT Alice', dispatchedat: '10 Mins Ago', status: i === 0 ? 'En Route to Patient' : 'Available' };
      }),
  },
  "/facilities/ambulance/driver": {
    ui: 5,
    title: "Driver Management", description: "Managing driver rosters, license renewals, and shift timings.",
    stats: [{ label: "Total Drivers", color: "text-blue-400", value: "24" }, { label: "On Duty", color: "text-emerald-400", value: "10" }, { label: "License Expiring", color: "text-red-400", value: "1" }],
    columns: [["Driver Name", "drivername"], ["License No", "licenseno"], ["Expiry Date", "expirydate"], ["Current Shift", "currentshift"], ["Trips Today", "tripstoday"]],
    badge: ["Status", "status", {"Action Required":"amber","Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { drivername: 'Driver ' + (1 + i), licenseno: 'DL' + (9876543210 + i), expirydate: i === 0 ? 'Next Month' : '31 Dec 2028', currentshift: 'Morning', tripstoday: (2 + i).toString(), status: i === 0 ? 'Action Required' : 'Active' };
      }),
  },
  "/facilities/ambulance/history": {
    ui: 5,
    title: "Trip History", description: "Log book of all completed ambulance trips for auditing and maintenance scheduling.",
    stats: [{ label: "Total Distance (Mo)", color: "text-blue-400", value: "4,500 Km" }, { label: "Avg Distance/Trip", color: "text-emerald-400", value: "12 Km" }, { label: "Fuel Logged", color: "text-amber-400", value: "450 Ltrs" }],
    columns: [["Trip ID", "tripid"], ["Vehicle", "vehicle"], ["Start Km", "startkm"], ["End Km", "endkm"], ["Total Distance", "totaldistance"]],
    badge: ["Status", "status", {"Logged":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { tripid: 'TRP-' + (3001 + i), vehicle: 'MH12 AB ' + (1000 + i), startkm: (45000 + i * 20).toString(), endkm: (45015 + i * 20).toString(), totaldistance: '15 Km', status: 'Logged' };
      }),
  },
  "/facilities/ambulance/tracking": {
    ui: 5,
    title: "Vehicle Tracking (GPS)", description: "GPS integration for live location tracking of the ambulance fleet.",
    stats: [{ label: "GPS Active", color: "text-emerald-400", value: "12/12" }, { label: "Idle Vehicles", color: "text-blue-400", value: "7" }, { label: "Speeding Alerts", color: "text-green-500", value: "0" }],
    columns: [["Vehicle No", "vehicleno"], ["Type (ALS/BLS)", "typealsbls"], ["Current Location", "currentlocation"], ["Speed", "speed"], ["Ignition Status", "ignitionstatus"]],
    badge: ["Status", "status", {"Moving":"emerald","Parked":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { vehicleno: 'MH12 AB ' + (1000 + i), typealsbls: i % 2 === 0 ? 'ALS' : 'BLS', currentlocation: i === 0 ? 'Highway 4' : 'Hospital Parking', speed: i === 0 ? '45 km/h' : '0 km/h', ignitionstatus: i === 0 ? 'ON' : 'OFF', status: i === 0 ? 'Moving' : 'Parked' };
      }),
  },
  "/facilities/biomedical/allocation": {
    ui: 5,
    title: "Equipment Allocation", description: "Tracking which equipment is deployed to which ward/bed and movement history.",
    stats: [{ label: "Items in Transit", color: "text-amber-400", value: "5" }, { label: "Deployed Assets", color: "text-blue-400", value: "950" }, { label: "Store Reserve", color: "text-emerald-400", value: "200" }],
    columns: [["Equipment ID", "equipmentid"], ["Name", "name"], ["Current Location", "currentlocation"], ["Allocated Date", "allocateddate"], ["Moved By", "movedby"]],
    badge: ["Status", "status", {"Deployed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { equipmentid: 'BME-' + (2001 + i), name: 'Syringe Pump', currentlocation: 'Ward B Bed ' + (1 + i), allocateddate: 'Yesterday', movedby: 'Nurse Staff', status: 'Deployed' };
      }),
  },
  "/facilities/biomedical/amc": {
    ui: 5,
    title: "AMC Contracts", description: "Comprehensive Maintenance Contracts (CMC) and AMCs with Original Equipment Manufacturers (OEMs).",
    stats: [{ label: "Active Contracts", color: "text-blue-400", value: "85" }, { label: "CMC Value", color: "text-emerald-400", value: "$450K" }, { label: "Expiring Soon", color: "text-amber-400", value: "5" }],
    columns: [["Contract ID", "contractid"], ["Equipment Class", "equipmentclass"], ["OEM/Vendor", "oemvendor"], ["Type (AMC/CMC)", "typeamccmc"], ["Expiry", "expiry"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { contractid: 'CAMC-' + (6001 + i), equipmentclass: 'Ventilators', oemvendor: 'MedTech Inc', typeamccmc: 'CMC', expiry: '31 Dec 2026', status: 'Active' };
      }),
  },
  "/facilities/biomedical/breakdown": {
    ui: 5,
    title: "Breakdown Maintenance", description: "Emergency repair logs for medical equipment failures impacting patient care.",
    stats: [{ label: "Active Breakdowns", color: "text-red-400", value: "2" }, { label: "Avg Downtime", color: "text-amber-400", value: "4.5 Hrs" }, { label: "Resolved Today", color: "text-emerald-400", value: "3" }],
    columns: [["Ticket ID", "ticketid"], ["Equipment Name", "equipmentname"], ["Location", "location"], ["Fault Description", "faultdescription"], ["Downtime", "downtime"]],
    badge: ["Status", "status", {"Open":"amber","In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { ticketid: 'BDN-' + (5001 + i), equipmentname: 'ECG Machine', location: 'ER', faultdescription: 'Display Error', downtime: (2 + i) + ' Hrs', status: i < 2 ? 'Open' : 'In Progress' };
      }),
  },
  "/facilities/biomedical/calibration": {
    ui: 5,
    title: "Calibration", description: "Mandatory statutory calibration tracking for precision medical equipment.",
    stats: [{ label: "Calibrations Due (30D)", color: "text-amber-400", value: "45" }, { label: "Compliance", color: "text-emerald-400", value: "100%" }, { label: "Failed Calibration", color: "text-red-400", value: "0" }],
    columns: [["Equipment ID", "equipmentid"], ["Name", "name"], ["Last Calibration", "lastcalibration"], ["Next Due", "nextdue"], ["Agency", "agency"]],
    badge: ["Status", "status", {"Due Soon":"amber","Compliant":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { equipmentid: 'BME-' + (3001 + i), name: 'Weighing Scale', lastcalibration: '01 Jan 2026', nextdue: i === 0 ? 'This Week' : '01 Jan 2027', agency: 'NABL Lab', status: i === 0 ? 'Due Soon' : 'Compliant' };
      }),
  },
  "/facilities/biomedical/dashboard": {
    ui: 5,
    title: "Equipment Dashboard", description: "High-level view of medical equipment uptime, calibrations, and active breakdowns.",
    stats: [{ label: "Total Medical Assets", color: "text-blue-400", value: "1,240" }, { label: "Overall Uptime", color: "text-emerald-400", value: "99.2%" }, { label: "Critical Downs", color: "text-red-400", value: "1" }],
    columns: [["Metric", "metric"], ["Value", "value"], ["Target", "target"], ["Variance", "variance"], ["Trend", "trend"]],
    badge: ["Status", "status", {"On Track":"emerald","Attention Needed":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const metrics = ['Equipment Uptime', 'Calibration Compliance', 'PM Adherence', 'Mean Time to Repair', 'Scrap %'];
        return { metric: metrics[i], value: '98%', target: '>99%', variance: '-1%', trend: 'Stable', status: i === 1 ? 'Attention Needed' : 'On Track' };
      }),
  },
  "/facilities/biomedical/preventive": {
    ui: 5,
    title: "Preventive Maintenance", description: "Scheduled servicing for medical devices as per manufacturer guidelines.",
    stats: [{ label: "PMs Due", color: "text-blue-400", value: "34" }, { label: "Completed (Mo)", color: "text-emerald-400", value: "120" }, { label: "Overdue", color: "text-red-400", value: "0" }],
    columns: [["PM ID", "pmid"], ["Equipment Name", "equipmentname"], ["Department", "department"], ["Scheduled Date", "scheduleddate"], ["Assigned Tech", "assignedtech"]],
    badge: ["Status", "status", {"Scheduled":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { pmid: 'BPM-' + (4001 + i), equipmentname: 'Patient Monitor', department: 'ICU', scheduleddate: 'Today', assignedtech: 'BioMed Eng ' + (1 + i), status: 'Scheduled' };
      }),
  },
  "/facilities/biomedical/register": {
    ui: 5,
    title: "Equipment Register", description: "Master database of all medical devices (MRI, Monitors, Ventilators).",
    stats: [{ label: "Total Value", color: "text-blue-400", value: "$12.5M" }, { label: "Active Equip.", color: "text-emerald-400", value: "1,150" }, { label: "Decommissioned", color: "text-gray-400", value: "90" }],
    columns: [["Equipment ID", "equipmentid"], ["Name", "name"], ["Manufacturer", "manufacturer"], ["Serial No", "serialno"], ["Department", "department"]],
    badge: ["Status", "status", {"Functional":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const equip = ['Patient Monitor', 'Ventilator', 'Defibrillator', 'Syringe Pump', 'ECG Machine'];
        return { equipmentid: 'BME-' + (1001 + i), name: equip[i], manufacturer: 'MedTech Inc', serialno: 'SN987' + i, department: 'ICU', status: 'Functional' };
      }),
  },
  "/facilities/biomedical/reports": {
    ui: 5,
    title: "Service Reports", description: "Digital storage of service reports provided by vendors post-repair or PM.",
    stats: [{ label: "Reports Uploaded", color: "text-blue-400", value: "450" }, { label: "Missing Reports", color: "text-amber-400", value: "12" }, { label: "Audit Passing", color: "text-emerald-400", value: "100%" }],
    columns: [["Report ID", "reportid"], ["Equipment", "equipment"], ["Service Type", "servicetype"], ["Vendor Tech", "vendortech"], ["Date", "date"]],
    badge: ["Status", "status", {"Verified":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reportid: 'REP-' + (7001 + i), equipment: 'MRI Scanner', servicetype: 'PM', vendortech: 'Tech Joe', date: 'Yesterday', status: 'Verified' };
      }),
  },
  "/facilities/compliance/audit": {
    ui: 5,
    title: "Compliance Audit", description: "Internal audits for building codes, elevator licenses, and boiler certifications.",
    stats: [{ label: "Statutory Licenses", color: "text-emerald-400", value: "18/18 Valid" }, { label: "Upcoming Renewals", color: "text-amber-400", value: "2" }, { label: "Penalty Paid", color: "text-green-500", value: "$0" }],
    columns: [["Audit Type", "audittype"], ["Certifying Body", "certifyingbody"], ["Valid Till", "validtill"], ["Findings", "findings"], ["Compliance %", "compliance"]],
    badge: ["Status", "status", {"Renewal Due":"amber","Compliant":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const audits = ['Elevator License', 'Fire NOC', 'Boiler Cert', 'DG Set Consent', 'Water Test'];
        return { audittype: audits[i], certifyingbody: 'Govt Dept', validtill: i === 0 ? 'Next Month' : 'Dec 2026', findings: 'Minor wear', compliance: '98%', status: i === 0 ? 'Renewal Due' : 'Compliant' };
      }),
  },
  "/facilities/compliance/disaster": {
    ui: 5,
    title: "Disaster Management", description: "Emergency protocols, stock of disaster kits, and contact trees.",
    stats: [{ label: "Disaster Kits Ready", color: "text-emerald-400", value: "10/10" }, { label: "Protocols Updated", color: "text-blue-400", value: "100%" }, { label: "Staff Trained", color: "text-amber-400", value: "85%" }],
    columns: [["Resource/Protocol", "resourceprotocol"], ["Category", "category"], ["Last Updated", "lastupdated"], ["Stock Level", "stocklevel"], ["Audited By", "auditedby"]],
    badge: ["Status", "status", {"Ready":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { resourceprotocol: 'Mass Casualty Kit ' + (1 + i), category: 'Medical Supplies', lastupdated: 'Jan 2026', stocklevel: '100%', auditedby: 'ER Head', status: 'Ready' };
      }),
  },
  "/facilities/compliance/drills": {
    ui: 5,
    title: "Emergency Drills", description: "Logging mock drills for fire, code blue, and mass casualty incidents.",
    stats: [{ label: "Drills Conducted (YTD)", color: "text-blue-400", value: "4" }, { label: "Avg Evac Time", color: "text-emerald-400", value: "4m 30s" }, { label: "Next Drill Due", color: "text-amber-400", value: "October" }],
    columns: [["Drill Date", "drilldate"], ["Scenario", "scenario"], ["Participants", "participants"], ["Evacuation Time", "evacuationtime"], ["Observer Notes", "observernotes"]],
    badge: ["Status", "status", {"Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { drilldate: '15 ' + ['Jun', 'Mar', 'Jan', 'Oct', 'Aug'][i] + ' 2026', scenario: 'Fire in ICU', participants: (50 - i * 5).toString(), evacuationtime: '4m 15s', observernotes: 'Good coordination', status: 'Completed' };
      }),
  },
  "/facilities/compliance/fire": {
    ui: 5,
    title: "Fire Safety", description: "Extinguisher expiry tracking, alarm testing, and fire exit clearance audits.",
    stats: [{ label: "Extinguishers Active", color: "text-blue-400", value: "450" }, { label: "Due for Refill", color: "text-amber-400", value: "15" }, { label: "Alarms Functional", color: "text-emerald-400", value: "100%" }],
    columns: [["Asset/Area", "assetarea"], ["Type", "type"], ["Last Tested", "lasttested"], ["Next Due", "nextdue"], ["Inspector", "inspector"]],
    badge: ["Status", "status", {"Due Soon":"amber","Pass":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { assetarea: 'Exting-10' + i, type: 'CO2', lasttested: 'Jan 2026', nextdue: i === 0 ? 'Next Week' : 'Jan 2027', inspector: 'Fire Safety Officer', status: i === 0 ? 'Due Soon' : 'Pass' };
      }),
  },
  "/facilities/compliance/inspection": {
    ui: 5,
    title: "Safety Inspection", description: "Monthly OSHA/NABH facility safety rounds documenting hazards.",
    stats: [{ label: "Inspections (Mo)", color: "text-blue-400", value: "12" }, { label: "High Risk Hazards", color: "text-red-400", value: "1" }, { label: "Closed Findings", color: "text-emerald-400", value: "24" }],
    columns: [["Inspection ID", "inspectionid"], ["Zone", "zone"], ["Hazards Found", "hazardsfound"], ["Risk Level", "risklevel"], ["Action Taken", "actiontaken"]],
    badge: ["Status", "status", {"Open":"amber","Resolved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { inspectionid: 'SAF-' + (1001 + i), zone: 'Basement Parking', hazardsfound: i === 0 ? 'Loose Wiring' : 'None', risklevel: i === 0 ? 'High' : 'Low', actiontaken: i === 0 ? 'WO Created' : 'N/A', status: i === 0 ? 'Open' : 'Resolved' };
      }),
  },
  "/facilities/housekeeping/checklist": {
    ui: 5,
    title: "Cleaning Checklist", description: "Digital sign-offs replacing paper sheets in washrooms and pantries.",
    stats: [{ label: "Checklists Completed", color: "text-emerald-400", value: "450/480" }, { label: "Missed Items", color: "text-red-400", value: "5" }, { label: "Audits Done", color: "text-blue-400", value: "12" }],
    columns: [["Area", "area"], ["Checklist Item", "checklistitem"], ["Time Logged", "timelogged"], ["Completed By", "completedby"], ["Image Proof", "imageproof"]],
    badge: ["Status", "status", {"Signed Off":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { area: 'Washroom 1A', checklistitem: 'Mirror & Sink', timelogged: '10:00 AM', completedby: 'Staff Bob', imageproof: 'Uploaded', status: 'Signed Off' };
      }),
  },
  "/facilities/housekeeping/icu": {
    ui: 5,
    title: "ICU Cleaning", description: "Critical care zone cleaning logs maintaining high hygiene standards.",
    stats: [{ label: "ICU Compliance", color: "text-emerald-400", value: "100%" }, { label: "Deep Cleans Today", color: "text-blue-400", value: "3" }, { label: "Staff Trained", color: "text-emerald-400", value: "15" }],
    columns: [["ICU Bed/Zone", "icubedzone"], ["Last Clean", "lastclean"], ["Disinfectant Used", "disinfectantused"], ["Staff ID", "staffid"], ["Supervisor Sign-off", "supervisorsignoff"]],
    badge: ["Status", "status", {"Clean":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { icubedzone: 'ICU Bed ' + (1 + i), lastclean: '1 Hr Ago', disinfectantused: 'Sodium Hypochlorite', staffid: 'HK-10' + i, supervisorsignoff: 'Yes', status: 'Clean' };
      }),
  },
  "/facilities/housekeeping/isolation": {
    ui: 5,
    title: "Isolation Room Cleaning", description: "Specialized cleaning for infection control rooms (e.g., Airborne precautions).",
    stats: [{ label: "Active Isolations", color: "text-amber-400", value: "4" }, { label: "Terminal Cleans", color: "text-blue-400", value: "1" }, { label: "Protocol Breaches", color: "text-emerald-400", value: "0" }],
    columns: [["Room No", "roomno"], ["Infection Type", "infectiontype"], ["PPE Level", "ppelevel"], ["Cleaning Type", "cleaningtype"], ["Waste Protocol", "wasteprotocol"]],
    badge: ["Status", "status", {"In Use":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { roomno: 'ISO-' + (1 + i), infectiontype: 'Droplet', ppelevel: 'Level 3', cleaningtype: 'Routine', wasteprotocol: 'Yellow Bag', status: 'In Use' };
      }),
  },
  "/facilities/housekeeping/ot": {
    ui: 5,
    title: "OT Cleaning", description: "Highly regulated sterile cleaning protocols between surgeries and deep cleaning.",
    stats: [{ label: "OTs Ready", color: "text-emerald-400", value: "5/8" }, { label: "Under Cleaning", color: "text-amber-400", value: "2" }, { label: "Fumigation Due", color: "text-red-400", value: "1" }],
    columns: [["OT Number", "otnumber"], ["Surgery Type", "surgerytype"], ["Cleaning Phase", "cleaningphase"], ["Carried Out By", "carriedoutby"], ["Sterility Swap", "sterilityswap"]],
    badge: ["Status", "status", {"Cleaning in Progress":"gray","Sterile":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { otnumber: 'OT ' + (1 + i), surgerytype: 'Ortho', cleaningphase: i === 0 ? 'Between Cases' : 'Terminal', carriedoutby: 'OT Tech', sterilityswap: 'Pending', status: i === 0 ? 'Cleaning in Progress' : 'Sterile' };
      }),
  },
  "/facilities/housekeeping/requests": {
    ui: 5,
    title: "Housekeeping Requests", description: "Ad-hoc requests for spills, extra supplies, or immediate cleaning.",
    stats: [{ label: "Open Requests", color: "text-amber-400", value: "5" }, { label: "Avg Response", color: "text-emerald-400", value: "8 Mins" }, { label: "Total Today", color: "text-blue-400", value: "45" }],
    columns: [["Request ID", "requestid"], ["Location", "location"], ["Issue", "issue"], ["Requested By", "requestedby"], ["Time Taken", "timetaken"]],
    badge: ["Status", "status", {"New":"gray","Resolved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { requestid: 'HKR-' + (1001 + i), location: 'Corridor A', issue: 'Spill', requestedby: 'Nurse Bob', timetaken: i === 0 ? '-' : '10 Mins', status: i === 0 ? 'New' : 'Resolved' };
      }),
  },
  "/facilities/housekeeping/room": {
    ui: 5,
    title: "Room Cleaning", description: "Tracking cleaning status of private rooms, especially post-discharge terminal cleaning.",
    stats: [{ label: "Rooms to Clean", color: "text-amber-400", value: "15" }, { label: "Avg Turnaround", color: "text-emerald-400", value: "45 Mins" }, { label: "Cleaned Today", color: "text-blue-400", value: "45" }],
    columns: [["Room No", "roomno"], ["Patient Status", "patientstatus"], ["Cleaning Type", "cleaningtype"], ["Requested Time", "requestedtime"], ["Completion Time", "completiontime"]],
    badge: ["Status", "status", {"Pending":"blue","Cleaned":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { roomno: 'RM-20' + i, patientstatus: 'Discharged', cleaningtype: 'Terminal Clean', requestedtime: '10:00 AM', completiontime: i === 0 ? '-' : '10:45 AM', status: i === 0 ? 'Pending' : 'Cleaned' };
      }),
  },
  "/facilities/housekeeping/schedule": {
    ui: 5,
    title: "Cleaning Schedule", description: "Roster and frequency (e.g., 2-hourly) planning for cleaning staff across zones.",
    stats: [{ label: "Active Shifts", color: "text-blue-400", value: "3" }, { label: "Total HK Staff", color: "text-emerald-400", value: "120" }, { label: "Absent Today", color: "text-red-400", value: "5" }],
    columns: [["Zone/Area", "zonearea"], ["Frequency", "frequency"], ["Shift", "shift"], ["Assigned Staff", "assignedstaff"], ["Supervisor", "supervisor"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { zonearea: 'Lobby Floor ' + (1 + i), frequency: '2 Hourly', shift: 'Morning', assignedstaff: 'Staff ' + (1 + i), supervisor: 'Supv Alice', status: 'Active' };
      }),
  },
  "/facilities/housekeeping/ward": {
    ui: 5,
    title: "Ward Cleaning", description: "Routine mopping and sanitization logs for general wards.",
    stats: [{ label: "Wards Cleaned", color: "text-emerald-400", value: "24/24" }, { label: "Missed Schedules", color: "text-red-400", value: "0" }, { label: "Infection Alerts", color: "text-green-500", value: "0" }],
    columns: [["Ward Name", "wardname"], ["Last Cleaned", "lastcleaned"], ["Next Due", "nextdue"], ["Cleaning Standard", "cleaningstandard"], ["Checked By", "checkedby"]],
    badge: ["Status", "status", {"Compliant":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { wardname: 'Ward ' + (1 + i), lastcleaned: '2 Hrs Ago', nextdue: 'In 30 Mins', cleaningstandard: 'Standard', checkedby: 'Supv Alice', status: 'Compliant' };
      }),
  },
  "/facilities/laundry/damaged": {
    ui: 5,
    title: "Damaged Linen", description: "Logging torn or irreparably stained linen for condemnation and write-off.",
    stats: [{ label: "Damaged (Mo)", color: "text-amber-400", value: "45 Pieces" }, { label: "Write-off Value", color: "text-red-400", value: "$250" }, { label: "Sent for Repair", color: "text-blue-400", value: "12" }],
    columns: [["Report ID", "reportid"], ["Linen Type", "linentype"], ["Reported By", "reportedby"], ["Damage Reason", "damagereason"], ["Action", "action"]],
    badge: ["Status", "status", {"Logged":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reportid: 'DMG-' + (4001 + i), linentype: 'Patient Gown', reportedby: 'Laundry Staff', damagereason: 'Torn', action: i === 0 ? 'Condemned' : 'Sent for Stitching', status: 'Logged' };
      }),
  },
  "/facilities/laundry/inventory": {
    ui: 5,
    title: "Linen Inventory", description: "Tracking total hospital linen stock (Bed sheets, blankets, scrubs, gowns).",
    stats: [{ label: "Total Pieces", color: "text-blue-400", value: "15,000" }, { label: "Shortage Alerts", color: "text-red-400", value: "2" }, { label: "Annual Loss %", color: "text-amber-400", value: "3%" }],
    columns: [["Linen Type", "linentype"], ["Total Stock", "totalstock"], ["In Use (Wards)", "inusewards"], ["In Laundry", "inlaundry"], ["In Store", "instore"]],
    badge: ["Status", "status", {"Sufficient":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Bed Sheet - White', 'Patient Gown', 'Doctor Scrubs', 'Pillow Cover', 'Blanket'];
        return { linentype: types[i], totalstock: (2000 - i * 200).toString(), inusewards: (1000 - i * 100).toString(), inlaundry: (500 - i * 50).toString(), instore: (500 - i * 50).toString(), status: 'Sufficient' };
      }),
  },
  "/facilities/laundry/issue": {
    ui: 5,
    title: "Linen Issue", description: "Dispatching fresh linen from the central store to various wards and departments.",
    stats: [{ label: "Pieces Issued (Today)", color: "text-blue-400", value: "1,200" }, { label: "Requests Pending", color: "text-amber-400", value: "4" }, { label: "Top Requestor", color: "text-emerald-400", value: "ICU" }],
    columns: [["Transaction ID", "transactionid"], ["Department/Ward", "departmentward"], ["Linen Type", "linentype"], ["Qty Issued", "qtyissued"], ["Issued By", "issuedby"], ["Date", "date"]],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { transactionid: 'IS-' + (1001 + i), departmentward: 'Ward ' + (1 + i), linentype: 'Bed Sheets', qtyissued: (50 - i * 5).toString(), issuedby: 'Store Admin', date: 'Today 08:00' };
      }),
  },
  "/facilities/laundry/processing": {
    ui: 5,
    title: "Laundry Processing", description: "Tracking internal washing cycles or dispatch/receipt from external laundry vendors.",
    stats: [{ label: "Current Wash Load", color: "text-blue-400", value: "450 Kg" }, { label: "Vendor Turnaround", color: "text-emerald-400", value: "24 Hrs" }, { label: "Delayed Batches", color: "text-emerald-400", value: "0" }],
    columns: [["Batch ID", "batchid"], ["Vendor/Machine", "vendormachine"], ["Weight (Kg)", "weightkg"], ["Sent Time", "senttime"], ["Expected Return", "expectedreturn"]],
    badge: ["Status", "status", {"Processing":"amber","Returned":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { batchid: 'LDY-' + (3001 + i), vendor: 'Vendor A', weightkg: (100 - i * 10).toString(), senttime: 'Yesterday 18:00', expectedreturn: 'Today 14:00', status: i < 2 ? 'Processing' : 'Returned' };
      }),
  },
  "/facilities/laundry/reports": {
    ui: 5,
    title: "Laundry Reports", description: "Consumption, stock discrepancy, and cost per wash cycle reporting.",
    stats: [{ label: "Laundry Cost (Mo)", color: "text-blue-400", value: "$4,500" }, { label: "Avg Cost/Kg", color: "text-emerald-400", value: "$0.80" }, { label: "Overall Shortage", color: "text-emerald-400", value: "0.5%" }],
    columns: [["Report Name", "reportname"], ["Period", "period"], ["Total Wash Weight", "totalwashweight"], ["Cost Incurred", "costincurred"], ["Discrepancy %", "discrepancy"]],
    badge: ["Status", "status", {"Generated":"blue"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reportname: 'Monthly Consumption', period: 'June 2026', totalwashweight: '5,400 Kg', costincurred: '$4,320', discrepancy: '0.5%', status: 'Generated' };
      }),
  },
  "/facilities/laundry/return": {
    ui: 5,
    title: "Linen Return", description: "Receiving soiled or infected linen from wards for washing.",
    stats: [{ label: "Pieces Returned (Today)", color: "text-amber-400", value: "1,150" }, { label: "Infected Linen (Red Bag)", color: "text-red-400", value: "45" }, { label: "Count Mismatch", color: "text-red-400", value: "2" }],
    columns: [["Return ID", "returnid"], ["From Ward", "fromward"], ["Linen Type", "linentype"], ["Condition", "condition"], ["Qty Received", "qtyreceived"], ["Date", "date"]],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { returnid: 'RT-' + (2001 + i), fromward: 'Ward ' + (1 + i), linentype: 'Mixed', condition: i === 0 ? 'Infected' : 'Soiled', qtyreceived: (45 - i * 5).toString(), date: 'Today 09:00' };
      }),
  },
  "/facilities/maintenance/amc": {
    ui: 5,
    title: "AMC Management", description: "Tracking Annual Maintenance Contracts for facility assets with external vendors.",
    stats: [{ label: "Active AMCs", color: "text-blue-400", value: "34" }, { label: "Expiring in 30D", color: "text-amber-400", value: "3" }, { label: "Total AMC Value", color: "text-emerald-400", value: "$120K" }],
    columns: [["Contract ID", "contractid"], ["Asset/Service", "assetservice"], ["Vendor", "vendor"], ["Start Date", "startdate"], ["Expiry Date", "expirydate"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const assets = ['Lift Maintenance', 'HVAC Service', 'Pest Control', 'Fire Systems', 'DG Set Service'];
        return { contractid: 'AMC-' + (5001 + i), assetservice: assets[i], vendor: 'Vendor ' + (1 + i), startdate: '01 Jan 2026', expirydate: '31 Dec 2026', status: 'Active' };
      }),
  },
  "/facilities/maintenance/breakdown": {
    ui: 5,
    title: "Breakdown Requests", description: "Emergency requests for unexpected equipment or facility failures (e.g., pipe burst).",
    stats: [{ label: "Active Breakdowns", color: "text-red-400", value: "3" }, { label: "MTTR", color: "text-emerald-400", value: "1.2 Hrs" }, { label: "Resolved Today", color: "text-blue-400", value: "5" }],
    columns: [["Ticket ID", "ticketid"], ["Reported By", "reportedby"], ["Location", "location"], ["Issue Description", "issuedescription"], ["Reported Time", "reportedtime"]],
    badge: ["Status", "status", {"New":"gray","Assigned":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { ticketid: 'BRK-' + (4001 + i), reportedby: 'Nurse Alice', location: 'Ward B', issuedescription: 'Power trip', reportedtime: '15 mins ago', status: i === 0 ? 'New' : 'Assigned' };
      }),
  },
  "/facilities/maintenance/corrective": {
    ui: 5,
    title: "Corrective Maintenance", description: "Tasks identified during preventive checks that require repair or part replacement.",
    stats: [{ label: "Active CM Jobs", color: "text-amber-400", value: "12" }, { label: "Awaiting Parts", color: "text-red-400", value: "4" }, { label: "Completed (Mo)", color: "text-emerald-400", value: "34" }],
    columns: [["CM Number", "cmnumber"], ["Linked PM", "linkedpm"], ["Asset Name", "assetname"], ["Defect Found", "defectfound"], ["Parts Required", "partsrequired"]],
    badge: ["Status", "status", {"Awaiting Spares":"amber","In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { cmnumber: 'CM-' + (3001 + i), linkedpm: 'PM-200' + i, assetname: 'Water Pump', defectfound: 'Bearing Noise', partsrequired: 'Bearing Kit', status: i === 0 ? 'Awaiting Spares' : 'In Progress' };
      }),
  },
  "/facilities/maintenance/dashboard": {
    ui: 5,
    title: "Maintenance Dashboard", description: "Overview of all maintenance operations, open tickets, and engineer workload.",
    stats: [{ label: "Open Work Orders", color: "text-amber-400", value: "34" }, { label: "Avg Resolution Time", color: "text-emerald-400", value: "4.5 Hrs" }, { label: "SLA Breach", color: "text-red-400", value: "2" }],
    columns: [["Metric", "metric"], ["Value", "value"], ["Target", "target"], ["Variance", "variance"], ["Trend", "trend"]],
    badge: ["Status", "status", {"On Track":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const metrics = ['PM Completion Rate', 'Mean Time to Repair', 'Breakdown %', 'SLA Adherence', 'Cost vs Budget'];
        return { metric: metrics[i], value: '95%', target: '>90%', variance: '+5%', trend: 'Upward', status: 'On Track' };
      }),
  },
  "/facilities/maintenance/history": {
    ui: 5,
    title: "Service History", description: "Historical log of all maintenance activities per asset for lifecycle costing.",
    stats: [{ label: "Total Records", color: "text-blue-400", value: "12,500" }, { label: "Maint. Cost YTD", color: "text-amber-400", value: "$45,000" }, { label: "Most Repaired Asset", color: "text-red-400", value: "Lift 3" }],
    columns: [["Asset ID", "assetid"], ["Asset Name", "assetname"], ["Date of Service", "dateofservice"], ["WO/Ticket ID", "woticketid"], ["Cost Incurred", "costincurred"]],
    badge: ["Status", "status", {"Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { assetid: 'AST-L00' + (1 + i), assetname: 'Lift ' + (1 + i), dateofservice: '15 ' + ['Jun', 'Jul'][i % 2] + ' 2026', woticketid: 'WO-100' + i, costincurred: '$' + (150 + i * 50), status: 'Completed' };
      }),
  },
  "/facilities/maintenance/preventive": {
    ui: 5,
    title: "Preventive Maintenance", description: "Scheduled calendar for routine servicing of non-medical assets (HVAC, Lifts, DG Sets).",
    stats: [{ label: "PM Due This Week", color: "text-blue-400", value: "24" }, { label: "PM Completion %", color: "text-emerald-400", value: "98%" }, { label: "Overdue PM", color: "text-red-400", value: "2" }],
    columns: [["Schedule ID", "scheduleid"], ["Asset Category", "assetcategory"], ["Location", "location"], ["Last Serviced", "lastserviced"], ["Next Due", "nextdue"]],
    badge: ["Status", "status", {"Due Now":"amber","Scheduled":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const assets = ['Lift 1', 'Main HVAC', 'DG Set 500kVA', 'Water Pump 1', 'Fire Panel'];
        return { scheduleid: 'PM-' + (2001 + i), assetcategory: assets[i], location: 'Main Block', lastserviced: 'Last Month', nextdue: i === 0 ? 'Today' : 'Next Week', status: i === 0 ? 'Due Now' : 'Scheduled' };
      }),
  },
  "/facilities/maintenance/work-orders": {
    ui: 5,
    title: "Work Orders", description: "Central ticketing system for all reactive and preventive maintenance tasks.",
    stats: [{ label: "Total Open WO", color: "text-blue-400", value: "45" }, { label: "Critical WO", color: "text-red-400", value: "3" }, { label: "Completed (Today)", color: "text-emerald-400", value: "18" }],
    columns: [["WO Number", "wonumber"], ["Asset/Location", "assetlocation"], ["Issue Type", "issuetype"], ["Assigned To", "assignedto"], ["Priority", "priority"]],
    badge: ["Status", "status", {"Open":"amber","In Progress":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { wonumber: 'WO-' + (1001 + i), assetlocation: 'AC Unit - Room 10' + i, issuetype: 'Cooling Issue', assignedto: 'Tech Bob', priority: i === 0 ? 'Critical' : 'Normal', status: i === 0 ? 'Open' : 'In Progress' };
      }),
  },
  "/facilities/reports/ambulance": {
    ui: 5,
    title: "Ambulance Report", description: "Trip distances, fuel efficiency, and revenue generated vs maintenance costs.",
    stats: [{ label: "Fleet Revenue (Mo)", color: "text-emerald-400", value: "$24,000" }, { label: "Running Cost", color: "text-red-400", value: "$8,500" }, { label: "Avg Response", color: "text-blue-400", value: "14 Mins" }],
    columns: [["Vehicle No", "vehicleno"], ["Trips", "trips"], ["Total Distance (Km)", "totaldistancekm"], ["Fuel Efficiency", "fuelefficiency"], ["Net Revenue", "netrevenue"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { vehicleno: 'MH12 AB ' + (1000 + i), trips: (45 - i * 5).toString(), totaldistancekm: (800 - i * 50).toString(), fuelefficiency: '9 km/l', netrevenue: '$' + (3000 - i * 200), status: 'Generated' };
      }),
  },
  "/facilities/reports/amc": {
    ui: 5,
    title: "AMC Report", description: "Upcoming renewals, vendor SLA adherence, and contract value summaries.",
    stats: [{ label: "Total AMC Spend", color: "text-blue-400", value: "$450,000" }, { label: "Avg SLA Score", color: "text-emerald-400", value: "92%" }, { label: "To Renew (Next 30D)", color: "text-amber-400", value: "4" }],
    columns: [["Vendor", "vendor"], ["Service", "service"], ["Contract Value", "contractvalue"], ["SLA Score", "slascore"], ["Renewal Recommendation", "renewalrecommendation"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { vendor: 'Vendor ' + (1 + i), service: 'HVAC', contractvalue: '$' + (15000 - i * 1000), slascore: (95 - i) + '%', renewalrecommendation: i === 0 ? 'Review Required' : 'Renew', status: 'Generated' };
      }),
  },
  "/facilities/reports/housekeeping": {
    ui: 5,
    title: "Housekeeping Report", description: "Cleaning compliance, consumable usage, and infection control correlations.",
    stats: [{ label: "Overall Compliance", color: "text-emerald-400", value: "98%" }, { label: "Chemicals Cost", color: "text-blue-400", value: "$2,400" }, { label: "Staff Absenteeism", color: "text-amber-400", value: "4%" }],
    columns: [["Zone", "zone"], ["Schedules Met", "schedulesmet"], ["Missed", "missed"], ["Consumables Cost", "consumablescost"], ["Infection Incidents", "infectionincidents"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { zone: 'ICU Block', schedulesmet: '120', missed: i === 0 ? '2' : '0', consumablescost: '$450', infectionincidents: '0', status: 'Generated' };
      }),
  },
  "/facilities/reports/laundry": {
    ui: 5,
    title: "Laundry Report", description: "Linen loss percentages, wash cycles per item, and vendor billing.",
    stats: [{ label: "Total Wash (Mo)", color: "text-blue-400", value: "14,500 Kg" }, { label: "Overall Loss Rate", color: "text-emerald-400", value: "1.2%" }, { label: "Vendor Payout", color: "text-amber-400", value: "$12,500" }],
    columns: [["Linen Type", "linentype"], ["Total Washed (Kg)", "totalwashedkg"], ["Torn/Condemned", "torncondemned"], ["Loss %", "loss"], ["Vendor Bill", "vendorbill"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { linentype: 'Bed Sheets', totalwashedkg: '4,500', torncondemned: (20 - i).toString(), loss: '1.5%', vendorbill: '$3,400', status: 'Generated' };
      }),
  },
  "/facilities/reports/maintenance": {
    ui: 5,
    title: "Maintenance Report", description: "MTTR, PM completion rates, and breakdown frequency analysis.",
    stats: [{ label: "Total Cost YTD", color: "text-blue-400", value: "$45,000" }, { label: "SLA Adherence", color: "text-emerald-400", value: "92%" }, { label: "Backlog WOs", color: "text-amber-400", value: "15" }],
    columns: [["Report Type", "reporttype"], ["Period", "period"], ["Total WOs", "totalwos"], ["Avg Resolution Time", "avgresolutiontime"], ["Cost Incurred", "costincurred"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reporttype: 'Monthly Summary', period: 'June 2026', totalwos: (300 - i * 20).toString(), avgresolutiontime: '4.5 Hrs', costincurred: '$' + (5000 - i * 500), status: 'Generated' };
      }),
  },
  "/facilities/reports/mortuary": {
    ui: 5,
    title: "Mortuary Report", description: "Utilization of cold cabinets, autopsy counts, and average storage durations.",
    stats: [{ label: "Utilization %", color: "text-blue-400", value: "45%" }, { label: "Total Handled", color: "text-emerald-400", value: "120" }, { label: "Longest Stored", color: "text-amber-400", value: "14 Days" }],
    columns: [["Month", "month"], ["Admissions", "admissions"], ["Releases", "releases"], ["MLC Cases", "mlccases"], ["Avg Storage Time", "avgstoragetime"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { month: ['June', 'May', 'April', 'March', 'Feb'][i] + ' 2026', admissions: (20 - i).toString(), releases: (19 - i).toString(), mlccases: (5 - i).toString(), avgstoragetime: '24 Hrs', status: 'Generated' };
      }),
  },
  "/facilities/reports/security": {
    ui: 5,
    title: "Security Report", description: "Incident summaries, visitor volumes, and guard attendance metrics.",
    stats: [{ label: "Total Visitors (Mo)", color: "text-blue-400", value: "12,450" }, { label: "Security Incidents", color: "text-emerald-400", value: "4" }, { label: "Guard Shortage", color: "text-amber-400", value: "2 Shifts" }],
    columns: [["Metric", "metric"], ["Total Count", "totalcount"], ["Daily Average", "dailyaverage"], ["Exceptions/Breaches", "exceptionsbreaches"], ["Action Taken", "actiontaken"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { metric: 'Visitor Passes Issued', totalcount: '12,450', dailyaverage: '415', exceptionsbreaches: '12 Overstays', actiontaken: 'Warnings Issued', status: 'Generated' };
      }),
  },
  "/facilities/reports/utility": {
    ui: 5,
    title: "Utility Report", description: "Electricity and water consumption trends vs budget.",
    stats: [{ label: "Power Cost (Mo)", color: "text-red-400", value: "$34,000" }, { label: "Water Cost (Mo)", color: "text-blue-400", value: "$4,500" }, { label: "Green Energy %", color: "text-emerald-400", value: "15%" }],
    columns: [["Utility Type", "utilitytype"], ["Consumption", "consumption"], ["Peak Usage Time", "peakusagetime"], ["Cost", "cost"], ["Variance vs Budget", "variancevsbudget"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { utilitytype: i === 0 ? 'Electricity' : 'Water', consumption: i === 0 ? '350,000 kWh' : '1.5M Ltrs', peakusagetime: '14:00 - 16:00', cost: i === 0 ? '$34,000' : '$4,500', variancevsbudget: '+2%', status: 'Generated' };
      }),
  },
  "/facilities/reports/waste": {
    ui: 5,
    title: "Waste Report", description: "Biomedical waste generation per department and disposal compliance.",
    stats: [{ label: "Total Bio-Waste", color: "text-blue-400", value: "4,500 Kg" }, { label: "Disposal Cost", color: "text-amber-400", value: "$2,800" }, { label: "Segregation Errors", color: "text-red-400", value: "5" }],
    columns: [["Department", "department"], ["Yellow (Kg)", "yellowkg"], ["Red (Kg)", "redkg"], ["Blue/White (Kg)", "bluewhitekg"], ["Compliance Score", "compliancescore"]],
    badge: ["Status", "status", {"Generated":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { department: 'OT Block', yellowkg: '450', redkg: '300', bluewhitekg: '50', compliancescore: '98%', status: 'Generated' };
      }),
  },
  "/facilities/security/dashboard": {
    ui: 5,
    title: "Security Dashboard", description: "Overview of security personnel deployment, incidents, and access control.",
    stats: [{ label: "Active Guards", color: "text-blue-400", value: "45" }, { label: "Current Visitors", color: "text-emerald-400", value: "120" }, { label: "Security Alerts", color: "text-green-500", value: "0" }],
    columns: [["Metric", "metric"], ["Value", "value"], ["Target", "target"], ["Variance", "variance"], ["Trend", "trend"]],
    badge: ["Status", "status", {"Normal":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const metrics = ['Staff Attendance', 'Visitor Count', 'Vehicle Entries', 'Incident Reports', 'CCTV Uptime'];
        return { metric: metrics[i], value: '98%', target: '100%', variance: '-2%', trend: 'Stable', status: 'Normal' };
      }),
  },
  "/facilities/security/gatepass": {
    ui: 5,
    title: "Gate Pass (Material)", description: "Returnable and non-returnable gate passes for material entering/leaving premises.",
    stats: [{ label: "Active Passes", color: "text-blue-400", value: "15" }, { label: "Pending Return", color: "text-amber-400", value: "3" }, { label: "Outward Movement", color: "text-emerald-400", value: "45 (Today)" }],
    columns: [["Gate Pass No", "gatepassno"], ["Type", "type"], ["Vendor/Person", "vendorperson"], ["Items Description", "itemsdescription"], ["Authorized By", "authorizedby"]],
    badge: ["Status", "status", {"Pending Return":"amber","Closed":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { gatepassno: 'GP-' + (2001 + i), type: i % 2 === 0 ? 'Returnable' : 'Non-Returnable', vendorperson: 'Vendor A', itemsdescription: 'IT Equipment Repair', authorizedby: 'IT Head', status: i === 0 ? 'Pending Return' : 'Closed' };
      }),
  },
  "/facilities/security/incident": {
    ui: 5,
    title: "Incident Reports", description: "Logs of thefts, affrays, unauthorized access, or safety breaches.",
    stats: [{ label: "Incidents (Mo)", color: "text-amber-400", value: "4" }, { label: "Police Cases (FIR)", color: "text-emerald-400", value: "0" }, { label: "Resolved", color: "text-blue-400", value: "3" }],
    columns: [["Incident ID", "incidentid"], ["Category", "category"], ["Location", "location"], ["Reported By", "reportedby"], ["Date/Time", "datetime"]],
    badge: ["Status", "status", {"Under Investigation":"amber","Resolved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { incidentid: 'INC-' + (3001 + i), category: i === 0 ? 'Theft' : 'Argument', location: 'OPD Waiting', reportedby: 'Guard Bob', datetime: 'Yesterday 14:00', status: i === 0 ? 'Under Investigation' : 'Resolved' };
      }),
  },
  "/facilities/security/lost": {
    ui: 5,
    title: "Lost & Found", description: "Security log of items found on premises and handover records.",
    stats: [{ label: "Items Found (Mo)", color: "text-blue-400", value: "18" }, { label: "Claimed", color: "text-emerald-400", value: "12" }, { label: "In Custody", color: "text-amber-400", value: "6" }],
    columns: [["Item ID", "itemid"], ["Description", "description"], ["Found By", "foundby"], ["Location Found", "locationfound"], ["Handed To", "handedto"]],
    badge: ["Status", "status", {"In Safe":"amber","Returned":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { itemid: 'LF-' + (5001 + i), description: 'Mobile Phone', foundby: 'HK Staff', locationfound: 'Washroom 2', handedto: i === 0 ? '-' : 'Owner', status: i === 0 ? 'In Safe' : 'Returned' };
      }),
  },
  "/facilities/security/staff": {
    ui: 5,
    title: "Security Staff", description: "Roster, shifts, and post deployment (e.g., Main Gate, ER Entrance) of security guards.",
    stats: [{ label: "Total Strength", color: "text-blue-400", value: "65" }, { label: "On Duty", color: "text-emerald-400", value: "22" }, { label: "Reliever Available", color: "text-emerald-400", value: "4" }],
    columns: [["Guard Name", "guardname"], ["ID", "id"], ["Agency", "agency"], ["Current Post", "currentpost"], ["Shift", "shift"]],
    badge: ["Status", "status", {"On Duty":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const posts = ['Main Gate', 'ER Entrance', 'ICU Lobby', 'Parking', 'Patrol'];
        return { guardname: 'Guard ' + (1 + i), id: 'SEC-' + (101 + i), agency: 'SecureForce', currentpost: posts[i], shift: 'Morning', status: 'On Duty' };
      }),
  },
  "/facilities/security/visitor": {
    ui: 5,
    title: "Visitor Verification", description: "Logging visitors, issuing passes, and enforcing visiting hour rules.",
    stats: [{ label: "Passes Issued (Today)", color: "text-blue-400", value: "340" }, { label: "Overstaying Visitors", color: "text-red-400", value: "12" }, { label: "Banned Persons", color: "text-amber-400", value: "5" }],
    columns: [["Pass ID", "passid"], ["Visitor Name", "visitorname"], ["Patient Visited", "patientvisited"], ["Ward/Bed", "wardbed"], ["In Time", "intime"]],
    badge: ["Status", "status", {"Overstaying":"amber","Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { passid: 'VIS-' + (1001 + i), visitorname: 'John Doe ' + i, patientvisited: 'Patient ' + i, wardbed: 'Ward A Bed ' + i, intime: '10:00 AM', status: i === 0 ? 'Overstaying' : 'Active' };
      }),
  },
  "/facilities/transport/driver": {
    ui: 5,
    title: "Driver Management", description: "Roster and compliance tracking for transport drivers.",
    stats: [{ label: "Total Drivers", color: "text-blue-400", value: "12" }, { label: "On Leave", color: "text-amber-400", value: "1" }, { label: "Accident Free Days", color: "text-emerald-400", value: "340" }],
    columns: [["Driver Name", "drivername"], ["License Type", "licensetype"], ["Assigned Vehicle", "assignedvehicle"], ["Shift", "shift"], ["Overtime Hrs", "overtimehrs"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { drivername: 'Driver ' + (1 + i), licensetype: 'Heavy Vehicle', assignedvehicle: 'Staff Bus 1', shift: 'Night Shift', overtimehrs: (2 + i).toString(), status: 'Active' };
      }),
  },
  "/facilities/transport/fuel": {
    ui: 5,
    title: "Fuel Log", description: "Tracking fuel consumption, issuing fuel cards, and checking mileage efficiency.",
    stats: [{ label: "Fuel Cost (Mo)", color: "text-blue-400", value: "$3,400" }, { label: "Avg Mileage", color: "text-emerald-400", value: "8 km/l" }, { label: "Anomalies Detected", color: "text-green-500", value: "0" }],
    columns: [["Date", "date"], ["Vehicle", "vehicle"], ["Driver", "driver"], ["Fuel Added (Ltrs)", "fueladdedltrs"], ["Cost", "cost"]],
    badge: ["Status", "status", {"Verified":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { date: 'Yesterday', vehicle: 'Supply Van', driver: 'Driver Bob', fueladdedltrs: '45', cost: '$40', status: 'Verified' };
      }),
  },
  "/facilities/transport/maintenance": {
    ui: 5,
    title: "Vehicle Maintenance", description: "Tracking periodic servicing, tire replacements, and PUC renewals.",
    stats: [{ label: "Maintenance Cost YTD", color: "text-amber-400", value: "$8,500" }, { label: "PUC Compliance", color: "text-emerald-400", value: "100%" }, { label: "Insurance Renewals", color: "text-blue-400", value: "2 (This Month)" }],
    columns: [["Vehicle", "vehicle"], ["Maintenance Type", "maintenancetype"], ["Workshop", "workshop"], ["Cost", "cost"], ["Next Due Date", "nextduedate"]],
    badge: ["Status", "status", {"Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { vehicle: 'Staff Bus 2', maintenancetype: 'Oil Change', workshop: 'Authorized Center', cost: '$150', nextduedate: 'Oct 2026', status: 'Completed' };
      }),
  },
  "/facilities/transport/requests": {
    ui: 5,
    title: "Transport Requests", description: "Internal requests for transport (e.g., dropping samples to a lab, picking up a visiting doctor).",
    stats: [{ label: "Pending Requests", color: "text-amber-400", value: "3" }, { label: "Completed Today", color: "text-emerald-400", value: "12" }, { label: "Rejected", color: "text-red-400", value: "1" }],
    columns: [["Request ID", "requestid"], ["Department", "department"], ["Purpose", "purpose"], ["Date/Time", "datetime"], ["Assigned Vehicle", "assignedvehicle"]],
    badge: ["Status", "status", {"Pending Approval":"amber","Approved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { requestid: 'TREQ-' + (1001 + i), department: 'Pathology', purpose: 'Sample Drop', datetime: 'Today 14:00', assignedvehicle: i === 0 ? '-' : 'Supply Van', status: i === 0 ? 'Pending Approval' : 'Approved' };
      }),
  },
  "/facilities/transport/vehicle": {
    ui: 5,
    title: "Vehicle Management", description: "Managing non-ambulance fleet (Staff buses, supply vans, VIP cars).",
    stats: [{ label: "Total Vehicles", color: "text-blue-400", value: "8" }, { label: "Active on Route", color: "text-emerald-400", value: "4" }, { label: "Due for Service", color: "text-amber-400", value: "1" }],
    columns: [["Vehicle Reg", "vehiclereg"], ["Type", "type"], ["Capacity", "capacity"], ["Allocated To", "allocatedto"], ["Next Servicing", "nextservicing"]],
    badge: ["Status", "status", {"Active":"emerald","Maintenance Due":"amber"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const types = ['Staff Bus', 'Supply Van', 'Pharmacy Van', 'VIP Car', 'Staff Bus'];
        return { vehiclereg: 'MH12 XY ' + (2000 + i), type: types[i], capacity: types[i] === 'Staff Bus' ? '40' : '2', allocatedto: 'HR / Admin', nextservicing: i === 1 ? 'Next Week' : 'In 3 Months', status: i === 1 ? 'Maintenance Due' : 'Active' };
      }),
  },
  "/facilities/vendors/directory": {
    ui: 5,
    title: "Vendor Directory", description: "Central registry of all facility and maintenance vendors.",
    stats: [{ label: "Total Vendors", color: "text-blue-400", value: "45" }, { label: "Active Contracts", color: "text-emerald-400", value: "32" }, { label: "Blacklisted", color: "text-red-400", value: "2" }],
    columns: [["Vendor ID", "vendorid"], ["Company Name", "companyname"], ["Service Category", "servicecategory"], ["Contact Person", "contactperson"], ["Rating", "rating"]],
    badge: ["Status", "status", {"Active":"emerald","Blacklisted":"red"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const cats = ['HVAC Maintenance', 'Bio-waste Disposal', 'Laundry Services', 'Security Agency', 'Elevator AMC'];
        return { vendorid: 'VEN-' + (1001 + i), companyname: 'Company ' + (1 + i), servicecategory: cats[i], contactperson: 'John Doe', rating: (4.5 - i * 0.2).toFixed(1) + '/5', status: i === 4 ? 'Blacklisted' : 'Active' };
      }),
  },
  "/facilities/vendors/performance": {
    ui: 5,
    title: "Vendor Performance", description: "SLA tracking and penalty calculation for underperforming vendors.",
    stats: [{ label: "Avg SLA Compliance", color: "text-emerald-400", value: "92%" }, { label: "Penalties (YTD)", color: "text-red-400", value: "$4,500" }, { label: "Top Vendor", color: "text-blue-400", value: "SecureForce" }],
    columns: [["Vendor", "vendor"], ["Service", "service"], ["SLA Target", "slatarget"], ["Actual Performance", "actualperformance"], ["Penalties Levied", "penaltieslevied"]],
    badge: ["Status", "status", {"Warning Issued":"amber","Compliant":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { vendor: 'Vendor ' + (1 + i), service: 'Security', slatarget: '99%', actualperformance: (98 - i) + '%', penaltieslevied: i === 0 ? '$500' : '-', status: i === 0 ? 'Warning Issued' : 'Compliant' };
      }),
  },
  "/facilities/vendors/providers": {
    ui: 5,
    title: "Service Providers", description: "On-call or rate-contract providers for ad-hoc civil or electrical work.",
    stats: [{ label: "Active Providers", color: "text-blue-400", value: "15" }, { label: "Jobs Assigned", color: "text-emerald-400", value: "45 (Mo)" }, { label: "Avg Response", color: "text-emerald-400", value: "4 Hrs" }],
    columns: [["Provider Name", "providername"], ["Trade/Skill", "tradeskill"], ["Rate Card", "ratecard"], ["Jobs Done (YTD)", "jobsdoneytd"], ["Quality Score", "qualityscore"]],
    badge: ["Status", "status", {"Approved":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { providername: 'Plumbing Pros ' + i, tradeskill: 'Plumbing', ratecard: 'Standard', jobsdoneytd: (20 - i * 2).toString(), qualityscore: '95%', status: 'Approved' };
      }),
  },
  "/facilities/vendors/renewal": {
    ui: 5,
    title: "Contract Renewal", description: "Workflow for evaluating vendor performance before renewing annual contracts.",
    stats: [{ label: "Pending Renewals", color: "text-amber-400", value: "5" }, { label: "Avg Increment", color: "text-blue-400", value: "5%" }, { label: "Rejected Renewals", color: "text-red-400", value: "1" }],
    columns: [["Contract ID", "contractid"], ["Vendor", "vendor"], ["Current Value", "currentvalue"], ["Proposed Value", "proposedvalue"], ["HOD Approval", "hodapproval"]],
    badge: ["Status", "status", {"Under Review":"amber","Renewed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { contractid: 'CTR-' + (3001 + i), vendor: 'Vendor ' + (1 + i), currentvalue: '$10,000', proposedvalue: '$10,500', hodapproval: i === 0 ? 'Pending' : 'Approved', status: i === 0 ? 'Under Review' : 'Renewed' };
      }),
  },
  "/facilities/waste/biomedical": {
    ui: 5,
    title: "Biomedical Waste", description: "Tracking the generation and weighing of biomedical waste (Red, Yellow, Blue bins).",
    stats: [{ label: "Waste Gen Today", color: "text-blue-400", value: "450 Kg" }, { label: "Yellow Bag Weight", color: "text-amber-400", value: "200 Kg" }, { label: "Red Bag Weight", color: "text-red-400", value: "150 Kg" }],
    columns: [["Log ID", "logid"], ["Department", "department"], ["Waste Category", "wastecategory"], ["Weight (Kg)", "weightkg"], ["Date/Time", "datetime"]],
    badge: ["Status", "status", {"Logged":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        const cats = ['Yellow (Infected)', 'Red (Plastics)', 'Blue (Glass)', 'White (Sharps)', 'Yellow (Infected)'];
        return { logid: 'BMW-' + (1001 + i), department: 'ICU', wastecategory: cats[i], weightkg: (10 + i * 2).toString(), datetime: 'Today 10:00', status: 'Logged' };
      }),
  },
  "/facilities/waste/collection": {
    ui: 5,
    title: "Waste Collection", description: "Logging the internal collection route by housekeeping from wards to central storage.",
    stats: [{ label: "Routes Completed", color: "text-emerald-400", value: "12/12" }, { label: "Pending Routes", color: "text-green-500", value: "0" }, { label: "Total Bags", color: "text-blue-400", value: "85" }],
    columns: [["Route ID", "routeid"], ["Floor/Wing", "floorwing"], ["Collected By", "collectedby"], ["Bags Count", "bagscount"], ["Time", "time"]],
    badge: ["Status", "status", {"Completed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { routeid: 'WC-' + (2001 + i), floorwing: 'Level ' + (1 + i), collectedby: 'HK Staff ' + i, bagscount: (15 + i).toString(), time: '09:00 AM', status: 'Completed' };
      }),
  },
  "/facilities/waste/compliance": {
    ui: 5,
    title: "Compliance Reports", description: "Statutory reports required by Pollution Control Boards regarding waste generation.",
    stats: [{ label: "Regulatory Compliance", color: "text-emerald-400", value: "100%" }, { label: "Last Filed", color: "text-blue-400", value: "June 2026" }, { label: "Next Due", color: "text-amber-400", value: "15 Aug 2026" }],
    columns: [["Report Type", "reporttype"], ["Filing Period", "filingperiod"], ["Generated By", "generatedby"], ["Filing Date", "filingdate"], ["Acknowledgement No", "acknowledgementno"]],
    badge: ["Status", "status", {"Filed":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { reporttype: 'Annual BMW Return', filingperiod: 'FY 25-26', generatedby: 'Facility Head', filingdate: '10 Apr 2026', acknowledgementno: 'ACK-9876' + i, status: 'Filed' };
      }),
  },
  "/facilities/waste/disposal": {
    ui: 5,
    title: "Waste Disposal", description: "Final manifest and tracking of waste handed over to the external authorized vendor.",
    stats: [{ label: "Vendor Pickups (Mo)", color: "text-blue-400", value: "30" }, { label: "Total Disposed", color: "text-amber-400", value: "14,500 Kg" }, { label: "Disposal Cost", color: "text-red-400", value: "$2,400" }],
    columns: [["Manifest No", "manifestno"], ["Vehicle Reg", "vehiclereg"], ["Total Weight (Kg)", "totalweightkg"], ["Authorized Sign", "authorizedsign"], ["Date", "date"]],
    badge: ["Status", "status", {"Dispatched":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { manifestno: 'MF-' + (4001 + i), vehiclereg: 'MH12 XX 9876', totalweightkg: (400 + i * 10).toString(), authorizedsign: 'Admin Head', date: 'Yesterday', status: 'Dispatched' };
      }),
  },
  "/facilities/waste/segregation": {
    ui: 5,
    title: "Waste Segregation", description: "Auditing and reporting any improper mixing of waste at the source (e.g., plastics in yellow bin).",
    stats: [{ label: "Segregation Compliance", color: "text-emerald-400", value: "95%" }, { label: "Violations (Mo)", color: "text-red-400", value: "4" }, { label: "Staff Retrained", color: "text-amber-400", value: "8" }],
    columns: [["Audit ID", "auditid"], ["Department", "department"], ["Violation Found", "violationfound"], ["Penalty/Warning", "penaltywarning"], ["Auditor", "auditor"]],
    badge: ["Status", "status", {"Action Required":"amber","Pass":"gray"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { auditid: 'AUD-' + (3001 + i), department: 'Ward B', violationfound: i === 0 ? 'Sharps in Red Bin' : 'None', penaltywarning: i === 0 ? 'Warning Issued' : 'N/A', auditor: 'Infection Control', status: i === 0 ? 'Action Required' : 'Pass' };
      }),
  },
  "/facilities/waste/vendor": {
    ui: 5,
    title: "Vendor Collection", description: "Contract details, pricing, and compliance certificates for the waste disposal vendor.",
    stats: [{ label: "Active Vendor", color: "text-blue-400", value: "EcoWaste Solutions" }, { label: "License Status", color: "text-emerald-400", value: "Valid" }, { label: "Next Renewal", color: "text-amber-400", value: "6 Months" }],
    columns: [["Vendor Name", "vendorname"], ["License No", "licenseno"], ["Expiry Date", "expirydate"], ["Contract Valid Till", "contractvalidtill"], ["Rate/Kg", "ratekg"]],
    badge: ["Status", "status", {"Active":"emerald"}],
    actions: "Actions",
    rows: () => Array.from({ length: 5 }).map((_, i) => {
        return { vendorname: 'EcoWaste Solutions', licenseno: 'PCB-12345', expirydate: '31 Dec 2027', contractvalidtill: '31 Dec 2026', ratekg: '$0.50', status: 'Active' };
      }),
  },
};

export default pages;
