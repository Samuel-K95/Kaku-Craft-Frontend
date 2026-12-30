// ============================================================================
// 1. types/index.ts
// ============================================================================
export type ProductCategory =
  | 'all'
  | 'cardigans'
  | 'sweaters'
  | 'handbags'
  | 'beanies'
  | 'small-dolls'
  | 'keychain-dolls'
  | 'blankets'
  | 'scarves'
  | 'gloves'
  | 'socks'
  | 'baby';

export type ProductSize = 'Medium' | 'Large' | 'XL' | 'XXL';

export interface ProductSizeVariant {
  size: ProductSize;
  stock: number;
}

export interface ProductDiscount {
  percent: number;
  name: string;
  /** ISO end of the sale; empty when unknown (e.g. server cart lines). */
  endsAt: string;
}

export interface Product {
  /** Route key: prefer slug; mock catalog may use string ids. */
  id: string;
  /** Numeric Django PK when mapped from the live API. */
  apiId?: number;
  name: string;
  category: Exclude<ProductCategory, 'all'>;
  /** What the customer pays now (sale price when a discount is running). */
  price: number;
  /** Price before the running sale; undefined when not on sale. */
  originalPrice?: number;
  discount?: ProductDiscount;
  rating: number;
  reviewsCount: number;
  tag: string;
  modelHeight?: string;
  image: string;
  hoverImage: string;
  description: string;
  yarnType: string;
  handcraftedHours: number;
  colorway: string[];
  dimensions?: string;
  weightGrams?: number;
  patternType?: string;
  videoUrl?: string;
  /** Units currently available. 0 = out of stock (pre-order). */
  stock: number;
  /** Days to make when out of stock (pre-order). */
  productionDays: number;
  sizeVariants?: ProductSizeVariant[];
}

export interface FloatingYarnProps {
  side: 'left' | 'right';
  color: string;
}

export interface ContactFormData {
  fullName: string;
  email: string;
  category: string;
  notes: string;
}

// --- ADMIN / MOCK DOMAIN TYPES ---

export type AdminRole = 'ADMIN' | 'CUSTOMER' | 'EXPERT';

export type OrderStatus =
  | 'pending_payment'
  | 'payment_submitted'
  | 'payment_verified'
  | 'in_progress'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export interface MockUser {
  id: string | number;
  email: string;
  fullName: string;
  /** @deprecated prefer AdminRole via role field mapping */
  role: AdminRole | 'customer' | 'expert' | 'admin' | 'super_admin';
  avatarUrl?: string | null;
  joinedAt?: string;
  dateJoined?: string;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  avatarUrl?: string | null;
  joinedAt: string;
}

export interface MockCategory {
  id: string;
  name: string;
  slug: string;
}

export interface MockColor {
  id: string;
  name: string;
  hex: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug?: string;
  description: string;
  price: number;
  image: string;
  hoverImage: string;
  categoryId: string;
  colorIds: string[];
  stock: number;
  estimatedDays: number;
  sizeVariants?: ProductSizeVariant[];
  assignedExpertId: string | null;
  active: boolean;
  yarnType?: string;
  handcraftedHours?: number;
}

export type FulfillmentType = 'in_stock' | 'pre_order' | 'mixed';

export interface MockOrderItem {
  productId: string;
  quantity: number;
  /** Snapshot at order time */
  fulfillment: 'in_stock' | 'pre_order';
  /** Days promised for this line (1–2 in stock, or production days for pre-order) */
  promisedDays: number;
}

/** Expert production workflow on an assigned order */
export type ProductionStatus = 'not_started' | 'in_progress' | 'completed';

export interface MockOrder {
  id: string;
  userId: string;
  items: MockOrderItem[];
  /** Derived from items: all in stock, all pre-order, or both */
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  totalPrice: number;
  amountPaid: number;
  createdAt: string;
  estimatedCompletionAt?: string;
  assignedExpertId?: string | null;
  /** Lower number = higher precedence in the expert queue */
  precedence?: number;
  productionStatus?: ProductionStatus;
  /** Days the expert says it will take once started */
  expertEstimatedDays?: number;
  productionStartedAt?: string;
  productionCompletedAt?: string;
}

export interface MockCustomOrder {
  id: string;
  userId: string;
  description: string;
  referenceImageUrl: string;
  status: OrderStatus;
  quotePrice?: number;
  amountPaid: number;
  createdAt: string;
  estimatedCompletionAt?: string;
}

export interface MockMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface SpecialOccasionContent {
  title: string;
  subtitle: string;
  imageUrl: string;
  active: boolean;
}

export interface CmsContent {
  specialOccasion: SpecialOccasionContent;
  newArrivalProductIds: string[];
}

export type DiscountType = 'percent' | 'fixed';

export interface MockDiscount {
  id: string;
  name: string;
  type: DiscountType;
  value: number;
  productIds: string[] | 'all';
  startsAt: string;
  endsAt: string;
  active: boolean;
}
