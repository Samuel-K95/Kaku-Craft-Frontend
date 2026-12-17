'use client';

import * as React from 'react';
import { format, parse, isValid } from 'date-fns';
import { CalendarIcon, XIcon } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const DATE_FMT = 'yyyy-MM-dd';

function parseDay(value: string): Date | undefined {
  if (!value) return undefined;
  const d = parse(value.slice(0, 10), DATE_FMT, new Date());
  return isValid(d) ? d : undefined;
}

const triggerBase =
  'flex w-full items-center gap-2.5 text-left text-[#2C302E] transition-colors outline-none focus-visible:border-[#D4A373] focus-visible:ring-2 focus-visible:ring-[#D4A373]/25 data-[state=open]:border-[#D4A373] disabled:opacity-50';

const TRIGGER_VARIANTS = {
  field: 'rounded-2xl border border-[#EFEBE4] bg-[#EFEBE4]/40 px-4 py-3 text-sm font-medium',
  pill: 'w-auto rounded-full border border-[#EFEBE4] bg-[#FDFBF7] px-4 py-2 text-[10px] font-bold uppercase tracking-widest',
} as const;

interface DatePickerProps {
  /** `yyyy-MM-dd`, or empty for no date. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  variant?: keyof typeof TRIGGER_VARIANTS;
  clearable?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  className?: string;
  id?: string;
}

/** Calendar-in-a-popover replacement for `<input type="date">`. */
export function DatePicker({
  value,
  onChange,
  placeholder = 'Pick a date',
  variant = 'field',
  clearable = false,
  disabled,
  min,
  max,
  className,
  id,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseDay(value);
  const minDay = min ? parseDay(min) : undefined;
  const maxDay = max ? parseDay(max) : undefined;
  const disabledDays = [
    ...(minDay ? [{ before: minDay }] : []),
    ...(maxDay ? [{ after: maxDay }] : []),
  ];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button id={id} type="button" className={cn(triggerBase, TRIGGER_VARIANTS[variant], className)}>
          <CalendarIcon className="size-4 shrink-0 text-[#B85D43]" />
          <span className={cn('flex-1 truncate', !selected && 'text-[#2C302E]/40')}>
            {selected ? format(selected, variant === 'pill' ? 'MMM d, yyyy' : 'EEE, MMM d, yyyy') : placeholder}
          </span>
          {clearable && selected && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('');
                }
              }}
              className="rounded-full p-0.5 text-[#2C302E]/40 hover:bg-[#2C302E]/10 hover:text-[#2C302E]"
            >
              <XIcon className="size-3.5" />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? minDay}
          disabled={disabledDays}
          onSelect={(day) => {
            onChange(day ? format(day, DATE_FMT) : '');
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2);
  const m = i % 2 ? '30' : '00';
  const value = `${String(h).padStart(2, '0')}:${m}`;
  const label = format(parse(value, 'HH:mm', new Date()), 'h:mm a');
  return { value, label };
});

interface DateTimePickerProps {
  /** Local `yyyy-MM-ddTHH:mm` (same shape as `datetime-local`). */
  value: string;
  onChange: (value: string) => void;
  id?: string;
}

/** Date + 30-minute time slot, replacing `<input type="datetime-local">`. */
export function DateTimePicker({ value, onChange, id }: DateTimePickerProps) {
  const [day = '', rawTime = '00:00'] = value.split('T');
  const time = rawTime.slice(0, 5);
  const options = TIME_OPTIONS.some((o) => o.value === time)
    ? TIME_OPTIONS
    : [...TIME_OPTIONS, { value: time, label: format(parse(time, 'HH:mm', new Date()), 'h:mm a') }].sort((a, b) =>
        a.value.localeCompare(b.value)
      );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_130px] gap-2">
      <DatePicker id={id} value={day} onChange={(d) => onChange(d ? `${d}T${time}` : '')} />
      <Select value={time} onValueChange={(t) => day && onChange(`${day}T${t}`)} disabled={!day}>
        <SelectTrigger aria-label="Time">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
