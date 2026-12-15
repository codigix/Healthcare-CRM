import { Clipboard, ClipboardList, FlaskConical, LayoutDashboard, Microscope, ScanLine, Wrench } from "lucide-react";
import type { NavItem } from "./types";

export const laboratoryMenu: NavItem[] = [
    {
      icon: LayoutDashboard,
      label: "Dashboard",
      href: "/dashboard/laboratory",
    },
    {
      icon: FlaskConical,
      label: "Lab Requests",
      href: "/diagnostics/lab-requests",
    },
    {
      icon: ScanLine,
      label: "Radiology Requests",
      href: "/diagnostics/radiology-requests",
    },
    {
      icon: Microscope,
      label: "Lab Master",
      href: "/diagnostics/lab-master",
    },
    {
      icon: ScanLine,
      label: "Radiology Master",
      href: "/diagnostics/radiology-master",
    },
    {
      icon: ClipboardList,
      label: "Orders Management",
      href: "/diagnostics/orders",
      subItems: [
        { label: "Pending Orders", href: "/diagnostics/orders/pending" },
        { label: "Today's Orders", href: "/diagnostics/orders/today" },
        { label: "Emergency Orders", href: "/diagnostics/orders/emergency" },
        { label: "STAT Orders", href: "/diagnostics/orders/stat" },
      ],
    },
    {
      icon: FlaskConical,
      label: "Sample Collection",
      href: "/diagnostics/sample",
      subItems: [
        { label: "Sample Collection", href: "/diagnostics/sample/collection" },
        { label: "Barcode Printing", href: "/diagnostics/sample/barcode" },
        { label: "Sample Tracking", href: "/diagnostics/sample/tracking" },
        { label: "Collection History", href: "/diagnostics/sample/history" },
      ],
    },
    {
      icon: Clipboard,
      label: "Patient Reports",
      href: "/diagnostics/patient-reports",
      subItems: [
        { label: "Laboratory Reports", href: "/diagnostics/patient-reports/laboratory" },
        { label: "Radiology Reports", href: "/diagnostics/patient-reports/radiology" },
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
