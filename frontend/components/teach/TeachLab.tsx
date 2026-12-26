"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, GraduationCap, ImagePlus, Loader2, Search, Trash2, Upload, X } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { b64ToF32, f32ToB64, leaveOneOut, prototype, rank, type Known, type Score } from "@/lib/teach";
import { cn, pct } from "@/lib/utils";
import type { TeachCheck } from "@/types/api";

type Shot = { id: string; name: string; thumb: string | null; vec: Float32Array | null; state: "embedding" | "ready" | "error"; error?: string };
type Saved = { v: 1; name: string; vecs: string[]; trainedAt: string };

const KEY = "autovision.teach.v1";
const MIN = 3;
const GOOD = 8;
const MAX = 40;
let uid = 0;

export function TeachLab() {
  const [known, setKnown] = useState<Known | null>(null);
  const [knownErr, setKnownErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [trained, setTrained] = useState<{ name: string; proto: Float32Array; vecs: Float32Array[]; at: string } | null>(null);
  const [check, setCheck] = useState<TeachCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [trial, setTrial] = useState<{ thumb: string; scores: Score[] | null; error?: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileIn = useRef<HTMLInputElement>(null);
  const trialIn = useRef<HTMLInputElement>(null);
  const queue = useRef(Promise.resolve());

  // known-class prototypes (one request, cached by the browser for an hour)
  useEffect(() => {
    api.teachPrototypes().then(
      (p) => setKnown({ ids: p.classes.map((c) => c.class_id), labels: p.classes.map((c) => c.label), dim: p.dim, protos: b64ToF32(p.prototypes_b64) }),
      (e) => setKnownErr(e instanceof ApiError ? e.message : "Could not reach the inference API."),
    );
  }, []);

  // restore a part trained earlier in this browser (vectors only, never photos)
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const s = JSON.parse(localStorage.getItem(KEY) || "null") as Saved | null;
        if (s?.v !== 1 || !s.vecs.length) return;
        const vecs = s.vecs.map(b64ToF32);
        setName(s.name);
        setShots(vecs.map((vec) => ({ id: `s${uid++}`, name: "saved", thumb: null, vec, state: "ready" })));
        setTrained({ name: s.name, proto: prototype(vecs)!, vecs, at: s.trainedAt });
      } catch {}
    });
  }, []);

  const addFiles = useCallback((files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    setShots((cur) => {
      const room = Math.max(0, MAX - cur.length);
      const fresh: Shot[] = imgs.slice(0, room).map((f) => ({ id: `s${uid++}`, name: f.name, thumb: URL.createObjectURL(f), vec: null, state: "embedding" }));
      fresh.forEach((s, i) => {
        const f = imgs[i];
        // one photo at a time: keeps the serverless backend warm and avoids rate limits
        queue.current = queue.current.then(() =>
          api.teachEmbed(f, f.name || "photo.jpg").then(
            (e) => setShots((all) => all.map((x) => (x.id === s.id ? { ...x, vec: b64ToF32(e.embedding_b64), state: "ready" } : x))),
            (err) => setShots((all) => all.map((x) => (x.id === s.id ? { ...x, state: "error", error: err instanceof ApiError ? err.message : "Upload failed" } : x))),
          ),
        );
      });
      return [...cur, ...fresh];
    });
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) addFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const ready = shots.filter((s) => s.state === "ready" && s.vec);
  const pending = shots.some((s) => s.state === "embedding");
  const cleanName = name.trim().slice(0, 40);
  const canTrain = !!known && ready.length >= MIN && !!cleanName && !pending;

  const loo = useMemo(() => (trained && known ? leaveOneOut(trained.vecs, known, trained.name) : null), [trained, known]);
  const tightness = useMemo(() => {
    if (!trained) return null;
    const s = trained.vecs.map((v) => v.reduce((a, x, i) => a + x * trained.proto[i], 0));
    return s.reduce((a, b) => a + b, 0) / s.length;
  }, [trained]);

  const runCheck = useCallback(async (proto: Float32Array) => {
    setChecking(true);
    setCheck(null);
    try {
      setCheck(await api.teachCheck(f32ToB64(proto)));
    } catch {
      setCheck(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (trained) queueMicrotask(() => runCheck(trained.proto));
  }, [trained, runCheck]);

  function train() {
    const vecs = ready.map((s) => s.vec!) as Float32Array[];
    const proto = prototype(vecs)!;
    const at = new Date().toISOString();
    setTrained({ name: cleanName, proto, vecs, at });
    setTrial(null);
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, name: cleanName, vecs: vecs.map(f32ToB64), trainedAt: at } satisfies Saved));
    } catch {}
  }

  function forget() {
    shots.forEach((s) => s.thumb && URL.revokeObjectURL(s.thumb));
    setShots([]);
    setTrained(null);
    setCheck(null);
    setTrial(null);
    setName("");
    try {
      localStorage.removeItem(KEY);
    } catch {}
  }

  async function tryPhoto(f: File) {
    if (!known) return;
    const thumb = URL.createObjectURL(f);
    setTrial({ thumb, scores: null });
    try {
      const e = await api.teachEmbed(f, f.name || "photo.jpg");
      setTrial({ thumb, scores: rank(b64ToF32(e.embedding_b64), known, trained?.proto ?? null, trained?.name ?? "") });
    } catch (err) {
      setTrial({ thumb, scores: null, error: err instanceof ApiError ? err.message : "Could not analyse the photo." });
    }
  }

  const looOk = loo?.filter((r) => r.ok).length ?? 0;
  // when most held-out photos land on one known class, the "new" part is probably one the model already knows
  const overlap = useMemo(() => {
    const miss = loo?.filter((r) => !r.ok) ?? [];
    if (!loo || miss.length < Math.max(2, loo.length / 2)) return null;
    const n: Record<string, number> = {};
    miss.forEach((r) => (n[r.best.label] = (n[r.best.label] ?? 0) + 1));
    const [label, count] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    return { label, count, of: loo.length };
  }, [loo]);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <div className="mb-6 max-w-3xl">
        <PageTitle kicker="Few-shot lab" lead="Teach it" accent="a new part">
          <p className="mt-2 text-steel-300">
            Show AutoVision 8 to 20 photos of a part that is not one of its 50 classes. It learns a new &quot;prototype&quot; from EfficientNetB0&apos;s visual features,
            tests itself on your photos and checks how often it would wrongly claim the 7,000+ training photos of the parts it already knows. The trained classifier
            itself is not changed.
          </p>
        </PageTitle>
      </div>
      {knownErr && <p className="mb-4 border border-bad/40 p-3 text-sm text-bad">{knownErr}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel label={`1 · Your photos · ${ready.length}/${MAX}`}>
          <div className="space-y-4 p-4">
            <div>
              <label htmlFor="partname" className="label">
                Name of the new part
              </label>
              <input
                id="partname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                placeholder="e.g. Spark plug, Wiper blade, Horn"
                className="mt-1.5 h-10 w-full border border-ink-600 bg-ink-950/60 px-3 text-sm text-paper outline-none placeholder:text-steel-600 focus:border-signal"
              />
            </div>
            <div
              onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => (e.preventDefault(), setDragOver(false), addFiles(Array.from(e.dataTransfer.files)))}
              className={cn("flex flex-col items-center gap-2 border border-dashed p-6 text-center text-sm", dragOver ? "border-signal bg-signal/5" : "border-ink-600")}
            >
              <ImagePlus className="h-6 w-6 text-steel-400" />
              <p className="text-steel-300">Drop photos here, paste them, or</p>
              <Button size="sm" onClick={() => fileIn.current?.click()} disabled={shots.length >= MAX}>
                <Upload /> Choose photos
              </Button>
              <input ref={fileIn} type="file" accept="image/*" multiple hidden onChange={(e) => (addFiles(Array.from(e.target.files ?? [])), (e.target.value = ""))} data-testid="teach-files" />
              <p className="text-[11px] text-steel-500">Different angles and backgrounds help. Photos are not stored: only their feature vectors are kept, in this browser.</p>
            </div>

            {shots.length > 0 && (
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6" data-testid="teach-shots">
                {shots.map((s, i) => {
                  const r = loo && trained && s.vec ? loo[trained.vecs.indexOf(s.vec)] : undefined;
                  return (
                    <li key={s.id} className="group relative aspect-square overflow-hidden border border-ink-700 bg-ink-900">
                      {s.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.thumb} alt={`Training photo ${i + 1}`} className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center font-mono text-[10px] text-steel-500">saved #{i + 1}</span>
                      )}
                      {s.state === "embedding" && <Loader2 className="absolute inset-0 m-auto h-5 w-5 animate-spin text-signal" />}
                      {s.state === "error" && <span className="absolute inset-x-0 bottom-0 bg-bad/80 px-1 text-[10px] text-white" title={s.error}>failed</span>}
                      {r && (
                        <span
                          className={cn("absolute left-1 top-1 flex h-4 w-4 items-center justify-center", r.ok ? "bg-ok text-ink-950" : "bg-bad text-white")}
                          title={r.ok ? "Recognised with this photo held out" : `Held out, it looked more like ${r.bestKnown.label}`}
                        >
                          {r.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                        </span>
                      )}
                      <button
                        onClick={() => setShots((all) => all.filter((x) => x.id !== s.id))}
                        className="absolute right-1 top-1 hidden bg-ink-950/80 p-0.5 text-steel-300 hover:text-white group-hover:block"
                        aria-label={`Remove photo ${i + 1}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-ink-700 pt-4">
              <Button variant="signal" onClick={train} disabled={!canTrain} data-testid="teach-train">
                <GraduationCap /> {trained ? "Retrain" : "Train"} {cleanName ? `"${cleanName}"` : "the part"}
              </Button>
              {(shots.length > 0 || trained) && (
                <Button variant="ghost" size="sm" onClick={forget}>
                  <Trash2 /> Forget this part
                </Button>
              )}
              <p className="w-full text-[11px] text-steel-500">
                {!cleanName ? "Give the part a name. " : ""}
                {ready.length < MIN ? `Add at least ${MIN} photos (${GOOD}+ works better). ` : ready.length < GOOD ? `${GOOD}+ photos give a fairer self-test. ` : ""}
                {pending ? "Reading photos…" : ""}
              </p>
            </div>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel label="2 · What it learned">
            {trained && loo ? (
              <div className="space-y-4 p-4 text-sm" data-testid="teach-report">
                <p className="display av-platinum text-2xl">{trained.name}</p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="label">Self-test (leave one out)</p>
                    <p className="font-mono text-2xl text-paper">{looOk}/{loo.length}</p>
                    <p className="text-xs text-steel-500">your photos recognised when each is hidden from training</p>
                  </div>
                  <div>
                    <p className="label">False alarms</p>
                    {check ? (
                      <>
                        <p className={cn("font-mono text-2xl", check.rate > 0.02 ? "text-amber" : "text-paper")}>{pct(check.rate, 2)}</p>
                        <p className="text-xs text-steel-500">
                          {check.false_matches.toLocaleString()} of {check.indexed_images.toLocaleString()} known-part training photos it would wrongly claim
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-steel-500">{checking ? "Checking against the training set…" : "Not available on this API."}</p>
                    )}
                  </div>
                </div>
                {overlap && (
                  <p className="border border-amber/40 bg-amber/5 p-2 text-xs text-amber" data-testid="teach-overlap">
                    {overlap.count} of {overlap.of} photos matched {overlap.label} instead when held out. That looks like a part AutoVision already knows, so the two
                    prototypes compete.
                  </p>
                )}
                {check && check.by_class.length > 0 && (
                  <p className="text-xs text-steel-400">
                    Most confusable with: {check.by_class.map((b) => `${b.label} (${b.count})`).join(", ")}.
                    {check.rate > 0.02 && " It may overlap a part the model already knows."}
                  </p>
                )}
                {tightness != null && (
                  <p className="text-xs text-steel-500">
                    Photo consistency: {tightness.toFixed(2)} average cosine similarity to the prototype ({tightness > 0.8 ? "very consistent" : tightness > 0.6 ? "consistent" : "varied, more photos will help"}).
                  </p>
                )}
                <p className="border-t border-ink-700 pt-3 text-[11px] text-steel-500">
                  How it works: each photo becomes a 1,280-number feature vector from EfficientNetB0. The part&apos;s prototype is their average; a photo is matched to whichever
                  of the 51 prototypes (50 known parts + yours) it is most similar to. Saved in this browser on {new Date(trained.at).toLocaleString()}.
                </p>
              </div>
            ) : (
              <p className="p-4 text-sm text-steel-500">Train a part to see its self-test and false-alarm check.</p>
            )}
          </Panel>

          <Panel label="3 · Try it" right={<Search className="h-4 w-4 text-steel-500" />}>
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => trialIn.current?.click()} disabled={!known}>
                  <Upload /> Test a photo
                </Button>
                <input ref={trialIn} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && tryPhoto(e.target.files[0]), (e.target.value = ""))} data-testid="teach-try" />
                <p className="text-xs text-steel-500">{trained ? `Matches against the 50 known parts and "${trained.name}".` : "Before training, it matches against the 50 known parts only."}</p>
              </div>
              {trial && (
                <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]" data-testid="teach-trial">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={trial.thumb} alt="Test photo" className="aspect-square w-full border border-ink-700 bg-white object-contain" />
                  <div className="min-w-0">
                    {trial.error && <p className="text-sm text-bad">{trial.error}</p>}
                    {!trial.scores && !trial.error && <Loader2 className="h-5 w-5 animate-spin text-signal" />}
                    {trial.scores && (
                      <>
                        <p className={cn("text-sm", trial.scores[0].custom ? "text-ok" : "text-steel-200")}>
                          Closest match: <span className="font-medium">{trial.scores[0].label}</span>
                          {trial.scores[0].custom && " (your part)"}
                        </p>
                        <ul className="mt-2 space-y-1">
                          {trial.scores.slice(0, 5).map((s) => (
                            <li key={s.id} className="grid grid-cols-[1fr_52px] items-center gap-2 text-xs">
                              <span className="relative h-5 overflow-hidden bg-ink-800">
                                <span className={cn("absolute inset-y-0 left-0", s.custom ? "bg-[#c9a96e]/40" : "bg-signal/25")} style={{ width: pct(Math.max(0, s.sim)) }} />
                                <span className="relative truncate px-2 leading-5 text-steel-100">{s.label}</span>
                              </span>
                              <span className="text-right font-mono text-steel-400">{s.sim.toFixed(3)}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-[11px] text-steel-500">Cosine similarity to each prototype (1.0 = identical features). Not a probability.</p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
