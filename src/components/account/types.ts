import type { LucideIcon } from 'lucide-react';

export type AccountTab = 'orders' | 'custom' | 'wishlist' | 'messages' | 'profile';

export type AccountTabDef = {
  id: AccountTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
};

export type StatusDisplay = {
  label: string;
  icon: LucideIcon;
  color: string;
  bg: string;
};
