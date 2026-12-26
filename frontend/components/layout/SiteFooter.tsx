import Link from "next/link";
import { Logo } from "./SiteHeader";

// Set NEXT_PUBLIC_REPO_URL once the repository is published; links are hidden until then.
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || "";

export function SiteFooter() {
  return (
    <footer className="av-tread border-t border-ink-700 bg-ink-950">
      <div className="mx-auto grid max-w-[1440px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="display font-semibold">AUTOVISION AI</span>
          </div>
          <p className="max-w-sm text-sm text-steel-400">
            Automobile component recognition with convolutional neural networks and Grad-CAM explanations. A research and
            portfolio project. Classification only: it does not diagnose faults or assess vehicle safety.
          </p>
        </div>
        <FooterCol title="Product" links={[["/studio", "Vision Studio"], ["/batch", "Batch analysis"], ["/explorer", "Component explorer"], ["/history", "History"]]} />
        <FooterCol title="Research" links={[["/models", "Model laboratory"], ["/dashboard", "Analytics"], ["/#technology", "How it works"]]} />
        <FooterCol title="Project" links={[...(REPO_URL ? ([[REPO_URL, "GitHub repository"]] as [string, string][]) : []), ["/#dataset", "Dataset & licence"], ["/#project", "Project information"]]} />
      </div>
      <div className="border-t border-ink-800">
        <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-2 px-4 py-4 font-mono text-[11px] text-steel-500 sm:px-6">
          <span>Dataset: “50 Types of Car Parts” (Kaggle, Apache 2.0)</span>
          <span>TensorFlow · Keras · FastAPI · Next.js</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="space-y-3">
      <h3 className="label">{title}</h3>
      <ul className="space-y-2 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            {href.startsWith("http") ? (
              <a href={href} className="text-steel-300 hover:text-white" target="_blank" rel="noreferrer">
                {label}
              </a>
            ) : (
              <Link href={href} className="text-steel-300 hover:text-white">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
