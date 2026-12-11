import { LayoutDashboard, Building2, Users } from "lucide-react";
import type { NavItem } from "./types";
import { hospitalAdministrationItems } from "./admin";
import { hrMenu } from "./hr";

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
      // The full Human Resources module: one dropdown, and every HR group keeps its own dropdown inside it.
      {
        icon: Users,
        label: "HR Dashboard",
        href: "/hr",
        subItems: [
          { label: "Overview", href: "/hr/dashboard" },
          ...hrMenu
            .filter((m) => m.href !== "/hr/dashboard")
            .map((m) => ({ label: m.label, href: m.href, icon: m.icon, subItems: m.subItems })),
        ],
      },
];
