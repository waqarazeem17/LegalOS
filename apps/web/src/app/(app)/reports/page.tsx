import { requireUser } from "@/lib/rbac";
import { ComingSoon } from "@/components/coming-soon";

export default async function ReportsPage() {
  const user = await requireUser();
  if (!["ADMIN", "PARTNER", "FINANCE"].includes(user.role)) {
    throw new Error("FORBIDDEN");
  }
  return (
    <ComingSoon
      title="Reports"
      icon="🗂"
      description="Exportable case, billing and productivity reports. Arriving with the analytics phase."
    />
  );
}
