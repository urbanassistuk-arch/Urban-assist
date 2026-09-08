'use client';
import * as React from 'react';
import { Switch, AnimatedIcon } from '@urban-assist/ui';
import { ArrowLeft01Icon, ArrowRight01Icon, Calendar03Icon } from '@hugeicons/core-free-icons';
import { ukDate } from '@urban-assist/lib';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '15', '30', '45'];

function parseTime(value: string): { h: string; m: string } {
  const [h = '09', m = '00'] = value.split(':');
  return { h: h.padStart(2, '0'), m: m.padStart(2, '0') };
}

function minuteOptions(current: string): string[] {
  return MINUTES.includes(current) ? MINUTES : [...MINUTES, current].sort();
}

const selectClass =
  'appearance-none bg-transparent text-sm text-ink tabular-nums focus:outline-none disabled:text-muted cursor-pointer disabled:cursor-not-allowed';

/** Time dropdown field with distinct hour/minute selectors. */
export function TimeField({
  value,
  onChange,
  disabled = false,
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  'aria-label'?: string;
}) {
  const { h, m } = parseTime(value);
  const minutes = React.useMemo(() => minuteOptions(m), [m]);

  return (
    <div
      className={`tap inline-flex items-center rounded-xl border px-3 py-1.5 transition-colors ${
        disabled
          ? 'border-hairline/60 bg-hairline/20 text-muted'
          : 'border-input-border bg-white text-ink shadow-sm'
      }`}
    >
      <select
        aria-label={ariaLabel ? `${ariaLabel} hours` : 'Hours'}
        disabled={disabled}
        value={h}
        onChange={(e) => onChange(`${e.target.value}:${m}`)}
        className={selectClass}
      >
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {hour}
          </option>
        ))}
      </select>
      <span className="px-0.5 text-xs text-muted" aria-hidden>
        :
      </span>
      <select
        aria-label={ariaLabel ? `${ariaLabel} minutes` : 'Minutes'}
        disabled={disabled}
        value={m}
        onChange={(e) => onChange(`${h}:${e.target.value}`)}
        className={selectClass}
      >
        {minutes.map((min) => (
          <option key={min} value={min}>
            {min}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Day availability switch. */
export function DayCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        label={`Available on ${label}`}
      />
      <span
        className={`text-sm transition-colors ${
          checked ? 'font-semibold text-ink' : 'font-normal text-muted'
        }`}
      >
        {label}
      </span>
    </div>
  );
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

const WEEKDAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Calendar date field — replaces native day/month/year spinbuttons. */
export function DateField({
  label,
  value,
  onChange,
  min,
  align = 'left',
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  min?: string;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const today = toISODate(new Date());
  const minDate = min ?? today;

  const initialMonth = value
    ? startOfMonth(new Date(value + 'T12:00:00'))
    : startOfMonth(new Date());
  const [viewMonth, setViewMonth] = React.useState(initialMonth);

  React.useEffect(() => {
    if (open) {
      setViewMonth(
        value
          ? startOfMonth(new Date(value + 'T12:00:00'))
          : startOfMonth(new Date()),
      );
    }
  }, [open, value]);

  React.useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ iso: string; day: number } | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ iso: toISODate(new Date(year, month, day)), day });
  }

  const monthLabel = new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
  }).format(viewMonth);

  return (
    <div className="relative space-y-1.5" ref={rootRef}>
      <span className="text-xs font-medium text-muted">{label}</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`tap flex w-full items-center justify-between rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-left text-sm transition focus:border-ink focus:outline-none ${
          value ? 'text-ink font-medium' : 'text-muted'
        }`}
      >
        <span>{value ? ukDate(value) : 'Select date'}</span>
        <AnimatedIcon icon={Calendar03Icon} size={16} variant="bounce" className="text-muted shrink-0" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Choose ${label.toLowerCase()}`}
          className={`absolute z-40 mt-1.5 w-[290px] sm:w-[310px] rounded-2xl border border-hairline bg-white p-3.5 shadow-2xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-hairline pb-2.5">
            <button
              type="button"
              className="tap group inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-bg/60 p-1 text-ink hover:bg-bg hover:border-ink/40 shadow-xs transition"
              aria-label="Previous month"
              onClick={() => setViewMonth((m) => addMonths(m, -1))}
            >
              <AnimatedIcon icon={ArrowLeft01Icon} size={18} strokeWidth={2.25} variant="slide-left" />
            </button>
            <p className="text-sm font-bold text-ink">{monthLabel}</p>
            <button
              type="button"
              className="tap group inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-bg/60 p-1 text-ink hover:bg-bg hover:border-ink/40 shadow-xs transition"
              aria-label="Next month"
              onClick={() => setViewMonth((m) => addMonths(m, 1))}
            >
              <AnimatedIcon icon={ArrowRight01Icon} size={18} strokeWidth={2.25} variant="slide-right" />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 gap-1">
            {WEEKDAY_LABELS.map((d) => (
              <span
                key={d}
                className="py-0.5 text-center font-mono-utility text-caption font-semibold text-muted"
              >
                {d}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, i) => {
              if (!cell) return <span key={`e-${i}`} className="h-8 w-8 sm:h-9 sm:w-9" />;
              const disabled = cell.iso < minDate;
              const selected = cell.iso === value;
              const isToday = cell.iso === today;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={selected}
                  className={`flex h-8 w-8 sm:h-9 sm:w-9 mx-auto items-center justify-center rounded-xl text-xs font-mono-utility transition-colors ${
                    selected
                      ? 'bg-ink text-bg font-bold shadow-xs'
                      : disabled
                        ? 'text-muted/30 cursor-not-allowed'
                        : isToday
                          ? 'text-accent-deep font-bold ring-1.5 ring-accent/40 bg-accent/5 hover:bg-accent/10'
                          : 'text-ink font-medium hover:bg-ink/5'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
