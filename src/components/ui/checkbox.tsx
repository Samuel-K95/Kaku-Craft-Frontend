'use client';

import * as React from 'react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { CheckIcon, MinusIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer size-[18px] shrink-0 rounded-md border border-[#2C302E]/25 bg-[#FDFBF7] transition-colors outline-none hover:border-[#B85D43]/60 focus-visible:ring-2 focus-visible:ring-[#D4A373]/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-[#B85D43] data-[state=checked]:bg-[#B85D43] data-[state=checked]:text-white data-[state=indeterminate]:border-[#B85D43] data-[state=indeterminate]:bg-[#B85D43] data-[state=indeterminate]:text-white',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex items-center justify-center text-current"
      >
        {props.checked === 'indeterminate' ? (
          <MinusIcon className="size-3.5" strokeWidth={3} />
        ) : (
          <CheckIcon className="size-3.5" strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
