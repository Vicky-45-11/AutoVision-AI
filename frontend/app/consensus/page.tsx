import type { Metadata } from "next";
import { ConsensusView } from "@/components/consensus/ConsensusView";

export const metadata: Metadata = { title: "Multi-view consensus" };

export default function Page() {
  return <ConsensusView />;
}
