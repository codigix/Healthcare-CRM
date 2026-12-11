import { Activity, Clipboard, ClipboardList, FlaskConical, LayoutDashboard, ScanLine, Wrench } from "lucide-react";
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
        { label: "Sample Rejection", href: "/diagnostics/sample/rejection" },
        { label: "Home Collection", href: "/diagnostics/sample/home" },
        { label: "Collection History", href: "/diagnostics/sample/history" },
      ],
    },
    {
      icon: Activity,
      label: "Radiology Modalities",
      href: "/diagnostics/radiology",
      subItems: [
        { label: "X-Ray", href: "/diagnostics/radiology/xray" },
        { label: "Ultrasound", href: "/diagnostics/radiology/ultrasound" },
        { label: "CT Scan", href: "/diagnostics/radiology/ctscan" },
        { label: "MRI", href: "/diagnostics/radiology/mri" },
        { label: "Mammography", href: "/diagnostics/radiology/mammography" },
        { label: "DEXA", href: "/diagnostics/radiology/dexa" },
        { label: "Fluoroscopy", href: "/diagnostics/radiology/fluoroscopy" },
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
