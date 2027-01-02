import type { Metadata } from "next";
import { CopilotUnavailable } from "@/components/copilot/CopilotUnavailable";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Copilot" };

export default function Page() {
  return (
    <>
      <PageTitle kicker="Workshop" lead="Project" accent="copilot">
        An assistant that answers from the project&apos;s own documents. Currently unavailable.
      </PageTitle>
      <CopilotUnavailable />
    </>
  );
}
