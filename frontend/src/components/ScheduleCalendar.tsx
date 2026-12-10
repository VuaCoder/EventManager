'use client';

import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Lock, Plus } from 'lucide-react';
import AppSelect from '@/components/AppSelect';

export type CalendarViewMode = 'week' | 'month';

export interface CalendarEventItem {
  id: string;
  clubId: string;
  clubCode: string;
  clubName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: string;
  subtitle?: string;
  type?: 'REGULAR' | 'MAKEUP' | string;
  status?: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | string;
  badgeText?: string;
}

const START_HOUR = 7;
const END_HOUR = 21;
const SLOT_HOURS = [7, 9, 11, 13, 15, 17, 19, 21];
const TWO_HOUR_HEIGHT = 104;
const PX_PER_MINUTE = TWO_HOUR_HEIGHT / 120;
const GRID_HEIGHT = ((END_HOUR - START_HOUR) / 2) * TWO_HOUR_HEIGHT;

const DAY_HEADERS = [
  { short: 'T2', full: 'Thứ 2' },
  { short: 'T3', full: 'Thứ 3' },
  { short: 'T4', full: 'Thứ 4' },
  { short: 'T5', full: 'Thứ 5' },
  { short: 'T6', full: 'Thứ 6' },
  { short: 'T7', full: 'Thứ 7' },
  { short: 'CN', full: 'Chủ nhật' },
];

const CLUB_PALETTES = [
  'bg-[#F37021] text-white',
  'bg-[#0B0D12] text-white',
  'bg-[#1D4ED8] text-white',
  'bg-[#0F766E] text-white',
  'bg-[#7C3AED] text-white',
  'bg-[#B45309] text-white',
];

export function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

