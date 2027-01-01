"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { frameStats, guide, scaleFor, toGrey, type Guidance } from "@/lib/scanDirector";

/** Live camera preview; the captured frame becomes a normal JPEG file. Nothing is sent until you press Analyse. */
export function WebcamDialog({ open, onOpenChange, onCapture }: { open: boolean; onOpenChange: (v: boolean) => void; onCapture: (f: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [guidance, setGuidance] = useState<Guidance | null>(null);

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

  // Scan Director: pixel statistics of the live frame, about three times a second. Nothing is sent.
  useEffect(() => {
    if (!open) return;
    const canvas = document.createElement("canvas");
    const id = window.setInterval(() => {
      const v = video.current;
      if (!v || !v.videoWidth) return;
      const { w, h } = scaleFor(v.videoWidth, v.videoHeight);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);
      setGuidance(guide(frameStats(toGrey(data, w, h), w, h)));
    }, 333);
    return () => window.clearInterval(id);
  }, [open]);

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
          {guidance && (
            <ul className="mt-2 space-y-1 text-xs" data-testid="scan-guidance" aria-live="polite">
              {guidance.tips.map((t) => (
                <li key={t} className={guidance.ready ? "text-signal" : "text-amber"}>{t}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-steel-500">Fill the frame with one part. Guidance uses brightness and sharpness only, not recognition. The photo stays in your browser until you press Analyse.</p>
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
