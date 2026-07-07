import { requireUser } from "@/lib/rbac";
import { ComingSoon } from "@/components/coming-soon";

export default async function AiUsagePage() {
  await requireUser("settings.manage");
  return (
    <ComingSoon
      title="AI Usage"
      icon="📊"
      description="Firm-wide AI consumption, cost tracking and per-user quotas. Available once the AI Assistant module is live."
    />
  );
}
