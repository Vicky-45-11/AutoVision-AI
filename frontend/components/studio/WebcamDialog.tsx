"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

/** Live camera preview; the captured frame becomes a normal JPEG file. Nothing is sent until you press Analyse. */
export function WebcamDialog({ open, onOpenChange, onCapture }: { open: boolean; onOpenChange: (v: boolean) => void; onCapture: (f: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        setError(null);
        if (video.current) video.current.srcObject = s;
      })
      .catch((e: Error) => setError(e.name === "NotAllowedError" ? "Camera permission was denied." : `Camera unavailable: ${e.message}`));
    if (!navigator.mediaDevices) queueMicrotask(() => setError("This browser does not expose a camera API."));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, facing]);

  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => {
      if (!b) return;
      onCapture(new File([b], `camera-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`, { type: "image/jpeg" }));
      onOpenChange(false);
    }, "image/jpeg", 0.92);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Camera" description="Live camera preview for capturing a component photo">
        <div className="p-4">
          <div className="relative aspect-[4/3] overflow-hidden border border-ink-700 bg-black">
            <video ref={video} autoPlay playsInline muted className="h-full w-full object-contain" />
            <div className="pointer-events-none absolute inset-[12%] border border-signal/50" aria-hidden />
            {error && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-amber">{error}</p>}
          </div>
          <p className="mt-2 text-xs text-steel-500">Fill the frame with one part. The photo stays in your browser until you press Analyse.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
              <SwitchCamera /> Switch camera
            </Button>
            <Button size="sm" variant="signal" onClick={capture} disabled={!!error}>
              <Camera /> Capture
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
