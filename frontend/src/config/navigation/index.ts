import type { NavItem, NavSubItem } from "./types";
import { adminMenu } from "./admin";
import { doctorMenu } from "./doctor";
import { nurseMenu } from "./nurse";
import { receptionMenu } from "./reception";
import { laboratoryMenu } from "./laboratory";
import { otMenu } from "./ot";
import { pharmacyMenu } from "./pharmacy";
import { inventoryMenu } from "./inventory";
import { financeMenu } from "./finance";
import { hrMenu } from "./hr";
import { recordsMenu } from "./records";
import { crmMenu } from "./crm";
import { facilitiesMenu } from "./facilities";
import { itMenu } from "./it";
import { executiveMenu } from "./executive";
import { superAdminMenu } from "./superadmin";
import { administratorMenu } from "./administrator";
import { defaultMenu } from "./default";
import { secondaryMenu } from "./secondary";

export type { NavItem, NavSubItem } from "./types";
export { secondaryMenu, defaultMenu };

/** Departments that do not get the "Others" secondary menu. */
const NO_SECONDARY = [
  "administration", "admin",
  "doctor", "receptionist", "laboratory", "inventory", "pharmacy", "finance", "accountant",
  "hr", "human resources", "medical records", "quality", "records", "crm", "patient relationship",
  "facilities", "support", "facilities & support", "it", "system", "executive", "mis",
  "superadmin", "super admin",
  "nursing & patient care", "medical records & quality", "executive mis", "ot & critical care", "finance & accounts",
  "inventory & procurement", "clinical services", "reception & front office", "diagnostics", "human resources",
];

export function getSecondaryMenu(d: string): NavItem[] {
  return NO_SECONDARY.includes(d) ? [] : secondaryMenu;
}

/** Menu links whose page is not built yet: hidden until it exists. Take an address out of here once it has a page. */
const NOT_BUILT = /^\/(crm\/(?!analytics\/campaign$)|staff(\/|$))/;
const built = <T extends NavSubItem>(items: T[]): T[] => items
  .map((i) => (i.subItems ? { ...i, subItems: built(i.subItems) } : i))
  .filter((i) => (i.subItems ? i.subItems.length > 0 : !NOT_BUILT.test(i.href)));

/** The pages of a menu entry, without the headings in between. */
export const pagesOf = (i: NavSubItem): NavSubItem[] => (i.subItems?.length ? i.subItems.flatMap(pagesOf) : [i]);

/** The href of a group is often only a path prefix without a page: its icon or tile opens the first page of the group. */
export function targetOf(i: NavItem): string {
  const pages = pagesOf(i);
  return pages.some((p) => p.href === i.href) ? i.href : pages[0].href || "/";
}

export const getMenuForDepartment = (d: string): NavItem[] => built(menuOf(d));

/** Same match order as the original if/else-if chain in Sidebar.tsx. */
function menuOf(d: string): NavItem[] {
  if (d === 'admin' || d === 'administration') return adminMenu;
  else if (d === 'doctor' || d === 'clinical' || d === 'clinical services') return doctorMenu;
  else if (d === 'nurse' || d === 'nursing' || d === 'nursing & patient care') return nurseMenu;
  else if (d === 'receptionist' || d === 'reception' || d === 'reception & front office') return receptionMenu;
  else if (d === 'laboratory' || d === 'diagnostics') return laboratoryMenu;
  else if (d === 'ot' || d === 'ot & critical care') return otMenu;
  else if (d === 'pharmacy' || d === 'pharmacist') return pharmacyMenu;
  else if (d === 'inventory' || d === 'inventory & procurement') return inventoryMenu;
  else if (d === 'finance' || d === 'accountant' || d === 'finance & accounts') return financeMenu;
  else if (d === 'hr' || d === 'human resources') return hrMenu;
  else if (d === 'medical records' || d === 'quality' || d === 'records' || d === 'medical records & quality') return recordsMenu;
  else if (d === 'crm' || d === 'patient relationship') return crmMenu;
  else if (d === 'facilities' || d === 'support' || d === 'facilities & support') return facilitiesMenu;
  else if (d === 'it' || d === 'system') return itMenu;
  else if (d === 'executive' || d === 'mis' || d === 'executive mis') return executiveMenu;
  else if (d === 'superadmin' || d === 'super admin') return superAdminMenu;
  else if (d === 'admin' || d === 'administrator') return administratorMenu;
  return defaultMenu;
}
