import { BarChart3, Boxes, ClipboardList, Database, LayoutDashboard, PackageCheck, ShoppingCart, Wallet } from "lucide-react";
import type { NavItem } from "./types";

// Workflow menu of the Inventory & Procurement department, in the order the work flows:
// masters -> department requests -> procurement (PR, RFQ, quotations, PO) -> receiving (GRN) -> stock -> accounts -> reports.
export const inventoryMenu: NavItem[] = [
    {
      icon: LayoutDashboard,
      label: "Dashboard",
      href: "/inventory/dashboard",
    },
    {
      icon: Database,
      label: "Masters",
      href: "/inventory/masters",
      subItems: [
        { label: "Item Master", href: "/inventory/masters/items" },
        { label: "Item Categories", href: "/inventory/masters/categories" },
        { label: "Vendor Master", href: "/inventory/masters/vendors" },
        { label: "Warehouse Master", href: "/inventory/masters/warehouses" },
      ],
    },
    {
      icon: ClipboardList,
      label: "Material Requests",
      href: "/inventory/requests",
      subItems: [
        { label: "Department Stock Requirement", href: "/inventory/requests/requirement" },
        { label: "Stock Availability", href: "/inventory/requests/availability" },
        { label: "Stock Issue", href: "/inventory/requests/issue" },
      ],
    },
    {
      icon: ShoppingCart,
      label: "Procurement",
      href: "/inventory/procurement",
      subItems: [
        { label: "Purchase Requisition", href: "/inventory/procurement/requisition" },
        { label: "PR Approval", href: "/inventory/procurement/approval" },
        { label: "RFQ Management", href: "/inventory/procurement/rfq" },
        { label: "Vendor Quotations", href: "/inventory/procurement/quotations" },
        { label: "Quotation Comparison", href: "/inventory/procurement/comparison" },
        { label: "Purchase Orders", href: "/inventory/procurement/orders" },
      ],
    },
    {
      icon: PackageCheck,
      label: "Goods Receiving",
      href: "/inventory/receiving",
      subItems: [
        { label: "Goods Receipt", href: "/inventory/receiving/receipt" },
        { label: "Quality Inspection", href: "/inventory/receiving/inspection" },
        { label: "GRN", href: "/inventory/receiving/grn" },
        { label: "Purchase Returns", href: "/inventory/receiving/returns" },
      ],
    },
    {
      icon: Boxes,
      label: "Inventory Management",
      href: "/inventory/stock",
      subItems: [
        { label: "Stock Overview", href: "/inventory/stock/overview" },
        { label: "Stock Ledger", href: "/inventory/stock/ledger" },
        { label: "Batch & Expiry", href: "/inventory/stock/batches" },
        { label: "Stock Transfer", href: "/inventory/stock/transfer" },
        { label: "Stock Adjustment", href: "/inventory/stock/adjustment" },
        { label: "Physical Verification", href: "/inventory/stock/verification" },
        { label: "Department Returns", href: "/inventory/stock/dept-returns" },
      ],
    },
    {
      icon: Wallet,
      label: "Accounts Integration",
      href: "/inventory/accounts",
      subItems: [
        { label: "Purchase Invoice", href: "/inventory/accounts/invoice" },
        { label: "Invoice Verification", href: "/inventory/accounts/verification" },
        { label: "Payment Tracking", href: "/inventory/accounts/payments" },
      ],
    },
    {
      icon: BarChart3,
      label: "Reports",
      href: "/inventory/mis",
      subItems: [
        { label: "Purchase Report", href: "/inventory/mis/purchase" },
        { label: "Stock Report", href: "/inventory/mis/stock" },
        { label: "Consumption Report", href: "/inventory/mis/consumption" },
        { label: "Vendor Report", href: "/inventory/mis/vendors" },
        { label: "Expiry Report", href: "/inventory/mis/expiry" },
        { label: "Asset Register", href: "/inventory/mis/asset-register" },
      ],
    },
];
