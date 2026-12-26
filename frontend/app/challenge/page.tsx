import type { Metadata } from "next";
import { Challenge } from "@/components/challenge/Challenge";

export const metadata: Metadata = { title: "Human vs AI" };

export default function Page() {
  return <Challenge />;
}
