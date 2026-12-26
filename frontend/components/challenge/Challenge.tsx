"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Bot, Loader2, RotateCcw, Trophy, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { ModelSelect } from "@/components/studio/ModelSelect";
import { api, ApiError, fileUrl } from "@/lib/api";
import { cn, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { ChallengeAnswer, ChallengeRound } from "@/types/api";

type Score = { rounds: number; you: number; model: number; streak: number; best: number };
const ZERO: Score = { rounds: 0, you: 0, model: 0, streak: 0, best: 0 };
const KEY = "autovision.challenge.v1";

function loadScore(): Score {
  try {
    return { ...ZERO, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return ZERO;
  }
}

export function Challenge() {
  const models = useApi(() => api.models());
  const [chosen, setChosen] = useState("");
  const [round, setRound] = useState<ChallengeRound | null>(null);
  const [answer, setAnswer] = useState<ChallengeAnswer | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState<Score>(ZERO);
  const [imgLoaded, setImgLoaded] = useState(false);

  const defaultModel = models.data?.find((m) => m.is_default) ?? models.data?.find((m) => m.available);
  const modelId = chosen || defaultModel?.id || "";

  useEffect(() => {
    queueMicrotask(() => setScore(loadScore()));
  }, []);

  const next = useCallback(async () => {
    setBusy(true);
    setError(null);
    setAnswer(null);
    setPicked(null);
    setImgLoaded(false);
    try {
      setRound(await api.challengeRound());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach the inference API.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(next);
  }, [next]);

  const guess = useCallback(
    async (classId: string) => {
      if (!round || picked || busy) return;
      setPicked(classId);
      setBusy(true);
      try {
        const a = await api.challengeAnswer(round.round_id, classId, modelId || undefined);
        setAnswer(a);
        setScore((s) => {
          const streak = a.you_correct ? s.streak + 1 : 0;
          const n = { rounds: s.rounds + 1, you: s.you + +a.you_correct, model: s.model + +a.model_correct, streak, best: Math.max(s.best, streak) };
          try {
            localStorage.setItem(KEY, JSON.stringify(n));
          } catch {}
          return n;
        });
      } catch (e) {
        setPicked(null);
        setError(e instanceof ApiError ? e.message : "Could not reach the inference API.");
      } finally {
        setBusy(false);
      }
    },
    [round, picked, busy, modelId],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return;
      const n = Number(e.key);
      if (round && !answer && n >= 1 && n <= round.options.length) guess(round.options[n - 1].class_id);
      if (answer && (e.key === "Enter" || e.key === "n")) next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [round, answer, guess, next]);

  const reset = () => {
    setScore(ZERO);
    try {
      localStorage.removeItem(KEY);
    } catch {}
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="label">Game</p>
          <h1 className="display text-3xl font-medium text-paper">Human vs AI</h1>
          <p className="mt-2 text-steel-300">
            Name the part in a held-out test photo the models never trained on. The three wrong options are the classes EfficientNetB0 confuses most with the
            right one. After you answer, the model takes the same four-way test live.
          </p>
        </div>
        <div className="w-full max-w-xs space-y-1.5">
          <label htmlFor="cmodel" className="label">
            Opponent
          </label>
          {models.data && <ModelSelect id="cmodel" models={models.data} value={modelId} onChange={setChosen} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel label={round ? `Round ${score.rounds + (answer ? 0 : 1)} · ${round.pool_size} test images in the pool` : "Loading"}>
          <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="relative aspect-square overflow-hidden border border-ink-700 bg-white">
              {round && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={round.round_id}
                  src={fileUrl(round.image_url)!}
                  alt="Which part is this?"
                  onLoad={() => setImgLoaded(true)}
                  className={cn("h-full w-full object-contain transition-opacity", imgLoaded ? "opacity-100" : "opacity-0")}
                />
              )}
              {(!round || !imgLoaded) && <Loader2 className="absolute inset-0 m-auto h-6 w-6 animate-spin text-steel-500" />}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="label">Which part is this?</p>
              {round?.options.map((o, i) => {
                const isTruth = answer?.true_class === o.class_id;
                const isPick = picked === o.class_id;
                const isModel = answer?.model_choice_among_options === o.class_id;
                return (
                  <button
                    key={o.class_id}
                    onClick={() => guess(o.class_id)}
                    disabled={!!picked}
                    className={cn(
                      "flex min-h-12 items-center gap-3 border px-3 py-2 text-left text-sm transition-colors",
                      !answer && "border-ink-600 hover:border-signal hover:bg-signal/5",
                      answer && isTruth && "border-ok bg-ok/10 text-paper",
                      answer && !isTruth && isPick && "border-bad bg-bad/10",
                      answer && !isTruth && !isPick && "border-ink-700 text-steel-500",
                      !answer && isPick && "border-signal",
                    )}
                  >
                    <span className="font-mono text-xs text-steel-500">{i + 1}</span>
                    <span className="flex-1">{o.label}</span>
                    {answer && isPick && <User className="h-4 w-4 text-steel-300" aria-label="your pick" />}
                    {answer && isModel && <Bot className="h-4 w-4 text-signal" aria-label="model pick" />}
                  </button>
                );
              })}
              {error && <p className="text-sm text-bad">{error}</p>}
              {answer && (
                <div className="mt-2 space-y-2 border-t border-ink-700 pt-3 text-sm" role="status">
                  <p className={answer.you_correct ? "text-ok" : "text-bad"}>
                    {answer.you_correct ? "You got it." : `Not quite: it is ${answer.true_label}.`}
                  </p>
                  <p className={answer.model_correct ? "text-steel-200" : "text-amber"}>
                    {answer.model_name} picked {labelOf(round, answer.model_choice_among_options)}
                    {answer.model_correct ? " (correct)" : " (wrong)"}. Its overall top-1 was {answer.model_top1_label} at {pct(answer.model_confidence)}, in{" "}
                    {ms(answer.inference_ms)}.
                  </p>
                  <Button variant="signal" size="sm" onClick={next} disabled={busy}>
                    Next round <ArrowRight />
                  </Button>
                  <p className="text-[11px] text-steel-500">Keys: 1–4 to answer, Enter for the next round.</p>
                </div>
              )}
            </div>
          </div>
        </Panel>

        <Panel label="Scoreboard" right={<Trophy className="h-4 w-4 text-amber" />}>
          <div className="space-y-4 p-4">
            <ScoreRow icon={<User className="h-4 w-4" />} name="You" n={score.you} of={score.rounds} />
            <ScoreRow icon={<Bot className="h-4 w-4 text-signal" />} name="AI" n={score.model} of={score.rounds} accent />
            <div className="grid grid-cols-2 gap-3 border-t border-ink-700 pt-4 text-sm">
              <div>
                <p className="label">Streak</p>
                <p className="font-mono text-2xl text-paper">{score.streak}</p>
              </div>
              <div>
                <p className="label">Best streak</p>
                <p className="font-mono text-2xl text-paper">{score.best}</p>
              </div>
            </div>
            <Button size="sm" variant="ghost" onClick={reset} disabled={!score.rounds}>
              <RotateCcw /> Reset score
            </Button>
            <p className="text-[11px] text-steel-500">Scores are kept only in this browser.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function labelOf(round: ChallengeRound | null, id: string) {
  return round?.options.find((o) => o.class_id === id)?.label ?? id;
}

function ScoreRow({ icon, name, n, of, accent }: { icon: React.ReactNode; name: string; n: number; of: number; accent?: boolean }) {
  const p = of ? n / of : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-steel-200">
          {icon} {name}
        </span>
        <span className="font-mono text-steel-300">
          {n}/{of} {of ? `· ${pct(p, 0)}` : ""}
        </span>
      </div>
      <div className="mt-1 h-1.5 bg-ink-700">
        <div className={cn("h-full transition-all", accent ? "bg-signal" : "bg-paper")} style={{ width: pct(p) }} />
      </div>
    </div>
  );
}
