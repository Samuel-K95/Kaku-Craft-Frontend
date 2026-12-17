import React from 'react';
import { EXPERT_PAYOUT_STATUS_LABELS, PAYOUT_STATUS_LABELS, PAYOUT_STATUS_STYLES } from '@/lib/expertPay';
import { cn } from '@/lib/utils';
import type { ExpertPayoutStatus } from '@/types/orders';

export const PayoutStatusBadge: React.FC<{
  status: ExpertPayoutStatus;
  /** Word the badge from the expert's point of view. */
  forExpert?: boolean;
  className?: string;
}> = ({ status, forExpert = false, className }) => (
  <span
    className={cn(
      'inline-flex items-center px-2.5 py-1 rounded-full text-[9px] font-bold tracking-widest uppercase whitespace-nowrap',
      PAYOUT_STATUS_STYLES[status],
      className
    )}
  >
    {(forExpert ? EXPERT_PAYOUT_STATUS_LABELS : PAYOUT_STATUS_LABELS)[status]}
  </span>
);
