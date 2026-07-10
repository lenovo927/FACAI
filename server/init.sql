SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS facai_db DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE facai_db;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  icon VARCHAR(50) DEFAULT '',
  parent_id VARCHAR(50) DEFAULT NULL,
  sort_order INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  original_price DECIMAL(10,2),
  images TEXT NOT NULL,
  category_id VARCHAR(50) NOT NULL,
  sizes TEXT NOT NULL,
  stock INT DEFAULT 0,
  sales INT DEFAULT 0,
  rating DECIMAL(2,1) DEFAULT 5.0,
  review_count INT DEFAULT 0,
  tags TEXT,
  status TINYINT DEFAULT 1 COMMENT '1=上架 0=下架',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_colors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id VARCHAR(50) NOT NULL,
  color_name VARCHAR(30) NOT NULL,
  color_hex VARCHAR(20) NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  INDEX idx_product_color (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(50) PRIMARY KEY,
  phone VARCHAR(20) UNIQUE NOT NULL,
  openid VARCHAR(100) UNIQUE,
  unionid VARCHAR(100),
  email VARCHAR(100),
  nickname VARCHAR(50) NOT NULL,
  avatar VARCHAR(500),
  password VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('active','banned') NOT NULL DEFAULT 'active',
  ban_reason VARCHAR(500) DEFAULT NULL,
  banned_at DATETIME DEFAULT NULL,
  banned_by VARCHAR(50) DEFAULT NULL,
  ban_until DATETIME DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_ban_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  action ENUM('ban','unban') NOT NULL,
  reason VARCHAR(500),
  operator VARCHAR(50) NOT NULL COMMENT '操作人',
  client_ip VARCHAR(45) COMMENT '客户端IP',
  user_agent TEXT COMMENT '用户代理',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS addresses (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  receiver_name VARCHAR(50) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  province VARCHAR(50) NOT NULL,
  city VARCHAR(50) NOT NULL,
  district VARCHAR(50) NOT NULL,
  detail_address VARCHAR(255) NOT NULL,
  is_default TINYINT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(50) PRIMARY KEY,
  order_no VARCHAR(50) UNIQUE NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  payment_method ENUM('wechat','alipay','bank_card') DEFAULT 'alipay',
  subtotal DECIMAL(10,2) NOT NULL,
  shipping_fee DECIMAL(10,2) DEFAULT 0,
  discount DECIMAL(10,2) DEFAULT 0,
  total_amount DECIMAL(10,2) NOT NULL,
  status ENUM('pending','paid','shipping','delivered','completed','cancelled','refunding','refunded') DEFAULT 'pending',
  address_id VARCHAR(50),
  tracking_company VARCHAR(100) COMMENT '物流公司',
  tracking_number VARCHAR(100) COMMENT '快递单号',
  remark VARCHAR(500) DEFAULT '' COMMENT '订单备注',
  paid_at DATETIME,
  shipped_at DATETIME COMMENT '发货时间',
  completed_at DATETIME COMMENT '确认收货时间',
  cancelled_at DATETIME COMMENT '取消时间',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (address_id) REFERENCES addresses(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL,
  product_id VARCHAR(50) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  product_image VARCHAR(500),
  selected_size VARCHAR(20),
  selected_color VARCHAR(30),
  quantity INT NOT NULL DEFAULT 1,
  price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_order_items (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  product_id VARCHAR(50) NOT NULL,
  name VARCHAR(200) NOT NULL,
  image VARCHAR(500),
  price DECIMAL(10,2) NOT NULL,
  selected_size VARCHAR(20),
  selected_color VARCHAR(30),
  quantity INT NOT NULL DEFAULT 1,
  selected TINYINT DEFAULT 1,
  sku_id VARCHAR(50),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  INDEX idx_cart_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL,
  product_id VARCHAR(50) NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  rating INT NOT NULL DEFAULT 5,
  content TEXT,
  images TEXT,
  status ENUM('pending','approved','rejected') DEFAULT 'pending',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_reviews_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
  id VARCHAR(50) PRIMARY KEY,
  code VARCHAR(50) UNIQUE,
  name VARCHAR(100) NOT NULL,
  type ENUM('percent','fixed') NOT NULL DEFAULT 'fixed',
  value DECIMAL(10,2) NOT NULL,
  min_order_amount DECIMAL(10,2) DEFAULT 0,
  max_discount DECIMAL(10,2) DEFAULT 0,
  start_time DATETIME,
  end_time DATETIME,
  total_count INT DEFAULT 0,
  status ENUM('active','inactive') DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_coupons (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  coupon_id VARCHAR(50) NOT NULL,
  status ENUM('unused','used','expired') DEFAULT 'unused',
  used_time DATETIME,
  order_id VARCHAR(50),
  obtained_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
  INDEX idx_user_coupons (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refunds (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  type ENUM('refund','return') NOT NULL DEFAULT 'refund',
  reason VARCHAR(500) NOT NULL,
  status ENUM('pending','approved','rejected','completed') DEFAULT 'pending',
  amount DECIMAL(10,2) NOT NULL,
  reject_reason VARCHAR(500),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_refunds_user (user_id),
  INDEX idx_refunds_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscriptions (
  id VARCHAR(50) PRIMARY KEY,
  email VARCHAR(100) NOT NULL,
  status ENUM('active','unsubscribed','bounced') DEFAULT 'active',
  source VARCHAR(50) DEFAULT 'footer',
  ip_address VARCHAR(45),
  user_agent TEXT,
  open_count INT DEFAULT 0,
  click_count INT DEFAULT 0,
  subscribed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  unsubscribed_at DATETIME,
  INDEX idx_subscriptions_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_bank_cards (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  bank_name VARCHAR(100) NOT NULL COMMENT '银行名称',
  card_type ENUM('debit','credit') NOT NULL DEFAULT 'debit' COMMENT '借记卡/信用卡',
  card_no_mask VARCHAR(50) NOT NULL COMMENT '脱敏卡号，如 ****1234',
  is_default TINYINT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_bank_cards (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL COMMENT '商城订单号',
  user_id VARCHAR(50) NOT NULL,
  amount DECIMAL(10,2) NOT NULL COMMENT '支付金额',
  channel ENUM('wechat','alipay') NOT NULL COMMENT '支付渠道',
  bank_card_id VARCHAR(50) DEFAULT NULL COMMENT '微信支付时选用的银行卡',
  status ENUM('pending','processing','success','failed','cancelled','timeout') DEFAULT 'pending',
  third_party_no VARCHAR(100) DEFAULT NULL COMMENT '第三方支付单号',
  third_party_params TEXT COMMENT '第三方支付参数（JSON）',
  idempotency_key VARCHAR(64) NOT NULL COMMENT '幂等键',
  client_ip VARCHAR(45) DEFAULT NULL,
  paid_at DATETIME DEFAULT NULL,
  cancelled_at DATETIME DEFAULT NULL,
  expired_at DATETIME DEFAULT NULL COMMENT '支付超时时间',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (bank_card_id) REFERENCES user_bank_cards(id) ON DELETE SET NULL,
  UNIQUE KEY uk_idempotency (idempotency_key),
  INDEX idx_payments_order (order_id),
  INDEX idx_payments_user (user_id),
  INDEX idx_payments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_id VARCHAR(50) NOT NULL,
  event VARCHAR(50) NOT NULL COMMENT '事件: create|query|notify|cancel|timeout|mock',
  status VARCHAR(50) DEFAULT NULL,
  request TEXT COMMENT '请求日志（JSON）',
  response TEXT COMMENT '响应日志（JSON）',
  message VARCHAR(500) DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_payment_logs_payment (payment_id),
  INDEX idx_payment_logs_event (event)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO categories (id, name, icon, parent_id, sort_order) VALUES
('cat_all', '全部', 'Grid3X3', NULL, 0),
('cat_outerwear', '外套', 'Shirt', NULL, 1),
('cat_tops', '上装', 'Shirt', NULL, 2),
('cat_bottoms', '下装', 'Scissors', NULL, 3),
('cat_dress', '连衣裙', 'Heart', NULL, 4),
('cat_knitwear', '针织', 'Snowflake', NULL, 5),
('cat_accessories', '配饰', 'Gem', NULL, 6),
('cat_coat', '大衣', 'Cloud', 'cat_outerwear', 1),
('cat_jacket', '夹克', 'Wind', 'cat_outerwear', 2),
('cat_blazer', '西装', 'Briefcase', 'cat_outerwear', 3);

INSERT INTO products (id, name, description, price, original_price, images, category_id, sizes, stock, sales, rating, review_count, tags, status, created_at) VALUES
('prod_001', '丝绸光泽西装外套', '采用高档桑蚕丝面料混纺，光泽感十足，剪裁修身利落。适合商务会议、正式晚宴及重要场合穿着。内衬采用透气面料，四季可穿。', 1299.00, 1899.00, '[\"https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800&h=800&fit=crop&auto=format&q=80\",\"https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1593030761757-71fae45fa0e7?w=800&h=800&fit=crop\"]', 'cat_blazer', '[\"XS\",\"S\",\"M\",\"L\",\"XL\"]', 156, 892, 4.8, 234, '[\"商务\",\"正装\",\"桑蚕丝\",\"修身\",\"光泽感\"]', 1, '2025-01-15 10:00:00'),
('prod_002', '羊绒高领针织衫', '100%纯羊绒材质，源自内蒙古优质牧场。柔软亲肤，保暖性极佳，轻盈无负担。高领设计优雅百搭，是秋冬衣橱必备单品。', 899.00, NULL, '[\"https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_knitwear', '[\"S\",\"M\",\"L\",\"XL\"]', 89, 1245, 4.9, 567, '[\"羊绒\",\"保暖\",\"高领\",\"基础款\",\"秋冬必备\"]', 1, '2025-02-20 14:30:00'),
('prod_003', '真丝印花连衣裙', '进口100%桑蚕丝面料，手感丝滑细腻。原创水墨印花图案，融合东方美学与现代剪裁。A字版型修饰身形，适合多种场合。', 1599.00, 2199.00, '[\"https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800&h=800&fit=crop&auto=format&q=80\",\"https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=800&h=800&fit=crop\"]', 'cat_dress', '[\"XS\",\"S\",\"M\",\"L\"]', 67, 456, 4.7, 189, '[\"真丝\",\"印花\",\"连衣裙\",\"东方美学\",\"宴会\"]', 1, '2025-03-05 09:15:00'),
('prod_004', '羊毛双面呢大衣', '澳洲进口美利奴羊毛双面呢面料，正反两面均可穿着。经典廓形设计，简约大气。手工缝制细节考究，彰显品质生活态度。', 2499.00, 3299.00, '[\"https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&h=800&fit=crop&auto=format&q=80\",\"https://images.unsplash.com/photo-1548624313-0396c75e4b1a?w=800&h=800&fit=crop\"]', 'cat_coat', '[\"S\",\"M\",\"L\",\"XL\",\"XXL\"]', 43, 678, 4.9, 312, '[\"羊毛\",\"双面呢\",\"大衣\",\"冬季\",\"高端\"]', 1, '2025-01-28 16:45:00'),
('prod_005', '休闲牛仔夹克', '精选优质丹宁布料，经过水洗做旧处理呈现复古质感。宽松版型舒适自在，多口袋设计实用性强。男女同款，街头潮流必备。', 699.00, NULL, '[\"https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_jacket', '[\"S\",\"M\",\"L\",\"XL\",\"XXL\"]', 234, 1567, 4.6, 445, '[\"牛仔\",\"夹克\",\"休闲\",\"复古\",\"街头风\"]', 1, '2025-02-10 11:20:00'),
('prod_006', '蕾丝拼接衬衫', '精致蕾丝与纯棉面料巧妙拼接，柔美中不失干练。立领设计修饰颈部线条，袖口蕾丝细节增添女性魅力。职场通勤或约会皆宜。', 599.00, 799.00, '[\"https://images.unsplash.com/photo-1598554747436-c9293d6a588f?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1598554747436-c9293d6a588f?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_tops', '[\"XS\",\"S\",\"M\",\"L\"]', 178, 934, 4.7, 278, '[\"蕾丝\",\"衬衫\",\"通勤\",\"优雅\",\"女性化\"]', 1, '2025-03-12 08:30:00'),
('prod_007', '高腰阔腿裤', '垂坠感极佳的西装面料，高腰设计拉长腿部比例。阔腿裤型走路带风，气场全开。侧边隐形拉链设计，平整美观。', 799.00, NULL, '[\"https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_bottoms', '[\"XS\",\"S\",\"M\",\"L\",\"XL\"]', 145, 1123, 4.8, 389, '[\"阔腿裤\",\"高腰\",\"西装面料\",\"显瘦\",\"职场\"]', 1, '2025-02-25 13:50:00'),
('prod_008', '珍珠装饰手拿包', '进口小牛皮搭配手工珍珠点缀，奢华而不张扬。内部多隔层设计实用，可拆卸肩带支持多种背法。晚宴派对点睛之选。', 1299.00, 1699.00, '[\"https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_accessories', '[\"均码\"]', 56, 345, 4.9, 156, '[\"手拿包\",\"珍珠\",\"真皮\",\"晚宴\",\"奢华\"]', 1, '2025-03-18 15:10:00'),
('prod_009', 'V领羊毛针织衫', '新西兰美丽诺羊毛材质，亲肤透气不扎身。经典V领修饰脸型，落肩袖设计慵懒随性。春秋单穿，冬季内搭皆宜。', 759.00, 999.00, '[\"https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_knitwear', '[\"S\",\"M\",\"L\",\"XL\"]', 112, 876, 4.7, 267, '[\"羊毛\",\"V领\",\"针织衫\",\"百搭\",\"春秋\"]', 1, '2025-02-08 10:25:00'),
('prod_010', '缎面吊带裙', '重磅醋酸缎面面料，如丝绸般的光泽感。细吊带展现优美肩颈线条，高开叉设计隐约性感。适合夏日派对或度假穿搭。', 1199.00, NULL, '[\"https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800&h=800&fit=crop&auto=format&q=80&sat=-100\"]', 'cat_dress', '[\"XS\",\"S\",\"M\",\"L\"]', 78, 567, 4.8, 198, '[\"缎面\",\"吊带裙\",\"性感\",\"派对\",\"度假\"]', 1, '2025-03-22 09:40:00'),
('prod_011', '工装风休闲外套', '耐磨棉质斜纹布，多口袋功能性设计。oversize版型潮流感十足，可调节袖口和下摆。适合日常休闲及户外活动。', 899.00, 1199.00, '[\"https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&h=800&fit=crop&sat=-50\",\"https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&h=800&fit=crop&auto=format&q=80&sat=-50\"]', 'cat_jacket', '[\"M\",\"L\",\"XL\",\"XXL\"]', 167, 1234, 4.6, 367, '[\"工装\",\"外套\",\"休闲\",\"机能风\",\"多口袋\"]', 1, '2025-01-20 14:15:00'),
('prod_012', '真丝围巾', '16姆米100%桑蚕丝斜纹绸，触感柔滑如水。手工卷边工艺精致考究。多用途可作围巾、发带、束腰带，一物多用。', 499.00, 699.00, '[\"https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=800&h=800&fit=crop\",\"https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=800&h=800&fit=crop&auto=format&q=80\"]', 'cat_accessories', '[\"均码\"]', 198, 1456, 4.8, 423, '[\"真丝\",\"围巾\",\"多功能\",\"送礼\",\"百搭\"]', 1, '2025-02-14 11:35:00');

INSERT INTO product_colors (product_id, color_name, color_hex) VALUES
('prod_001', '黑色', '#1A1A1A'), ('prod_001', '藏青', '#2C3E50'), ('prod_001', '酒红', '#722F37'),
('prod_002', '米白', '#F5F5DC'), ('prod_002', '驼色', '#C19A6B'), ('prod_002', '灰色', '#808080'),
('prod_003', '墨绿', '#2F4F4F'), ('prod_003', '黛蓝', '#4682B4'), ('prod_003', '藕粉', '#ECC6C6'),
('prod_004', '驼色', '#C19A6B'), ('prod_004', '黑色', '#1A1A1A'), ('prod_004', '灰色', '#696969'),
('prod_005', '浅蓝', '#87CEEB'), ('prod_005', '深蓝', '#000080'), ('prod_005', '黑色', '#1A1A1A'),
('prod_006', '白色', '#FFFFFF'), ('prod_006', '淡粉', '#FFB6C1'), ('prod_006', '米色', '#F5DEB3'),
('prod_007', '黑色', '#1A1A1A'), ('prod_007', '白色', '#F5F5F5'), ('prod_007', '卡其', '#D2B48C'),
('prod_008', '香槟金', '#C9A96E'), ('prod_008', '黑色', '#1A1A1A'), ('prod_008', '酒红', '#722F37'),
('prod_009', '燕麦色', '#D2B48C'), ('prod_009', '雾霾蓝', '#B0C4DE'), ('prod_009', '森林绿', '#228B22'),
('prod_010', '香槟金', '#C9A96E'), ('prod_010', '黑色', '#1A1A1A'), ('prod_010', '银色', '#C0C0C0'),
('prod_011', '军绿色', '#556B2F'), ('prod_011', '卡其色', '#D2B48C'), ('prod_011', '黑色', '#1A1A1A'),
('prod_012', '印花', '#FF69B4'), ('prod_012', '纯色', '#DC143C'), ('prod_012', '渐变', '#9370DB');

INSERT INTO coupons (id, code, name, type, value, min_order_amount, max_discount, start_time, end_time, total_count, status, created_at) VALUES
('coupon_001', 'NEW100', '新用户立减100元', 'fixed', 100.00, 500.00, 100.00, '2025-01-01 00:00:00', '2030-12-31 23:59:59', 1000, 'active', '2025-01-01 00:00:00'),
('coupon_002', 'VIP85', '会员85折', 'percent', 15.00, 0, 300.00, '2025-01-01 00:00:00', '2030-12-31 23:59:59', 500, 'active', '2025-01-01 00:00:00'),
('coupon_003', 'SHIP0', '免运费券', 'fixed', 12.00, 199.00, 12.00, '2025-01-01 00:00:00', '2030-12-31 23:59:59', 2000, 'active', '2025-01-01 00:00:00');

--- 测试数据已清理，用户、地址、订单数据由业务接口产生
