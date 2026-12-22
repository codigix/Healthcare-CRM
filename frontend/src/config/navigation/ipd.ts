import { BedDouble } from "lucide-react";
import type { NavItem } from "./types";

// In-Patient Management (IPD). Same menu for every department that admits, moves or discharges patients.
// Patient Registration reuses the existing registration form (one patient master, no duplicates).
export const ipdMenuItem: NavItem = {
  icon: BedDouble,
  label: "In-Patient Management",
  href: "/ipd/patients",
  subItems: [
    { label: "Admitted / Discharged Patient List", href: "/ipd/patients" },
    { label: "Bed Transfer", href: "/ipd/bed-transfer" },
    { label: "ICU Requests / ICU Patients", href: "/ot/icu/icu-patients" },
    { label: "OT Management", href: "/ipd/ot-management" },
    { label: "Bed Status", href: "/ipd/bed-status" },
    { label: "Discharge", href: "/ipd/discharge" },
    { label: "Discharge Cancellation", href: "/ipd/discharge-cancellation" },
    { label: "Admission Requests", href: "/ipd/admission-requests" },
    { label: "Discharge Requests", href: "/ipd/discharge-requests" },
    { label: "Reports", href: "/ipd/reports" },
  ],
};

/** Doctor-facing IPD menu: request only — no direct admission, discharge or bed management. */
export const ipdDoctorMenuItem: NavItem = {
  icon: BedDouble,
  label: "IPD / Inpatients",
  href: "/ipd/patients",
  subItems: [
    { label: "My IPD Patients", href: "/doctor/ipd-patients" },
    { label: "Patient List (view)", href: "/ipd/patients" },
    { label: "Request Admission", href: "/doctor/ipd-request" },
    { label: "Request Discharge", href: "/doctor/discharge-request" },
    { label: "OT Requests (status)", href: "/ot/scheduling/booking" },
    { label: "ICU Patients", href: "/ot/icu/icu-patients" },
  ],
};

/** Nurse-facing IPD menu: view patient list + request discharge. */
export const ipdNurseMenuItem: NavItem = {
  icon: BedDouble,
  label: "IPD / Inpatients",
  href: "/ipd/patients",
  subItems: [
    { label: "Patient List (view)", href: "/ipd/patients" },
    { label: "Bed Status (view)", href: "/ipd/bed-status" },
    { label: "Request Discharge", href: "/nurse/discharge-request" },
    { label: "ICU Patients", href: "/ot/icu/icu-patients" },
    { label: "OT Requests (status)", href: "/ot/scheduling/booking" },
  ],
};

/** Pharmacy and billing only give their discharge clearance, so they see the pages they need. */
export const ipdClearanceItem: NavItem = {
  icon: BedDouble,
  label: "In-Patient Management",
  href: "/ipd/discharge",
  subItems: [
    { label: "Admitted / Discharged Patient List", href: "/ipd/patients" },
    { label: "Discharge", href: "/ipd/discharge" },
    { label: "Bed Status", href: "/ipd/bed-status" },
    { label: "Reports", href: "/ipd/reports" },
  ],
};
