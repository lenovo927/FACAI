import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// 导入消息通知服务
import { initNotificationService } from './notification-init.js';

dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '.env') });

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use((req, res, next) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  next();
});

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'facai_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
});

pool.on('connection', (conn) => {
  conn.query('SET NAMES utf8mb4');
});

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

function parseJSON(str) {
  if (!str) return [];
  try { return JSON.parse(str); }
  catch { return []; }
}

// 数据库已统一使用 utf8mb4，解码函数保持原样返回即可
function fixDoubleEncoded(str) {
  return str;
}

function decodeBuffer(val) {
  return val == null ? '' : String(val);
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'connected' });
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// ========== 分类 ==========
app.get('/api/categories', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM categories ORDER BY sort_order ASC, id ASC');
    rows.forEach(r => { r.name = fixDoubleEncoded(r.name); });
    const map = {};
    const roots = [];
    rows.forEach(r => { r.children = []; map[r.id] = r; });
    rows.forEach(r => {
      if (r.parent_id && map[r.parent_id]) map[r.parent_id].children.push(r);
      else roots.push(r);
    });
    res.json(roots);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ========== 商品 ==========
app.get('/api/products', async (req, res) => {
  try {
    let sql = `SELECT p.*, c.name as category FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.status = 1`;
    const params = [];
    if (req.query.search) {
      sql += ` AND (p.name LIKE ? OR p.description LIKE ? OR p.tags LIKE ?)`;
      const kw = `%${req.query.search}%`;
      params.push(kw, kw, kw);
    }
    if (req.query.category && req.query.category !== 'cat_all') {
      sql += ` AND p.category_id = ?`;
      params.push(req.query.category);
    }
    if (req.query.minPrice) {
      sql += ` AND p.price >= ?`;
      params.push(parseFloat(req.query.minPrice));
    }
    if (req.query.maxPrice) {
      sql += ` AND p.price <= ?`;
      params.push(parseFloat(req.query.maxPrice));
    }
    switch (req.query.sort) {
      case 'price_asc': sql += ' ORDER BY p.price ASC'; break;
      case 'price_desc': sql += ' ORDER BY p.price DESC'; break;
      case 'sales': sql += ' ORDER BY p.sales DESC'; break;
      case 'rating': sql += ' ORDER BY p.rating DESC'; break;
      default: sql += ' ORDER BY p.created_at DESC';
    }
    const products = await query(sql, params);
    for (const p of products) {
      p.name = fixDoubleEncoded(p.name);
      p.description = fixDoubleEncoded(p.description);
      p.category = fixDoubleEncoded(p.category);
      p.images = parseJSON(p.images);
      p.sizes = parseJSON(p.sizes);
      if (typeof p.tags === 'string') { p.tags = parseJSON(p.tags); }
      else if (Array.isArray(p.tags)) { p.tags = p.tags.map(t => fixDoubleEncoded(t)); }
      const colors = await query('SELECT color_name as name, color_hex as hex FROM product_colors WHERE product_id = ?', [p.id]);
      p.colors = colors.map(c => ({ ...c, name: fixDoubleEncoded(c.name) }));
    }
    const pageSize = parseInt(req.query.pageSize) || products.length;
    const paginatedList = products.slice(0, pageSize);
    res.json({
      code: 200,
      message: 'success',
      data: { list: paginatedList, Count: products.length },
      timestamp: Date.now()
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const rows = await query(`SELECT p.*, c.name as category FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ code: 404, message: '商品不存在', data: null, timestamp: Date.now() });
    const p = rows[0];
    p.name = fixDoubleEncoded(p.name);
    p.description = fixDoubleEncoded(p.description);
    p.category = fixDoubleEncoded(p.category);
    p.images = parseJSON(p.images);
    p.sizes = parseJSON(p.sizes);
    if (typeof p.tags === 'string') { p.tags = parseJSON(p.tags); }
    else if (Array.isArray(p.tags)) { p.tags = p.tags.map(t => fixDoubleEncoded(t)); }
    const colors = await query('SELECT color_name as name, color_hex as hex FROM product_colors WHERE product_id = ?', [p.id]);
    p.colors = colors.map(c => ({ ...c, name: fixDoubleEncoded(c.name) }));
    res.json({
      code: 200,
      message: 'success',
      data: p,
      timestamp: Date.now()
    });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 评价 ==========
app.get('/api/products/:id/reviews', async (req, res) => {
  try {
    const productId = req.params.id;
    const page = parseInt(req.query.page || '1');
    const pageSize = parseInt(req.query.pageSize || '10');
    const offset = (page - 1) * pageSize;

    const summary = await query(
      'SELECT COUNT(*) as total, AVG(rating) as average FROM reviews WHERE product_id = ? AND status = \'approved\'',
      [productId]
    );
    const rows = await query(
      `SELECT r.*, u.phone as user_phone FROM reviews r
       LEFT JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ? AND r.status = \'approved\'
       ORDER BY r.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`,
      [productId]
    );

    rows.forEach(r => {
      r.content = fixDoubleEncoded(r.content);
      r.images = parseJSON(r.images);
    });

    res.json({
      code: 200,
      message: 'success',
      data: {
        list: rows,
        summary: {
          total: Number(summary[0].total) || 0,
          average: Number(summary[0].average || 0).toFixed(1),
        },
        page,
        pageSize,
      },
      timestamp: Date.now(),
    });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.post('/api/products/:id/reviews', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const productId = req.params.id;
    const { orderId, rating = 5, content = '', images = [] } = req.body;
    if (!orderId) return res.status(400).json({ code: 400, message: '缺少订单ID', data: null, timestamp: Date.now() });
    if (rating < 1 || rating > 5) return res.status(400).json({ code: 400, message: '评分必须在1-5之间', data: null, timestamp: Date.now() });

    const reviewId = generateId('rev_');
    await withTransaction(async (q) => {
      const orders = await q('SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = \'completed\'', [orderId, userId]);
      if (!orders.length) throw new Error('订单不存在或未完成');

      const items = await q(
        'SELECT * FROM order_items WHERE order_id = ? AND product_id = ? LIMIT 1',
        [orderId, productId]
      );
      if (!items.length) throw new Error('该订单未购买此商品');

      const existing = await q(
        'SELECT id FROM reviews WHERE order_id = ? AND product_id = ? AND user_id = ? LIMIT 1',
        [orderId, productId, userId]
      );
      if (existing.length) throw new Error('您已经评价过该商品');

      await q(
        'INSERT INTO reviews (id, order_id, product_id, user_id, rating, content, images, status) VALUES (?, ?, ?, ?, ?, ?, ?, \'pending\')',
        [reviewId, orderId, productId, userId, rating, content, JSON.stringify(images || [])]
      );
    });

    // 异步内容安全审核
    const checkStatus = await wechatContentCheck(content, images);
    if (checkStatus === 'approved') {
      await query('UPDATE reviews SET status = \'approved\' WHERE id = ?', [reviewId]);
      const stats = await query(
        'SELECT AVG(rating) as avg_rating, COUNT(*) as cnt FROM reviews WHERE product_id = ? AND status = \'approved\'',
        [productId]
      );
      await query(
        'UPDATE products SET rating = ?, review_count = ? WHERE id = ?',
        [Number(stats[0].avg_rating || rating).toFixed(2), Number(stats[0].cnt || 1), productId]
      );
    } else {
      await query('UPDATE reviews SET status = \'rejected\' WHERE id = ?', [reviewId]);
    }

    res.status(201).json({ code: 201, message: '评价已提交，审核后展示', data: { success: true }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 售后退款 ==========
app.post('/api/orders/:id/refund', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const orderId = req.params.id;
    const { type = 'refund', reason } = req.body;
    if (!reason) return res.status(400).json({ code: 400, message: '请填写退款原因', data: null, timestamp: Date.now() });

    await withTransaction(async (q) => {
      const orders = await q('SELECT * FROM orders WHERE id = ? AND user_id = ? FOR UPDATE', [orderId, userId]);
      if (!orders.length) throw new Error('订单不存在');
      const order = orders[0];
      if (!['paid','shipping','delivered','completed'].includes(order.status)) throw new Error('当前订单状态不允许申请售后');
      const existing = await q('SELECT id FROM refunds WHERE order_id = ? AND status IN (\'pending\',\'approved\') LIMIT 1', [orderId]);
      if (existing.length) throw new Error('该订单已有进行中的售后申请');

      const refundId = generateId('refund_');
      await q(
        'INSERT INTO refunds (id, order_id, user_id, type, reason, status, amount) VALUES (?, ?, ?, ?, ?, \'pending\', ?)',
        [refundId, orderId, userId, type, reason, order.total_amount]
      );
      await q('UPDATE orders SET status = \'refunding\' WHERE id = ?', [orderId]);
    });

    res.json({ code: 200, message: '售后申请已提交', data: { success: true }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.get('/api/refunds', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const rows = await query('SELECT * FROM refunds WHERE user_id = ? ORDER BY created_at DESC', [userId]);
    res.json({ code: 200, message: 'success', data: rows, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.post('/api/admin/refunds/:id/approve', async (req, res) => {
  try {
    const refundId = req.params.id;
    await withTransaction(async (q) => {
      const refunds = await q('SELECT * FROM refunds WHERE id = ? FOR UPDATE', [refundId]);
      if (!refunds.length) throw new Error('售后单不存在');
      const refund = refunds[0];
      if (refund.status !== 'pending') throw new Error('售后单已处理');

      const orders = await q('SELECT * FROM orders WHERE id = ? FOR UPDATE', [refund.order_id]);
      const order = orders[0];

      if (refund.type === 'return') {
        const items = await q('SELECT * FROM order_items WHERE order_id = ?', [refund.order_id]);
        for (const item of items) {
          await q('UPDATE products SET stock = stock + ? WHERE id = ?', [item.quantity, item.product_id]);
        }
      }

      await q('UPDATE refunds SET status = \'approved\' WHERE id = ?', [refundId]);
      await q('UPDATE orders SET status = \'refunded\' WHERE id = ?', [refund.order_id]);
      await q('UPDATE payments SET status = \'refunded\', updated_at = NOW() WHERE order_id = ? AND status IN (\'paid\',\'completed\')', [refund.order_id]);
    });
    res.json({ code: 200, message: '已同意退款', data: { success: true }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.post('/api/admin/refunds/:id/reject', async (req, res) => {
  try {
    const refundId = req.params.id;
    const { rejectReason } = req.body;
    await withTransaction(async (q) => {
      const refunds = await q('SELECT * FROM refunds WHERE id = ? FOR UPDATE', [refundId]);
      if (!refunds.length) throw new Error('售后单不存在');
      const refund = refunds[0];
      if (refund.status !== 'pending') throw new Error('售后单已处理');
      await q('UPDATE refunds SET status = \'rejected\', reject_reason = ? WHERE id = ?', [rejectReason || '', refundId]);
      await q('UPDATE orders SET status = \'completed\' WHERE id = ? AND status = \'refunding\'', [refund.order_id]);
    });
    res.json({ code: 200, message: '已拒绝退款', data: { success: true }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});


  // ========== 优惠券 ==========
async function validateAndApplyCoupon(couponCode, userId, subtotal, q = query) {
  if (!couponCode) return { discount: 0, userCouponId: null };
  const coupons = await q(
    `SELECT c.*, uc.id as user_coupon_id FROM coupons c
     LEFT JOIN user_coupons uc ON c.id = uc.coupon_id AND uc.user_id = ? AND uc.status = 'unused'
     WHERE c.code = ? AND c.status = 'active' AND (c.start_time IS NULL OR c.start_time <= NOW()) AND (c.end_time IS NULL OR c.end_time >= NOW())`,
    [userId, couponCode]
  );
  if (!coupons.length) throw new Error('优惠券不存在或不可用');
  const c = coupons[0];
  if (!c.user_coupon_id) throw new Error('您未领取该优惠券');
  if (Number(subtotal) < Number(c.min_order_amount)) throw new Error(`订单满 ${c.min_order_amount} 可用`);
  let discount = 0;
  if (c.type === 'fixed') discount = Number(c.value);
  else if (c.type === 'percent') discount = Number((subtotal * Number(c.value) / 100).toFixed(2));
  if (Number(c.max_discount) > 0) discount = Math.min(discount, Number(c.max_discount));
  discount = Math.min(discount, subtotal);
  return { discount, userCouponId: c.user_coupon_id };
}

app.get('/api/coupons', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    let claimed = [];
    if (userId) {
      const rows = await query('SELECT coupon_id FROM user_coupons WHERE user_id = ?', [userId]);
      claimed = rows.map((r) => r.coupon_id);
    }
    const rows = await query(
      `SELECT c.*, (c.total_count - COUNT(uc.id)) as remaining FROM coupons c
       LEFT JOIN user_coupons uc ON c.id = uc.coupon_id
       WHERE c.status = 'active' AND (c.start_time IS NULL OR c.start_time <= NOW()) AND (c.end_time IS NULL OR c.end_time >= NOW())
       GROUP BY c.id
       HAVING c.total_count = 0 OR remaining > 0
       ORDER BY c.created_at DESC`
    );
    res.json({
      code: 200,
      message: 'success',
      data: rows.map((r) => ({ ...r, claimed: claimed.includes(r.id) })),
      timestamp: Date.now(),
    });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.post('/api/coupons/:id/claim', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const couponId = req.params.id;
    await withTransaction(async (q) => {
      const coupons = await q(
        `SELECT c.*, COUNT(uc.id) as claimed_count FROM coupons c
         LEFT JOIN user_coupons uc ON c.id = uc.coupon_id
         WHERE c.id = ? AND c.status = 'active' AND (c.end_time IS NULL OR c.end_time >= NOW())
         GROUP BY c.id FOR UPDATE`,
        [couponId]
      );
      if (!coupons.length) throw new Error('优惠券不存在');
      const c = coupons[0];
      if (Number(c.total_count) > 0 && Number(c.claimed_count) >= Number(c.total_count)) throw new Error('优惠券已领完');
      const existing = await q('SELECT id FROM user_coupons WHERE user_id = ? AND coupon_id = ? LIMIT 1', [userId, couponId]);
      if (existing.length) throw new Error('您已领取过该优惠券');
      const id = generateId('uc_');
      await q('INSERT INTO user_coupons (id, user_id, coupon_id, status) VALUES (?, ?, ?, \'unused\')', [id, userId, couponId]);
    });
    res.json({ code: 200, message: '领取成功', data: { success: true }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.get('/api/user/coupons', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const rows = await query(
      `SELECT uc.id as user_coupon_id, uc.status, uc.obtained_at, c.* FROM user_coupons uc
       JOIN coupons c ON uc.coupon_id = c.id
       WHERE uc.user_id = ? AND uc.status = 'unused' AND (c.end_time IS NULL OR c.end_time >= NOW())
       ORDER BY uc.obtained_at DESC`,
      [userId]
    );
    res.json({ code: 200, message: 'success', data: rows, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 用户 ==========
app.post('/api/auth/login', async (req, res) => {
   try {
     const { phone, password } = req.body;
    const clientIp = req.headers['x-forwarded-for'] || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || '';
    const rows = await query('SELECT * FROM users WHERE phone = ? AND password = ?', [phone, password]);
    if (!rows.length) return res.status(401).json({ code: 401, message: '手机号或密码错误', data: null, timestamp: Date.now() });
    const u = rows[0];
    if (u.status === 'banned') {
      await query(
        'INSERT INTO user_ban_logs (user_id, phone, action, reason, operator, client_ip, user_agent) VALUES (?, ?, \'login_attempt\', ?, ?, ?, ?)',
        [u.id, phone, u.ban_reason || '账号已被禁用', 'system', clientIp, userAgent]
      );
      return res.status(403).json({
        code: 403, message: `该账号已被禁用。原因：${u.ban_reason || '违反平台规定'}${u.ban_until ? `，预计恢复时间：${new Date(u.ban_until).toLocaleString('zh-CN')}` : ''}`,
        data: { banReason: u.ban_reason, bannedAt: u.banned_at, banUntil: u.ban_until }, timestamp: Date.now()
      });
    }
    delete u.password;
    // 解码中文字段（数据库中存储的是双编码UTF-8）
    const user = {
      id: u.id,
      phone: u.phone,
      email: u.email || '',
      nickname: decodeBuffer(u.nickname) || '',
      avatar: u.avatar || '',
      gender: u.gender,
      birthday: u.birthday,
      points: Number(u.points) || 0,
      level: Number(u.level) || 1,
      status: u.status,
      created_at: u.created_at,
    };
    // 生成简单token（项目未使用完整JWT体系）
    const token = 'facai_token_' + Date.now() + '_' + u.id;
    res.json({ code: 200, message: '登录成功', data: { user, token }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

const codeStore = new Map();
const CODE_EXPIRE = 300;

function generateCode() { return String(Math.floor(100000 + Math.random() * 900000)); }

app.post('/api/auth/send-code', async (req, res) => {
  try {
    const { phone, type = 'register' } = req.body;
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) return res.status(400).json({ code: 400, message: '请输入正确的手机号', data: null, timestamp: Date.now() });
    const recent = codeStore.get(phone);
    if (recent && Date.now() - recent.sentAt < 60000) return res.status(429).json({ code: 429, message: '操作过于频繁，请60秒后重试', data: { retryAfter: Math.ceil((60000 - (Date.now() - recent.sentAt)) / 1000) }, timestamp: Date.now() });
    const code = generateCode();
    codeStore.set(phone, { code, sentAt: Date.now(), type, verified: false });
    console.log(`\n📱 [验证码] 手机号: ${phone} → 验证码: ${code} (有效期${CODE_EXPIRE}秒)\n`);
    if (process.env.SMS_PROVIDER === 'aliyun') {
      try {
        const smsRes = await sendSMSAliyun(phone, code, type);
        console.log(`📤 [阿里云短信] 发送成功: ${smsRes.BizId || 'OK'}`);
      } catch (smsErr) {
        console.error('❌ [阿里云短信] 发送失败:', smsErr.message);
        return res.status(500).json({ code: 500, message: '短信发送失败，请稍后重试', data: null, timestamp: Date.now() });
      }
    }
    const msg = process.env.SMS_PROVIDER === 'aliyun' ? '验证码已发送' : `演示模式：验证码为 ${code}`;
    res.json({ code: 200, message: msg, data: { success: true, message: msg, expireSeconds: CODE_EXPIRE, demoCode: process.env.SMS_PROVIDER !== 'aliyun' ? code : undefined }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

async function sendSMSAliyun(phone, code, type) {
  const crypto = await import('crypto');
  const accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID;
  const accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET;
  if (!accessKeyId || !accessKeySecret) throw new Error('未配置阿里云短信密钥');
  const params = new URLSearchParams({
    Action: 'SendSms', Format: 'JSON', Version: '2017-05-25',
    AccessKeyId: accessKeyId, SignatureMethod: 'HMAC-SHA1', SignatureVersion: '1.0',
    SignatureNonce: crypto.randomUUID(), Timestamp: new Date().toISOString().replace(/\.\d+Z/, 'Z'),
    PhoneNumbers: phone, SignName: process.env.ALIYUN_SIGN_NAME || '發財',
    TemplateCode: type === 'register' ? (process.env.ALIYUN_TEMPLATE_REGISTER || 'SMS_123456789') : (process.env.ALIYUN_TEMPLATE_LOGIN || 'SMS_123456790'),
    TemplateParam: JSON.stringify({ code }),
  });
  const stringToSign = 'POST&' + encodeURIComponent('/') + '&' + encodeURIComponent([...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&'));
  params.append('Signature', crypto.createHmac('sha1', accessKeySecret + '&').update(stringToSign).digest('base64'));
  const smsRes = await fetch('https://dysmsapi.aliyuncs.com/', { method: 'POST', body: params.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  return await smsRes.json();
}

app.post('/api/auth/verify-code', (req, res) => {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) return res.status(400).json({ code: 400, message: '参数不完整', data: null, timestamp: Date.now() });
    const record = codeStore.get(phone);
    if (!record) return res.status(400).json({ code: 400, message: '请先获取验证码', data: null, timestamp: Date.now() });
    if (Date.now() - record.sentAt > CODE_EXPIRE * 1000) { codeStore.delete(phone); return res.status(400).json({ code: 400, message: '验证码已过期，请重新获取', data: null, timestamp: Date.now() }); }
    if (String(record.code) !== String(code).trim()) return res.status(400).json({ code: 400, message: '验证码错误', data: null, timestamp: Date.now() });
    record.verified = true;
    res.json({ code: 200, message: '验证码正确', data: { success: true }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

setInterval(() => {
  const now = Date.now();
  for (const [key, val] of codeStore) { if (now - val.sentAt > CODE_EXPIRE * 1000) codeStore.delete(key); }
}, 30000);

app.post('/api/auth/register', async (req, res) => {
  try {
    const { phone, nickname, password, code } = req.body;
    const exists = await query('SELECT id FROM users WHERE phone = ?', [phone]);
    if (exists.length) return res.status(400).json({ code: 400, message: '该手机号已被注册', data: null, timestamp: Date.now() });
    if (code) {
      const record = codeStore.get(phone);
      if (!record || !record.verified) return res.status(400).json({ code: 400, message: '请先完成验证码验证', data: null, timestamp: Date.now() });
    }
    const id = `user_${Date.now()}`;
    await query('INSERT INTO users (id, phone, nickname, password) VALUES (?, ?, ?, ?)', [id, phone, nickname || ('用户' + phone.slice(-4)), password]);
    if (codeStore.has(phone)) codeStore.delete(phone);
    const rows = await query('SELECT * FROM users WHERE id = ?', [id]);
    const u = rows[0];
    delete u.password;
    console.log(`✅ 新用户注册: ${nickname || '用户'} (${phone})`);
    const token = 'facai_token_' + Date.now() + '_' + id;
    const user = {
      id: u.id,
      phone: u.phone,
      email: u.email || '',
      nickname: decodeBuffer(u.nickname) || '',
      avatar: u.avatar || '',
      gender: u.gender,
      birthday: u.birthday,
      points: Number(u.points) || 0,
      level: Number(u.level) || 1,
      status: u.status,
      created_at: u.created_at,
    };
    res.status(201).json({ code: 200, message: '注册成功', data: { user, token }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// 验证码一键登录/注册（小程序场景）
app.post('/api/auth/code-login', async (req, res) => {
  try {
    const { phone, code } = req.body;
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
      return res.status(400).json({ code: 400, message: '请输入正确的手机号', data: null, timestamp: Date.now() });
    }
    const record = codeStore.get(phone);
    if (!record || !record.verified) {
      return res.status(400).json({ code: 400, message: '请先完成验证码验证', data: null, timestamp: Date.now() });
    }

    let users = await query('SELECT * FROM users WHERE phone = ?', [phone]);
    let userId;
    if (!users.length) {
      userId = `user_${Date.now()}`;
      await query('INSERT INTO users (id, phone, nickname, password) VALUES (?, ?, ?, ?)', [
        userId,
        phone,
        `用户${phone.slice(-4)}`,
        crypto.randomBytes(16).toString('hex'),
      ]);
      users = await query('SELECT * FROM users WHERE id = ?', [userId]);
    }
    const u = users[0];
    userId = u.id;
    codeStore.delete(phone);

    const token = 'facai_token_' + Date.now() + '_' + userId;
    const user = {
      id: u.id,
      phone: u.phone,
      nickname: decodeBuffer(u.nickname) || '',
      avatar: u.avatar || '',
    };
    res.json({ code: 200, message: '登录成功', data: { user, token }, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 微信小程序登录
const wechatAccessToken = { value: null, expiresAt: 0 };

async function getWechatAccessToken() {
  const now = Date.now();
  if (wechatAccessToken.value && wechatAccessToken.expiresAt > now + 60000) return wechatAccessToken.value;
  const appid = process.env.WECHAT_MINIAPP_APPID;
  const secret = process.env.WECHAT_MINIAPP_SECRET;
  if (!appid || !secret) return null;
  const res = await fetch(`https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appid}&secret=${secret}`);
  const data = await res.json();
  if (!data.access_token) throw new Error('获取微信 access_token 失败: ' + JSON.stringify(data));
  wechatAccessToken.value = data.access_token;
  wechatAccessToken.expiresAt = now + (data.expires_in || 7200) * 1000;
  return data.access_token;
}

async function getWechatPhone(phoneCode) {
  const token = await getWechatAccessToken();
  if (!token) throw new Error('未配置微信小程序密钥，无法获取手机号');
  const res = await fetch('https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=' + token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: phoneCode }),
  });
  const data = await res.json();
  if (data.errcode !== 0 || !data.phone_info?.phoneNumber) throw new Error(data.errmsg || '获取手机号失败');
  return data.phone_info.phoneNumber;
}

async function wechatContentCheck(content, images = []) {
  const token = await getWechatAccessToken();
  if (!token) return 'approved';

  const textRes = await fetch('https://api.weixin.qq.com/wxa/msg_sec_check?access_token=' + token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: content || '' }),
  });
  const textData = await textRes.json();
  if (textData.errcode !== 0) return 'rejected';

  for (const img of images || []) {
    if (!img || !img.startsWith('http')) continue;
    const imgRes = await fetch('https://api.weixin.qq.com/wxa/img_sec_check?access_token=' + token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ media_url: img, media_type: 2 }),
    });
    const imgData = await imgRes.json();
    if (imgData.errcode !== 0) return 'rejected';
  }
  return 'approved';
}

app.post('/api/auth/wechat-login', async (req, res) => {
  try {
    const { code, phoneCode } = req.body;
    if (!code) return res.status(400).json({ code: 400, message: '缺少微信登录凭证', data: null, timestamp: Date.now() });
    const appid = process.env.WECHAT_MINIAPP_APPID;
    const secret = process.env.WECHAT_MINIAPP_SECRET;
    let openid, unionid;
    if (appid && secret) {
      const r = await fetch(`https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${secret}&js_code=${code}&grant_type=authorization_code`);
      const d = await r.json();
      if (d.errcode) throw new Error(d.errmsg);
      openid = d.openid;
      unionid = d.unionid;
    } else {
      openid = 'mock_openid_' + code.slice(0, 10);
    }

    let phone = null;
    if (phoneCode && appid && secret) {
      phone = await getWechatPhone(phoneCode);
    }

    let users = await query('SELECT * FROM users WHERE openid = ?', [openid]);
    if (!users.length && phone) users = await query('SELECT * FROM users WHERE phone = ?', [phone]);

    if (!users.length) {
      const userId = `user_${Date.now()}`;
      const placeholderPhone = phone || `wx_${openid.slice(-8)}`;
      await query('INSERT INTO users (id, phone, openid, unionid, nickname, password) VALUES (?, ?, ?, ?, ?, ?)', [
        userId,
        placeholderPhone,
        openid,
        unionid || null,
        '微信用户',
        crypto.randomBytes(16).toString('hex'),
      ]);
      users = await query('SELECT * FROM users WHERE id = ?', [userId]);
    } else {
      const u = users[0];
      if (openid && !u.openid) await query('UPDATE users SET openid = ?, unionid = ? WHERE id = ?', [openid, unionid || u.unionid, u.id]);
      if (phone && String(u.phone).startsWith('wx_')) await query('UPDATE users SET phone = ? WHERE id = ?', [phone, u.id]);
      users = await query('SELECT * FROM users WHERE id = ?', [u.id]);
    }

    const u = users[0];
    const token = 'facai_token_' + Date.now() + '_' + u.id;
    const user = {
      id: u.id,
      phone: u.phone,
      nickname: decodeBuffer(u.nickname) || '',
      avatar: u.avatar || '',
    };
    res.json({ code: 200, message: '登录成功', data: { user, token }, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// ========== 用户信息 ==========
app.get('/api/user/profile', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token || !token.startsWith('facai_token_')) {
      return res.status(401).json({ code: 401, message: '未登录', data: null, timestamp: Date.now() });
    }
    // 从token中提取userId
    const parts = token.split('_');
    const userId = parts.slice(3).join('_');
    const rows = await query('SELECT * FROM users WHERE id = ?', [userId]);
    if (!rows.length) return res.status(404).json({ code: 404, message: '用户不存在', data: null, timestamp: Date.now() });
    const u = rows[0];
    delete u.password;
    res.json({ code: 200, message: 'success', data: {
      id: u.id,
      phone: u.phone,
      email: u.email || '',
      nickname: decodeBuffer(u.nickname) || '',
      avatar: u.avatar || '',
      gender: u.gender,
      birthday: u.birthday,
      points: Number(u.points) || 0,
      level: Number(u.level) || 1,
      status: u.status,
      created_at: u.created_at,
    }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.put('/api/user/profile', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { nickname, avatar } = req.body;
    if (nickname !== undefined && (String(nickname).length > 20 || String(nickname).length < 1)) {
      return res.status(400).json({ code: 400, message: '昵称长度应在1-20位之间', data: null, timestamp: Date.now() });
    }
    await query('UPDATE users SET nickname = ?, avatar = ? WHERE id = ?', [nickname, avatar || '', userId]);
    res.json({ code: 200, message: '更新成功', data: { nickname, avatar }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.put('/api/user/phone', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { phone, code } = req.body;
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) return res.status(400).json({ code: 400, message: '请输入正确的手机号', data: null, timestamp: Date.now() });
    const record = codeStore.get(phone);
    if (!record || !record.verified) return res.status(400).json({ code: 400, message: '请先完成验证码验证', data: null, timestamp: Date.now() });
    if (String(record.code) !== String(code).trim()) return res.status(400).json({ code: 400, message: '验证码错误', data: null, timestamp: Date.now() });
    const existing = await query('SELECT id FROM users WHERE phone = ?', [phone]);
    if (existing.length) return res.status(400).json({ code: 400, message: '该手机号已被使用', data: null, timestamp: Date.now() });
    await query('UPDATE users SET phone = ? WHERE id = ?', [phone, userId]);
    codeStore.delete(phone);
    res.json({ code: 200, message: '手机号已更新', data: { phone }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 地址 ==========
app.get('/api/addresses/:userId', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC', [req.params.userId]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ========== 订单 ==========
app.get('/api/orders/my', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const status = req.query.status;
    let sql = 'SELECT * FROM orders WHERE user_id = ?';
    const params = [userId];
    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }
    sql += ' ORDER BY created_at DESC';
    const orders = await query(sql, params);
    const result = [];
    for (const o of orders) {
      let items = await query('SELECT * FROM order_items WHERE order_id = ?', [o.id]);
      items = items.map(item => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        productImage: item.product_image,
        selectedSize: item.selected_size,
        selectedColor: item.selected_color,
        quantity: Number(item.quantity) || 0,
        price: Number(item.price) || 0,
        subtotal: Number(item.subtotal) || 0,
      }));
      let shippingAddress = null;
      if (o.address_id) {
        const addrs = await query('SELECT * FROM addresses WHERE id = ?', [o.address_id]);
        shippingAddress = addrs[0] || null;
      }
      result.push({
        id: o.id,
        orderNo: o.order_no,
        userId: o.user_id,
        items,
        shippingAddress,
        paymentMethod: o.payment_method,
        subtotal: Number(o.subtotal) || 0,
        shippingFee: Number(o.shipping_fee) || 0,
        discount: Number(o.discount) || 0,
        totalAmount: Number(o.total_amount) || 0,
        status: o.status,
        trackingCompany: o.tracking_company,
        trackingNumber: o.tracking_number,
        remark: o.remark,
        createdAt: o.created_at,
        paidAt: o.paid_at,
        shippedAt: o.shipped_at,
      });
    }
    res.json({ code: 200, message: 'success', data: result, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.get('/api/orders/:orderId', async (req, res) => {
  try {
    const orders = await query('SELECT * FROM orders WHERE id = ? OR order_no = ?', [req.params.orderId, req.params.orderId]);
    if (!orders.length) return res.status(404).json({ error: '订单不存在' });
    const o = orders[0];
    let items = await query('SELECT * FROM order_items WHERE order_id = ?', [o.id]);
    // 转换订单项字段为驼峰格式和数字类型
    items = items.map(item => ({
      id: item.id,
      productId: item.product_id,
      productName: item.product_name,
      productImage: item.product_image,
      selectedSize: item.selected_size,
      selectedColor: item.selected_color,
      quantity: Number(item.quantity) || 0,
      price: Number(item.price) || 0,
      subtotal: Number(item.subtotal) || 0
    }));
    if (o.address_id) {
      const addrs = await query('SELECT * FROM addresses WHERE id = ?', [o.address_id]);
      o.shippingAddress = addrs[0] || null;
    }
    delete o.address_id;

    // 转换字段名为驼峰格式
    const orderResponse = {
      id: o.id,
      orderNo: o.order_no,
      userId: o.user_id,
      items,
      shippingAddress: o.shippingAddress,
      paymentMethod: o.payment_method,
      subtotal: Number(o.subtotal) || 0,
      shippingFee: Number(o.shipping_fee) || 0,
      discount: Number(o.discount) || 0,
      totalAmount: Number(o.total_amount) || 0,
      status: o.status,
      createdAt: o.created_at,
      paidAt: o.paid_at
    };
    res.json(orderResponse);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/orders/user/:userId', async (req, res) => {
  try {
    const orders = await query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.params.userId]);
    const result = [];
    for (const o of orders) {
      let items = await query('SELECT * FROM order_items WHERE order_id = ?', [o.id]);
      // 转换订单项字段为驼峰格式和数字类型
      items = items.map(item => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        productImage: item.product_image,
        selectedSize: item.selected_size,
        selectedColor: item.selected_color,
        quantity: Number(item.quantity) || 0,
        price: Number(item.price) || 0,
        subtotal: Number(item.subtotal) || 0
      }));
      // 转换字段名为驼峰格式
      result.push({
        id: o.id,
        orderNo: o.order_no,
        userId: o.user_id,
        items,
        paymentMethod: o.payment_method,
        subtotal: Number(o.subtotal) || 0,
        shippingFee: Number(o.shipping_fee) || 0,
        discount: Number(o.discount) || 0,
        totalAmount: Number(o.total_amount) || 0,
        status: o.status,
        createdAt: o.created_at,
        paidAt: o.paid_at
      });
    }
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

const FREE_SHIPPING_THRESHOLD = parseFloat(process.env.FREE_SHIPPING_THRESHOLD || '199');
const SHIPPING_FEE = parseFloat(process.env.SHIPPING_FEE || '12');

async function withTransaction(fn) {
  const conn = await pool.getConnection();
  await conn.beginTransaction();
  const txQuery = (sql, params = []) => conn.execute(sql, params).then(([rows]) => rows);
  try {
    const result = await fn(txQuery);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

app.post('/api/orders', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { cartItemIds, addressId, paymentMethod = 'wechat', remark = '', couponCode } = req.body;
    if (!Array.isArray(cartItemIds) || cartItemIds.length === 0) {
      return res.status(400).json({ code: 400, message: '请选择结算商品', data: null, timestamp: Date.now() });
    }

    const order = await withTransaction(async (q) => {
      // 1. 读取购物车条目并关联商品实时信息
      const placeholders = cartItemIds.map(() => '?').join(',');
      const cartItems = await q(
        `SELECT c.*, p.name as product_name, p.price as product_price, p.stock as product_stock,
                p.status as product_status, p.images as product_images
         FROM cart c LEFT JOIN products p ON c.product_id = p.id
         WHERE c.id IN (${placeholders}) AND c.user_id = ?`,
        [...cartItemIds, userId]
      );

      if (!cartItems.length) throw new Error('结算商品不存在或已失效');
      if (cartItems.length !== cartItemIds.length) throw new Error('部分结算商品已失效');

      // 2. 校验商品状态、库存并计算金额
      let subtotal = 0;
      const orderItems = [];
      for (const item of cartItems) {
        if (item.product_status !== 1) throw new Error(`商品「${item.name || item.product_name}」已下架`);
        if (item.quantity <= 0) throw new Error(`商品数量无效`);
        if (item.product_stock < item.quantity) {
          throw new Error(`「${item.name || item.product_name}」库存不足，当前库存 ${item.product_stock}`);
        }
        const price = Number(item.product_price);
        const itemSubtotal = Number((price * item.quantity).toFixed(2));
        subtotal = Number((subtotal + itemSubtotal).toFixed(2));
        orderItems.push({
          productId: item.product_id,
          productName: item.name || item.product_name,
          productImage: item.image || parseJSON(item.product_images)[0] || '',
          selectedSize: item.selected_size || '',
          selectedColor: item.selected_color || '',
          quantity: item.quantity,
          price,
          subtotal: itemSubtotal,
        });
      }

      // 3. 运费与优惠
      const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
      const { discount, userCouponId } = await validateAndApplyCoupon(couponCode, userId, subtotal, q);
      const totalAmount = Number((subtotal + shippingFee - discount).toFixed(2));

      // 4. 写入订单
      const orderId = `order_${Date.now()}`;
      const orderNo = `FC${Date.now()}`;
      await q(
        'INSERT INTO orders (id, order_no, user_id, payment_method, subtotal, shipping_fee, discount, total_amount, status, address_id, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [orderId, orderNo, userId, paymentMethod, subtotal, shippingFee, discount, totalAmount, 'pending', addressId || null, remark]
      );

      // 5. 标记优惠券已使用
      if (userCouponId) {
        await q('UPDATE user_coupons SET status = \'used\', used_time = NOW(), order_id = ? WHERE id = ?', [orderId, userCouponId]);
      }

      // 5. 写入订单明细并扣减库存（原子性）
      for (const item of orderItems) {
        await q(
          'INSERT INTO order_items (order_id, product_id, product_name, product_image, selected_size, selected_color, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [orderId, item.productId, item.productName, item.productImage, item.selectedSize, item.selectedColor, item.quantity, item.price, item.subtotal]
        );
        const stockRes = await q(
          'UPDATE products SET stock = stock - ?, sales = sales + ? WHERE id = ? AND stock >= ?',
          [item.quantity, item.quantity, item.productId, item.quantity]
        );
        if (stockRes.affectedRows === 0) throw new Error(`「${item.productName}」扣减库存失败，可能库存不足`);
      }

      // 6. 清空已结算购物车
      await q(`DELETE FROM cart WHERE id IN (${placeholders}) AND user_id = ?`, [...cartItemIds, userId]);

      const rows = await q('SELECT * FROM orders WHERE id = ?', [orderId]);
      return { ...rows[0], items: orderItems };
    });

    res.status(201).json({
      id: order.id,
      orderNo: order.order_no,
      userId: order.user_id,
      paymentMethod: order.payment_method,
      subtotal: Number(order.subtotal) || 0,
      shippingFee: Number(order.shipping_fee) || 0,
      discount: Number(order.discount) || 0,
      totalAmount: Number(order.total_amount) || 0,
      status: order.status,
      remark: order.remark,
      createdAt: order.created_at,
      items: order.items,
    });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

app.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['paid','shipping','delivered','completed','cancelled','refunding','refunded'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: '无效的状态值' });
    const updateFields = { status };
    if (status === 'paid') {
      // 转换为 MySQL datetime 格式 (YYYY-MM-DD HH:mm:ss)
      const now = new Date();
      const mysqlDatetime = now.getFullYear() + '-' +
        String(now.getMonth() + 1).padStart(2, '0') + '-' +
        String(now.getDate()).padStart(2, '0') + ' ' +
        String(now.getHours()).padStart(2, '0') + ':' +
        String(now.getMinutes()).padStart(2, '0') + ':' +
        String(now.getSeconds()).padStart(2, '0');
      updateFields.paid_at = mysqlDatetime;
    }
    const setClause = Object.keys(updateFields).map(k => `${k.replace(/([A-Z])/g,'_$1').toLowerCase()} = ?`).join(', ');
    await query(`UPDATE orders SET ${setClause} WHERE id = ?`, [...Object.values(updateFields), req.params.id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    const orderId = req.params.id;
    const orders = await query('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!orders.length) return res.status(404).json({ error: '订单不存在' });

    await query('DELETE FROM order_items WHERE order_id = ?', [orderId]);
    await query('DELETE FROM orders WHERE id = ?', [orderId]);

    res.json({ success: true, message: '订单已删除' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

const AUTO_COMPLETE_DAYS = parseInt(process.env.AUTO_COMPLETE_DAYS || '7', 10);

// 用户取消订单（仅待付款）
app.post('/api/orders/:id/cancel', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const orderId = req.params.id;

    await withTransaction(async (q) => {
      const rows = await q('SELECT * FROM orders WHERE id = ? AND user_id = ? FOR UPDATE', [orderId, userId]);
      if (!rows.length) throw new Error('订单不存在');
      const order = rows[0];
      if (order.status !== 'pending') throw new Error('当前订单状态不允许取消');

      // 恢复库存
      const items = await q('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
      for (const item of items) {
        await q('UPDATE products SET stock = stock + ? WHERE id = ?', [item.quantity, item.product_id]);
      }

      // 关闭待支付单
      await q('UPDATE payments SET status = \'cancelled\', cancelled_at = NOW() WHERE order_id = ? AND status IN (\'pending\',\'processing\')', [orderId]);

      // 标记订单取消
      await q('UPDATE orders SET status = \'cancelled\', cancelled_at = NOW() WHERE id = ?', [orderId]);
    });

    res.json({ code: 200, message: '订单已取消', data: { status: 'cancelled' }, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 用户确认收货
app.post('/api/orders/:id/confirm-receipt', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const orderId = req.params.id;

    const rows = await query('SELECT * FROM orders WHERE id = ? AND user_id = ?', [orderId, userId]);
    if (!rows.length) return res.status(404).json({ code: 404, message: '订单不存在', data: null, timestamp: Date.now() });
    if (rows[0].status !== 'shipping') return res.status(400).json({ code: 400, message: '订单未发货，无法确认收货', data: null, timestamp: Date.now() });

    await query('UPDATE orders SET status = \'completed\', completed_at = NOW() WHERE id = ?', [orderId]);
    res.json({ code: 200, message: '已确认收货', data: { status: 'completed' }, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 自动确认收货任务（已发货 N 天未确认）
async function processAutoCompleteOrders() {
  try {
    const [result] = await pool.execute(
      'UPDATE orders SET status = \'completed\', completed_at = NOW() WHERE status = \'shipping\' AND shipped_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
      [AUTO_COMPLETE_DAYS]
    );
    if (result.affectedRows) console.log(`[auto-complete] completed ${result.affectedRows} orders`);
  } catch (e) {
    console.error('[auto-complete job]', e.message);
  }
}
setInterval(processAutoCompleteOrders, 3600000); // 每小时检查一次

// ========== 购物车 ==========
function getCurrentUserId(req) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token || !token.startsWith('facai_token_')) return null;
  const parts = token.split('_');
  // token 格式: facai_token_<timestamp>_<userId>，userId 本身可能包含下划线
  return parts.slice(3).join('_');
}

// 保留旧命名以兼容已有调用
function getCartUserId(req) {
  return getCurrentUserId(req) || 'guest';
}

function generateId(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

app.get('/api/cart', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    if (!userId) return res.json({ code: 200, message: 'success', data: { items: [] }, timestamp: Date.now() });
    const items = await query('SELECT c.*, p.stock as product_stock, p.status as product_status FROM cart c LEFT JOIN products p ON c.product_id = p.id WHERE c.user_id = ? ORDER BY c.created_at DESC', [userId]);
    items.forEach(item => { item.name = fixDoubleEncoded(item.name); item.selected_color = fixDoubleEncoded(item.selected_color); item.selected_size = fixDoubleEncoded(item.selected_size); });
    res.json({ code: 200, message: 'success', data: { items }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.post('/api/cart', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    const { productId, quantity = 1, selectedSize = '', selectedColor = '', skuId } = req.body;
    const products = await query('SELECT id, name, price, images FROM products WHERE id = ? AND status = 1', [productId]);
    if (!products.length) return res.status(404).json({ code: 404, message: '商品不存在或已下架', data: null, timestamp: Date.now() });
    const product = products[0];
    const images = parseJSON(product.images);
    const cartId = generateId('cart_');
    await query(
      'INSERT INTO cart (id, user_id, product_id, name, image, price, selected_size, selected_color, quantity, sku_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [cartId, userId, productId, product.name, Array.isArray(images) ? (images[0] || '') : '', product.price, selectedSize, selectedColor, quantity, skuId || null]
    );
    res.json({ code: 200, message: 'success', data: { id: cartId }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.put('/api/cart/:id', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    const { quantity, selected } = req.body;
    if (quantity !== undefined && quantity < 1) return res.status(400).json({ code: 400, message: '数量必须大于0', data: null, timestamp: Date.now() });
    const updates = [];
    const params = [];
    if (quantity !== undefined) { updates.push('quantity = ?'); params.push(quantity); }
    if (selected !== undefined) { updates.push('selected = ?'); params.push(selected ? 1 : 0); }
    if (!updates.length) return res.status(400).json({ code: 400, message: '无更新内容', data: null, timestamp: Date.now() });
    params.push(req.params.id, userId);
    const result = await query(`UPDATE cart SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ code: 404, message: '购物车项不存在', data: null, timestamp: Date.now() });
    res.json({ code: 200, message: 'success', data: null, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.delete('/api/cart/:id', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    await query('DELETE FROM cart WHERE id = ? AND user_id = ?', [req.params.id, userId]);
    res.json({ code: 200, message: 'success', data: null, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.delete('/api/cart', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    await query('DELETE FROM cart WHERE user_id = ?', [userId]);
    res.json({ code: 200, message: 'success', data: null, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 评论 ==========
app.get('/api/reviews', async (req, res) => {
  try {
    const { productId, pageSize = 10 } = req.query;
    if (!productId) return res.json({ code: 200, message: 'success', data: { list: [], pagination: { current: 1, pageSize: Number(pageSize), total: 0, totalPages: 0 } }, timestamp: Date.now() });
    const items = await query(
      `SELECT r.*, u.nickname, u.avatar FROM reviews r LEFT JOIN users u ON r.user_id = u.id WHERE r.product_id = ? AND r.status = 'approved' ORDER BY r.created_at DESC LIMIT ${Number(pageSize)}`,
      [productId]
    );
    items.forEach(item => { item.content = fixDoubleEncoded(item.content); item.nickname = fixDoubleEncoded(item.nickname); });
    res.json({ code: 200, message: 'success', data: { list: items, pagination: { current: 1, pageSize: Number(pageSize), total: items.length, totalPages: 1 } }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 收货地址 ==========
app.get('/api/addresses', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    const items = await query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [userId]);
    items.forEach(item => { item.receiver_name = fixDoubleEncoded(item.receiver_name); item.province = fixDoubleEncoded(item.province); item.city = fixDoubleEncoded(item.city); item.district = fixDoubleEncoded(item.district); item.detail_address = fixDoubleEncoded(item.detail_address); item.full_address = fixDoubleEncoded(item.full_address); });
    res.json({ code: 200, message: 'success', data: items, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.post('/api/addresses', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { receiver_name, phone, province, city, district, detail_address, is_default } = req.body;
    if (is_default) await query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    const addrId = generateId('addr_');
    await query(
      'INSERT INTO addresses (id, user_id, receiver_name, phone, province, city, district, detail_address, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [addrId, userId, receiver_name, phone, province, city, district, detail_address, is_default ? 1 : 0]
    );
    res.json({ code: 200, message: 'success', data: { id: addrId }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.put('/api/addresses/:id', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { receiver_name, phone, province, city, district, detail_address, is_default } = req.body;
    if (is_default) await query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    await query(
      'UPDATE addresses SET receiver_name = ?, phone = ?, province = ?, city = ?, district = ?, detail_address = ?, is_default = ? WHERE id = ? AND user_id = ?',
      [receiver_name, phone, province, city, district, detail_address, is_default ? 1 : 0, req.params.id, userId]
    );
    res.json({ code: 200, message: 'success', data: null, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

app.delete('/api/addresses/:id', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    await query('DELETE FROM addresses WHERE id = ? AND user_id = ?', [req.params.id, userId]);
    res.json({ code: 200, message: 'success', data: null, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// ========== 优惠券 ==========
app.get('/api/coupons/mine', async (req, res) => {
  try {
    const userId = getCartUserId(req);
    const { status } = req.query || {};
    let sql = `SELECT uc.*, c.code, c.name, c.type, c.value, c.min_order_amount, c.max_discount, c.start_time, c.end_time FROM user_coupons uc JOIN coupons c ON uc.coupon_id = c.id WHERE uc.user_id = ?`;
    const params = [userId];
    if (status) { sql += ' AND uc.status = ?'; params.push(status); }
    sql += ' ORDER BY uc.obtained_at DESC';
    const items = await query(sql, params);
    items.forEach(item => { item.name = fixDoubleEncoded(item.name); });
    res.json({ code: 200, message: 'success', data: { list: items }, timestamp: Date.now() });
  } catch (e) { res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() }); }
});

// 初始化消息通知服务
initNotificationService(app);

// ==================== Admin 管理后台接口 ====================

// 管理员认证中间件（简化版：检查 session 或 header）
function adminAuth(req, res, next) {
  // 生产环境应使用更严格的认证机制
  next();
}

// GET /api/admin/stats - 仪表盘统计
app.get('/api/admin/stats', async (req, res) => {
  try {
    const [ordersResult, usersResult, productsResult] = await Promise.all([
      pool.query('SELECT COUNT(*) as total, SUM(total_amount) as revenue FROM orders WHERE status != "cancelled"'),
      pool.query('SELECT COUNT(*) as total FROM users'),
      pool.query('SELECT COUNT(*) as total FROM products')
    ]);

    const stats = {
      totalOrders: Number(ordersResult[0][0]?.total || 0),
      totalRevenue: Number(ordersResult[0][0]?.revenue || 0),
      totalUsers: Number(usersResult[0][0]?.total || 0),
      totalProducts: Number(productsResult[0][0]?.total || 0),
    };

    // 最近订单
    const recentOrders = await pool.query(
      'SELECT id, order_no, customer_name, total_amount, status, created_at FROM orders ORDER BY created_at DESC LIMIT 5'
    );
    stats.recentOrders = recentOrders[0].map(row => ({
      id: row.id,
      orderNo: row.order_no,
      customer: decodeBuffer(row.customer_name) || '未知客户',
      total: Number(row.total_amount || 0),
      status: row.status,
      createdAt: row.created_at?.toISOString?.() || String(row.created_at)
    }));

    res.json({ code: 200, message: 'success', data: stats, timestamp: Date.now() });
  } catch (e) {
    console.error('Admin stats error:', e);
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// GET /api/admin/orders - 订单列表
app.get('/api/admin/orders', async (req, res) => {
  try {
    let sql = 'SELECT * FROM orders';
    const conditions = [];
    const params = [];

    if (req.query.status && req.query.status !== 'all') {
      conditions.push('status = ?');
      params.push(req.query.status);
    }
    if (req.query.keyword) {
      conditions.push('(order_no LIKE ? OR customer_name LIKE ? OR phone LIKE ?)');
      params.push(`%${req.query.keyword}%`, `%${req.query.keyword}%`, `%${req.query.keyword}%`);
    }
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY created_at DESC';

    const [rows] = await pool.query(sql, params);
    const orders = rows.map(row => ({
      id: row.id,
      orderNo: row.order_no,
      customer: decodeBuffer(row.customer_name) || '未知',
      phone: decodeBuffer(row.phone) || '',
      items: JSON.parse(row.items_json || '[]'),
      total: Number(row.total_amount || 0),
      status: row.status,
      paymentMethod: row.payment_method,
      trackingCompany: row.tracking_company,
      trackingNumber: row.tracking_number,
      shippedAt: row.shipped_at?.toISOString?.() || String(row.shipped_at || ''),
      createdAt: row.created_at?.toISOString?.() || String(row.created_at || '')
    }));

    // 前端期望直接返回数组
    res.json({ code: 200, message: 'success', data: orders, timestamp: Date.now() });
  } catch (e) {
    console.error('Admin orders error:', e);
    res.status(500).json({ code: 500, message: e.message, data: [], timestamp: Date.now() });
  }
});

// PATCH /api/admin/orders/:id/ship - 发货
app.patch('/api/admin/orders/:id/ship', async (req, res) => {
  try {
    const { trackingCompany, trackingNumber } = req.body;
    if (!trackingCompany || !trackingNumber) {
      return res.status(400).json({ code: 400, message: '请填写物流信息', data: null, timestamp: Date.now() });
    }

    await pool.query(
      'UPDATE orders SET status = \'shipping\', tracking_company = ?, tracking_number = ?, shipped_at = NOW() WHERE id = ?',
      [trackingCompany, trackingNumber, req.params.id]
    );

    res.json({ code: 200, message: '发货成功', data: null, timestamp: Date.now() });
  } catch (e) {
    console.error('Ship order error:', e);
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// GET /api/admin/users - 用户列表
app.get('/api/admin/users', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, nickname, email, phone, avatar, status, created_at FROM users ORDER BY created_at DESC LIMIT 50'
    );
    const users = rows.map(row => ({
      id: row.id,
      nickname: decodeBuffer(row.nickname) || '',
      email: decodeBuffer(row.email) || '',
      phone: row.phone || '',
      avatar: row.avatar,
      status: row.status,
      createdAt: row.created_at?.toISOString?.() || String(row.created_at || '')
    }));
    res.json({ code: 200, message: 'success', data: users, timestamp: Date.now() });
  } catch (e) {
    console.error('Admin users error:', e);
    res.status(500).json({ code: 500, message: e.message, data: [], timestamp: Date.now() });
  }
});

// PUT /api/admin/users/:id/status - 封禁/解封用户
app.put('/api/admin/users/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['active', 'banned'].includes(status)) {
      return res.status(400).json({ code: 400, message: '无效状态', data: null, timestamp: Date.now() });
    }
    await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ code: 200, message: '操作成功', data: null, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// GET /api/admin/products - 商品列表（管理）
app.get('/api/admin/products', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM products ORDER BY created_at DESC LIMIT 50'
    );
    const products = rows.map(row => ({
      id: row.id,
      name: decodeBuffer(row.name) || '',
      price: Number(row.price || 0),
      originalPrice: Number(row.original_price || 0),
      image: row.image_url,
      category: decodeBuffer(row.category) || '',
      stock: Number(row.stock || 0),
      sales: Number(row.sales || 0),
      rating: Number(row.rating || 0),
      status: row.status,
      createdAt: row.created_at?.toISOString?.() || ''
    }));
    res.json({ code: 200, message: 'success', data: products, timestamp: Date.now() });
  } catch (e) {
    console.error('Admin products error:', e);
    res.status(500).json({ code: 500, message: e.message, data: [], timestamp: Date.now() });
  }
});

// ========== 订阅管理 ==========

// 前台订阅接口（公开）
app.post('/api/subscriptions', async (req, res) => {
  try {
    const { email, source = 'footer' } = req.body;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ code: 400, message: '请输入有效的邮箱地址', data: null, timestamp: Date.now() });
    }
    const existing = await query('SELECT id FROM subscriptions WHERE email = ?', [email]);
    if (existing.length && existing[0].status === 'active') {
      return res.status(409).json({ code: 409, message: '该邮箱已订阅', data: null, timestamp: Date.now() });
    }
    // 如果之前退订过，重新激活
    if (existing.length) {
      await query("UPDATE subscriptions SET status='active', source=?, subscribed_at=NOW(), unsubscribed_at=NULL WHERE email=?", [source, email]);
      const rows = await query('SELECT * FROM subscriptions WHERE email = ?', [email]);
      return res.json({ code: 200, message: '订阅成功（重新激活）', data: { id: rows[0].id, email: rows[0].email }, timestamp: Date.now() });
    }
    const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ip = req.headers['x-forwarded-for'] || req.ip || '';
    await query(
      'INSERT INTO subscriptions (id, email, source, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)',
      [id, email, source, ip, req.headers['user-agent'] || '']
    );
    console.log(`📧 新订阅: ${email} (${source})`);
    res.status(201).json({ code: 200, message: '订阅成功', data: { id, email }, timestamp: Date.now() });
  } catch (e) {
    console.error('订阅失败:', e);
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 管理端：获取订阅列表
app.get('/api/admin/subscriptions', async (req, res) => {
  try {
    let sql = 'SELECT * FROM subscriptions WHERE 1=1';
    const params = [];
    const { status, keyword } = req.query;
    if (status && status !== 'all') { sql += ' AND status = ?'; params.push(status); }
    if (keyword) { sql += ' AND email LIKE ?'; params.push(`%${keyword}%`); }
    sql += ' ORDER BY subscribed_at DESC';
    const [rows] = await pool.query(sql, params);
    const subs = rows.map(row => ({
      id: row.id,
      email: row.email,
      status: row.status,
      source: row.source,
      subscribedAt: row.subscribed_at?.toISOString?.() || String(row.subscribed_at),
      unsubscribedAt: row.unsubscribed_at?.toISOString?.() || (row.unsubscribed_at ? String(row.unsubscribed_at) : undefined),
      openRate: row.open_count > 0 ? Math.round((row.open_count / Math.max(row.open_count + row.click_count, 1)) * 100) : 0,
      clickRate: row.click_count > 0 ? Math.round((row.click_count / Math.max(row.open_count + row.click_count, 1)) * 100) : 0,
      ipAddress: row.ip_address,
      openCount: Number(row.open_count) || 0,
      clickCount: Number(row.click_count) || 0,
    }));
    // 统计数据
    const [stats] = await pool.query(
      "SELECT COUNT(*) as total, SUM(CASE WHEN subscribed_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN 1 ELSE 0 END) as thisMonth, SUM(CASE WHEN status='unsubscribed' OR status='bounced' THEN 1 ELSE 0 END) as unsubscribed FROM subscriptions"
    );
    const totalStats = stats[0];
    res.json({
      code: 200, message: 'success',
      data: {
        list: subs,
        stats: {
          totalSubscriptions: Number(totalStats.total || 0),
          thisMonthNew: Number(totalStats.thisMonth || 0),
          unsubscribeRate: totalStats.total > 0 ? ((Number(totalStats.unsubscribed || 0) / Number(totalStats.total)) * 100).toFixed(1) : '0',
        }
      },
      timestamp: Date.now()
    });
  } catch (e) {
    console.error('Admin subscriptions error:', e);
    res.status(500).json({ code: 500, message: e.message, data: [], timestamp: Date.now() });
  }
});

// 管理端：删除订阅
app.delete('/api/admin/subscriptions/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM subscriptions WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ code: 404, message: '记录不存在', data: null, timestamp: Date.now() });
    console.log(`🗑️ 删除订阅: ${req.params.id}`);
    res.json({ code: 200, message: '删除成功', data: null, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 管理端：更新订阅状态
app.patch('/api/admin/subscriptions/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['active', 'unsubscribed', 'bounced'].includes(status)) {
      return res.status(400).json({ code: 400, message: '无效的状态值', data: null, timestamp: Date.now() });
    }
    const updates = { status };
    if (status === 'unsubscribed') updates.unsubscribed_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    if (status === 'active') updates.unsubscribed_at = null;
    const setClause = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    await query(`UPDATE subscriptions SET ${setClause} WHERE id = ?`, [...Object.values(updates), req.params.id]);
    res.json({ code: 200, message: '状态更新成功', data: null, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// ========== 快递物流查询（快递100） ==========
const COMPANY_CODE_MAP = {
  '顺丰速运': 'shunfeng',
  '顺丰': 'shunfeng',
  '圆通速递': 'yuantong',
  '圆通': 'yuantong',
  '中通快递': 'zhongtong',
  '中通': 'zhongtong',
  '申通快递': 'shentong',
  '申通': 'shentong',
  '韵达速递': 'yunda',
  '韵达': 'yunda',
  'EMS': 'ems',
  '邮政快递': 'ems',
  '京东物流': 'jd',
  '京东': 'jd',
  '德邦快递': 'debangkuaidi',
  '德邦': 'debangkuaidi',
  '极兔速递': 'jtexpress',
  '极兔': 'jtexpress',
  '菜鸟': 'cainiao',
  '丹鸟': 'cainiao',
};

function generateMockExpressTimeline(trackingNumber) {
  const now = new Date();
  const steps = [
    { status: '已签收', description: '您的快件已签收，感谢您使用我们的服务', time: new Date(now.getTime() - 1 * 60 * 60 * 1000) },
    { status: '派送中', description: '快递员正在为您派件', time: new Date(now.getTime() - 4 * 60 * 60 * 1000) },
    { status: '运输中', description: '快件已到达【同城分拨中心】', time: new Date(now.getTime() - 12 * 60 * 60 * 1000) },
    { status: '运输中', description: '快件已从【发货地转运中心】发出', time: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    { status: '已揽件', description: '包裹已揽收', time: new Date(now.getTime() - 28 * 60 * 60 * 1000) },
  ];
  return steps.map((s, i) => ({
    time: s.time.toISOString(),
    context: s.description,
    ftime: s.time.toISOString(),
    status: s.status,
  }));
}

app.get('/api/express/:orderId/track', async (req, res) => {
  try {
    const orderId = req.params.orderId;
    const orders = await query('SELECT tracking_company, tracking_number FROM orders WHERE id = ? OR order_no = ?', [orderId, orderId]);
    if (!orders.length) return res.status(404).json({ code: 404, message: '订单不存在', data: null, timestamp: Date.now() });
    const { tracking_company, tracking_number } = orders[0];
    if (!tracking_company || !tracking_number) {
      return res.status(200).json({ code: 200, message: 'success', data: { company: '', number: '', status: 'none', list: [] }, timestamp: Date.now() });
    }

    const customer = process.env.KUAIDI100_CUSTOMER;
    const key = process.env.KUAIDI100_KEY;
    const company = COMPANY_CODE_MAP[tracking_company] || '';

    // 未配置快递100或无法识别物流公司时返回 mock 轨迹，方便联调
    if (!customer || !key || !company) {
      return res.json({
        code: 200,
        message: 'success',
        data: {
          company: tracking_company,
          number: tracking_number,
          status: 'mock',
          list: generateMockExpressTimeline(tracking_number),
        },
        timestamp: Date.now(),
      });
    }

    const param = JSON.stringify({ com: company, num: tracking_number, phone: req.query.phone || '' });
    const sign = crypto.createHash('md5').update(param + key + customer).digest('hex').toUpperCase();
    const body = new URLSearchParams({ customer, sign, param });
    const kuaidiRes = await fetch('https://poll.kuaidi100.com/poll/query.do', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const result = await kuaidiRes.json();
    if (result.status !== '200' && result.message) {
      return res.status(400).json({ code: 400, message: result.message, data: result, timestamp: Date.now() });
    }

    res.json({
      code: 200,
      message: 'success',
      data: {
        company: tracking_company,
        number: tracking_number,
        status: result.state || '0',
        list: (result.data || []).map(item => ({
          time: item.time,
          context: item.context,
          ftime: item.ftime,
          status: item.status,
        })),
      },
      timestamp: Date.now(),
    });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// ========== 支付模块 ==========
const PAYMENT_TIMEOUT_SECONDS = parseInt(process.env.PAYMENT_TIMEOUT_SECONDS || '300', 10);
const WECHAT_PAY_MCHID = process.env.WECHAT_PAY_MCHID || '';
const WECHAT_PAY_APPID = process.env.WECHAT_PAY_APPID || '';
const WECHAT_PAY_APIV3_KEY = process.env.WECHAT_PAY_APIV3_KEY || '';
const ALIPAY_APP_ID = process.env.ALIPAY_APP_ID || '';
const ALIPAY_PRIVATE_KEY = process.env.ALIPAY_PRIVATE_KEY || '';

function isWechatPayConfigured() {
  return !!(WECHAT_PAY_MCHID && WECHAT_PAY_APPID && WECHAT_PAY_APIV3_KEY);
}

function isAlipayConfigured() {
  return !!(ALIPAY_APP_ID && ALIPAY_PRIVATE_KEY);
}

function generateIdempotencyKey(orderId, channel, userId) {
  return crypto.createHash('sha256').update(`${orderId}:${channel}:${userId}`).digest('hex');
}

function getClientIP(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    req.ip ||
    ''
  );
}

async function createPaymentLog(paymentId, event, status, request, response, message = '') {
  try {
    await query(
      'INSERT INTO payment_logs (payment_id, event, status, request, response, message) VALUES (?, ?, ?, ?, ?, ?)',
      [paymentId, event, status, JSON.stringify(request || {}), JSON.stringify(response || {}), message]
    );
  } catch (e) {
    console.error('[payment log error]', e.message);
  }
}

async function buildWechatPayParams(payment) {
  // TODO: 真实环境调用微信统一下单接口获取 prepay_id 并签名
  const nonceStr = crypto.randomBytes(16).toString('hex');
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const prepayId = `mock_${payment.id}_${Date.now()}`;
  return {
    appId: WECHAT_PAY_APPID || 'wx_mock_appid',
    timeStamp,
    nonceStr,
    package: `prepay_id=${prepayId}`,
    signType: 'RSA',
    paySign: 'mock_pay_sign_' + Date.now(),
  };
}

async function buildAlipayParams(payment) {
  // TODO: 真实环境调用支付宝 SDK 生成 orderStr
  return {
    tradeNo: payment.third_party_no,
    orderStr: 'mock_alipay_order_str_' + payment.id,
  };
}

async function createPaymentRecord(orderId, userId, amount, channel, bankCardId, clientIp) {
  // 校验订单
  const orders = await query('SELECT * FROM orders WHERE id = ? AND user_id = ?', [orderId, userId]);
  if (!orders.length) throw new Error('订单不存在');
  const order = orders[0];
  if (order.status !== 'pending') throw new Error('订单状态不允许支付');
  const expected = Number(order.total_amount);
  if (Math.abs(expected - Number(amount)) > 0.01) throw new Error('支付金额与订单金额不符');

  const idempotencyKey = generateIdempotencyKey(orderId, channel, userId);

  // 检查是否存在未过期且未完成的支付单
  const existing = await query(
    'SELECT * FROM payments WHERE idempotency_key = ? AND status IN (\'pending\',\'processing\') ORDER BY created_at DESC LIMIT 1',
    [idempotencyKey]
  );
  if (existing.length) {
    const p = existing[0];
    if (new Date(p.expired_at) > new Date()) {
      return p;
    }
  }

  // 已有成功支付则禁止重复支付
  const successPayments = await query(
    'SELECT id FROM payments WHERE order_id = ? AND channel = ? AND status = \'success\' LIMIT 1',
    [orderId, channel]
  );
  if (successPayments.length) throw new Error('该订单已支付成功');

  const paymentId = generateId('pay_');
  const thirdPartyNo = `${channel}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

  await query(
    'INSERT INTO payments (id, order_id, user_id, amount, channel, bank_card_id, status, third_party_no, idempotency_key, client_ip, expired_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))',
    [paymentId, orderId, userId, amount, channel, bankCardId || null, 'pending', thirdPartyNo, idempotencyKey, clientIp, PAYMENT_TIMEOUT_SECONDS]
  );

  const rows = await query('SELECT * FROM payments WHERE id = ?', [paymentId]);
  return rows[0];
}

// 获取/初始化用户银行卡
async function getUserBankCards(userId) {
  let cards = await query('SELECT * FROM user_bank_cards WHERE user_id = ? ORDER BY is_default DESC, created_at DESC', [userId]);
  if (!cards.length) {
    const defaults = [
      { bank: '工商银行', type: 'debit', mask: '**** 8888' },
      { bank: '招商银行', type: 'credit', mask: '**** 6666' },
      { bank: '建设银行', type: 'debit', mask: '**** 9999' },
    ];
    for (let i = 0; i < defaults.length; i++) {
      const c = defaults[i];
      await query(
        'INSERT INTO user_bank_cards (id, user_id, bank_name, card_type, card_no_mask, is_default) VALUES (?, ?, ?, ?, ?, ?)',
        [generateId('card_'), userId, c.bank, c.type, c.mask, i === 0 ? 1 : 0]
      );
    }
    cards = await query('SELECT * FROM user_bank_cards WHERE user_id = ? ORDER BY is_default DESC, created_at DESC', [userId]);
  }
  return cards;
}

// 银行卡列表
app.get('/api/payments/bank-cards', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const cards = await getUserBankCards(userId);
    res.json({ code: 200, message: 'success', data: cards, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 创建支付单
app.post('/api/payments/create', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { orderId, channel, bankCardId } = req.body;
    if (!orderId || !['wechat', 'alipay'].includes(channel)) {
      return res.status(400).json({ code: 400, message: '参数错误', data: null, timestamp: Date.now() });
    }

    const payment = await createPaymentRecord(orderId, userId, req.body.amount, channel, bankCardId, getClientIP(req));
    const payParams = channel === 'wechat' ? await buildWechatPayParams(payment) : await buildAlipayParams(payment);

    await query('UPDATE payments SET third_party_params = ? WHERE id = ?', [JSON.stringify(payParams), payment.id]);
    await createPaymentLog(payment.id, 'create', payment.status, req.body, { payParams }, '创建支付单');

    res.json({
      code: 200,
      message: 'success',
      data: {
        paymentId: payment.id,
        channel,
        amount: Number(payment.amount),
        status: payment.status,
        expiredAt: payment.expired_at,
        payParams,
        mock: channel === 'wechat' ? !isWechatPayConfigured() : !isAlipayConfigured(),
      },
      timestamp: Date.now(),
    });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 查询支付状态
app.get('/api/payments/:paymentId/status', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const rows = await query('SELECT * FROM payments WHERE id = ? AND user_id = ?', [req.params.paymentId, userId]);
    if (!rows.length) return res.status(404).json({ code: 404, message: '支付单不存在', data: null, timestamp: Date.now() });
    const p = rows[0];
    res.json({
      code: 200,
      message: 'success',
      data: {
        paymentId: p.id,
        orderId: p.order_id,
        channel: p.channel,
        amount: Number(p.amount),
        status: p.status,
        expiredAt: p.expired_at,
        paidAt: p.paid_at,
      },
      timestamp: Date.now(),
    });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 取消支付
app.post('/api/payments/:paymentId/cancel', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const rows = await query('SELECT * FROM payments WHERE id = ? AND user_id = ?', [req.params.paymentId, userId]);
    if (!rows.length) return res.status(404).json({ code: 404, message: '支付单不存在', data: null, timestamp: Date.now() });
    const p = rows[0];
    if (!['pending', 'processing'].includes(p.status)) {
      return res.status(400).json({ code: 400, message: '当前状态不可取消', data: null, timestamp: Date.now() });
    }
    await query('UPDATE payments SET status = \'cancelled\', cancelled_at = NOW() WHERE id = ?', [p.id]);
    await createPaymentLog(p.id, 'cancel', 'cancelled', req.body, {}, '用户取消支付');
    res.json({ code: 200, message: '已取消', data: { status: 'cancelled' }, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 模拟支付结果（测试/联调用）
app.post('/api/payments/:paymentId/mock-result', async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    if (!userId) return res.status(401).json({ code: 401, message: '请先登录', data: null, timestamp: Date.now() });
    const { result } = req.body; // success | fail | cancel
    const rows = await query('SELECT * FROM payments WHERE id = ? AND user_id = ?', [req.params.paymentId, userId]);
    if (!rows.length) return res.status(404).json({ code: 404, message: '支付单不存在', data: null, timestamp: Date.now() });
    const p = rows[0];

    let status = 'failed';
    if (result === 'success') status = 'success';
    else if (result === 'cancel') status = 'cancelled';

    await query('UPDATE payments SET status = ? WHERE id = ?', [status, p.id]);

    if (status === 'success') {
      await query('UPDATE orders SET status = \'paid\', paid_at = NOW() WHERE id = ?', [p.order_id]);
      await query('UPDATE payments SET paid_at = NOW() WHERE id = ?', [p.id]);
    }

    await createPaymentLog(p.id, 'mock-result', status, req.body, { result }, '模拟支付结果');
    res.json({ code: 200, message: 'success', data: { status }, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ code: 500, message: e.message, data: null, timestamp: Date.now() });
  }
});

// 微信支付回调
app.post('/api/payments/wechat/notify', async (req, res) => {
  try {
    // TODO: 真实环境验证微信签名、解密回调数据
    const { paymentId, status } = req.body;
    if (!paymentId) return res.status(400).end('fail');
    const rows = await query('SELECT * FROM payments WHERE id = ?', [paymentId]);
    if (!rows.length) return res.status(404).end('fail');
    const p = rows[0];
    if (status === 'success') {
      await query('UPDATE payments SET status = \'success\', paid_at = NOW() WHERE id = ?', [p.id]);
      await query('UPDATE orders SET status = \'paid\', paid_at = NOW() WHERE id = ?', [p.order_id]);
    } else if (status === 'fail') {
      await query('UPDATE payments SET status = \'failed\' WHERE id = ?', [p.id]);
    }
    await createPaymentLog(p.id, 'notify', status, req.body, {}, '微信支付回调');
    res.end('success');
  } catch (e) {
    console.error('[wechat notify]', e.message);
    res.end('fail');
  }
});

// 支付宝回调
app.post('/api/payments/alipay/notify', async (req, res) => {
  try {
    // TODO: 真实环境验证支付宝签名
    const { out_trade_no, trade_status } = req.body;
    const rows = await query('SELECT * FROM payments WHERE third_party_no = ?', [out_trade_no]);
    if (!rows.length) return res.status(404).send('fail');
    const p = rows[0];
    if (trade_status === 'TRADE_SUCCESS' || trade_status === 'TRADE_FINISHED') {
      await query('UPDATE payments SET status = \'success\', paid_at = NOW() WHERE id = ?', [p.id]);
      await query('UPDATE orders SET status = \'paid\', paid_at = NOW() WHERE id = ?', [p.order_id]);
    } else if (trade_status === 'TRADE_CLOSED') {
      await query('UPDATE payments SET status = \'cancelled\' WHERE id = ?', [p.id]);
    }
    await createPaymentLog(p.id, 'notify', trade_status, req.body, {}, '支付宝回调');
    res.send('success');
  } catch (e) {
    console.error('[alipay notify]', e.message);
    res.send('fail');
  }
});

// 支付超时处理任务
async function processPaymentTimeouts() {
  try {
    const rows = await query(
      'SELECT id FROM payments WHERE status IN (\'pending\',\'processing\') AND expired_at < NOW()'
    );
    for (const r of rows) {
      await query('UPDATE payments SET status = \'timeout\' WHERE id = ?', [r.id]);
      await createPaymentLog(r.id, 'timeout', 'timeout', {}, {}, '支付超时自动关闭');
    }
    if (rows.length) console.log(`[payment timeout] closed ${rows.length} payments`);
  } catch (e) {
    console.error('[payment timeout job]', e.message);
  }
}
setInterval(processPaymentTimeouts, 60000);

app.listen(PORT, () => {
  console.log(`\n🚀 發財API服务器运行在 http://localhost:${PORT}`);
  console.log(`📦 数据库: ${process.env.DB_NAME}@${process.env.DB_HOST}:${process.env.DB_PORT}\n`);
});
