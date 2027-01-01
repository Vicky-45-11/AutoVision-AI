import type { Metadata } from "next";
import { SimulationLab } from "@/components/simulation/SimulationLab";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Simulation lab" };

export default function Page() {
  return (
    <>
      <PageTitle kicker="Research" lead="Simulation" accent="lab">
        Change the lighting and focus of a sample photo and measure the pixels again. No model runs here.
      </PageTitle>
      <SimulationLab />
    </>
  );
}
