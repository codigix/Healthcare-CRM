import { LayoutDashboard, MessageSquare, Search, UserPlus, Fingerprint, Stethoscope, CalendarCheck, Ticket, ListOrdered, Footprints, FolderOpen } from "lucide-react";
import type { NavItem } from "./types";
import { ipdMenuItem } from "./ipd";

// Module B: Reception. The order follows the patient flow:
// Enquiry -> Existing / new patient -> Registration -> UHID -> Profile -> Department & doctor ->
// Appointment -> Token -> OPD queue -> Follow-up / feedback.
// Data is stored as JSON in the browser (frontend only) until the backend is built.
const B = "/front-office";
export const receptionMenu: NavItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: B },
  { icon: Search, label: "Patient Search", href: `${B}/search` },
  { icon: UserPlus, label: "Patient Registration", href: `${B}/registration`, tourId: "patients-nav" },
  { icon: Stethoscope, label: "Doctor Scheduling", href: `${B}/scheduling` },
  { icon: CalendarCheck, label: "Appointment Booking", href: `${B}/appointments` },
  { icon: Ticket, label: "Token Management", href: `${B}/tokens` },
  { icon: ListOrdered, label: "OPD Queue", href: `${B}/queue` },
  { icon: FolderOpen, label: "Patient Documents", href: `${B}/documents` },
  ipdMenuItem,
];
