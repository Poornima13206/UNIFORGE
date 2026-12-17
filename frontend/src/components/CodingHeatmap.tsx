'use client';

import { useMemo, useState } from 'react';
import { Award, CalendarDays, CheckCircle2, Flame, ShieldCheck } from 'lucide-react';

export interface HeatmapDay {
  date: string;
  count: number;
  verifiedCount: number;
  manualCount: number;
  sources: string[];
}

export interface StreakMilestone {
  days: number;
  achieved: boolean;
}

interface CodingHeatmapProps {
  heatmap: HeatmapDay[];
  currentStreak: number;
  longestStreak: number;
  freezesLeft: number;
  totalActiveDays: number;
  verifiedActivityDays: number;
  manualActivityDays: number;
  totalProblemsSolved: number;
  milestones: StreakMilestone[];
}

function getHeatLevelClass(count: number): string {
  if (count <= 0) return 'bg-heat-0';
  if (count === 1) return 'bg-heat-1';
  if (count <= 3) return 'bg-heat-2';
  if (count <= 6) return 'bg-heat-3';
  return 'bg-heat-4';
}

export function CodingHeatmap({
  heatmap,
  currentStreak,
  longestStreak,
  freezesLeft,
  totalActiveDays,
  verifiedActivityDays,
  manualActivityDays,
  totalProblemsSolved,
  milestones,
}: CodingHeatmapProps) {
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);

  const weeks = useMemo(() => {
    if (!heatmap || heatmap.length === 0) return [];
    const firstDate = new Date(`${heatmap[0].date}T00:00:00Z`);
    const leadingEmpty = firstDate.getUTCDay();
    const padded: Array<HeatmapDay | null> = [
      ...Array.from({ length: leadingEmpty }, () => null),
      ...heatmap,
    ];
    const cols: Array<Array<HeatmapDay | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      cols.push(padded.slice(i, i + 7));
    }
    return cols;
  }, [heatmap]);

  const monthLabels = useMemo(() => {
    const labels: Array<{ weekIndex: number; label: string }> = [];
    let lastMonth = '';
    weeks.forEach((week, idx) => {
      const firstValid = week.find((d) => d !== null);
      if (!firstValid) return;
      const monthStr = new Date(`${firstValid.date}T00:00:00Z`).toLocaleString('en-US', {
        month: 'short',
        timeZone: 'UTC',
      });
      if (monthStr !== lastMonth) {
        labels.push({ weekIndex: idx, label: monthStr });
        lastMonth = monthStr;
      }
    });
    return labels;
  }, [weeks]);

  return (
    <div className="space-y-5">
      {/* Top Metric Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-subtle p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Current Streak (IST)</span>
            <Flame className="h-4 w-4 text-status-streak" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-status-streak">{currentStreak}d</p>
          <p className="font-mono text-[11px] text-muted">Freezes available: {freezesLeft}/2</p>
        </div>

        <div className="rounded-xl border border-border bg-subtle p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Longest Streak</span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-primary">{longestStreak}d</p>
          <p className="font-mono text-[11px] text-muted">Personal best record</p>
        </div>

        <div className="rounded-xl border border-border bg-subtle p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Active Days (365d)</span>
            <CalendarDays className="h-4 w-4 text-accent-emerald" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-ink">{totalActiveDays}</p>
          <p className="font-mono text-[11px] text-muted">
            {verifiedActivityDays} verified · {manualActivityDays} manual
          </p>
        </div>

        <div className="rounded-xl border border-border bg-subtle p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Problems Solved</span>
            <ShieldCheck className="h-4 w-4 text-accent-emerald" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-accent-emerald">
            {totalProblemsSolved}
          </p>
          <p className="font-mono text-[11px] text-muted">Verified + approved snapshots</p>
        </div>
      </div>

      {/* 365-Day Calendar Matrix */}
      <div className="rounded-xl border border-border bg-subtle p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">365-Day Coding Contribution Heatmap (IST)</p>
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <span>Less</span>
            <span className="h-3 w-3 rounded-sm bg-heat-0" />
            <span className="h-3 w-3 rounded-sm bg-heat-1" />
            <span className="h-3 w-3 rounded-sm bg-heat-2" />
            <span className="h-3 w-3 rounded-sm bg-heat-3" />
            <span className="h-3 w-3 rounded-sm bg-heat-4" />
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="inline-block min-w-max">
            {/* Month Labels */}
            <div className="mb-1.5 flex gap-1 pl-7 font-mono text-[10px] text-muted">
              {weeks.map((_, idx) => {
                const found = monthLabels.find((m) => m.weekIndex === idx);
                return (
                  <div key={idx} className="w-3 shrink-0 overflow-visible whitespace-nowrap">
                    {found ? found.label : ''}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-1.5">
              {/* Weekday Labels */}
              <div className="flex flex-col justify-between py-0.5 font-mono text-[10px] text-muted">
                <span>Sun</span>
                <span>Tue</span>
                <span>Thu</span>
                <span>Sat</span>
              </div>

              {/* Week Columns */}
              <div className="flex gap-1">
                {weeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-1">
                    {week.map((day, dIdx) =>
                      day ? (
                        <button
                          key={day.date}
                          type="button"
                          onMouseEnter={() => setHovered(day)}
                          onFocus={() => setHovered(day)}
                          aria-label={`${day.date}: ${day.count} coding activities`}
                          title={`${day.date}: ${day.count} activities${
                            day.sources.length ? ` (${day.sources.join(', ')})` : ''
                          }`}
                          className={`h-3 w-3 rounded-sm transition-transform hover:scale-125 focus:outline-none focus:ring-1 focus:ring-primary ${getHeatLevelClass(
                            day.count,
                          )}`}
                        />
                      ) : (
                        <span key={`empty-${wIdx}-${dIdx}`} className="h-3 w-3" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Hover Readout Bar */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
          {hovered ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-ink">{hovered.date}</span>
              <span className="rounded-md bg-primary-tint px-2 py-0.5 font-mono text-[11px] font-medium text-primary">
                {hovered.count} {hovered.count === 1 ? 'activity' : 'activities'}
              </span>
              {hovered.verifiedCount > 0 && (
                <span className="font-mono text-[11px] text-accent-emerald">
                  {hovered.verifiedCount} verified
                </span>
              )}
              {hovered.manualCount > 0 && (
                <span className="font-mono text-[11px] text-status-medium">
                  {hovered.manualCount} manual
                </span>
              )}
              {hovered.sources.length > 0 && (
                <span className="text-[11px] text-muted">· {hovered.sources.join(', ')}</span>
              )}
            </div>
          ) : (
            <span className="text-muted">
              Hover or focus any day cell to inspect verified vs. manual coding activity.
            </span>
          )}
        </div>
      </div>

      {/* Streak Milestones */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-4 py-3">
        <span className="text-xs font-semibold text-ink">Streak Milestones</span>
        <div className="flex flex-wrap items-center gap-2">
          {milestones.map((m) => (
            <span
              key={m.days}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs font-medium ${
                m.achieved
                  ? 'border-accent-emerald/40 bg-accent-emerald/10 text-accent-emerald'
                  : 'border-border bg-card text-muted'
              }`}
            >
              {m.achieved && <CheckCircle2 className="h-3.5 w-3.5" />}
              {m.days}d
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
