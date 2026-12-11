import { LayoutDashboard, Building2 } from "lucide-react";
import type { NavItem } from "./types";
import { hospitalAdministrationItems } from "./admin";

export const superAdminMenu: NavItem[] = [
      {
        icon: LayoutDashboard,
        label: "Dashboard",
        href: "/dashboard/superadmin",
      },
      {
        icon: Building2,
        label: "Hospital Management",
        // Same screens as the Administration menu (Module A: Hospital Administration).
        href: "/admin/hospital-admin",
        subItems: hospitalAdministrationItems,
      },
];
