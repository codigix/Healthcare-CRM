import { LayoutDashboard, Stethoscope, Calendar, Pill, FlaskConical } from "lucide-react";
import type { NavItem } from "./types";
import { ipdDoctorMenuItem } from "./ipd";

// Doctor department menu: 8 sections. Most items reuse screens that already existed
// (patients, appointments, prescriptions, /doctor/*, diagnostics reports, pharmacy medicines).
export const doctorMenu: NavItem[] = [
      {
        icon: LayoutDashboard,
        label: "Dashboard",
        href: "/dashboard/doctor",

      },
      {
        icon: Calendar,
        label: "Appointments",
        href: "/doctor/appointments/today",
        subItems: [
          { label: "Appointments", href: "/doctor/appointments/today" },
          { label: "Doctor Calendar", href: "/doctor/appointments/calendar" },
          { label: "Consultation Fee", href: "/doctor/consultation-fee" },
        ]
      },
      {
        icon: Stethoscope,
        label: "Patient Management",
        href: "/doctor/consultations",
        tourId: "patients-nav",
        subItems: [
          { label: "Patient Visits", href: "/doctor/consultations" },
          { label: "Emergency Queue", href: "/doctor/emergency-queue" },
          { label: "Visit History", href: "/doctor/visit-history" },
        ]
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
        ]
      },
      {
        icon: FlaskConical,
        label: "Lab & Radiology",
        href: "/doctor/orders/laboratory",
        subItems: [
          { label: "Lab Test Requests", href: "/doctor/orders/laboratory" },
          { label: "Radiology Requests", href: "/doctor/orders/radiology" },
        ]
      },
      ipdDoctorMenuItem,
];
