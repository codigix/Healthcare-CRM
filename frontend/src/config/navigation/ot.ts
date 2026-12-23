import { Calendar, HeartPulse, LayoutDashboard } from "lucide-react";
import type { NavItem } from "./types";

// OT department menu: only the screens the OT team works in.
// "OT Requests / Booking" is the working OT screen (Surgery Form: checklist -> start -> complete, Edit after completion).
export const otMenu: NavItem[] = [
    {
      icon: LayoutDashboard,
      label: "Dashboard",
      href: "/dashboard",
    },
    {
      icon: Calendar,
      label: "OT Scheduling",
      href: "/ot/scheduling",
      subItems: [
        { label: "Surgery Calendar", href: "/ot/scheduling/calendar" },
        { label: "OT Requests / Booking", href: "/ot/scheduling/booking" },
        { label: "OT Availability", href: "/ot/scheduling/availability" },
        { label: "Emergency OT", href: "/ot/scheduling/emergency" },
        { label: "Surgery Queue", href: "/ot/scheduling/queue" },
      ],
    },
    {
      icon: HeartPulse,
      label: "ICU Patients",
      href: "/ot/icu/icu-patients",
    },
];