export function getMondayOfWeek(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export function formatDayMonth(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

export function formatMonthTitle(ym: string): string {
  const [y, m] = ym.split('-');
  return `Tháng ${Number(m)}, ${y}`;
}

export function formatFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

interface PositionedEvent {
  event: CalendarEventItem;
  topPx: number;
  heightPx: number;
  colIndex: number;
  totalCols: number;
}

function layoutDayEvents(items: CalendarEventItem[]): PositionedEvent[] {
  const sorted = [...items].sort(
    (a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime),
  );

  const minBound = START_HOUR * 60;
  const maxBound = END_HOUR * 60;

  const placed: PositionedEvent[] = [];
  let cluster: { item: CalendarEventItem; start: number; end: number; col: number }[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const totalCols = Math.max(...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) {
      const clampedStart = Math.max(minBound, Math.min(maxBound - 30, c.start));
      const clampedEnd = Math.min(maxBound, Math.max(clampedStart + 30, c.end));
      placed.push({
        event: c.item,
        topPx: (clampedStart - minBound) * PX_PER_MINUTE,
        heightPx: Math.max(52, (clampedEnd - clampedStart) * PX_PER_MINUTE),
        colIndex: c.col,
        totalCols,
      });
    }
    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const item of sorted) {
    const start = parseMinutes(item.startTime);
    const end = Math.max(start + 30, parseMinutes(item.endTime));

    if (cluster.length > 0 && start >= clusterMaxEnd) {
      flushCluster();
    }

    const usedCols = new Set(
      cluster.filter((c) => c.end > start).map((c) => c.col),
    );
    let col = 0;
    while (usedCols.has(col)) col++;

    cluster.push({ item, start, end, col });
    clusterMaxEnd = Math.max(clusterMaxEnd, end);
  }
  flushCluster();

  return placed;
}

interface ScheduleCalendarProps {
  events: CalendarEventItem[];
  loading: boolean;
  viewMode: CalendarViewMode;
  onViewModeChange: (mode: CalendarViewMode) => void;
  weekStart: string;
  activeMonth: string;
  onPrev: () => void;
  onToday: () => void;
  onNext: () => void;
  onEventClick: (event: CalendarEventItem) => void;
  canCreateSlot?: boolean;
  onSlotClick?: (date: string, startTime: string, endTime: string) => void;
  filterSlot?: React.ReactNode;
}

export default function ScheduleCalendar({
  events,
  loading,
  viewMode,
  onViewModeChange,
  weekStart,
  activeMonth,
  onPrev,
  onToday,
  onNext,
  onEventClick,
  canCreateSlot = false,
  onSlotClick,
  filterSlot,
}: ScheduleCalendarProps) {
  const todayVn = useMemo(() => getTodayVnDate(), []);

  const clubColorMap = useMemo(() => {
    const map = new Map<string, string>();
    const uniqueClubIds = Array.from(new Set(events.map((e) => e.clubId)));
    uniqueClubIds.forEach((id, idx) => {
      map.set(id, CLUB_PALETTES[idx % CLUB_PALETTES.length]);
    });
    return map;
  }, [events]);

  const weekDays = useMemo(() => {
    return DAY_HEADERS.map((hdr, i) => {
      const date = addDays(weekStart, i);
      return {
        ...hdr,
        date,
        dayMonth: formatDayMonth(date),
        isToday: date === todayVn,
        isPast: date < todayVn,
      };
    });
  }, [weekStart, todayVn]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const item of events) {
      const list = map.get(item.date);
      if (list) list.push(item);
      else map.set(item.date, [item]);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const [y, m] = activeMonth.split('-').map(Number);
    const firstDay = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const startWeekday = (firstDay.getUTCDay() + 6) % 7;

    const cells: { date: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ date: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ date: dateStr, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ date: null, dayNum: null });
    }
    return cells;
  }, [activeMonth]);

  const nowTopPx = useMemo(() => {
    const nowVn = new Date(Date.now() + 7 * 3600_000);
    const totalMinutes = nowVn.getUTCHours() * 60 + nowVn.getUTCMinutes();
    if (totalMinutes < START_HOUR * 60 || totalMinutes > END_HOUR * 60) {
      return null;
    }
    return (totalMinutes - START_HOUR * 60) * PX_PER_MINUTE;
  }, []);

  return (
    <div className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xs dark:border-white/10 dark:bg-[#161B22]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 px-5 py-4 dark:border-white/10 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-bold text-[#0B0D12] dark:text-white">
            {formatMonthTitle(
              viewMode === 'week' ? weekStart.slice(0, 7) : activeMonth,
            )}
          </h2>
          {filterSlot}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AppSelect
            variant="pill"
            size="sm"
            value={viewMode}
            onChange={(val) => onViewModeChange(val as CalendarViewMode)}
            options={[
              { value: 'week', label: 'Theo tuần' },
              { value: 'month', label: 'Theo tháng' },
            ]}
            className="min-w-[126px]"
          />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-black/10 bg-white text-[#0B0D12] transition hover:border-black/25 hover:bg-black/[0.03] dark:border-white/10 dark:bg-[#0E1117] dark:text-white dark:hover:bg-white/10"
              aria-label={viewMode === 'week' ? 'Tuần trước' : 'Tháng trước'}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToday}
              className="h-9 cursor-pointer rounded-full border border-black/10 bg-white px-3.5 text-xs font-semibold text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] dark:border-white/10 dark:bg-[#0E1117] dark:text-white sm:text-sm"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={onNext}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-black/10 bg-white text-[#0B0D12] transition hover:border-black/25 hover:bg-black/[0.03] dark:border-white/10 dark:bg-[#0E1117] dark:text-white dark:hover:bg-white/10"
              aria-label={viewMode === 'week' ? 'Tuần sau' : 'Tháng sau'}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* WEEKLY TIME-GRID VIEW */}
      {viewMode === 'week' ? (
        <div className="overflow-x-auto">
          <div className="min-w-[920px]">
            <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-b border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
              <div className="border-r border-black/10 dark:border-white/10" />
              {weekDays.map((day) => (
                <div
                  key={day.date}
                  className={`relative border-r border-black/10 py-3.5 text-center last:border-r-0 dark:border-white/10 ${
                    day.isToday
                      ? 'bg-orange-50/50 text-[#F37021] dark:bg-[#F37021]/10'
                      : 'text-[#0B0D12] dark:text-white'
                  }`}
                >
                  {day.isToday && (
                    <div className="absolute inset-x-0 top-0 h-[3px] bg-[#F37021]" />
                  )}
                  <div className="text-xs font-bold sm:text-sm">{day.full}</div>
                  <div className="mt-0.5 text-[11px] font-semibold opacity-60">
                    {day.dayMonth}
                  </div>
                </div>
              ))}
            </div>

            <div
              className="relative grid grid-cols-[72px_repeat(7,minmax(0,1fr))]"
              style={{ height: `${GRID_HEIGHT}px` }}
            >
              {/* Left Time Axis */}
              <div className="relative border-r border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
                {SLOT_HOURS.map((hour, idx) => {
                  const isLast = idx === SLOT_HOURS.length - 1;
                  return (
                    <div
                      key={hour}
                      style={{
                        top: isLast
                          ? `${GRID_HEIGHT - 16}px`
                          : `${idx * TWO_HOUR_HEIGHT}px`,
                      }}
                      className="absolute right-3 -translate-y-1/2 text-[11px] font-semibold text-black/45 first:translate-y-1 dark:text-white/45"
                    >
                      {formatHourLabel(hour)}
                    </div>
                  );
                })}
              </div>

              {/* 7 Day Columns */}
              {weekDays.map((day) => {
                const dayItems = eventsByDate.get(day.date) || [];
                const positioned = layoutDayEvents(dayItems);

                return (
                  <div
                    key={day.date}
                    className={`relative border-r border-black/10 last:border-r-0 dark:border-white/10 ${
                      day.isToday
                        ? 'bg-orange-50/25 dark:bg-[#F37021]/[0.06]'
                        : 'bg-white dark:bg-[#161B22]'
                    }`}
                  >
                    {SLOT_HOURS.slice(0, -1).map((hour) => {
                      const startStr = formatHourLabel(hour);
                      const endStr = formatHourLabel(hour + 2);
                      const clickable = canCreateSlot && !day.isPast && !!onSlotClick;

                      return (
                        <div
                          key={hour}
                          onClick={() => {
                            if (clickable && onSlotClick) {
                              onSlotClick(day.date, startStr, endStr);
                            }
                          }}
                          style={{ height: `${TWO_HOUR_HEIGHT}px` }}
                          className={`group/slot border-b border-black/[0.06] last:border-b-0 dark:border-white/[0.06] ${
                            clickable
                              ? 'cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
                              : ''
                          }`}
                        >
                          {clickable && (
                            <div className="flex h-full items-center justify-center opacity-0 transition group-hover/slot:opacity-100">
                              <span className="inline-flex items-center gap-1 rounded-lg border border-dashed border-black/20 bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-black/55 shadow-2xs dark:border-white/20 dark:bg-[#0E1117]/90 dark:text-white/65">
                                <Plus className="h-3 w-3" />
                                {startStr}–{endStr}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {day.isToday && nowTopPx !== null && (
                      <div
                        style={{ top: `${nowTopPx}px` }}
                        className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                      >
                        <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[#F37021] ring-2 ring-white dark:ring-[#161B22]" />
                        <div className="h-[2px] flex-1 bg-[#F37021]" />
                      </div>
                    )}

                    {loading && (
                      <div className="pointer-events-none absolute inset-x-2 top-6 z-10 animate-pulse space-y-5">
                        <div className="h-24 rounded-2xl bg-black/[0.06] dark:bg-white/[0.06]" />
                        <div className="h-20 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04]" />
                      </div>
                    )}

                    {!loading &&
                      positioned.map(
                        ({ event, topPx, heightPx, colIndex, totalCols }) => {
                          const isPastOrDone =
                            event.date < todayVn ||
                            event.status === 'COMPLETED' ||
                            event.status === 'CANCELLED';

                          const colorClass = isPastOrDone
                            ? 'bg-[#8E939E] text-white opacity-90'
                            : clubColorMap.get(event.clubId) ||
                              CLUB_PALETTES[0];

                          const widthPct = 100 / totalCols;
                          const leftPct = colIndex * widthPct;

                          return (
                            <button
                              key={event.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEventClick(event);
                              }}
                              style={{
                                top: `${topPx + 2}px`,
                                height: `${heightPx - 4}px`,
                                left: `calc(${leftPct}% + 4px)`,
                                width: `calc(${widthPct}% - 8px)`,
                                ...(isPastOrDone
                                  ? {
                                      backgroundImage:
                                        'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08), rgba(255,255,255,0.08) 6px, transparent 6px, transparent 12px)',
                                    }
                                  : {}),
                              }}
                              className={`absolute z-10 flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-2.5 text-left shadow-md transition hover:z-30 hover:scale-[1.015] ${colorClass}`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-85">
                                  <span className="truncate">
                                    {event.clubCode}
                                  </span>
                                  {event.badgeText ? (
                                    <span className="shrink-0 rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-bold">
                                      {event.badgeText}
                                    </span>
                                  ) : event.type === 'MAKEUP' ? (
                                    <span className="shrink-0 rounded bg-white/20 px-1 py-0.5 text-[9px]">
                                      Bù
                                    </span>
                                  ) : null}
                                </div>

                                <div className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug">
                                  {event.title}
                                </div>

                                <div className="mt-1 text-[11px] font-medium opacity-90">
                                  {event.startTime} – {event.endTime}
                                </div>
                              </div>

                              {heightPx >= 86 && (
                                <div className="mt-1 flex items-center justify-between gap-1 border-t border-white/20 pt-1 text-[10px] font-medium opacity-90">
                                  <span className="truncate">
                                    {event.subtitle || event.clubName}
                                  </span>
                                  {event.status === 'CANCELLED' && (
                                    <span className="shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-bold">
                                      ĐÃ HỦY
                                    </span>
                                  )}
                                </div>
                              )}
                            </button>
                          );
                        },
                      )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* MONTHLY VIEW */
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-2 pb-2 text-center text-xs font-bold uppercase tracking-wider text-black/50 dark:text-white/50">
            {DAY_HEADERS.map((d) => (
              <div key={d.short}>{d.short}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {monthCells.map((cell, idx) => {
              if (!cell.date) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[112px] rounded-2xl bg-black/[0.02] dark:bg-white/[0.02]"
                  />
                );
              }

              const dayItems = eventsByDate.get(cell.date) || [];
              const isToday = cell.date === todayVn;
              const isPast = cell.date < todayVn;

              return (
                <div
                  key={cell.date}
                  className={`flex min-h-[112px] flex-col justify-between rounded-2xl border p-2.5 transition ${
                    isToday
                      ? 'border-[#F37021] bg-orange-50/35 dark:bg-[#F37021]/10'
                      : 'border-black/10 bg-white hover:border-black/25 dark:border-white/10 dark:bg-[#0E1117] dark:hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday
                          ? 'bg-[#F37021] text-white'
                          : 'text-[#0B0D12] dark:text-white'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {canCreateSlot && !isPast && onSlotClick && (
                      <button
                        type="button"
                        onClick={() =>
                          onSlotClick(cell.date!, '07:00', '09:00')
                        }
                        title="Thêm lịch ngày này"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-black/40 transition hover:bg-[#F37021]/10 hover:text-[#F37021] dark:text-white/40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2 space-y-1.5">
                    {dayItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onEventClick(item)}
                        className={`w-full cursor-pointer rounded-xl px-2 py-1.5 text-left transition ${
                          isPast || item.status === 'CANCELLED'
                            ? 'bg-black/[0.06] text-black/70 hover:bg-black/10 dark:bg-white/10 dark:text-white/75 dark:hover:bg-white/15'
                            : 'bg-orange-50 text-[#0B0D12] hover:bg-orange-100 dark:bg-[#F37021]/20 dark:text-white dark:hover:bg-[#F37021]/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-bold opacity-80">
                          <span>
                            {item.startTime}–{item.endTime}
                          </span>
                          {isPast && <Lock className="h-2.5 w-2.5 shrink-0" />}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] font-bold">
                          {item.title}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

