import { requireUser } from "@/lib/rbac";
import { ComingSoon } from "@/components/coming-soon";

export default async function AiAssistantPage() {
  await requireUser();
  return (
    <ComingSoon
      title="AI Assistant"
      icon="🤖"
      description="Case summaries, drafting help and document Q&A — powered by AI, reviewed by you. This module ships with the Documents & AI phase."
    />
  );
}
