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
    { label: "Patient Registration", href: "/front-office/registration" },
    { label: "Patient Admission", href: "/ipd/admission" },
    { label: "Bed Transfer", href: "/ipd/bed-transfer" },
    { label: "Bed Status", href: "/ipd/bed-status" },
    { label: "Discharge", href: "/ipd/discharge" },
    { label: "Discharge Cancellation", href: "/ipd/discharge-cancellation" },
    { label: "Reports", href: "/ipd/reports" },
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
