-- ============================================================
-- 發財电商系统 - 消息通知模块 Database Schema
-- 版本: 2.0 Message Module
-- 说明: 短信/邮件/站内信完整数据结构
-- ============================================================

SET NAMES utf8mb4;

-- ----------------------------
-- 1. 消息模板表（短信/邮件/站内信通用）
-- ----------------------------
CREATE TABLE IF NOT EXISTS message_templates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    template_code VARCHAR(50) UNIQUE NOT NULL COMMENT '模板编码',
    template_name VARCHAR(100) NOT NULL COMMENT '模板名称',
    channel ENUM('sms', 'email', 'in_app', 'push') NOT NULL COMMENT '通道类型',
    template_type ENUM('verify_code', 'order_status', 'marketing', 'system', 'reminder')
        NOT NULL DEFAULT 'system' COMMENT '模板类型',

    -- 模板内容
    subject VARCHAR(200) COMMENT '标题/主题(邮件/站内信用)',
    content TEXT NOT NULL COMMENT '模板内容(支持变量替换)',
    variables JSON COMMENT '变量定义 [{"name":"code","label":"验证码","required":true}]',

    -- 渠道配置
    sms_sign_name VARCHAR(50) COMMENT '短信签名(仅SMS)',
    sms_template_code VARCHAR(50) COMMENT '阿里云短信模板Code(仅SMS)',

    -- 状态与限制
    status ENUM('draft', 'active', 'paused', 'disabled') DEFAULT 'draft' COMMENT '状态',
    is_default TINYINT DEFAULT 0 COMMENT '是否默认模板',
    send_limit INT DEFAULT 0 COMMENT '每日发送限制(0=不限制)',
    cooldown_seconds INT DEFAULT 60 COMMENT '冷却时间(秒)',

    -- 统计
    total_sent INT DEFAULT 0 COMMENT '总发送次数',
    success_count INT DEFAULT 0 COMMENT '成功次数',
    fail_count INT DEFAULT 0 COMMENT '失败次数',

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_channel (channel),
    INDEX idx_type (template_type),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='消息模板表';

