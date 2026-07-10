import { Category, Product, CartItem, ShippingAddress, Order, ExpressInfo, User, BankCard, Payment } from '@/types';

const MOCK_TOKEN = 'facai_token_demo_user_001';

const mockUser: User = {
  id: 'user_001',
  phone: '13800138000',
  nickname: '發財会员',
};

const categories: Category[] = [
  { id: 'cat_all', name: '全部' },
  { id: 'cat_outerwear', name: '外套' },
  { id: 'cat_tops', name: '上装' },
  { id: 'cat_bottoms', name: '下装' },
  { id: 'cat_dress', name: '连衣裙' },
  { id: 'cat_knitwear', name: '针织' },
  { id: 'cat_accessories', name: '配饰' },
];

const products: Product[] = [
  {
    id: 'prod_001',
    name: '丝绸光泽西装外套',
    description: '采用高档桑蚕丝面料混纺，光泽感十足，剪裁修身利落。',
    price: 1299,
    original_price: 1899,
    images: ['https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800&h=800&fit=crop'],
    category_id: 'cat_blazer',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    colors: [{ name: '黑色', hex: '#1A1A1A' }, { name: '藏青', hex: '#2C3E50' }],
    stock: 156,
    sales: 892,
    rating: 4.8,
    review_count: 234,
    status: 1,
  },
  {
    id: 'prod_002',
    name: '羊绒高领针织衫',
    description: '100%纯羊绒材质，柔软亲肤，保暖性极佳。',
    price: 899,
    images: ['https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=800&h=800&fit=crop'],
    category_id: 'cat_knitwear',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [{ name: '米白', hex: '#F5F5DC' }, { name: '驼色', hex: '#C19A6B' }],
    stock: 89,
    sales: 1245,
    rating: 4.9,
    review_count: 567,
    status: 1,
  },
  {
    id: 'prod_003',
    name: '真丝印花连衣裙',
    description: '进口100%桑蚕丝面料，手感丝滑细腻。',
    price: 1599,
    original_price: 2199,
    images: ['https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800&h=800&fit=crop'],
    category_id: 'cat_dress',
    sizes: ['XS', 'S', 'M', 'L'],
    colors: [{ name: '墨绿', hex: '#2F4F4F' }, { name: '藕粉', hex: '#ECC6C6' }],
    stock: 67,
    sales: 456,
    rating: 4.7,
    review_count: 189,
    status: 1,
  },
  {
    id: 'prod_004',
    name: '羊毛双面呢大衣',
    description: '澳洲进口美利奴羊毛双面呢面料，正反两面均可穿着。',
    price: 2499,
    original_price: 3299,
    images: ['https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&h=800&fit=crop'],
    category_id: 'cat_coat',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: [{ name: '驼色', hex: '#C19A6B' }, { name: '黑色', hex: '#1A1A1A' }],
    stock: 43,
    sales: 678,
    rating: 4.9,
    review_count: 312,
    status: 1,
  },
];

let cartItems: CartItem[] = [];
let addresses: ShippingAddress[] = [
  {
    id: 'addr_001',
    receiver_name: '张三',
    phone: '13800138000',
    province: '上海市',
    city: '上海市',
    district: '浦东新区',
    detail_address: '陆家嘴环路1000号恒生银行大厦28层',
    is_default: 1,
  },
];

let orders: Order[] = [
  {
    id: 'order_001',
    order_no: 'FC202503150001',
    user_id: 'user_001',
    items: [
      {
        id: 'item_001',
        product_id: 'prod_001',
        product_name: '丝绸光泽西装外套',
        product_image: products[0].images[0],
        selected_size: 'M',
        selected_color: '黑色',
        quantity: 1,
        price: 1299,
        subtotal: 1299,
      },
    ],
    shippingAddress: addresses[0],
    payment_method: 'wechat',
    subtotal: 1299,
    shipping_fee: 0,
    discount: 0,
    total_amount: 1299,
    status: 'shipping',
    tracking_company: '顺丰速运',
    tracking_number: 'SF1234567890',
    created_at: '2025-03-15T10:30:00.000Z',
  },
];

const bankCards: BankCard[] = [
  { id: 'card_001', bank_name: '工商银行', card_type: 'debit', card_no_mask: '**** 8888', is_default: 1 },
  { id: 'card_002', bank_name: '招商银行', card_type: 'credit', card_no_mask: '**** 6666', is_default: 0 },
  { id: 'card_003', bank_name: '建设银行', card_type: 'debit', card_no_mask: '**** 9999', is_default: 0 },
];

