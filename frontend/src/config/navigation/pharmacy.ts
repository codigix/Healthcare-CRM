import { ClipboardList, LayoutDashboard, Pill, ShoppingCart, Warehouse } from "lucide-react";
import type { NavItem } from "./types";
import { ipdClearanceItem } from "./ipd";

// Pharmacy menu, in the order the work flows:
// medicines -> prescriptions (queue, dispensing, billing, returns) -> stock (batches, expiry, controlled drugs, adjustments) -> purchase.
export const pharmacySubmodules = {
  medicines: [
    { label: "Medicine Master", href: "/pharmacy/medicines" },
    { label: "Batch Management", href: "/pharmacy/batches" },
    { label: "Expiry Management", href: "/pharmacy/expiry" },
  ],
  prescriptions: [
    { label: "Prescription Queue", href: "/pharmacy/prescription-queue" },
    { label: "Medicine Dispensing", href: "/pharmacy/dispensing" },
    { label: "Pharmacy Billing", href: "/pharmacy/billing" },
    { label: "Medicine Returns", href: "/pharmacy/returns" },
  ],
  stock: [
    { label: "Stock Management", href: "/pharmacy/stock" },
    { label: "Stock Adjustment", href: "/pharmacy/stock-adjustment" },
    { label: "Controlled Drugs", href: "/pharmacy/controlled-drugs" },
  ],
  purchase: [
    { label: "Purchase Management", href: "/pharmacy/purchase" },
    { label: "Purchase Requests", href: "/pharmacy/purchase/requests" },
    { label: "Purchase Orders", href: "/pharmacy/purchase/orders" },
    { label: "Goods Receipts (GRN)", href: "/pharmacy/purchase/receipts" },
    { label: "Supplier Management", href: "/pharmacy/suppliers" },
  ],
};

export const pharmacyMenu: NavItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard/pharmacy" },
  { icon: Pill, label: "Medicines", href: "/pharmacy/medicines", subItems: pharmacySubmodules.medicines },
  { icon: ClipboardList, label: "Prescriptions", href: "/pharmacy/prescription-queue", subItems: pharmacySubmodules.prescriptions },
  { icon: Warehouse, label: "Stock", href: "/pharmacy/stock", subItems: pharmacySubmodules.stock },
  { icon: ShoppingCart, label: "Purchase", href: "/pharmacy/purchase", subItems: pharmacySubmodules.purchase },
  ipdClearanceItem,
];

/** One flat list of every Pharmacy page, for menus that show the module as a single entry. */
export const pharmacyAllPages = [
  { label: "Pharmacy Dashboard", href: "/dashboard/pharmacy" },
  ...pharmacySubmodules.medicines, ...pharmacySubmodules.prescriptions, ...pharmacySubmodules.stock, ...pharmacySubmodules.purchase,
];
