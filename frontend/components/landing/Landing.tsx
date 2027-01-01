"use client";
import { Roll } from "@/components/ui/roll";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { SAMPLES } from "@/lib/samples";
import { cn, compact, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import { useClientValue } from "@/hooks/useClientValue";
import { useReveal } from "@/hooks/useReveal";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ScrollReveal } from "@/components/landing/ScrollReveal";
import { REPO_URL } from "@/components/layout/SiteFooter";
import type { Prediction } from "@/types/api";

const BrakeAssembly3D = dynamic(() => import("./BrakeAssembly3D"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-grid" aria-hidden />,
});

const PIPELINE = [
  ["01", "Validate", "MIME type, decoded format, size and dimensions are checked on the server. EXIF orientation is applied and metadata dropped."],
  ["02", "Preprocess", "Resize to the model's input size (128 or 224 px) with the same bilinear transform used in training."],
  ["03", "Infer", "A trained Keras CNN produces a softmax distribution over every class it was trained on."],
  ["04", "Gate", "Low top-1 confidence or a narrow margin to the runner-up is flagged as uncertain instead of presented as fact."],
  ["05", "Explain", "Grad-CAM weights the last convolutional feature maps by the class-score gradients to show which regions drove the result."],
];

const USE_CASES = [
  ["Spare-parts retail", "Tag catalogue photos and incoming stock by part type, with a confidence score to route uncertain items to a person."],
  ["Technician training", "Students photograph a component and get its name, function, location and common failure symptoms."],
  ["Inspection intake", "Sort component photos from inspection teams into part categories before review."],
  ["CV research", "Compare a scratch-built CNN with transfer-learning backbones on the same split, with Grad-CAM for each."],
];

const STACK = [
  ["Model", "TensorFlow 2.22 · Keras 3 · scikit-learn"],
  ["Explainability", "Grad-CAM on the last conv block"],
  ["Inference API", "FastAPI · Pydantic · Uvicorn · OpenCV · Pillow"],
  ["Data", "SQLAlchemy · SQLite (dev) / PostgreSQL"],
  ["Interface", "Next.js · React · TypeScript · Tailwind CSS"],
  ["Motion & 3D", "GSAP · Framer Motion · React Three Fiber"],
  ["Ops", "Docker · GitHub Actions · Vercel + Render/Railway"],
];

