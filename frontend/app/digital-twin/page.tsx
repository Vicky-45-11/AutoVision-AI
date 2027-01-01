import type { Metadata } from "next";
import { DigitalTwin } from "@/components/twin/DigitalTwin";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Digital twin" };

export default function Page() {
  return (
    <>
      <PageTitle kicker="Workshop" lead="Digital" accent="twin">
        Your analyses, summarised from this browser. No 3D model is drawn here.
      </PageTitle>
      <DigitalTwin />
    </>
  );
}
