export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  original_price?: number;
  images: string[];
  category_id: string;
  category?: string;
  sizes: string[];
  colors: { name: string; hex: string }[];
  stock: number;
  sales: number;
  rating: number;
  review_count: number;
  tags?: string[];
  status: number;
}

export interface CartItem {
  id: string;
  product_id: string;
  name: string;
  image: string;
  price: number;
  selected_size: string;
  selected_color: string;
  quantity: number;
  selected: number;
  product_stock?: number;
  product_status?: number;
}

export interface User {
  id: string;
  phone: string;
  nickname: string;
  avatar?: string;
}

export interface ShippingAddress {
  id: string;
  receiver_name: string;
  phone: string;
  province: string;
  city: string;
  district: string;
  detail_address: string;
  full_address?: string;
  is_default: number;
}

export interface OrderItem {
  id: string;
  product_id: string;
  product_name: string;
  product_image: string;
  selected_size: string;
  selected_color: string;
  quantity: number;
  price: number;
  subtotal: number;
}

export type OrderStatus = 'pending' | 'paid' | 'shipping' | 'delivered' | 'completed' | 'cancelled' | 'refunding' | 'refunded';

export interface Order {
  id: string;
  order_no: string;
  user_id: string;
  items: OrderItem[];
  shippingAddress?: ShippingAddress | null;
  payment_method: string;
  subtotal: number;
  shipping_fee: number;
  discount: number;
  total_amount: number;
  status: OrderStatus;
  tracking_company?: string;
  tracking_number?: string;
  remark?: string;
  created_at: string;
  paid_at?: string;
  shipped_at?: string;
}

export interface ExpressNode {
  time: string;
  ftime: string;
  context: string;
  status?: string;
}

export interface ExpressInfo {
  company: string;
  number: string;
  status: string;
  list: ExpressNode[];
}

export interface Category {
  id: string;
  name: string;
  icon?: string;
  parent_id?: string | null;
  children?: Category[];
}

export interface BankCard {
  id: string;
  bank_name: string;
  card_type: 'debit' | 'credit';
  card_no_mask: string;
  is_default: number;
}

export type PaymentChannel = 'wechat' | 'alipay';
export type PaymentStatus = 'pending' | 'processing' | 'success' | 'failed' | 'cancelled' | 'timeout';

export interface Payment {
  paymentId: string;
  orderId: string;
  channel: PaymentChannel;
  amount: number;
  status: PaymentStatus;
  expiredAt?: string;
  paidAt?: string;
  payParams?: any;
  mock?: boolean;
}

export interface Review {
  id: string;
  order_id: string;
  product_id: string;
  user_id: string;
  rating: number;
  content: string;
  images?: string[];
  user_phone?: string;
  created_at: string;
}

export type CouponType = 'fixed' | 'percent';

export interface Coupon {
  id: string;
  code: string;
  name: string;
  type: CouponType;
  value: number;
  min_order_amount: number;
  max_discount: number;
  start_time: string;
  end_time: string;
  status: 'active' | 'inactive';
}

export interface UserCoupon extends Coupon {
  user_coupon_id: string;
  status: 'unused' | 'used' | 'expired';
  obtained_at: string;
}