let payments: Payment[] = [];

let reviews: any[] = [];

let refunds: any[] = [];

let userCoupons: any[] = [
  { id: 'uc_001', user_id: 'user_001', coupon_id: 'coupon_001', status: 'unused' },
  { id: 'uc_002', user_id: 'user_001', coupon_id: 'coupon_003', status: 'unused' },
];

const coupons = [
  { id: 'coupon_001', code: 'NEW100', name: '新用户立减100元', type: 'fixed', value: 100, min_order_amount: 500, max_discount: 100, start_time: '2025-01-01T00:00:00Z', end_time: '2030-12-31T23:59:59Z', status: 'active' },
  { id: 'coupon_002', code: 'VIP85', name: '会员85折', type: 'percent', value: 15, min_order_amount: 0, max_discount: 300, start_time: '2025-01-01T00:00:00Z', end_time: '2030-12-31T23:59:59Z', status: 'active' },
  { id: 'coupon_003', code: 'SHIP0', name: '免运费券', type: 'fixed', value: 12, min_order_amount: 199, max_discount: 12, start_time: '2025-01-01T00:00:00Z', end_time: '2030-12-31T23:59:59Z', status: 'active' },
];

function parseQuery(url: string): Record<string, string> {
  const qs = url.split('?')[1] || '';
  return Object.fromEntries(new URLSearchParams(qs).entries());
}

function matchPath(pattern: string, url: string): string[] | null {
  const patternParts = pattern.split('/').filter(Boolean);
  const urlParts = url.split('?')[0].split('/').filter(Boolean);
  if (patternParts.length !== urlParts.length) return null;
  const params: string[] = [];
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) {
      params.push(decodeURIComponent(urlParts[i]));
    } else if (patternParts[i] !== urlParts[i]) {
      return null;
    }
  }
  return params;
}

function delay<T>(data: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms));
}

