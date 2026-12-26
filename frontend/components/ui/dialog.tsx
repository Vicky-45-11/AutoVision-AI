"use client";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, description, className, children }: { title: string; description?: string; className?: string; children: React.ReactNode }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
      <D.Content className={cn("fixed left-1/2 top-[12vh] z-50 w-[min(640px,calc(100vw-24px))] -translate-x-1/2 border border-ink-600 bg-ink-900 shadow-2xl focus:outline-none", className)}>
        <div className="flex items-center justify-between border-b border-ink-700 px-4 py-2.5">
          <D.Title className="label">{title}</D.Title>
          <D.Close className="text-steel-400 hover:text-white" aria-label="Close">
            <X className="h-4 w-4" />
          </D.Close>
        </div>
        {description ? <D.Description className="sr-only">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
        {children}
      </D.Content>
    </D.Portal>
  );
}
