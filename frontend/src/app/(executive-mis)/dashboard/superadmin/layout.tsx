import type { ReactNode } from "react";

export default function SuperAdminDashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="evs evs-crud evs-hosp" data-testid="superadmin-dashboard">
      <div className="evs-crud-body">{children}</div>
    </div>
  );
}
