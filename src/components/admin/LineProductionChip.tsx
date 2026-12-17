import React from 'react';
import { cn } from '@/lib/utils';
import type { ApiOrderItem } from '@/types/orders';

const LABELS = { not_started: 'Not started', in_progress: 'In production', completed: 'Finished' } as const;

const STYLES = {
  not_started: 'bg-[#2C302E]/5 text-[#2C302E]/55',
  in_progress: 'bg-[#D4A373]/20 text-[#B85D43]',
  completed: 'bg-[#52796F]/10 text-[#52796F]',
} as const;

export const LineProductionChip: React.FC<{ item: Pick<ApiOrderItem, 'production_status'> }> = ({ item }) => {
  const status = item.production_status || 'not_started';
  return (
    <span
      className={cn(
        'inline-flex px-2.5 py-1 rounded-full text-[9px] font-bold tracking-widest uppercase whitespace-nowrap',
        STYLES[status]
      )}
    >
      {LABELS[status]}
    </span>
  );
};
