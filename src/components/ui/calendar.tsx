'use client';

import * as React from 'react';
import { DayPicker, getDefaultClassNames } from 'react-day-picker';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  const defaults = getDefaultClassNames();
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('p-1 text-[#2C302E]', className)}
      classNames={{
        root: cn('w-fit', defaults.root),
        months: cn('relative flex flex-col gap-4 sm:flex-row', defaults.months),
        month: cn('flex w-full flex-col gap-3', defaults.month),
        nav: cn('absolute inset-x-0 top-0 flex w-full items-center justify-between', defaults.nav),
        button_previous: cn(
          'inline-flex size-8 items-center justify-center rounded-full text-[#2C302E]/70 transition-colors hover:bg-[#EFEBE4] hover:text-[#2C302E] disabled:opacity-40',
          defaults.button_previous
        ),
        button_next: cn(
          'inline-flex size-8 items-center justify-center rounded-full text-[#2C302E]/70 transition-colors hover:bg-[#EFEBE4] hover:text-[#2C302E] disabled:opacity-40',
          defaults.button_next
        ),
        month_caption: cn('flex h-8 items-center justify-center', defaults.month_caption),
        caption_label: cn('font-serif text-base font-bold', defaults.caption_label),
        weekdays: cn('flex', defaults.weekdays),
        weekday: cn(
          'flex-1 select-none text-[9px] font-bold uppercase tracking-widest text-[#2C302E]/45',
          defaults.weekday
        ),
        week: cn('mt-1 flex w-full', defaults.week),
        day: cn('relative flex-1 p-0 text-center select-none', defaults.day),
        day_button:
          'inline-flex size-9 items-center justify-center rounded-full text-sm font-medium transition-colors hover:bg-[#EFEBE4] focus-visible:ring-2 focus-visible:ring-[#D4A373]/40 focus-visible:outline-none',
        selected: '[&>button]:bg-[#B85D43] [&>button]:text-white [&>button]:hover:bg-[#9c4d37]',
        range_start: '[&>button]:bg-[#B85D43] [&>button]:text-white',
        range_end: '[&>button]:bg-[#B85D43] [&>button]:text-white',
        range_middle: 'bg-[#EFEBE4] [&>button]:bg-transparent [&>button]:text-[#2C302E]',
        today: '[&>button]:ring-1 [&>button]:ring-[#D4A373]',
        outside: 'text-[#2C302E]/30',
        disabled: 'text-[#2C302E]/25 [&>button]:pointer-events-none',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: chevronClass, ...rest }) =>
          orientation === 'left' ? (
            <ChevronLeftIcon className={cn('size-4', chevronClass)} {...rest} />
          ) : (
            <ChevronRightIcon className={cn('size-4', chevronClass)} {...rest} />
          ),
      }}
      {...props}
    />
  );
}

export { Calendar };
