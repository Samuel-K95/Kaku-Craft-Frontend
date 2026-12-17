import type { QueryClient } from '@tanstack/react-query';
import type { DiscountStatus } from '@/types/discounts';

export const DISCOUNT_STATUS_LABELS: Record<DiscountStatus, string> = {
  running: 'Running',
  scheduled: 'Scheduled',
  paused: 'Paused',
  ended: 'Ended',
};

export const DISCOUNT_STATUS_STYLES: Record<DiscountStatus, string> = {
  running: 'bg-[#52796F]/15 text-[#52796F]',
  scheduled: 'bg-[#D4A373]/20 text-[#B85D43]',
  paused: 'bg-[#2C302E]/10 text-[#2C302E]/70',
  ended: 'bg-[#2C302E]/5 text-[#2C302E]/45',
};

/** Sales change shop prices, so refresh every product listing as well. */
export function invalidateDiscountQueries(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['admin-discounts'] });
  void queryClient.invalidateQueries({ queryKey: ['admin-discount'] });
  void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
  void queryClient.invalidateQueries({ queryKey: ['products'] });
}
