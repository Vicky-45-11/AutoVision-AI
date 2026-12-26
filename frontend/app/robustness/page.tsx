import type { Metadata } from "next";
import { RobustnessLab } from "@/components/robustness/RobustnessLab";

export const metadata: Metadata = { title: "Robustness Lab" };

export default function Page() {
  return <RobustnessLab />;
}
