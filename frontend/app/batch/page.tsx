import type { Metadata } from "next";
import { BatchAnalysis } from "@/components/batch/BatchAnalysis";

export const metadata: Metadata = { title: "Batch analysis" };

export default function Page() {
  return <BatchAnalysis />;
}
