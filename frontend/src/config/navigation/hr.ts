import { BarChart3, Briefcase, CalendarClock, IndianRupee, LayoutDashboard, Settings2, UserCheck, Users } from "lucide-react";
import type { NavItem } from "./types";

// Workflow menu of the Human Resources module, in the order the work flows:
// manpower requirement -> recruitment -> interview -> selection -> registration -> documents -> onboarding -> department assignment
// -> shift scheduling -> attendance -> leave -> payroll (India statutory) -> performance -> exit.
export const hrMenu: NavItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/hr/dashboard" },
  {
    icon: Settings2, label: "Setup", href: "/hr/setup",
    subItems: [
      { label: "Departments", href: "/hr/setup/departments" },
      { label: "Designations", href: "/hr/setup/designations" },
      { label: "Shifts", href: "/hr/setup/shifts" },
      { label: "Leave Types", href: "/hr/setup/leave-types" },
      { label: "Holidays", href: "/hr/setup/holidays" },
      { label: "Salary Components", href: "/hr/setup/salary-components" },
    ],
  },
  {
    icon: Briefcase, label: "Recruitment", href: "/hr/recruitment",
    subItems: [
      { label: "1. Manpower Requisition", href: "/hr/recruitment/requisitions" },
      { label: "2. Candidates", href: "/hr/recruitment/candidates" },
      { label: "3. Interviews", href: "/hr/recruitment/interviews" },
      { label: "4. Selection & Offer", href: "/hr/recruitment/selection" },
    ],
  },
  {
    icon: Users, label: "Employees", href: "/hr/employees",
    subItems: [
      { label: "5. Employee Master", href: "/hr/employees" },
      { label: "6. Document Verification", href: "/hr/employees/documents" },
      { label: "7. Onboarding", href: "/hr/employees/onboarding" },
      { label: "8. Department & Designation", href: "/hr/employees/assignment" },
      { label: "Doctor Credentials", href: "/hr/employees/credentials" },
    ],
  },
  {
    icon: CalendarClock, label: "Shift, Attendance & Leave", href: "/hr/time",
    subItems: [
      { label: "9. Shift Roster", href: "/hr/time/roster" },
      { label: "10. Attendance", href: "/hr/time/attendance" },
      { label: "11. Leave Application", href: "/hr/time/leave-apply" },
      { label: "Leave Approval", href: "/hr/time/leave-approval" },
      { label: "Leave Balances", href: "/hr/time/leave-balance" },
    ],
  },
  {
    icon: IndianRupee, label: "Payroll (India)", href: "/hr/payroll",
    subItems: [
      { label: "1. Payroll Settings", href: "/hr/payroll/settings" },
      { label: "2. Salary Structures", href: "/hr/payroll/structures" },
      { label: "2. Salary Assignment", href: "/hr/payroll/assignment" },
      { label: "3. Tax Declaration", href: "/hr/payroll/declaration" },
      { label: "4. Salary Calculation (Run)", href: "/hr/payroll/run" },
      { label: "5. EPF / VPF", href: "/hr/payroll/epf" },
      { label: "6. ESI", href: "/hr/payroll/esi" },
      { label: "7. Professional Tax", href: "/hr/payroll/pt" },
      { label: "8. Labour Welfare Fund", href: "/hr/payroll/lwf" },
      { label: "9. Income Tax (TDS)", href: "/hr/payroll/tds" },
      { label: "10. Salary Slips", href: "/hr/payroll/slips" },
      { label: "11. Statutory Reports", href: "/hr/payroll/reports" },
    ],
  },
  {
    icon: UserCheck, label: "Performance & Exit", href: "/hr/people",
    subItems: [
      { label: "Performance Review", href: "/hr/people/performance" },
      { label: "Employee Compliance", href: "/hr/people/compliance" },
      { label: "Resignation & Exit", href: "/hr/people/exit" },
    ],
  },
  { icon: BarChart3, label: "HR Reports", href: "/hr/reports" },
];