export function Landing() {
  const scope = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const webgl = useClientValue<boolean | null>(hasWebGL, null);
  useReveal(scope);
  const models = useApi(() => api.models());
  const comps = useApi(() => api.components());
  const metrics = useApi(() => api.metrics());

  const available = (models.data ?? []).filter((m) => m.available && m.metrics);
  const best = available.length ? available.reduce((a, b) => ((a.metrics?.macro_f1 ?? 0) > (b.metrics?.macro_f1 ?? 0) ? a : b)) : null;

  return (
    <div ref={scope} data-landing="">
      <ScrollReveal root="[data-landing]" />
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-ink-700">
        <div className="av-hero-light absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-[1440px] items-center gap-10 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
          <div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="label mb-6 flex items-center gap-3">
              <span className="h-px w-8 bg-gold" /> <span className="text-gold-soft">Automotive component recognition</span>
            </motion.p>
            <motion.h1
              initial={reduced ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
              className="display av-platinum text-[clamp(3rem,8vw,6.5rem)] font-semibold leading-[0.9]"
            >
              AUTOVISION
              <br />
              <span className="av-gold-text">AI</span>
            </motion.h1>
            <motion.p initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.7 }} className="mt-6 font-serif text-3xl italic text-paper sm:text-4xl">
              See Beyond the Surface.
            </motion.p>
            <motion.p initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-4 max-w-xl text-base leading-relaxed text-steel-400">
              AI-powered automobile component recognition, powered by deep learning and explainable computer vision.
            </motion.p>
            <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }} className="mt-9 flex flex-wrap gap-3">
              <Button asChild variant="primary" size="lg">
                <Link href="/studio">
                  Launch Vision Studio <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="#technology">Explore Technology</a>
              </Button>
            </motion.div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-ink-700 pt-6">
              <HeroStat label="Classes" value={comps.data ? String(comps.data.supported_count) : "—"} />
              <HeroStat label="Best test acc." value={best?.metrics ? pct(best.metrics.test_accuracy) : "—"} />
              <HeroStat label="Trained models" value={models.data ? String(models.data.filter((m) => m.available && m.id !== "ensemble").length) : "—"} />
            </dl>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <Link href="/robustness" className="text-steel-300 hover:text-signal">Robustness Lab →</Link>
              <Link href="/challenge" className="text-steel-300 hover:text-signal">Human vs AI →</Link>
              <Link href="/models" className="text-steel-300 hover:text-signal">Model lab →</Link>
            </div>
          </div>
          <div className="ticks relative aspect-square w-full border border-ink-700 bg-ink-950 lg:aspect-[1/1.02]">
            {webgl === false ? <NoWebGL /> : webgl && <GLBoundary fallback={<NoWebGL />}><BrakeAssembly3D reduced={reduced} /></GLBoundary>}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-3 font-mono text-[10px] uppercase tracking-[0.14em] text-steel-500">
              <span>Inspection preview</span>
              <span>Procedural model · drag to rotate</span>
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 border border-ink-600 bg-ink-950/80 px-3 py-2 font-mono text-[11px] text-steel-300">
              <span className="text-signal">class</span> brake_caliper · <span className="text-signal">class</span> brake_rotor
            </div>
          </div>
        </div>
      </section>

      {/* LIVE DEMO */}
      <Section id="demo" kicker="01 · Live demonstration" title="Run the model on a held-out test image">
        <LiveDemo />
      </Section>

      {/* SUPPORTED */}
      <Section id="components" kicker="02 · Supported components" title={comps.data ? `${comps.data.supported_count} component classes, read from the trained model` : "Component classes"}>
        {comps.error && <Offline />}
        {comps.data && (
          <div className="grid gap-px border border-ink-700 bg-ink-700 sm:grid-cols-2 lg:grid-cols-3" data-reveal>
            {Object.entries(comps.data.systems).map(([sys, label]) => {
              const list = comps.data!.components.filter((c) => c.system === sys && c.supported);
              if (!list.length) return null;
              return (
                <div key={sys} className="bg-ink-950 p-5">
                  <div className="mb-3 flex items-baseline justify-between">
                    <h3 className="text-sm font-medium text-steel-100">{label}</h3>
                    <span className="font-mono text-xs text-steel-500">{String(list.length).padStart(2, "0")}</span>
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {list.map((c) => (
                      <li key={c.id}>
                        <Link href={`/explorer?c=${c.id}`} className="inline-block border border-ink-700 px-2 py-1 text-xs text-steel-300 hover:border-signal hover:text-white">
                          {c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-4 text-xs text-steel-500">
          Classes come from the training dataset and are listed only if a trained model contains them. Parts outside this list (for example tyres, bumpers or turbochargers) are not recognised and will be flagged as uncertain or misclassified.
        </p>
      </Section>

      {/* HOW IT WORKS */}
      <Section id="technology" kicker="03 · How the AI works" title="From upload to explanation, every step runs on the server">
        <ol className="grid gap-px border border-ink-700 bg-ink-700 md:grid-cols-5">
          {PIPELINE.map(([n, t, d]) => (
            <li key={n} className="bg-ink-950 p-5" data-reveal>
              <span className="font-mono text-xs text-signal">{n}</span>
              <h3 className="mt-3 text-lg font-medium">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-steel-400">{d}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* ARCHITECTURES */}
      <Section id="architecture" kicker="04 · Model architecture" title="One scratch-built baseline, three transfer-learning backbones">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(models.data ?? []).map((m) => (
            <div key={m.id} className="ticks border border-ink-700 bg-ink-900/60 p-5" data-reveal>
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{m.display_name}</h3>
                <span className={cn("font-mono text-[10px] uppercase tracking-wider", m.available ? "text-ok" : "text-steel-500")}>{m.available ? "trained" : "not trained"}</span>
              </div>
              <p className="mt-2 text-sm text-steel-400">{ARCH_NOTES[m.id]}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-ink-700 pt-4 font-mono text-xs">
                <Kv k="Input" v={m.image_size ? `${m.image_size}²` : "—"} />
                <Kv k="Params" v={m.params_total ? compact(m.params_total) : "—"} />
                <Kv k="Test acc." v={m.metrics ? pct(m.metrics.test_accuracy) : "—"} />
                <Kv k="CPU latency" v={m.metrics ? ms(m.metrics.latency.median_ms) : "—"} />
              </dl>
            </div>
          ))}
          {models.error && <Offline />}
        </div>
        <Link href="/models" className="mt-6 inline-flex items-center gap-1 text-sm text-signal hover:underline">
          Open the model laboratory <ArrowUpRight className="h-4 w-4" />
        </Link>
      </Section>

      {/* XAI */}
      <Section id="xai" kicker="05 · Explainable AI" title="Grad-CAM shows where the evidence came from">
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="space-y-4 text-steel-300" data-reveal>
            <p>
              For the predicted class, Grad-CAM takes the gradient of the class score with respect to the last convolutional feature maps,
              averages it per channel to get an importance weight, and sums the weighted maps. The result is upsampled to the photo and
              drawn as a heatmap.
            </p>
            <p className="text-steel-400">
              It highlights image regions associated with the prediction. It is a coarse, correlational view: it does not prove the
              model reasoned causally, and it does not trace exact component boundaries. A heatmap on the background or a watermark is
              a useful sign that the model may be relying on the wrong cues.
            </p>
            <pre className="overflow-x-auto border border-ink-700 bg-ink-900 p-4 font-mono text-xs leading-relaxed text-steel-300">
{`α_k  = mean_ij ( ∂y_c / ∂A^k_ij )
L_c  = ReLU( Σ_k α_k · A^k )`}
            </pre>
          </div>
          <div data-wipe>
            <XaiPreview />
          </div>
        </div>
      </Section>

      {/* EVALUATION */}
      <Section id="evaluation" kicker="06 · Evaluation" title="Measured on a held-out, de-duplicated test split">
        {metrics.error && <Offline />}
        {metrics.data && (
          <>
            <div className="overflow-x-auto border border-ink-700" data-reveal>
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-ink-900 text-left">
                  <tr className="label">
                    <th className="px-4 py-3 font-normal">Model</th>
                    <th className="px-4 py-3 font-normal">Accuracy</th>
                    <th className="px-4 py-3 font-normal">Macro F1</th>
                    <th className="px-4 py-3 font-normal">Top-5</th>
                    <th className="px-4 py-3 font-normal">Size</th>
                    <th className="px-4 py-3 font-normal">CPU latency</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {Object.entries(metrics.data.models).map(([id, d]) => (
                    <tr key={id} className="border-t border-ink-700">
                      <td className="px-4 py-3 font-sans">{String(d.info.display_name)}</td>
                      {d.metrics ? (
                        <>
                          <td className="px-4 py-3">{pct(d.metrics.test_accuracy)}</td>
                          <td className="px-4 py-3">{d.metrics.macro_f1.toFixed(3)}</td>
                          <td className="px-4 py-3">{pct(d.metrics.top5_accuracy)}</td>
                          <td className="px-4 py-3">{d.metrics.model_size_mb} MB</td>
                          <td className="px-4 py-3">{ms(d.metrics.latency.median_ms)}</td>
                        </>
                      ) : (
                        <td colSpan={5} className="px-4 py-3 text-steel-500">Not evaluated</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {metrics.data.dataset && (
              <p className="mt-3 text-xs text-steel-500">
                Test split: {metrics.data.dataset.split_totals.test} images across {metrics.data.dataset.num_classes} classes. Latency is the median of 40 single-image forward passes on a 4-vCPU machine without a GPU.
              </p>
            )}
          </>
        )}
      </Section>

      {/* USE CASES */}
      <Section id="use-cases" kicker="07 · Use cases" title="Where component recognition helps">
        <div className="grid gap-px border border-ink-700 bg-ink-700 sm:grid-cols-2 lg:grid-cols-4">
          {USE_CASES.map(([t, d]) => (
            <div key={t} className="bg-ink-950 p-6" data-reveal>
              <h3 className="font-medium">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-steel-400">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-steel-500">AutoVision AI names the part in a photo. It does not detect wear, damage or faults, and it must not be used to judge whether a vehicle is safe.</p>
      </Section>

      {/* STACK + PROJECT */}
      <Section id="dataset" kicker="08 · Technology & project" title="Built as a reproducible, end-to-end ML system">
        <div className="grid gap-10 lg:grid-cols-2">
          <dl className="divide-y divide-ink-700 border-y border-ink-700" data-reveal>
            {STACK.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[140px_1fr] gap-4 py-3 text-sm">
                <dt className="label pt-0.5">{k}</dt>
                <dd className="text-steel-200">{v}</dd>
              </div>
            ))}
          </dl>
          <div id="project" className="space-y-4 text-sm text-steel-300" data-reveal>
            <p>
              <span className="text-steel-100">Dataset.</span> “50 Types of Car Parts – Image Classification” by Gerry (gpiosenka) on Kaggle,
              listed under the Apache 2.0 licence: 9,239 photos at 224×224. Images were merged, checked for exact and near duplicates
              with perceptual hashing, and re-split 80/10/10 so no near-duplicate pair crosses train and test.
            </p>
            <p>
              <span className="text-steel-100">Training.</span> Two-phase transfer learning (frozen backbone, then fine-tuning the top
              blocks with augmentation), early stopping, checkpointing, learning-rate decay, class weights and fixed seeds. All on CPU.
            </p>
            <p>
              <span className="text-steel-100">Limitations.</span> Most source images are product photos on clean backgrounds, some with
              watermarks. Expect lower accuracy on in-vehicle photos, multiple parts in one frame, or parts outside the 50 classes.
            </p>
            {REPO_URL ? (
              <Button asChild variant="outline">
                <a href={REPO_URL} target="_blank" rel="noreferrer">
                  View source on GitHub <ArrowUpRight />
                </a>
              </Button>
            ) : (
              <p className="font-mono text-xs text-steel-500">Source repository: not yet published.</p>
            )}
          </div>
        </div>
      </Section>
    </div>
  );
}

const ARCH_NOTES: Record<string, string> = {
  custom_cnn: "VGG-style: strided stem, conv blocks with batch norm and max-pooling, trained from scratch at 128 px. The baseline that shows what transfer learning adds.",
  mobilenet_v3: "Inverted residuals with squeeze-excite and hard-swish. Small and fast, built for mobile inference.",
  efficientnet_b0: "Compound-scaled MBConv network. Strong accuracy per parameter.",
  resnet50: "Deep residual network with bottleneck blocks. The largest and slowest of the four.",
};

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 border-b border-ink-700">
      <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:py-24">
        <p className="label mb-3 flex items-center gap-2 text-gold-soft/80" data-reveal><span aria-hidden className="h-px w-6 bg-gold/60" />{kicker}</p>
        <h2 className="display av-platinum mb-10 max-w-3xl text-3xl font-medium leading-tight sm:text-4xl" data-reveal>
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="mt-1 font-mono text-2xl text-steel-100"><Roll value={value} /></dd>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-steel-500">{k}</dt>
      <dd className="text-steel-100">{v}</dd>
    </div>
  );
}

function Offline() {
  return <p className="border border-dashed border-ink-600 p-4 text-sm text-steel-400">The inference API is not reachable, so live data cannot be shown. Start the backend (see README) and reload.</p>;
}

function LiveDemo() {
  const [sel, setSel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Prediction | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run(i: number) {
    setSel(i);
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const s = SAMPLES[i];
      const blob = await fetch(s.file).then((r) => r.blob());
      setRes(await api.predict(blob, s.file.split("/").pop()!, { save: false }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sample = sel != null ? SAMPLES[sel] : null;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]" data-reveal>
      <div>
        <p className="mb-3 text-sm text-steel-400">Pick an image. It is sent to the API and classified by the default model; nothing is stored.</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-5">
          {SAMPLES.map((s, i) => (
            <button
              key={s.file}
              onClick={() => run(i)}
              disabled={busy}
              className={cn("group relative aspect-square overflow-hidden border bg-white", sel === i ? "border-signal" : "border-ink-700 hover:border-steel-400")}
              aria-label={`Classify sample image: ${s.label}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.file} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      <div className="ticks min-h-[300px] border border-ink-700 bg-ink-900/60 p-5">
        {!sample && <p className="text-sm text-steel-500">Result appears here.</p>}
        {busy && (
          <p className="flex items-center gap-2 text-sm text-steel-300">
            <Loader2 className="h-4 w-4 animate-spin" /> Running inference and Grad-CAM…
          </p>
        )}
        {err && <p className="text-sm text-bad">{err}</p>}
        {res && sample && (
          <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={res.gradcam?.overlay_png ?? sample.file} alt={`Grad-CAM overlay for ${res.predicted_label}`} className="aspect-square w-full border border-ink-700 object-cover" />
            <div>
              <p className="label">Prediction · {res.model_name}</p>
              <p className="mt-1 text-2xl font-medium">{res.predicted_label}</p>
              <p className="font-mono text-sm text-signal">{pct(res.confidence)}</p>
              {res.low_confidence && <p className="mt-2 text-xs text-amber">{res.warning}</p>}
              <ul className="mt-4 space-y-1.5">
                {res.top_predictions.slice(0, 3).map((t) => (
                  <li key={t.class_id} className="grid grid-cols-[1fr_56px] items-center gap-2 text-xs">
                    <span className="relative h-5 overflow-hidden bg-ink-800">
                      <span className="absolute inset-y-0 left-0 bg-signal/25" style={{ width: pct(t.probability) }} />
                      <span className="relative px-2 leading-5 text-steel-200">{t.label}</span>
                    </span>
                    <span className="text-right font-mono text-steel-300">{pct(t.probability)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 font-mono text-[11px] text-steel-500">
                Ground truth: {sample.label} · inference {ms(res.timings.inference_ms)}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function XaiPreview() {
  const [res, setRes] = useState<Prediction | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const s = SAMPLES.find((x) => x.class_id === "brake_caliper") ?? SAMPLES[0];
  async function run() {
    setState("busy");
    try {
      const blob = await fetch(s.file).then((r) => r.blob());
      setRes(await api.predict(blob, "sample.jpg", { save: false }));
      setState("idle");
    } catch {
      setState("error");
    }
  }
  return (
    <div className="ticks border border-ink-700 bg-ink-900/60 p-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Original", s.file],
          ["Heatmap", res?.gradcam?.heatmap_png],
          ["Overlay", res?.gradcam?.overlay_png],
        ].map(([label, src]) => (
          <figure key={label} className="space-y-1.5">
            <div className="aspect-square border border-ink-700 bg-ink-950">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src ? <img src={src} alt={`${label} view`} className="h-full w-full object-cover" /> : <div className="bg-grid-fine h-full w-full" />}
            </div>
            <figcaption className="label">{label}</figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-steel-400">{res?.gradcam ? res.gradcam.summary.text : "Generate a real Grad-CAM map for this sample."}</p>
        <Button size="sm" onClick={run} disabled={state === "busy"}>
          {state === "busy" ? <Loader2 className="animate-spin" /> : null} {res ? "Regenerate" : "Generate"}
        </Button>
      </div>
      {state === "error" && <p className="mt-2 text-xs text-bad">API unavailable.</p>}
    </div>
  );
}

let glCache: boolean | undefined;
function hasWebGL() {
  if (glCache !== undefined) return glCache;
  try {
    const c = document.createElement("canvas");
    return (glCache = !!(c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return (glCache = false);
  }
}

// Devices without WebGL (or a crashed GPU context) get a still image instead of a broken page.
class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function NoWebGL() {
  return (
    <div className="bg-grid absolute inset-0 flex items-center justify-center p-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/samples/brake_caliper.jpg" alt="Brake caliper from the held-out test split" className="max-h-full max-w-full border border-ink-700 object-contain opacity-90" />
      <span className="absolute bottom-12 right-3 font-mono text-[10px] uppercase tracking-[0.14em] text-steel-500">3D preview needs WebGL</span>
    </div>
  );
}
