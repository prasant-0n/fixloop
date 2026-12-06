'use client';

import { useState } from 'react';
import {
  Calendar,
  Checkbox,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusDot,
  Button,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
const TIME_OPTIONS = [
  '08:00 IST',
  '09:00 IST',
  '10:00 IST',
  '13:00 IST',
  '17:00 IST',
  '19:00 IST',
  '20:00 IST',
] as const;

export default function TechnicianSchedulePage() {
  const [weekly, setWeekly] = useState(
    DAYS.map((day, idx) => ({
      day,
      enabled: idx < 6,
      start: '09:00 IST',
      end: idx === 5 ? '17:00 IST' : '19:00 IST',
    })),
  );
  const [holidayDates, setHolidayDates] = useState<Date[] | undefined>(() => []);

  return (
    <WorkspaceShell
      title="Schedule & availability (IST)"
      subtitle="Weekly recurring shift bands and holiday leave exclusions enforced during slot booking"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={<StatusDot tone="positive">Asia/Kolkata (IST)</StatusDot>}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
            <div>
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Weekly recurring IST availability
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Unchecked days cannot receive automated quote slot suggestions.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => toast.success('Weekly IST schedule saved')}
            >
              Save schedule
            </Button>
          </div>

          <div className="divide-y divide-[var(--border-hairline)]">
            {weekly.map((row, idx) => (
              <div
                key={row.day}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <Checkbox
                    id={`day-${row.day}`}
                    checked={row.enabled}
                    onCheckedChange={(checked) =>
                      setWeekly((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, enabled: checked === true } : item,
                        ),
                      )
                    }
                  />
                  <Label htmlFor={`day-${row.day}`} className="w-24 text-sm">
                    {row.day}
                  </Label>
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={row.start}
                    disabled={!row.enabled}
                    onValueChange={(val) =>
                      setWeekly((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, start: val } : item)),
                      )
                    }
                  >
                    <SelectTrigger className="h-8 w-32 font-mono text-xs">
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
                  <span className="text-xs text-[var(--text-muted)]">to</span>
                  <Select
                    value={row.end}
                    disabled={!row.enabled}
                    onValueChange={(val) =>
                      setWeekly((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, end: val } : item)),
                      )
                    }
                  >
                    <SelectTrigger className="h-8 w-32 font-mono text-xs">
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
            ))}
          </div>
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              Holiday & leave block dates
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Select dates to block full-day dispatch across all services.
            </p>
            <div className="mt-4">
              <Calendar
                mode="multiple"
                selected={holidayDates}
                onSelect={setHolidayDates}
                disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
              />
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 text-xs">
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {holidayDates?.length ?? 0} leave dates blocked
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => toast.success('Holiday blocks updated')}
              >
                Apply blocks
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
