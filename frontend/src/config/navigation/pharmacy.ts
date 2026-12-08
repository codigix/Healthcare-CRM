import { LayoutDashboard } from "lucide-react";
import type { NavItem } from "./types";
import { ipdClearanceItem } from "./ipd";

// Pharmacy module pages have been removed; only the dashboard remains.
export const pharmacyMenu: NavItem[] = [
  {
    icon: LayoutDashboard,
    label: "Dashboard",
    href: "/dashboard/pharmacy",
  },
  ipdClearanceItem,
];
