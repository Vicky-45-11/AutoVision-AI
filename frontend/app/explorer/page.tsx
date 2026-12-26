import type { Metadata } from "next";
import { Suspense } from "react";
import { Explorer } from "@/components/explorer/Explorer";

export const metadata: Metadata = { title: "Automotive explorer" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Explorer />
    </Suspense>
  );
}
