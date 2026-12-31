import { Clipboard, ClipboardList, LayoutDashboard, Wrench } from "lucide-react";
import type { NavItem } from "./types";

export const laboratoryMenu: NavItem[] = [
    {
      icon: LayoutDashboard,
      label: "Dashboard",
      href: "/dashboard/laboratory",
    },
    {
      icon: ClipboardList,
      label: "Orders Management",
      href: "/diagnostics/orders",
      subItems: [
        { label: "Today's Orders", href: "/diagnostics/orders/today" },
        { label: "Lab Master", href: "/diagnostics/lab-master" },
        { label: "Radiology Master", href: "/diagnostics/radiology-master" },
      ],
    },
    {
      icon: Clipboard,
      label: "Patient Reports",
      href: "/diagnostics/patient-reports",
      subItems: [
        { label: "Laboratory Reports", href: "/diagnostics/patient-reports/laboratory" },
        { label: "Radiology Reports", href: "/diagnostics/patient-reports/radiology" },
        { label: "Sample Tracking", href: "/diagnostics/sample/tracking" },
        { label: "Collection History", href: "/diagnostics/sample/history" },
      ],
    },
    {
      icon: Wrench,
      label: "Equipment Management",
      href: "/diagnostics/equipment",
      subItems: [
        { label: "Diagnostic Machines", href: "/diagnostics/equipment/machines" },
        { label: "Maintenance Schedule", href: "/diagnostics/equipment/maintenance" },
        { label: "Calibration", href: "/diagnostics/equipment/calibration" },
        { label: "Downtime Log", href: "/diagnostics/equipment/downtime" },
      ],
    },
];
