import { requireUser } from "@/lib/rbac";
import { ComingSoon } from "@/components/coming-soon";

export default async function AnalyticsPage() {
  await requireUser("settings.manage");
  return (
    <ComingSoon
      title="Analytics"
      icon="📈"
      description="Caseload, hearing outcomes, lawyer utilisation and revenue dashboards for the whole firm."
    />
  );
}
