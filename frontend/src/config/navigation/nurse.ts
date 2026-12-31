import { Stethoscope, LayoutDashboard, Pill, FlaskConical } from "lucide-react";
import type { NavItem } from "./types";
import { ipdNurseMenuItem } from "./ipd";

// Workflow menu: only the sections this department uses, in the order the work flows.
export const nurseMenu: NavItem[] = [
    {
      icon: LayoutDashboard,
      label: "Dashboard",
      href: "/dashboard",
    },
    {
      icon: Stethoscope,
      label: "Patient Management",
      href: "/nurse/patient-visits",
      tourId: "patients-nav",
      subItems: [
        { label: "Patient Visits", href: "/nurse/patient-visits" },
      ],
    },
    {
      icon: Pill,
      label: "Prescriptions",
      href: "/prescriptions/all",
      subItems: [
        { label: "Create Prescription", href: "/prescriptions/create" },
        { label: "Prescription List", href: "/prescriptions/all" },
        { label: "Prescription History", href: "/prescriptions/history" },
        { label: "Medicine List", href: "/prescriptions/medicine-list" },
      ],
    },
    {
      icon: FlaskConical,
      label: "Lab & Radiology",
      href: "/doctor/orders/laboratory",
      subItems: [
        { label: "Lab Test Requests", href: "/doctor/orders/laboratory" },
        { label: "Radiology Requests", href: "/doctor/orders/radiology" },
      ],
    },
    ipdNurseMenuItem,
];
