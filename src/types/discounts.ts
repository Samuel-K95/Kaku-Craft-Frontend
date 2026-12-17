export type DiscountStatus = 'running' | 'scheduled' | 'ended' | 'paused';

/** Automatic percentage sale; the best running sale per product wins. */
export interface ApiDiscount {
  id: number;
  name: string;
  percent: string;
  applies_to_all: boolean;
  product_ids: number[];
  category_ids: number[];
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  status: DiscountStatus;
  created_at?: string;
  updated_at?: string;
}

export type DiscountPayload = Omit<ApiDiscount, 'id' | 'status' | 'created_at' | 'updated_at'>;

export interface ApiManagedUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
  profile_picture?: string | null;
  phone?: string;
  has_placeholder_email?: boolean;
  is_active: boolean;
  date_joined: string;
}
