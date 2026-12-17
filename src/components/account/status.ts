import { AlertCircle, CheckCircle2, Clock, Scissors, X } from 'lucide-react';
import type { StatusDisplay } from '@/components/account/types';

export function getStatusDisplay(status: string): StatusDisplay {
  switch (status) {
    case 'pending_review':
      return { label: 'Awaiting Quote', icon: Clock, color: 'text-[#B85D43]', bg: 'bg-[#B85D43]/10' };
    case 'approved':
      return { label: 'Quote Ready', icon: CheckCircle2, color: 'text-[#52796F]', bg: 'bg-[#52796F]/10' };
    case 'pending_payment':
    case 'awaiting_payment':
      return { label: 'Waiting for Deposit', icon: Clock, color: 'text-[#B85D43]', bg: 'bg-[#B85D43]/10' };
    case 'payment_submitted':
      return { label: 'Checking Payment', icon: AlertCircle, color: 'text-[#52796F]', bg: 'bg-[#52796F]/10' };
    case 'payment_verified':
      return { label: 'Payment Confirmed', icon: CheckCircle2, color: 'text-[#52796F]', bg: 'bg-[#52796F]/10' };
    case 'in_progress':
    case 'in_production':
      return { label: 'Being Made', icon: Scissors, color: 'text-[#D4A373]', bg: 'bg-[#D4A373]/15' };
    case 'delivered':
      return { label: 'Delivered', icon: CheckCircle2, color: 'text-[#52796F]', bg: 'bg-[#52796F]/10' };
    case 'completed':
      return { label: 'Completed', icon: CheckCircle2, color: 'text-[#52796F]', bg: 'bg-[#52796F]/10' };
    case 'rejected':
    case 'cancelled':
      return { label: 'Cancelled', icon: X, color: 'text-[#2C302E]/50', bg: 'bg-[#2C302E]/5' };
    default:
      return {
        label: status.replace(/_/g, ' '),
        icon: Clock,
        color: 'text-[#2C302E]/60',
        bg: 'bg-[#EFEBE4]',
      };
  }
}
