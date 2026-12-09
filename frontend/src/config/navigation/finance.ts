import { BarChart3, Calculator, LayoutDashboard, Receipt, Shield, Wallet } from "lucide-react";
import type { NavItem } from "./types";
import { ipdClearanceItem } from "./ipd";

// Billing & Financial Management, in the order the work flows:
// Service / Consultation -> Charge Generation -> Bill Creation -> Advance / Payment -> Discount Approval (if required)
// -> Final Invoice -> Payment Settlement -> Receipt -> Financial Reports.
// Roles: Billing Executive, Cashier, Accountant, Finance Manager, Accounts Manager, Finance Controller.
export const financeSubmodules = {
  billing: [
    { label: "OPD Billing", href: "/finance/billing/opd" },
    { label: "IPD Billing", href: "/finance/billing/ipd" },
    { label: "Package Management", href: "/finance/packages" },
  ],
  payments: [
    { label: "Advance Payments", href: "/finance/advances" },
    { label: "Payment Collection", href: "/finance/payments" },
    { label: "Refund Management", href: "/finance/refunds" },
    { label: "Discount Approvals", href: "/finance/discounts" },
  ],
  insurance: [
    { label: "Insurance Billing", href: "/finance/insurance" },
    { label: "TPA Claims", href: "/finance/claims" },
  ],
  accounts: [
    { label: "Receivables & Payables", href: "/finance/receivables-payables" },
    { label: "Accounting & GST", href: "/finance/accounting" },
    { label: "Expense Management", href: "/finance/expenses" },
    { label: "Cash & Bank Management", href: "/finance/cash-bank" },
  ],
  reports: [
    { label: "Financial Reports", href: "/finance/reports" },
  ],
};

export const financeMenu: NavItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
  { icon: Receipt, label: "Patient Billing", href: "/finance/billing/opd", subItems: financeSubmodules.billing },
  { icon: Wallet, label: "Payments & Collections", href: "/finance/payments", subItems: financeSubmodules.payments },
  { icon: Shield, label: "Insurance & Claims", href: "/finance/insurance", subItems: financeSubmodules.insurance },
  { icon: Calculator, label: "Accounts & Compliance", href: "/finance/receivables-payables", subItems: financeSubmodules.accounts },
  { icon: BarChart3, label: "Reports", href: "/finance/reports", subItems: financeSubmodules.reports },
  ipdClearanceItem,
];

/** One flat list of every Finance page, for menus that show the module as a single entry. */
export const financeAllPages = [
  ...financeSubmodules.billing, ...financeSubmodules.payments, ...financeSubmodules.insurance, ...financeSubmodules.accounts, ...financeSubmodules.reports,
];