export async function mockRequest<T = any>(
  url: string,
  method = 'GET',
  data?: any
): Promise<T> {
  const cleanUrl = url.replace(/^\/api/, '');

  // 验证码
  if (cleanUrl === '/auth/send-code' && method === 'POST') {
    console.log(`[Mock] 验证码已发送：${data?.phone} -> 123456`);
    return delay({ success: true, message: '验证码已发送', expireSeconds: 300, demoCode: '123456' }) as T;
  }
  if (cleanUrl === '/auth/verify-code' && method === 'POST') {
    if (String(data?.code) !== '123456') {
      throw new Error('验证码错误');
    }
    return delay({ success: true }) as T;
  }
  if (cleanUrl === '/auth/code-login' && method === 'POST') {
    return delay({ user: mockUser, token: MOCK_TOKEN }) as T;
  }
  if (cleanUrl === '/auth/wechat-login' && method === 'POST') {
    return delay({ user: mockUser, token: MOCK_TOKEN }) as T;
  }
  if (cleanUrl === '/user/profile' && method === 'GET') {
    return delay(mockUser) as T;
  }
  if (cleanUrl === '/user/profile' && method === 'PUT') {
    mockUser.nickname = data.nickname ?? mockUser.nickname;
    mockUser.avatar = data.avatar ?? mockUser.avatar;
    return delay({ success: true }) as T;
  }
  if (cleanUrl === '/user/phone' && method === 'PUT') {
    mockUser.phone = data.phone;
    return delay({ success: true }) as T;
  }

  // 分类
  if (cleanUrl === '/categories' && method === 'GET') {
    return delay(categories) as T;
  }

  // 商品列表
  const productsMatch = matchPath('/products', cleanUrl);
  if (productsMatch && method === 'GET') {
    const query = parseQuery(cleanUrl);
    let list = products;
    if (query.category && query.category !== 'cat_all') {
      list = list.filter((p) => p.category_id === query.category);
    }
    if (query.search) {
      const kw = query.search.toLowerCase();
      list = list.filter((p) =>
        p.name.toLowerCase().includes(kw) ||
        (p.description || '').toLowerCase().includes(kw) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(kw))
      );
    }
    const pageSize = parseInt(query.pageSize || '10');
    return delay({ list: list.slice(0, pageSize), Count: list.length }) as T;
  }

  // 商品详情
  const productMatch = matchPath('/products/:id', cleanUrl);
  if (productMatch && method === 'GET') {
    const p = products.find((x) => x.id === productMatch[0]);
    if (!p) throw new Error('商品不存在');
    return delay(p) as T;
  }
  const reviewsMatch = matchPath('/products/:id/reviews', cleanUrl);
  if (reviewsMatch && method === 'GET') {
    const list = reviews.filter((r) => r.product_id === reviewsMatch[0]);
    const average = list.length ? (list.reduce((s, r) => s + r.rating, 0) / list.length).toFixed(1) : '0.0';
    return delay({ list, summary: { total: list.length, average } }) as T;
  }
  if (reviewsMatch && method === 'POST') {
    const { orderId, rating, content } = data;
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'completed') throw new Error('订单未完成');
    const item = order.items.find((i) => i.product_id === reviewsMatch[0]);
    if (!item) throw new Error('订单未购买此商品');
    const review = {
      id: `rev_${Date.now()}`,
      order_id: orderId,
      product_id: reviewsMatch[0],
      user_id: mockUser.id,
      rating,
      content,
      images: [],
      user_phone: mockUser.phone,
      created_at: new Date().toISOString(),
    };
    reviews.push(review);
    const p = products.find((x) => x.id === reviewsMatch[0]);
    if (p) {
      p.review_count = reviews.filter((r) => r.product_id === p.id).length;
      const list = reviews.filter((r) => r.product_id === p.id);
      p.rating = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 5;
    }
    return delay({ success: true }) as T;
  }

  // 优惠券
  if (cleanUrl === '/coupons' && method === 'GET') {
    const claimedIds = userCoupons.filter((x) => x.user_id === mockUser.id).map((x) => x.coupon_id);
    return delay(coupons.map((c) => ({ ...c, claimed: claimedIds.includes(c.id) }))) as T;
  }
  const couponClaimMatch = matchPath('/coupons/:id/claim', cleanUrl);
  if (couponClaimMatch && method === 'POST') {
    const cid = couponClaimMatch[0];
    const c = coupons.find((x) => x.id === cid);
    if (!c) throw new Error('优惠券不存在');
    if (userCoupons.find((x) => x.user_id === mockUser.id && x.coupon_id === cid)) throw new Error('已领取过');
    userCoupons.push({ id: `uc_${Date.now()}`, user_id: mockUser.id, coupon_id: cid, status: 'unused' });
    return delay({ success: true }) as T;
  }
  if (cleanUrl === '/user/coupons' && method === 'GET') {
    const rows = userCoupons
      .filter((x) => x.user_id === mockUser.id && x.status === 'unused')
      .map((x) => {
        const c = coupons.find((y) => y.id === x.coupon_id)!;
        return { ...c, user_coupon_id: x.id, status: x.status, obtained_at: new Date().toISOString() };
      });
    return delay(rows) as T;
  }

  const refundApplyMatch = matchPath('/orders/:id/refund', cleanUrl);
  if (refundApplyMatch && method === 'POST') {
    const order = orders.find((o) => o.id === refundApplyMatch[0]);
    if (!order) throw new Error('订单不存在');
    refunds.push({
      id: `refund_${Date.now()}`,
      order_id: order.id,
      user_id: mockUser.id,
      type: data.type || 'refund',
      reason: data.reason,
      status: 'pending',
      amount: order.total_amount,
      created_at: new Date().toISOString(),
    });
    order.status = 'refunding';
    return delay({ success: true }) as T;
  }
  if (cleanUrl === '/refunds' && method === 'GET') {
    return delay(refunds.filter((r) => r.user_id === mockUser.id)) as T;
  }

  // 购物车
  if (cleanUrl === '/cart' && method === 'GET') {
    return delay({ items: cartItems }) as T;
  }
  if (cleanUrl === '/cart' && method === 'POST') {
    const product = products.find((p) => p.id === data.productId);
    const newItem: CartItem = {
      id: `cart_${Date.now()}`,
      product_id: data.productId,
      name: product?.name || '商品',
      image: product?.images[0] || '',
      price: product?.price || 0,
      selected_size: data.selectedSize || '',
      selected_color: data.selectedColor || '',
      quantity: data.quantity || 1,
      selected: 1,
    };
    cartItems.push(newItem);
    return delay({ id: newItem.id }) as T;
  }
  const cartUpdateMatch = matchPath('/cart/:id', cleanUrl);
  if (cartUpdateMatch && method === 'PUT') {
    const item = cartItems.find((i) => i.id === cartUpdateMatch[0]);
    if (item) {
      if (data.quantity !== undefined) item.quantity = data.quantity;
      if (data.selected !== undefined) item.selected = data.selected ? 1 : 0;
    }
    return delay(null) as T;
  }
  if (cartUpdateMatch && method === 'DELETE') {
    cartItems = cartItems.filter((i) => i.id !== cartUpdateMatch[0]);
    return delay(null) as T;
  }

  // 地址
  if (cleanUrl === '/addresses' && method === 'GET') {
    return delay(addresses) as T;
  }
  if (cleanUrl === '/addresses' && method === 'POST') {
    const newAddr: ShippingAddress = {
      id: `addr_${Date.now()}`,
      receiver_name: data.receiver_name,
      phone: data.phone,
      province: data.province,
      city: data.city,
      district: data.district,
      detail_address: data.detail_address,
      is_default: data.is_default ? 1 : 0,
    };
    if (newAddr.is_default) addresses.forEach((a) => (a.is_default = 0));
    addresses.push(newAddr);
    return delay({ id: newAddr.id }) as T;
  }
  const addrMatch = matchPath('/addresses/:id', cleanUrl);
  if (addrMatch && method === 'PUT') {
    const addr = addresses.find((a) => a.id === addrMatch[0]);
    if (addr) {
      Object.assign(addr, data);
      if (data.is_default) addresses.forEach((a) => (a.is_default = a.id === addr.id ? 1 : 0));
    }
    return delay(null) as T;
  }
  if (addrMatch && method === 'DELETE') {
    addresses = addresses.filter((a) => a.id !== addrMatch[0]);
    return delay(null) as T;
  }

  // 订单
  if (cleanUrl === '/orders' && method === 'POST') {
    const selectedCart = cartItems.filter((c) => data.cartItemIds?.includes(c.id));
    let subtotal = 0;
    const orderItems = selectedCart.map((c) => {
      const itemSubtotal = Number(c.price) * c.quantity;
      subtotal += itemSubtotal;
      return {
        id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        product_id: c.product_id,
        product_name: c.name,
        product_image: c.image,
        selected_size: c.selected_size,
        selected_color: c.selected_color,
        quantity: c.quantity,
        price: Number(c.price),
        subtotal: itemSubtotal,
      };
    });
    const shippingFee = subtotal >= 199 ? 0 : 12;
    let discount = 0;
    let appliedCoupon: any = null;
    if (data.couponCode) {
      const uc = userCoupons.find((x) => x.user_id === mockUser.id && x.status === 'unused' && coupons.find((c) => c.code === data.couponCode && c.id === x.coupon_id));
      if (!uc) throw new Error('优惠券不可用');
      const c = coupons.find((x) => x.code === data.couponCode)!;
      if (subtotal < c.min_order_amount) throw new Error('订单金额不满足优惠券条件');
      discount = c.type === 'fixed' ? c.value : Number(((subtotal * c.value) / 100).toFixed(2));
      if (c.max_discount) discount = Math.min(discount, c.max_discount);
      discount = Math.min(discount, subtotal);
      appliedCoupon = uc.id;
    }
    const total = subtotal + shippingFee - discount;
    const order: Order = {
      id: `order_${Date.now()}`,
      order_no: `FC${Date.now()}`,
      user_id: mockUser.id,
      items: orderItems,
      shippingAddress: addresses.find((a) => a.id === data.addressId) || null,
      payment_method: data.paymentMethod,
      subtotal,
      shipping_fee: shippingFee,
      discount,
      total_amount: total,
      status: 'pending',
      remark: data.remark,
      created_at: new Date().toISOString(),
    };
    orders.unshift(order);
    if (appliedCoupon) {
      const uc = userCoupons.find((x) => x.id === appliedCoupon);
      if (uc) uc.status = 'used';
    }
    cartItems = cartItems.filter((c) => !data.cartItemIds?.includes(c.id));
    return delay(order) as T;
  }
  if (cleanUrl === '/orders/my' && method === 'GET') {
    const query = parseQuery(cleanUrl);
    let list = orders;
    if (query.status && query.status !== 'all') {
      list = orders.filter((o) => o.status === query.status);
    }
    return delay(list) as T;
  }
  const orderMatch = matchPath('/orders/:id', cleanUrl);
  if (orderMatch && method === 'GET') {
    const o = orders.find((x) => x.id === orderMatch[0] || x.order_no === orderMatch[0]);
    if (!o) throw new Error('订单不存在');
    return delay(o) as T;
  }
  if (orderMatch && method === 'POST') {
    const o = orders.find((x) => x.id === orderMatch[0]);
    if (!o) throw new Error('订单不存在');
    const action = cleanUrl.split('/').pop();
    if (action === 'cancel') {
      if (o.status !== 'pending') throw new Error('当前订单状态不允许取消');
      o.status = 'cancelled';
      return delay({ status: 'cancelled' }) as T;
    }
    if (action === 'confirm-receipt') {
      if (o.status !== 'shipping') throw new Error('订单未发货');
      o.status = 'completed';
      return delay({ status: 'completed' }) as T;
    }
  }

  // 物流
  const expressMatch = matchPath('/express/:id/track', cleanUrl);
  if (expressMatch && method === 'GET') {
    const info: ExpressInfo = {
      company: '顺丰速运',
      number: 'SF1234567890',
      status: '3',
      list: [
        { time: new Date(Date.now() - 1 * 3600000).toISOString(), ftime: new Date(Date.now() - 1 * 3600000).toISOString(), context: '您的快件已签收，感谢您使用我们的服务', status: '已签收' },
        { time: new Date(Date.now() - 4 * 3600000).toISOString(), ftime: new Date(Date.now() - 4 * 3600000).toISOString(), context: '快递员正在为您派件', status: '派送中' },
        { time: new Date(Date.now() - 12 * 3600000).toISOString(), ftime: new Date(Date.now() - 12 * 3600000).toISOString(), context: '快件已到达【同城分拨中心】', status: '运输中' },
        { time: new Date(Date.now() - 24 * 3600000).toISOString(), ftime: new Date(Date.now() - 24 * 3600000).toISOString(), context: '快件已从【发货地转运中心】发出', status: '运输中' },
        { time: new Date(Date.now() - 28 * 3600000).toISOString(), ftime: new Date(Date.now() - 28 * 3600000).toISOString(), context: '包裹已揽收', status: '已揽件' },
      ],
    };
    return delay(info) as T;
  }

  // 支付
  if (cleanUrl === '/payments/bank-cards' && method === 'GET') {
    return delay(bankCards) as T;
  }
  if (cleanUrl === '/payments/create' && method === 'POST') {
    const order = orders.find((o) => o.id === data.orderId);
    if (!order) throw new Error('订单不存在');
    if (order.status !== 'pending') throw new Error('订单状态不允许支付');
    const payment: Payment = {
      paymentId: `pay_${Date.now()}`,
      orderId: order.id,
      channel: data.channel,
      amount: data.amount,
      status: 'pending',
      expiredAt: new Date(Date.now() + 300000).toISOString(),
      mock: true,
      payParams: data.channel === 'wechat'
        ? { appId: 'wx_mock_appid', timeStamp: String(Date.now()), nonceStr: 'mock', package: 'prepay_id=mock', signType: 'RSA', paySign: 'mock' }
        : { tradeNo: `mock_${Date.now()}`, orderStr: 'mock_alipay_order_str' },
    };
    payments.push(payment);
    return delay({
      paymentId: payment.paymentId,
      channel: payment.channel,
      amount: payment.amount,
      status: payment.status,
      expiredAt: payment.expiredAt,
      payParams: payment.payParams,
      mock: true,
    }) as T;
  }
  const paymentStatusMatch = matchPath('/payments/:id/status', cleanUrl);
  if (paymentStatusMatch && method === 'GET') {
    const p = payments.find((x) => x.paymentId === paymentStatusMatch[0]);
    if (!p) throw new Error('支付单不存在');
    return delay(p) as T;
  }
  const paymentCancelMatch = matchPath('/payments/:id/cancel', cleanUrl);
  if (paymentCancelMatch && method === 'POST') {
    const p = payments.find((x) => x.paymentId === paymentCancelMatch[0]);
    if (!p) throw new Error('支付单不存在');
    p.status = 'cancelled';
    return delay({ status: 'cancelled' }) as T;
  }
  const paymentMockMatch = matchPath('/payments/:id/mock-result', cleanUrl);
  if (paymentMockMatch && method === 'POST') {
    const p = payments.find((x) => x.paymentId === paymentMockMatch[0]);
    if (!p) throw new Error('支付单不存在');
    const result = data.result;
    if (result === 'success') {
      p.status = 'success';
      p.paidAt = new Date().toISOString();
      const order = orders.find((o) => o.id === p.orderId);
      if (order) order.status = 'paid';
    } else if (result === 'cancel') {
      p.status = 'cancelled';
    } else {
      p.status = 'failed';
    }
    return delay({ status: p.status }) as T;
  }

  throw new Error(`未配置 Mock 接口: ${method} ${cleanUrl}`);
}
