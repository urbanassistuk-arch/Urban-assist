'use client';
// Native <input type="date"> with a calm empty state. The browser's segmented
// "dd/mm/yyyy" only appears while the field is focused; unfocused and empty it
// shows a placeholder like every other field, and one gold calendar icon opens
// the picker. Keyboard entry, validation and autofill stay native.
import * as React from 'react';
import { CalendarDays } from 'lucide-react';

export function DateField({
  id,
  name,
  min,
  value,
  onChange,
  placeholder = 'Choose a date',
  className,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  id: string;
  min?: string;
  value?: string;
  onChange?: (iso: string) => void;
  placeholder?: string;
  /** The shared field classes; the wrapper owns the icon and placeholder. */
  className: string;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [inner, setInner] = React.useState(value ?? '');
  const [focused, setFocused] = React.useState(false);
  const current = value ?? inner;
  const empty = !current;

  function openPicker() {
    const el = ref.current;
    if (!el) return;
    try {
      // Chrome/Edge/Safari 16+. Firefox falls back to focusing the segments.
      if (typeof el.showPicker === 'function') el.showPicker();
      else el.focus();
    } catch {
      el.focus();
    }
  }

  return (
    <div className="relative">
      <input
        ref={ref}
        id={id}
        name={name}
        type="date"
        min={min}
        value={current}
        onChange={(e) => {
          setInner(e.target.value);
          onChange?.(e.target.value);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={openPicker}
        className={`${className} cursor-pointer pr-12 [color-scheme:dark] [&::-webkit-calendar-picker-indicator]:hidden ${
          empty && !focused ? '[&::-webkit-datetime-edit]:text-transparent' : ''
        }`}
        {...rest}
      />
      {empty && !focused && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[16px] text-white/35">
          {placeholder}
        </span>
      )}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Open calendar"
        onClick={openPicker}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-white/55 transition-colors hover:text-[#C9A227]"
      >
        <CalendarDays aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
