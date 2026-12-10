'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HomeroomScheduleSessionItem } from '@scms/shared';
import { Clock, MapPin, Users, X } from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ScheduleCalendar, {
  CalendarEventItem,
  CalendarViewMode,
  addDays,
  formatFullDate,
  getMondayOfWeek,
  getTodayVnDate,
  shiftMonth,
} from '@/components/ScheduleCalendar';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

function getMonthWeekStarts(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const weeks: string[] = [];
  let cur = getMondayOfWeek(firstDay);
  while (cur <= lastDay) {
    weeks.push(cur);
    cur = addDays(cur, 7);
  }
  return weeks;
}

export default function HomeroomSchedulePage() {
  const todayVn = useMemo(() => getTodayVnDate(), []);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [weekStart, setWeekStart] = useState<string>(() =>
    getMondayOfWeek(getTodayVnDate()),
  );
  const [activeMonth, setActiveMonth] = useState<string>(() =>
    getTodayVnDate().slice(0, 7),
  );
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [lockedClass, setLockedClass] = useState<string | null>(null);
  const [classes, setClasses] = useState<string[]>([]);
  const [sessions, setSessions] = useState<HomeroomScheduleSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] =
    useState<HomeroomScheduleSessionItem | null>(null);

  const [notifyApi, contextHolder] = useNotify();

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const weeksToFetch =
        viewMode === 'week' ? [weekStart] : getMonthWeekStarts(activeMonth);

      const responses = await Promise.all(
        weeksToFetch.map(async (ws) => {
          const params = new URLSearchParams({ weekStart: ws });
          if (selectedClass) params.set('className', selectedClass);
          const res = await fetchWithAuth(
            `/homeroom/schedule?${params.toString()}`,
          );
          if (!res.ok) {
            const err = (await res.json().catch(() => ({}))) as {
              message?: string;
            };
            throw new Error(err.message || 'Không thể tải lịch CLB của lớp.');
          }
          return (await res.json()) as {
            lockedClass: string | null;
            classes: string[];
            sessions: HomeroomScheduleSessionItem[];
          };
        }),
      );

      if (responses[0]) {
        setLockedClass(responses[0].lockedClass);
        setClasses(responses[0].classes || []);
      }

      const deduped = new Map<string, HomeroomScheduleSessionItem>();
      for (const r of responses) {
        for (const s of r.sessions || []) {
          if (viewMode === 'week' || s.date.startsWith(activeMonth)) {
            deduped.set(s.id, s);
          }
        }
      }
      setSessions(Array.from(deduped.values()));
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải lịch',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [viewMode, weekStart, activeMonth, selectedClass, notifyApi]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const calendarEvents: CalendarEventItem[] = useMemo(
    () =>
      sessions.map((s) => ({
        id: s.id,
        clubId: s.clubId,
        clubCode: s.clubCode,
        clubName: s.clubName,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        title: s.clubName,
        subtitle: s.location || `${s.classStudents.length} học sinh lớp`,
        badgeText: `${s.classStudents.length} HS`,
      })),
    [sessions],
  );

  const sessionMap = useMemo(() => {
    const map = new Map<string, HomeroomScheduleSessionItem>();
    for (const s of sessions) map.set(s.id, s);
    return map;
  }, [sessions]);

  const classOptions = useMemo(
    () => [
      { value: '', label: 'Tất cả các lớp' },
      ...classes.map((cls) => ({ value: cls, label: `Lớp ${cls}` })),
    ],
    [classes],
  );

  const handlePrev = () => {
    if (viewMode === 'week') {
      const nextWeek = addDays(weekStart, -7);
      setWeekStart(nextWeek);
      setActiveMonth(nextWeek.slice(0, 7));
    } else {
      const nextMonth = shiftMonth(activeMonth, -1);
      setActiveMonth(nextMonth);
      setWeekStart(getMondayOfWeek(`${nextMonth}-01`));
    }
  };

  const handleNext = () => {
    if (viewMode === 'week') {
      const nextWeek = addDays(weekStart, 7);
      setWeekStart(nextWeek);
      setActiveMonth(nextWeek.slice(0, 7));
    } else {
      const nextMonth = shiftMonth(activeMonth, 1);
      setActiveMonth(nextMonth);
      setWeekStart(getMondayOfWeek(`${nextMonth}-01`));
    }
  };

  const handleToday = () => {
    setWeekStart(getMondayOfWeek(todayVn));
    setActiveMonth(todayVn.slice(0, 7));
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-[1440px] space-y-6 pt-2">
          {contextHolder}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
            Lịch CLB Của Lớp
          </h1>

          <ScheduleCalendar
            events={calendarEvents}
            loading={loading}
            viewMode={viewMode}
            onViewModeChange={(mode) => {
              setViewMode(mode);
              if (mode === 'month') {
                setActiveMonth(weekStart.slice(0, 7));
              }
            }}
            weekStart={weekStart}
            activeMonth={activeMonth}
            onPrev={handlePrev}
            onToday={handleToday}
            onNext={handleNext}
            onEventClick={(ev) => {
              const found = sessionMap.get(ev.id);
              if (found) setSelectedSession(found);
            }}
            filterSlot={
              lockedClass ? (
                <span className="rounded-full bg-orange-50 px-3.5 py-1.5 text-xs font-bold text-[#F37021] dark:bg-[#F37021]/15">
                  Lớp {lockedClass}
                </span>
              ) : (
                <AppSelect
                  variant="pill"
                  size="sm"
                  value={selectedClass}
                  onChange={setSelectedClass}
                  options={classOptions}
                  className="min-w-[160px]"
                />
              )
            }
          />

          {/* Session Detail Modal */}
          {selectedSession && (
            <div
              onClick={() => setSelectedSession(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <div>
                    <span className="inline-block rounded-full bg-[#F37021] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      {selectedSession.clubCode}
                    </span>
                    <h3 className="mt-1 font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                      {selectedSession.clubName}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSession(null)}
                    aria-label="Đóng"
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] transition hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3.5 p-6">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF9F7] p-3 dark:bg-[#0E1117]">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#F37021]" />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">
                          Thời gian
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-[#0B0D12] dark:text-white sm:text-sm">
                          {formatFullDate(selectedSession.date)} •{' '}
                          {selectedSession.startTime} –{' '}
                          {selectedSession.endTime}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF9F7] p-3 dark:bg-[#0E1117]">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F37021]" />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">
                          Địa điểm
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-[#0B0D12] dark:text-white sm:text-sm">
                          {selectedSession.location || 'Chưa cập nhật địa điểm'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/60">
                      <Users className="h-4 w-4 text-[#F37021]" />
                      <span>
                        Học sinh lớp tham gia (
                        {selectedSession.classStudents.length})
                      </span>
                    </div>

                    <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto pr-1">
                      {selectedSession.classStudents.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between rounded-xl bg-[#FAF9F7] px-3 py-2 text-xs dark:bg-[#0E1117]"
                        >
                          <span className="font-semibold text-[#0B0D12] dark:text-white">
                            {st.fullName}
                          </span>
                          <span className="font-mono text-[11px] text-black/55 dark:text-white/55">
                            {st.mshs}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