-- ----------------------------
-- 2. 站内信表
-- ----------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL COMMENT '接收用户ID',
    notification_type ENUM('system', 'order', 'promotion', 'activity', 'reminder', 'private')
        NOT NULL DEFAULT 'system' COMMENT '通知类型',

    -- 内容
    title VARCHAR(200) NOT NULL COMMENT '标题',
    content TEXT COMMENT '内容(RichText)',
    summary VARCHAR(500) COMMENT '摘要(列表显示)',
    image_url VARCHAR(500) COMMENT '封面图/图标',
    link_url VARCHAR(500) COMMENT '跳转链接',
    link_type ENUM('none', 'order_detail', 'product', 'page', 'external')
        DEFAULT 'none' COMMENT '链接类型',

    -- 关联数据
    related_type VARCHAR(50) COMMENT '关联类型(order/product/activity)',
    related_id VARCHAR(50) COMMENT '关联ID',

    -- 状态
    is_read TINYINT DEFAULT 0 COMMENT '是否已读 0未读 1已读',
    read_at DATETIME COMMENT '阅读时间',

    -- 发送信息
    sender_id VARCHAR(50) COMMENT '发送者ID(system/user)',
    sender_name VARCHAR(100) COMMENT '发送者名称',
    sender_avatar VARCHAR(500) COMMENT '发送者头像',

    -- 过期时间
    expire_at DATETIME COMMENT '过期时间(NULL=永不过期)',

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_read (user_id, is_read, created_at DESC),
    INDEX idx_user_unread (user_id, is_read),
    INDEX idx_type (notification_type),
    INDEX idx_created (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='站内信表';

-- ----------------------------
-- 3. 短信发送记录表
-- ----------------------------
CREATE TABLE IF NOT EXISTS sms_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    -- 接收方
    phone VARCHAR(20) NOT NULL COMMENT '手机号',
    user_id VARCHAR(50) COMMENT '用户ID(已注册用户)',

    -- 消息内容
    template_id INT COMMENT '使用的模板ID',
    template_code VARCHAR(50) COMMENT '模板编码',
    content VARCHAR(500) NOT NULL COMMENT '发送内容',

    -- 发送结果
    status ENUM('pending', 'sent', 'delivered', 'failed', 'unknown')
        DEFAULT 'pending' COMMENT '发送状态',
    provider VARCHAR(50) DEFAULT 'aliyun' COMMENT '服务商(aliyun/tencent/custom)',
    message_id VARCHAR(100) COMMENT '服务商返回的消息ID',
    error_code VARCHAR(50) COMMENT '错误码',
    error_message VARCHAR(500) COMMENT '错误信息',

    -- 费用
    fee DECIMAL(10,4) DEFAULT 0.0000 COMMENT '费用(元)',

    -- 时间戳
    sent_at DATETIME COMMENT '实际发送时间',
    delivered_at DATETIME COMMENT '送达时间',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (template_id) REFERENCES message_templates(id) ON DELETE SET NULL,
    INDEX idx_phone (phone),
    INDEX idx_user_id (user_id),
    INDEX idx_status (status),
    INDEX idx_created (created_at DESC),
    INDEX idx_message_id (message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='短信发送日志';

-- ----------------------------
-- 4. 邮件发送记录表
-- ----------------------------
CREATE TABLE IF NOT EXISTS email_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    -- 收件方
    email VARCHAR(200) NOT NULL COMMENT '邮箱地址',
    user_id VARCHAR(50) COMMENT '用户ID',
    recipient_name VARCHAR(100) COMMENT '收件人姓名',

    -- 邮件内容
    template_id INT COMMENT '使用的模板ID',
    subject VARCHAR(200) NOT NULL COMMENT '邮件主题',
    content TEXT NOT NULL COMMENT '邮件正文(HTML)',
    plain_text TEXT COMMENT '纯文本版本',

    -- 发送结果
    status ENUM('pending', 'sent', 'delivered', 'bounced', 'complained', 'failed')
        DEFAULT 'pending' COMMENT '发送状态',
    provider VARCHAR(50) DEFAULT 'smtp' COMMENT '邮件服务商(smtp/aliyun/sendgrid)',
    message_id VARCHAR(200) COMMENT 'Message-ID(邮件唯一标识)',
    error_message VARCHAR(500) COMMENT '错误信息',

    -- 追踪
    opened_at DATETIME COMMENT '打开时间',
    clicked_at DATETIME COMMENT '点击时间',
    unsubscribed_at DATETIME COMMENT '退订时间',

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (template_id) REFERENCES message_templates(id) ON DELETE SET NULL,
    INDEX idx_email (email),
    INDEX idx_user_id (user_id),
    INDEX idx_status (status),
    INDEX idx_created (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='邮件发送日志';

-- ----------------------------
-- 5. 用户消息偏好设置表
-- ----------------------------
CREATE TABLE IF NOT EXISTS user_notification_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL COMMENT '用户ID',

    -- 各通道开关
    sms_enabled TINYINT DEFAULT 1 COMMENT '短信通知 0关闭 1开启',
    email_enabled TINYINT DEFAULT 1 COMMENT '邮件通知 0关闭 1开启',
    in_app_enabled TINYINT DEFAULT 1 COMMENT '站内信 0关闭 1开启',
    push_enabled TINYINT DEFAULT 1 COMMENT 'APP推送 0关闭 1开启',

    -- 具体场景设置（JSON格式存储更灵活，这里用常用字段）
    order_status_sms TINYINT DEFAULT 1 COMMENT '订单状态变更-短信',
    order_status_email TINYINT DEFAULT 1 COMMENT '订单状态变更-邮件',
    shipping_update_sms TINYINT DEFAULT 1 COMMENT '物流更新-短信',
    marketing_sms TINYINT DEFAULT 0 COMMENT '营销推广-短信',
    marketing_email TINYINT DEFAULT 0 COMMENT '营销推广-邮件',

    -- 免打扰时段
    quiet_start_time TIME COMMENT '免打扰开始时间(如23:00)',
    quiet_end_time TIME COMMENT '免打扰结束时间(如08:00)',

    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uk_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户消息偏好设置';

-- ----------------------------
-- 6. 消息队列表（异步发送用）
-- ----------------------------
CREATE TABLE IF NOT EXISTS message_queue (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    -- 消息类型和目标
    queue_type ENUM('sms', 'email', 'in_app', 'push') NOT NULL COMMENT '队列类型',
    priority INT DEFAULT 5 COMMENT '优先级 1-10(数字越小越优先)',

    -- 接收方
    target_type ENUM('phone', 'email', 'user_id') NOT NULL COMMENT '目标类型',
    target_value VARCHAR(200) NOT NULL COMMENT '目标值(手机号/邮箱/用户ID)',

    -- 模板和数据
    template_id INT COMMENT '模板ID',
    template_code VARCHAR(50) COMMENT '模板编码(可直接指定)',
    data JSON COMMENT '模板变量数据 {"code":"123456","orderNo":"FC202401"}',

    -- 重试机制
    retry_count INT DEFAULT 0 COMMENT '已重试次数',
    max_retries INT DEFAULT 3 COMMENT '最大重试次数',
    next_retry_at DATETIME COMMENT '下次重试时间',

    -- 状态
    status ENUM('pending', 'processing', 'sent', 'failed', 'cancelled')
        DEFAULT 'pending' COMMENT '状态',
    error_message VARCHAR(500) COMMENT '最后错误信息',

    -- 执行信息
    processed_by VARCHAR(50) COMMENT '处理者(worker标识)',
    processed_at DATETIME COMMENT '处理完成时间',

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_status_priority (status, priority, created_at),
    INDEX idx_next_retry (next_retry_at, status),
    INDEX idx_queue_type (queue_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='消息发送队列';

-- ============================================================
-- 初始化默认消息模板
-- ============================================================

INSERT INTO message_templates (template_code, template_name, channel, template_type, subject, content, variables, sms_sign_name, sms_template_code, status, is_default, cooldown_seconds) VALUES

-- 短信模板
('SMS_VERIFY_CODE', '登录/注册验证码', 'sms', 'verify_code', NULL,
 '【發財】您的验证码为${code}，有效期${expireMinutes}分钟，请勿泄露给他人。',
 '[{"name":"code","label":"验证码","required":true},{"name":"expireMinutes","label":"有效期(分钟)","required":false}]',
 '發財', 'SMS_123456789', 'active', 1, 60),

('SMS_ORDER_PAID', '订单支付成功', 'sms', 'order_status', NULL,
 '【發財】您已成功支付订单${orderNo}，金额¥${amount}。我们将在24小时内为您发货，感谢您的购买！',
 '[{"name":"orderNo","label":"订单号","required":true},{"name":"amount","label":"金额","required":true}]',
 '發財', 'SMS_ORDER_PAID', 'active', 1, 300),

('SMS_ORDER_SHIPPED', '订单发货通知', 'sms', 'order_status', NULL,
 '【發財】您的订单${orderNo}已发货！快递公司：${expressCompany}，运单号：${trackingNo}。点击查看物流详情。',
 '[{"name":"orderNo","label":"订单号","required":true},{"name":"expressCompany","label":"快递公司","required":true},{"name":"trackingNo","label":"运单号","required":true}]',
 '發財', 'SMS_ORDER_SHIPPED', 'active', 1, 300),

('SMS_ORDER_DELIVERED', '订单签收提醒', 'sms', 'order_status', NULL,
 '【發財】您的订单${orderNo}已签收。如有问题请联系客服400-888-9999，感谢您的信任！',
 '[{"name":"orderNo","label":"订单号","required":true}]',
 '發財', 'SMS_ORDER_DELIVERED', 'active', 1, 300),

('SMS_PASSWORD_RESET', '密码重置验证码', 'sms', 'verify_code', NULL,
 '【發財】您正在进行密码重置操作，验证码为${code}，有效期${expireMinutes}分钟。如非本人操作请忽略。',
 '[{"name":"code","label":"验证码","required":true},{"name":"expireMinutes","label":"有效期","required":false}]',
 '發財', 'SMS_PWD_RESET', 'active', 1, 60),

-- 邮件模板
('EMAIL_WELCOME', '欢迎加入發財', 'email', 'system',
 '🎉 欢迎加入發財时尚商城！',
 '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
<h2 style="color: #333;">亲爱的 ${nickname}，</h2>
<p>欢迎加入<strong>發財</strong>高端时尚电商平台！</p>
<p>我们为您提供：</p>
<ul>
<li>✨ 全球精选设计师品牌</li>
<li>💎 专属会员折扣优惠</li>
<li>🚀 极速发货体验</li>
<li>💝 新人专享礼包</li>
</ul>
<p><a href="${siteUrl}" style="background: linear-gradient(to right, #667eea, #764ba2); color: white; padding: 12px 30px; text-decoration: none; border-radius: 25px;">立即购物 →</a></p>
<p style="color: #999; font-size: 12px;">此邮件由系统自动发送，请勿回复。</p>',
 '[{"name":"nickname","label":"用户昵称","required":true},{"name":"siteUrl","label":"网站地址","required":false}]',
 NULL, NULL, 'active', 1, 0),

('EMAIL_ORDER_CONFIRM', '订单确认通知', 'email', 'order_status',
 '📦 订单确认 - ${orderNo}',
 '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
<h2 style="color: #333;">订单确认通知</h2>
<p>亲爱的 ${nickname}，</p>
<p>您的订单 <strong>${orderNo}</strong> 已创建成功！</p>
<div style="background: #f5f5f5; padding: 15px; border-radius: 8px; margin: 15px 0;">
<p><strong>商品信息：</strong></p>
<p>商品数量：${itemCount} 件</p>
<p>商品总额：¥${subtotal}</p>
<p>运费：¥${shippingFee}</p>
<p style="font-size: 18px; color: #e74c3c;"><strong>实付金额：¥${totalAmount}</strong></p>
</div>
<p>我们将尽快为您安排发货，您可以<a href="${orderUrl}">点击此处查看订单详情</a>。</p>
<p style="color: #999; font-size: 12px;">此邮件由系统自动发送。</p>',
 '[{"name":"nickname","label":"昵称","required":true},{"name":"orderNo","label":"订单号","required":true},{"name":"itemCount","label":"商品数量","required":true},{"name":"subtotal","label":"商品总额","required":true},{"name":"shippingFee","label":"运费","required":true},{"name":"totalAmount","label":"实付金额","required":true},{"name":"orderUrl","label":"订单链接","required":false}]',
 NULL, NULL, 'active', 1, 0),

('EMAIL_ORDER_SHIPPED', '订单发货通知', 'email', 'order_status',
 '🚚 订单发货通知 - ${orderNo}',
 '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
<h2 style="color: #27ae60;">🚚 您的订单已发货！</h2>
<p>亲爱的 ${nickname}，</p>
<p>您的订单 <strong>${orderNo}</strong> 已发货！</p>
<div style="background: #e8f8f5; padding: 15px; border-radius: 8px; margin: 15px 0;">
<p><strong>快递公司：</strong>${expressCompany}</p>
<p><strong>运单号：</strong>${trackingNo}</p>
</div>
<p>您可以通过快递公司官网或我们的平台查询物流进度。</p>
<p><a href="${trackingUrl}" style="background: #27ae60; color: white; padding: 12px 30px; text-decoration: none; border-radius: 25px;">查看物流 →</a></p>
<p style="color: #999; font-size: 12px;">此邮件由系统自动发送。</p>',
 '[{"name":"nickname","label":"昵称","required":true},{"name":"orderNo","label":"订单号","required":true},{"name":"expressCompany","label":"快递公司","required":true},{"name":"trackingNo","label":"运单号","required":true},{"name":"trackingUrl","label":"物流链接","required":false}]',
 NULL, NULL, 'active', 1, 0);

-- 站内信模板（系统使用，不需要手动选择）
('IN_APP_SYSTEM', '系统通知', 'in_app', 'system', '${title}', '${content}', NULL, NULL, NULL, 'active', 1, 0),
('IN_APP_ORDER', '订单通知', 'in_app', 'order', '${title}', '${content}', NULL, NULL, NULL, 'active', 1, 0),
('IN_APP_PROMOTION', '优惠活动', 'in_app', 'promotion', '${title}', '${content}', NULL, NULL, NULL, 'active', 1, 0);
