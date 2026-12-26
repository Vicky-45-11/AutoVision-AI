"use client";
import { useState } from "react";
import Link from "next/link";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel, Stat, Empty } from "@/components/ui/panel";
import { api } from "@/lib/api";
import { cn, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { AnalyticsData } from "@/types/api";

const tooltipStyle = { background: "#101214", border: "1px solid #353b42", fontSize: 12 };
const axis = { tick: { fill: "#858e98", fontSize: 11 }, stroke: "#353b42" };
const PALETTE = ["#4fd8e8", "#ff8a3d", "#6fdc8c", "#aab2bb", "#c792ea", "#f7d154", "#5d6670", "#ff5d5d", "#2a8f9c"];

export function Dashboard() {
  const [days, setDays] = useState(30);
  const a = useApi(() => api.analytics(days), [days]);
  const d = a.data && a.data.total > 0 ? (a.data as AnalyticsData) : null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label">Operations</p>
          <h1 className="display text-3xl font-medium text-paper">Analytics Dashboard</h1>
          <p className="mt-2 text-sm text-steel-400">Computed live from the analysis records in the database. Unsaved analyses are not counted.</p>
        </div>
        <div className="flex gap-1">
          {[7, 30, 90].map((n) => (
            <button key={n} onClick={() => setDays(n)} className={cn("border px-3 py-1.5 font-mono text-xs", days === n ? "border-signal text-white" : "border-ink-700 text-steel-400")}>
              {n}d
            </button>
          ))}
        </div>
      </div>

      {a.error && <p className="text-sm text-bad">Could not load analytics: {a.error}</p>}
      {a.data && a.data.total === 0 && (
        <Empty title="No analysis data yet">
          Analytics appear once analyses are saved. Run images in the <Link className="text-signal underline" href="/studio">Vision Studio</Link> or a <Link className="text-signal underline" href="/batch">batch</Link>.
        </Empty>
      )}

      {d && (
        <>
          <Panel>
            <div className="grid grid-cols-2 gap-6 p-5 md:grid-cols-5">
              <Stat label="Total analyses" value={d.total} accent />
              <Stat label="Average confidence" value={pct(d.average_confidence)} />
              <Stat label="Avg inference" value={ms(d.average_inference_ms)} />
              <Stat label="Low confidence" value={d.low_confidence_count} hint={pct(d.low_confidence_count / d.total) + " of all"} />
              <Stat label="From batch runs" value={d.sources.find((s) => s.source === "batch")?.count ?? 0} />
            </div>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Panel label={`Daily analyses · last ${d.window_days} days`}>
              <div className="h-64 p-4">
                <ResponsiveContainer>
                  <AreaChart data={d.daily}>
                    <CartesianGrid stroke="#1b1f23" vertical={false} />
                    <XAxis dataKey="date" {...axis} />
                    <YAxis allowDecimals={false} {...axis} width={32} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" dataKey="count" stroke="#4fd8e8" fill="#4fd8e8" fillOpacity={0.15} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel label="Weekly analyses">
              <div className="h-64 p-4">
                <ResponsiveContainer>
                  <BarChart data={d.weekly}>
                    <CartesianGrid stroke="#1b1f23" vertical={false} />
                    <XAxis dataKey="week" {...axis} />
                    <YAxis allowDecimals={false} {...axis} width={32} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#15181b" }} />
                    <Bar dataKey="count" fill="#aab2bb" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel label="Most frequently identified components">
              <div className="h-80 p-4">
                <ResponsiveContainer>
                  <BarChart data={d.top_components} layout="vertical" margin={{ left: 10 }}>
                    <XAxis type="number" allowDecimals={false} {...axis} />
                    <YAxis type="category" dataKey="label" width={150} {...axis} tick={{ fill: "#cfd5db", fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#15181b" }} />
                    <Bar dataKey="count" fill="#4fd8e8" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel label="Category distribution">
              <div className="grid h-80 grid-cols-[1fr_auto] items-center gap-4 p-4">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={d.category_distribution} dataKey="count" nameKey="category" innerRadius="55%" outerRadius="85%" stroke="#0a0b0c" isAnimationActive={false}>
                      {d.category_distribution.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <ul className="space-y-1.5 text-xs">
                  {d.category_distribution.map((c, i) => (
                    <li key={c.category} className="flex items-center gap-2">
                      <span className="h-2 w-2" style={{ background: PALETTE[i % PALETTE.length] }} />
                      <span className="text-steel-300">{c.category}</span>
                      <span className="font-mono text-steel-500">{c.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel label="Model usage">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="label text-left">
                    <th className="px-4 py-2 font-normal">Model</th>
                    <th className="px-4 py-2 font-normal">Analyses</th>
                    <th className="px-4 py-2 font-normal">Share</th>
                    <th className="px-4 py-2 font-normal">Avg inference</th>
                    <th className="px-4 py-2 font-normal">Avg confidence</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-xs">
                  {d.model_usage.map((m) => (
                    <tr key={m.model_id} className="border-t border-ink-800">
                      <td className="px-4 py-2 font-sans text-sm">{m.model_id}</td>
                      <td className="px-4 py-2">{m.count}</td>
                      <td className="px-4 py-2">
                        <span className="inline-block h-1.5 bg-signal/60 align-middle" style={{ width: `${(m.count / d.total) * 80}px` }} /> {pct(m.count / d.total, 0)}
                      </td>
                      <td className="px-4 py-2">{ms(m.avg_inference_ms)}</td>
                      <td className="px-4 py-2">{pct(m.avg_confidence)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </Panel>
            <Panel label="Confidence histogram">
              <div className="h-56 p-4">
                <ResponsiveContainer>
                  <BarChart data={d.confidence_histogram}>
                    <CartesianGrid stroke="#1b1f23" vertical={false} />
                    <XAxis dataKey="bucket" {...axis} tick={{ fill: "#858e98", fontSize: 10 }} />
                    <YAxis allowDecimals={false} {...axis} width={32} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#15181b" }} />
                    <Bar dataKey="count" isAnimationActive={false}>
                      {d.confidence_histogram.map((_, i) => (
                        <Cell key={i} fill={i < 6 ? "#ff8a3d" : "#4fd8e8"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
