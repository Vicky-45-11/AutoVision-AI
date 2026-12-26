import type { Metadata } from "next";
import { TeachLab } from "@/components/teach/TeachLab";

export const metadata: Metadata = { title: "Teach a new part" };

export default function Page() {
  return <TeachLab />;
}
