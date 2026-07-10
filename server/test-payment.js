const base = 'http://localhost:3001/api';
const phone = `138${Date.now().toString().slice(-8)}`;

async function req(method, path, body, headers = {}) {
  const opts = { method, headers: { 'Content-Type': 'application/json', ...headers } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(base + path, opts);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAIL: ' + msg);
}

async function login() {
  const send = await req('POST', '/auth/send-code', { phone, type: 'login' });
  assert(send.code === 200, 'send-code: ' + JSON.stringify(send));
  const code = send.data.demoCode;
  const verify = await req('POST', '/auth/verify-code', { phone, code });
  assert(verify.code === 200, 'verify-code: ' + JSON.stringify(verify));
  const loginRes = await req('POST', '/auth/code-login', { phone, code });
  assert(loginRes.code === 200, 'login: ' + JSON.stringify(loginRes));
  return loginRes.data.token;
}

async function run() {
  const token = await login();
  const auth = { Authorization: `Bearer ${token}` };
  console.log('1. 登录成功', phone);

  const addr = await req('POST', '/addresses', {
    receiver_name: '李四', phone, province: '上海市', city: '上海市',
    district: '静安区', detail_address: '南京西路 1 号', is_default: true,
  }, auth);
  assert(addr.code === 200, 'add address');
  console.log('2. 地址添加成功', addr.data.id);

  const cart = await req('POST', '/cart', {
    productId: 'prod_001', quantity: 1, selectedSize: 'M', selectedColor: '黑色',
  }, auth);
  assert(cart.code === 200, 'add cart');
  console.log('3. 购物车添加成功', cart.data.id);

  // 创建订单
  let cartList = await req('GET', '/cart', null, auth);
  const item = cartList.data.items[0];
  const prodBefore = await req('GET', `/products/${item.product_id}`, null);
  const stockBefore = prodBefore.data.stock;
  const order = await req('POST', '/orders', {
    cartItemIds: [item.id],
    addressId: addr.data.id,
    paymentMethod: 'wechat',
    remark: '测试支付',
  }, auth);
  assert(order.id, 'create order');
  assert(order.totalAmount === 1299 || order.totalAmount === 1287, '运费计算异常');
  console.log('4. 订单创建成功', order.id, '金额', order.totalAmount);

  // 库存已扣减
  const prodAfter = await req('GET', `/products/${item.product_id}`, null);
  assert(prodAfter.data.stock === stockBefore - 1, '库存未扣减');
  console.log('4a. 库存已扣减至', prodAfter.data.stock);

  const cards = await req('GET', '/payments/bank-cards', null, auth);
  assert(cards.code === 200 && cards.data.length > 0, 'bank cards');
  console.log('5. 银行卡列表', cards.data.map(c => `${c.bank_name} ${c.card_no_mask}`).join(', '));

  const pay = await req('POST', '/payments/create', {
    orderId: order.id, amount: order.totalAmount, channel: 'wechat',
    bankCardId: cards.data[0].id,
  }, auth);
  assert(pay.code === 200, 'create payment: ' + JSON.stringify(pay));
  const paymentId = pay.data.paymentId;
  console.log('6. 支付单创建成功', paymentId, 'mock=', pay.data.mock);

  const pay2 = await req('POST', '/payments/create', {
    orderId: order.id, amount: order.totalAmount, channel: 'wechat',
    bankCardId: cards.data[0].id,
  }, auth);
  console.log('7a. 第二次创建支付单响应', JSON.stringify(pay2));
  assert(pay2.data && pay2.data.paymentId === paymentId, 'idempotency');
  console.log('7. 幂等性通过');

  const status = await req('GET', `/payments/${paymentId}/status`, null, auth);
  assert(status.code === 200 && status.data.status === 'pending', 'status pending');
  console.log('8. 状态查询 pending');

  const mockOk = await req('POST', `/payments/${paymentId}/mock-result`, { result: 'success' }, auth);
  assert(mockOk.code === 200 && mockOk.data.status === 'success', 'mock success');
  console.log('9. 模拟支付成功');

  const orderDetail = await req('GET', `/orders/${order.id}`, null, auth);
  assert(orderDetail.status === 'paid', 'order paid');
  console.log('10. 订单状态已更新为 paid');

  const dupRes = await req('POST', '/payments/create', {
    orderId: order.id, amount: order.totalAmount, channel: 'wechat',
    bankCardId: cards.data[0].id,
  }, auth);
  console.log('11a. 重复支付响应:', JSON.stringify(dupRes));
  assert(dupRes.code !== 200, '应拦截重复支付');
  console.log('11. 重复支付被拦截');

  // 测试取消流程：重新加购
  await req('POST', '/cart', {
    productId: item.product_id, quantity: 1, selectedSize: 'M', selectedColor: '黑色',
  }, auth);
  cartList = await req('GET', '/cart', null, auth);
  const item2 = cartList.data.items[0];
  const order2 = await req('POST', '/orders', {
    cartItemIds: [item2.id],
    addressId: addr.data.id,
    paymentMethod: 'alipay',
  }, auth);
  const pay3 = await req('POST', '/payments/create', {
    orderId: order2.id, amount: order2.totalAmount, channel: 'alipay',
  }, auth);
  const cancel = await req('POST', `/payments/${pay3.data.paymentId}/cancel`, {}, auth);
  assert(cancel.code === 200 && cancel.data.status === 'cancelled', 'cancel');
  console.log('12. 支付宝支付单取消成功');

  // 13. 用户取消待付款订单并恢复库存
  await req('POST', '/cart', {
    productId: item.product_id, quantity: 1, selectedSize: 'M', selectedColor: '黑色',
  }, auth);
  cartList = await req('GET', '/cart', null, auth);
  const item3 = cartList.data.items[0];
  const order3 = await req('POST', '/orders', {
    cartItemIds: [item3.id],
    addressId: addr.data.id,
    paymentMethod: 'wechat',
  }, auth);
  const beforeCancelStock = (await req('GET', `/products/${item.product_id}`, null)).data.stock;
  const orderCancel = await req('POST', `/orders/${order3.id}/cancel`, {}, auth);
  assert(orderCancel.code === 200 && orderCancel.data.status === 'cancelled', 'order cancel');
  const afterCancelStock = (await req('GET', `/products/${item.product_id}`, null)).data.stock;
  assert(afterCancelStock === beforeCancelStock + 1, '取消订单未恢复库存');
  console.log('13. 订单取消成功并恢复库存');

  // 14. 确认收货流程
  await req('POST', '/cart', {
    productId: item.product_id, quantity: 1, selectedSize: 'M', selectedColor: '黑色',
  }, auth);
  cartList = await req('GET', '/cart', null, auth);
  const item4 = cartList.data.items[0];
  const order4 = await req('POST', '/orders', {
    cartItemIds: [item4.id],
    addressId: addr.data.id,
    paymentMethod: 'wechat',
  }, auth);
  const pay4 = await req('POST', '/payments/create', {
    orderId: order4.id, amount: order4.totalAmount, channel: 'wechat',
  }, auth);
  await req('POST', `/payments/${pay4.data.paymentId}/mock-result`, { result: 'success' }, auth);
  // 后台发货
  const ship = await req('PATCH', `/orders/${order4.id}/status`, { status: 'shipping' }, auth);
  assert(ship.success || ship.code === 200, 'ship');
  const confirm = await req('POST', `/orders/${order4.id}/confirm-receipt`, {}, auth);
  assert(confirm.code === 200 && confirm.data.status === 'completed', 'confirm receipt');
  console.log('14. 确认收货成功');

  // 15. 商品评价
  const review = await req('POST', `/products/${item.product_id}/reviews`, {
    orderId: order4.id, rating: 5, content: '质量很好，物流很快', images: [],
  }, auth);
  assert(review.code === 201, 'review');
  const reviews = await req('GET', `/products/${item.product_id}/reviews`, null);
  assert(reviews.data.list.length >= 1, 'review list');
  console.log('15. 商品评价成功');

  // 16. 优惠券领取与我的券包
  const couponList = await req('GET', '/coupons', null, auth);
  assert(couponList.data.length >= 1, 'coupon list');
  const coupon = couponList.data[0];
  await req('POST', `/coupons/${coupon.id}/claim`, {}, auth);
  const myCoupons = await req('GET', '/user/coupons', null, auth);
  assert(myCoupons.data.some((c) => c.code === coupon.code), 'my coupon');
  console.log('16. 优惠券领取成功');

  // 17. 使用优惠券下单并校验抵扣金额
  await req('POST', '/cart', {
    productId: item.product_id, quantity: 1, selectedSize: 'M', selectedColor: '黑色',
  }, auth);
  cartList = await req('GET', '/cart', null, auth);
  const item5 = cartList.data.items[0];
  const order5 = await req('POST', '/orders', {
    cartItemIds: [item5.id],
    addressId: addr.data.id,
    paymentMethod: 'wechat',
    couponCode: coupon.code,
  }, auth);
  assert(order5.totalAmount === Number((order5.subtotal + order5.shippingFee - order5.discount).toFixed(2)), 'coupon total');
  assert(order5.discount > 0, 'discount applied');
  console.log('17. 优惠券抵扣成功，实付', order5.totalAmount);

  // 18. 用户资料编辑
  const profileBefore = await req('GET', '/user/profile', null, auth);
  const newNickname = '测试用户' + Date.now().toString().slice(-4);
  await req('PUT', '/user/profile', { nickname: newNickname, avatar: 'https://example.com/avatar.png' }, auth);
  const profileAfter = await req('GET', '/user/profile', null, auth);
  assert(profileAfter.data.nickname === newNickname, 'profile nickname');
  console.log('18. 用户资料编辑成功');

  // 19. 售后退款流程
  await req('POST', '/cart', {
    productId: item.product_id, quantity: 1, selectedSize: 'M', selectedColor: '黑色',
  }, auth);
  cartList = await req('GET', '/cart', null, auth);
  const item6 = cartList.data.items[0];
  const order6 = await req('POST', '/orders', {
    cartItemIds: [item6.id],
    addressId: addr.data.id,
    paymentMethod: 'wechat',
  }, auth);
  const pay6 = await req('POST', '/payments/create', {
    orderId: order6.id, amount: order6.totalAmount, channel: 'wechat',
  }, auth);
  await req('POST', `/payments/${pay6.data.paymentId}/mock-result`, { result: 'success' }, auth);
  await req('POST', `/orders/${order6.id}/refund`, { type: 'refund', reason: '不想要了' }, auth);
  let refunds = await req('GET', '/refunds', null, auth);
  const refund = refunds.data.find((r) => r.order_id === order6.id);
  assert(refund, 'refund created');
  await req('POST', `/admin/refunds/${refund.id}/approve`, {}, auth);
  const order6After = await req('GET', `/orders/${order6.id}`, null, auth);
  assert(order6After.status === 'refunded', 'order refunded');
  console.log('19. 售后退款流程成功');

  // 20. 微信登录（无密钥时走 mock）
  const wxLogin = await req('POST', '/auth/wechat-login', { code: 'mock_wx_code_123' }, auth);
  assert(wxLogin.data.token, 'wechat login token');
  console.log('20. 微信登录接口可用');

  console.log('\n✅ 支付与订单生命周期测试全部通过');
}

run().catch(e => {
  console.error('\n❌ 测试失败:', e.message);
  process.exit(1);
});
