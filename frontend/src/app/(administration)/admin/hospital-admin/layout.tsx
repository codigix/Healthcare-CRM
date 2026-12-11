import type { ReactNode } from "react";

export default function HospitalAdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="evs evs-crud evs-hosp" data-testid="hospital-admin">
      <div className="evs-crud-body">{children}</div>
    </div>
  );
}
