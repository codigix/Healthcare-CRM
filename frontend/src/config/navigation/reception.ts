import { LayoutDashboard, MessageSquare, Users, Fingerprint, Stethoscope, CalendarCheck, Ticket, Footprints, FolderOpen, HeartHandshake } from "lucide-react";
import type { NavItem } from "./types";
import { ipdMenuItem } from "./ipd";

// Module B: Reception. The order follows the patient flow:
// Enquiry -> Existing / new patient -> Registration -> UHID -> Profile -> Department & doctor ->
// Appointment -> Token -> OPD queue -> Follow-up / feedback.
// Data is stored as JSON in the browser (frontend only) until the backend is built.
const B = "/front-office";
export const receptionMenu: NavItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: B },
  { icon: Users, label: "Patient List", href: `${B}/patients`, tourId: "patients-nav" },
  { icon: Stethoscope, label: "Doctor Calendar", href: "/doctor/appointments/calendar" },
  { icon: CalendarCheck, label: "Appointment Booking", href: `${B}/appointments` },
  { icon: HeartHandshake, label: "Follow-up List", href: `${B}/follow-up-list` },
  { icon: Ticket, label: "Token Management", href: `${B}/tokens` },
  { icon: FolderOpen, label: "Patient Documents", href: `${B}/documents` },
  ipdMenuItem,
];
