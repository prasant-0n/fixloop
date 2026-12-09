'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AvailabilityExceptionDto,
  AvailabilityExceptionType,
  TechnicianScheduleStateDto,
  WorkingScheduleDayDto,
} from '@fixloop/contracts';
import { Trash2 } from 'lucide-react';
import {
  Button,
  Calendar,
  Checkbox,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonSplitPane,
  StatusDot,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const DISPLAY_DAY_ORDER: ReadonlyArray<{ dayOfWeek: number; label: string }> = [
  { dayOfWeek: 1, label: 'Monday' },
  { dayOfWeek: 2, label: 'Tuesday' },
  { dayOfWeek: 3, label: 'Wednesday' },
  { dayOfWeek: 4, label: 'Thursday' },
  { dayOfWeek: 5, label: 'Friday' },
  { dayOfWeek: 6, label: 'Saturday' },
  { dayOfWeek: 0, label: 'Sunday' },
];

const TIME_OPTIONS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
] as const;

function toIstDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function TechnicianSchedulePage() {
  const [loading, setLoading] = useState(true);
  const [savingWeekly, setSavingWeekly] = useState(false);
  const [addingException, setAddingException] = useState(false);

  const [weekly, setWeekly] = useState<WorkingScheduleDayDto[]>([]);
  const [exceptions, setExceptions] = useState<AvailabilityExceptionDto[]>([]);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => new Date());
  const [exceptionType, setExceptionType] = useState<AvailabilityExceptionType>('HOLIDAY_OFF');
  const [blockStart, setBlockStart] = useState('14:00');
  const [blockEnd, setBlockEnd] = useState('16:00');
  const [reason, setReason] = useState('');

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      // Ensure technician profile exists first before fetching schedule state
      await apiRequest('/technicians/me');
      const state = await apiRequest<TechnicianScheduleStateDto>('/technicians/me/schedule');
      setWeekly(state.weekly);
      setExceptions(state.exceptions);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load IST schedule');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const updateDay = (dayOfWeek: number, patch: Partial<WorkingScheduleDayDto>) => {
    setWeekly((prev) => prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d)));
  };

  const saveWeeklySchedule = async () => {
    setSavingWeekly(true);
    try {
      const updated = await apiRequest<TechnicianScheduleStateDto>(
        '/technicians/me/working-schedule',
        {
          method: 'PUT',
          body: JSON.stringify({ days: weekly }),
        },
      );
      setWeekly(updated.weekly);
      toast.success('Weekly IST schedule saved cleanly');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save schedule');
    } finally {
      setSavingWeekly(false);
    }
  };

  const addException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) {
      toast.error('Select a calendar date first');
      return;
    }
    setAddingException(true);
    try {
      const created = await apiRequest<AvailabilityExceptionDto>(
        '/technicians/me/availability-exceptions',
        {
          method: 'POST',
          body: JSON.stringify({
            exceptionDate: toIstDateString(selectedDate),
            exceptionType,
            ...(exceptionType !== 'HOLIDAY_OFF'
              ? { startTimeLocal: blockStart, endTimeLocal: blockEnd }
              : {}),
            reason: reason.trim() || null,
          }),
        },
      );
      setExceptions((prev) =>
        [...prev, created].sort((a, b) => a.exceptionDate.localeCompare(b.exceptionDate)),
      );
      setReason('');
      toast.success('Availability exception recorded');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to add exception');
    } finally {
      setAddingException(false);
    }
  };

  const deleteException = async (exceptionId: string) => {
    try {
      await apiRequest(`/technicians/me/availability-exceptions/${exceptionId}`, {
        method: 'DELETE',
      });
      setExceptions((prev) => prev.filter((item) => item.id !== exceptionId));
      toast.success('Exception removed');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to remove exception');
    }
  };

  return (
    <WorkspaceShell
      title="Schedule & availability (IST)"
      subtitle="Weekly recurring shift bands, breaks, and holiday exclusions enforced during slot booking"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={<StatusDot tone="positive">Asia/Kolkata (IST)</StatusDot>}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
              <div>
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Weekly recurring IST availability
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Includes lunch break exclusions and 60-minute slot slicing.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={savingWeekly}
                onClick={() => void saveWeeklySchedule()}
              >
                {savingWeekly ? 'Saving schedule...' : 'Save schedule'}
              </Button>
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {DISPLAY_DAY_ORDER.map(({ dayOfWeek, label }) => {
                const row = weekly.find((d) => d.dayOfWeek === dayOfWeek);
                if (!row) return null;
                return (
                  <div
                    key={dayOfWeek}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id={`day-${dayOfWeek}`}
                        checked={row.isEnabled}
                        onCheckedChange={(checked) =>
                          updateDay(dayOfWeek, { isEnabled: checked === true })
                        }
                      />
                      <Label htmlFor={`day-${dayOfWeek}`} className="w-24 text-sm">
                        {label}
                      </Label>
                    </div>

                    <div className="flex items-center gap-2">
                      <Select
                        value={row.startTimeLocal}
                        disabled={!row.isEnabled}
                        onValueChange={(val) => updateDay(dayOfWeek, { startTimeLocal: val })}
                      >
                        <SelectTrigger className="h-8 w-28 font-mono text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TIME_OPTIONS.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t} IST
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span className="text-xs text-[var(--text-muted)]">to</span>
                      <Select
                        value={row.endTimeLocal}
                        disabled={!row.isEnabled}
                        onValueChange={(val) => updateDay(dayOfWeek, { endTimeLocal: val })}
                      >
                        <SelectTrigger className="h-8 w-28 font-mono text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TIME_OPTIONS.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t} IST
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="space-y-4 lg:col-span-5">
            <form
              onSubmit={(e) => void addException(e)}
              className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <div>
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Holidays & availability overrides
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Pick a date in IST and record leave blocks or custom hours.
                </p>
              </div>

              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
              />

              <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Exception type</Label>
                  <Select
                    value={exceptionType}
                    onValueChange={(val) => setExceptionType(val as AvailabilityExceptionType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="HOLIDAY_OFF">Full day holiday / leave off</SelectItem>
                      <SelectItem value="PARTIAL_BLOCK">Partial time block</SelectItem>
                      <SelectItem value="CUSTOM_HOURS">Custom shift override</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {exceptionType !== 'HOLIDAY_OFF' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">From (IST)</Label>
                      <Select value={blockStart} onValueChange={setBlockStart}>
                        <SelectTrigger className="font-mono text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TIME_OPTIONS.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Until (IST)</Label>
                      <Select value={blockEnd} onValueChange={setBlockEnd}>
                        <SelectTrigger className="font-mono text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TIME_OPTIONS.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="exc-reason" className="text-xs">
                    Note (optional)
                  </Label>
                  <Input
                    id="exc-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Personal leave or clinic appointment"
                  />
                </div>

                <Button type="submit" size="sm" className="w-full" disabled={addingException}>
                  {addingException
                    ? 'Saving exception...'
                    : `Apply for ${selectedDate ? toIstDateString(selectedDate) : 'selected date'}`}
                </Button>
              </div>
            </form>

            <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs">
              <div className="px-4 py-3 font-medium text-[var(--text-primary)]">
                Active exceptions ({exceptions.length})
              </div>
              {exceptions.length === 0 ? (
                <p className="px-4 py-4 text-[var(--text-muted)]">No date overrides configured.</p>
              ) : (
                exceptions.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <div className="font-mono tabular-nums text-[var(--text-primary)]">
                        {ex.exceptionDate} · {ex.exceptionType}
                        {ex.startTimeLocal && ex.endTimeLocal
                          ? ` (${ex.startTimeLocal}–${ex.endTimeLocal} IST)`
                          : ''}
                      </div>
                      {ex.reason && <p className="mt-0.5 text-[var(--text-muted)]">{ex.reason}</p>}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${ex.exceptionDate}`}
                      onClick={() => void deleteException(ex.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </WorkspaceShell>
  );
}
