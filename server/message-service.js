/**
 * 發財商城 - 消息通知服务模块
 * 功能：短信(SMS) / 邮件(Email) / 站内信(In-App) / 消息队列(MessageQueue)
 * 技术栈：Express.js + MySQL + 阿里云短信API + SMTP + ES Modules
 * 版本: 1.0.0
 */

import express from 'express';
import mysql from 'mysql2/promise';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '.env') });

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'facai_secret_key_2024';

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

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

function parseJSON(str) {
  if (!str) return [];
  try { return JSON.parse(str); }
  catch { return []; }
}

function generateResponse(code, message, data = null) {
  return { code, message, data, timestamp: Math.floor(Date.now() / 1000) };
}

function generateId(prefix = '') {
  return `${prefix}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatMySQLDateTime(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0') + ' ' +
    String(date.getHours()).padStart(2, '0') + ':' +
    String(date.getMinutes()).padStart(2, '0') + ':' +
    String(date.getSeconds()).padStart(2, '0');
}

function validateRequired(fields, body) {
  const missing = fields.filter(field => !body[field]);
  return missing.length > 0 ? missing : null;
}

const smsRateLimiter = new Map();
const EMAIL_RATE_LIMITER = new Map();

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json(generateResponse(401, '未提供认证令牌'));
  }
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json(generateResponse(403, '令牌无效或已过期'));
    req.user = user;
    next();
  });
}

function authenticateAdmin(req, res, next) {
  if (req.user && req.user.role === 'admin') next();
  else res.status(403).json(generateResponse(403, '需要管理员权限'));
}

// ==================== 1. 短信服务 (SMS Service) ====================

class SMSService {

  constructor() {
    this.provider = process.env.SMS_PROVIDER || 'aliyun';
    this.accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID || '';
    this.accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET || '';
    this.signName = process.env.ALIYUN_SIGN_NAME || '發財';
    this.endpoint = 'https://dysmsapi.aliyuncs.com/';
  }

  async send({ phone, templateCode, templateParams = {}, userId = null }) {
    try {
      if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
        throw new Error('手机号格式不正确');
      }

      await this._checkRateLimit(phone);

      const template = await this._getTemplate(templateCode);
      if (!template) throw new Error(`短信模板不存在或未启用: ${templateCode}`);

      const cooldown = template.cooldown_seconds || 60;

      if (cooldown > 0 && smsRateLimiter.has(`${phone}_${templateCode}`)) {
        const lastSent = smsRateLimiter.get(`${phone}_${templateCode}`);
        const elapsed = Date.now() - lastSent;
        if (elapsed < cooldown * 1000) {
          const waitSeconds = Math.ceil((cooldown * 1000 - elapsed) / 1000);
          throw new Error(`发送过于频繁，请${waitSeconds}秒后再试`);
        }
      }

      const content = this._renderTemplateContent(template.content, templateParams);

      let result;
      if (this.provider === 'aliyun' && this.accessKeyId) {
        result = await this._sendViaAliyun(phone, template, templateParams);
      } else {
        console.log(`\n📱 [SMS模拟发送] 手机号: ${phone} → 内容: ${content}\n`);
        result = { Code: 'OK', MessageId: `MOCK_SMS_${Date.now()}`, RequestId: `mock_${Date.now()}` };
      }

      const logId = await this._logSMS({
        phone, userId, templateId: template.id, templateCode,
        content, status: result.Code === 'OK' ? 'sent' : 'failed',
        messageId: result.MessageId || null,
        errorCode: result.Code !== 'OK' ? result.Code : null,
        errorMessage: result.Code !== 'OK' ? (result.Message || '发送失败') : null
      });

      if (result.Code === 'OK') {
        smsRateLimiter.set(`${phone}_${templateCode}`, Date.now());
        await query('UPDATE message_templates SET total_sent = total_sent + 1, success_count = success_count + 1 WHERE id = ?', [template.id]);
      } else {
        await query('UPDATE message_templates SET total_sent = total_sent + 1, fail_count = fail_count + 1 WHERE id = ?', [template.id]);
        throw new Error(result.Message || '短信发送失败');
      }

      return { success: true, logId, messageId: result.MessageId };
    } catch (error) {
      console.error('[SMS发送失败]', error.message);
      throw error;
    }
  }

  async _getTemplate(templateCode) {
    const rows = await query(
      "SELECT * FROM message_templates WHERE template_code = ? AND channel = 'sms' AND status = 'active'",
      [templateCode]
    );
    return rows[0] || null;
  }

  async _sendViaAliyun(phone, template, templateParams) {
    const params = new URLSearchParams({
      Action: 'SendSms',
      Format: 'JSON',
      Version: '2017-05-25',
      AccessKeyId: this.accessKeyId,
      SignatureMethod: 'HMAC-SHA1',
      SignatureVersion: '1.0',
      SignatureNonce: crypto.randomUUID(),
      Timestamp: new Date().toISOString().replace(/\.\d+Z/, 'Z'),
      PhoneNumbers: phone,
      SignName: template.sms_sign_name || this.signName,
      TemplateCode: template.sms_template_code || templateCode,
      TemplateParam: JSON.stringify(templateParams)
    });

    const stringToSign = 'POST&' + encodeURIComponent('/') + '&' + encodeURIComponent(
      [...params.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')
    );

    params.append('Signature', crypto.createHmac('sha1', this.accessKeySecret + '&').update(stringToSign).digest('base64'));

    const response = await fetch(this.endpoint, {
      method: 'POST',
      body: params.toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return await response.json();
  }

  _renderTemplateContent(templateContent, params) {
    let content = templateContent || '';
    for (const [key, value] of Object.entries(params)) {
      content = content.replace(new RegExp(`\\$\\{${key}\\}`, 'g'), value);
    }
    return content;
  }

  async _checkRateLimit(phone) {
    const globalKey = `sms_global_${phone}`;
    if (smsRateLimiter.has(globalKey)) {
      const lastSent = smsRateLimiter.get(globalKey);
      if (Date.now() - lastSent < 60000) {
        const waitSeconds = Math.ceil((60000 - (Date.now() - lastSent)) / 1000);
        throw new Error(`操作过于频繁，请${waitSeconds}秒后再试`);
      }
    }
  }

  async _logSMS({ phone, userId, templateId, templateCode, content, status, messageId, errorCode, errorMessage }) {
    const logId = generateId('sms_');
    await query(`
      INSERT INTO sms_logs (id, phone, user_id, template_id, template_code, content, status, provider, message_id, error_code, error_message, sent_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'aliyun', ?, ?, ?, NOW())
    `, [logId, phone, userId, templateId, templateCode, content, status, messageId, errorCode, errorMessage]);
    return logId;
  }

  static cleanupRateLimiter() {
    const now = Date.now();
    for (const [key, value] of smsRateLimiter.entries()) {
      if (now - value > 300000) smsRateLimiter.delete(key);
    }
  }
}

setInterval(() => SMSService.cleanupRateLimiter(), 120000);

// ==================== 2. 邮件服务 (Email Service) ====================

class EmailService {

  constructor() {
    this.transporter = null;
    this.provider = process.env.EMAIL_PROVIDER || 'smtp';
    this.fromAddress = process.env.EMAIL_FROM || 'noreply@facai.com';
    this.fromName = process.env.EMAIL_FROM_NAME || '發財商城';
    this._initTransporter();
  }

  _initTransporter() {
    try {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.qq.com',
        port: parseInt(process.env.SMTP_PORT || '465'),
        secure: process.env.SMTP_SECURE !== 'false',
        auth: {
          user: process.env.SMTP_USER || '',
          pass: process.env.SMTP_PASS || ''
        }
      });
    } catch (err) {
      console.warn('[EmailService] SMTP初始化失败，将使用模拟模式:', err.message);
      this.transporter = null;
    }
  }

  async send({ email, subject, html, text = null, templateCode = null, templateData = {}, userId = null, recipientName = null, attachments = [] }) {
    try {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('邮箱地址格式不正确');
      }

      await this._checkRateLimit(email);

      let finalSubject = subject;
      let finalHtml = html;

      if (templateCode) {
        const template = await this._getTemplate(templateCode);
        if (template) {
          finalSubject = this._renderTemplate(template.subject || '', templateData);
          finalHtml = this._renderTemplate(template.content || '', templateData);
        }
      }

      if (!finalSubject || !finalHtml) {
        throw new Error('邮件主题和内容不能为空');
      }

      const mailOptions = {
        from: `"${this.fromName}" <${this.fromAddress}>`,
        to: email,
        subject: finalSubject,
        html: finalHtml,
        text: text || this._stripHtml(finalHtml),
        attachments: attachments.length > 0 ? attachments : undefined
      };

      let result;
      if (this.transporter) {
        result = await this.transporter.sendMail(mailOptions);
      } else {
        console.log(`\n📧 [Email模拟发送] 收件人: ${email} → 主题: ${finalSubject}\n`);
        result = { messageId: `MOCK_EMAIL_${Date.now()}@facai.com`, accepted: [email] };
      }

      const logId = await this._logEmail({
        email, userId, templateCode, subject: finalSubject,
        content: finalHtml, plainText: mailOptions.text,
        status: result.accepted?.includes(email) ? 'sent' : 'failed',
        messageId: result.messageId || null
      });

      if (templateCode) {
        const template = await this._getTemplate(templateCode);
        if (template) {
          await query(
            'UPDATE message_templates SET total_sent = total_sent + 1, success_count = success_count + 1 WHERE id = ?',
            [template.id]
          );
        }
      }

      return { success: true, logId, messageId: result.messageId };
    } catch (error) {
      console.error('[Email发送失败]', error.message);
      throw error;
    }
  }

  async _getTemplate(templateCode) {
    const rows = await query(
      "SELECT * FROM message_templates WHERE template_code = ? AND channel = 'email' AND status = 'active'",
      [templateCode]
    );
    return rows[0] || null;
  }

  _renderTemplate(templateStr, data) {
    let result = templateStr || '';
    for (const [key, value] of Object.entries(data)) {
      result = result.replace(new RegExp(`\\$\\{${key}\\}`, 'g'), String(value));
    }
    return result;
  }

  _stripHtml(html) {
    return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  }

  async _checkRateLimit(email) {
    const key = `email_rate_${email}`;
    if (EMAIL_RATE_LIMITER.has(key)) {
      const lastSent = EMAIL_RATE_LIMITER.get(key);
      if (Date.now() - lastSent < 30000) {
        throw new Error('邮件发送过于频繁，请30秒后再试');
      }
    }
    EMAIL_RATE_LIMITER.set(key, Date.now());
  }

  async _logEmail({ email, userId, templateCode, subject, content, plainText, status, messageId }) {
    const logId = generateId('email_');
    await query(`
      INSERT INTO email_logs (id, email, user_id, recipient_name, template_id, subject, content, plain_text, status, provider, message_id)
      VALUES (?, ?, ?, (SELECT id FROM message_templates WHERE template_code = ? AND channel = 'email' LIMIT 1), ?, ?, ?, ?, ?, 'smtp', ?)
    `, [logId, email, userId, null, templateCode, subject, content, plainText, status, messageId]);
    return logId;
  }

  static cleanupRateLimiter() {
    const now = Date.now();
    for (const [key, value] of EMAIL_RATE_LIMITER.entries()) {
      if (now - value > 600000) EMAIL_RATE_LIMITER.delete(key);
    }
  }
}

setInterval(() => EmailService.cleanupRateLimiter(), 180000);

// ==================== 3. 站内信服务 (In-App Notification Service) ====================

class InAppNotificationService {

  async create({ userId, type = 'system', title, content, summary = null, imageUrl = null, linkUrl = null, linkType = 'none', relatedType = null, relatedId = null, senderId = 'system', senderName = '系统通知', senderAvatar = null, expireAt = null }) {
    try {
      if (!userId || !title) {
        throw new Error('用户ID和标题不能为空');
      }

      const validTypes = ['system', 'order', 'promotion', 'activity', 'reminder', 'private'];
      if (!validTypes.includes(type)) {
        throw new Error(`无效的通知类型: ${type}`);
      }

      const validLinkTypes = ['none', 'order_detail', 'product', 'page', 'external'];
      if (!validLinkTypes.includes(linkType)) {
        throw new Error(`无效的链接类型: ${linkType}`);
      }

      const notificationId = generateId('notif_');

      await query(`
        INSERT INTO notifications (
          id, user_id, notification_type, title, content, summary,
          image_url, link_url, link_type, related_type, related_id,
          sender_id, sender_name, sender_avatar, expire_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        notificationId, userId, type, title, content,
        summary || (content ? this._generateSummary(content) : null),
        imageUrl, linkUrl, linkType, relatedType, relatedId,
        senderId, senderName, senderAvatar, expireAt
      ]);

      const row = await query('SELECT * FROM notifications WHERE id = ?', [notificationId]);

      console.log(`[站内信创建] 用户ID: ${userId}, 标题: ${title}`);

      return row[0];
    } catch (error) {
      console.error('[站内信创建失败]', error.message);
      throw error;
    }
  }

  async getList(userId, options = {}) {
    const {
      page = 1,
      pageSize = 20,
      type = null,
      isRead = null,
      startDate = null,
      endDate = null
    } = options;

    let sql = `
      SELECT * FROM notifications
      WHERE user_id = ? AND (expire_at IS NULL OR expire_at > NOW())
    `;
    const params = [userId];

    if (type) {
      sql += ' AND notification_type = ?';
      params.push(type);
    }

    if (isRead !== null) {
      sql += ' AND is_read = ?';
      params.push(isRead ? 1 : 0);
    }

    if (startDate) {
      sql += ' AND created_at >= ?';
      params.push(startDate);
    }

    if (endDate) {
      sql += ' AND created_at <= ?';
      params.push(endDate);
    }

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(pageSize, (page - 1) * pageSize);

    const list = await query(sql, params);

    const countSql = `
      SELECT COUNT(*) as count FROM notifications
      WHERE user_id = ? AND (expire_at IS NULL OR expire_at > NOW())
    `;
    const countParams = [userId];

    if (type) {
      countSql += ' AND notification_type = ?';
      countParams.push(type);
    }
    if (isRead !== null) {
      countSql += ' AND is_read = ?';
      countParams.push(isRead ? 1 : 0);
    }

    const totalResult = await query(countSql, countParams);

    return {
      list,
      pagination: {
        current: page,
        pageSize,
        total: totalResult[0].count,
        totalPages: Math.ceil(totalResult[0].count / pageSize)
      }
    };
  }

  async getDetail(notificationId, userId) {
    const rows = await query(
      'SELECT * FROM notifications WHERE id = ? AND user_id = ?',
      [notificationId, userId]
    );
    if (!rows.length) throw new Error('通知不存在');
    return rows[0];
  }

  async markAsRead(notificationId, userId) {
    const exists = await query(
      'SELECT id, is_read FROM notifications WHERE id = ? AND user_id = ?',
      [notificationId, userId]
    );
    if (!exists.length) throw new Error('通知不存在');

    if (!exists[0].is_read) {
      await query(
        'UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ?',
        [notificationId]
      );
    }

    return { success: true, message: '标记已读成功' };
  }

  async markAllAsRead(userId) {
    const result = await query(
      "UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ? AND is_read = 0",
      [userId]
    );
    return { success: true, affectedRows: result.affectedRows, message: '全部标记已读成功' };
  }

  async getUnreadCount(userId) {
    const result = await query(
      `SELECT
        COUNT(*) as total_unread,
        SUM(CASE WHEN notification_type = 'system' THEN 1 ELSE 0 END) as system_unread,
        SUM(CASE WHEN notification_type = 'order' THEN 1 ELSE 0 END) as order_unread,
        SUM(CASE WHEN notification_type = 'promotion' THEN 1 ELSE 0 END) as promotion_unread
       FROM notifications
       WHERE user_id = ? AND is_read = 0 AND (expire_at IS NULL OR expire_at > NOW())`,
      [userId]
    );
    return result[0] || { total_unread: 0, system_unread: 0, order_unread: 0, promotion_unread: 0 };
  }

  async deleteNotification(notificationId, userId) {
    const exists = await query(
      'SELECT id FROM notifications WHERE id = ? AND user_id = ?',
      [notificationId, userId]
    );
    if (!exists.length) throw new Error('通知不存在');

    await query('DELETE FROM notifications WHERE id = ?', [notificationId]);
    return { success: true, message: '删除成功' };
  }

  async batchMarkAsRead(notificationIds, userId) {
    if (!Array.isArray(notificationIds) || notificationIds.length === 0) {
      throw new Error('通知ID列表不能为空');
    }
    const placeholders = notificationIds.map(() => '?').join(',');
    const result = await query(
      `UPDATE notifications SET is_read = 1, read_at = NOW()
       WHERE id IN (${placeholders}) AND user_id = ? AND is_read = 0`,
      [...notificationIds, userId]
    );
    return { success: true, affectedRows: result.affectedRows };
  }

  async cleanExpiredNotifications(days = 30) {
    const result = await query(
      "DELETE FROM notifications WHERE expire_at IS NOT NULL AND expire_at < NOW() AND is_read = 1",
      []
    );
    return { deletedCount: result.affectedRows };
  }

  _generateSummary(content, maxLength = 100) {
    if (!content) return '';
    const text = content.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
  }
}

// ==================== 4. 消息队列服务 (Message Queue Service) ====================

class MessageQueueService {

  constructor(smsService, emailService, inAppService) {
    this.smsService = smsService;
    this.emailService = emailService;
    this.inAppService = inAppService;
    this.isProcessing = false;
    this.workerInterval = null;
    this.batchSize = 10;
  }

  async enqueue({ queueType, targetType, targetValue, templateCode = null, templateId = null, data = {}, priority = 5, delayMs = 0, maxRetries = 3 }) {
    const validTypes = ['sms', 'email', 'in_app', 'push'];
    if (!validTypes.includes(queueType)) throw new Error(`无效的队列类型: ${queueType}`);

    const validTargetTypes = ['phone', 'email', 'user_id'];
    if (!validTargetTypes.includes(targetType)) throw new Error(`无效的目标类型: ${targetType}`);

    if (priority < 1 || priority > 10) priority = 5;

    const queueId = generateId('mq_');
    const nextRetryAt = delayMs > 0 ? new Date(Date.now() + delayMs) : null;

    await query(`
      INSERT INTO message_queue (
        id, queue_type, priority, target_type, target_value,
        template_id, template_code, data, max_retries,
        next_retry_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `, [
      queueId, queueType, priority, targetType, targetValue,
      templateId, templateCode, JSON.stringify(data), maxRetries,
      nextRetryAt ? formatMySQLDateTime(nextRetryAt) : null
    ]);

    console.log(`[消息入队] ID: ${queueId}, 类型: ${queueType}, 目标: ${targetValue}, 优先级: ${priority}`);

    return { queueId, status: 'queued' };
  }

  async startWorker(intervalMs = 5000) {
    if (this.isProcessing) return;
    this.isProcessing = true;

    console.log(`[消息队列Worker启动] 轮询间隔: ${intervalMs}ms`);

    this.workerInterval = setInterval(async () => {
      try {
        await this.processBatch();
      } catch (error) {
        console.error('[消息队列处理异常]', error.message);
      }
    }, intervalMs);

    setTimeout(() => this.processBatch(), 1000);
  }

  async stopWorker() {
    if (this.workerInterval) {
      clearInterval(this.workerInterval);
      this.workerInterval = null;
    }
    this.isProcessing = false;
    console.log('[消息队列Worker已停止]');
  }

  async processBatch() {
    const tasks = await query(`
      SELECT * FROM message_queue
      WHERE status = 'pending'
        AND (next_retry_at IS NULL OR next_retry_at <= NOW())
      ORDER BY priority ASC, created_at ASC
      LIMIT ${this.batchSize}
    `);

    if (tasks.length === 0) return;

    console.log(`[消息队列] 开始处理 ${tasks.length} 条任务`);

    for (const task of tasks) {
      await this._processTask(task);
    }
  }

  async _processTask(task) {
    try {
      await query(
        "UPDATE message_queue SET status = 'processing', processed_by = ? WHERE id = ?",
        [`worker_${process.pid}`, task.id]
      );

      let result;
      const data = typeof task.data === 'string' ? JSON.parse(task.data) : (task.data || {});

      switch (task.queue_type) {
        case 'sms':
          result = await this.smsService.send({
            phone: task.target_value,
            templateCode: task.template_code,
            templateParams: data
          });
          break;

        case 'email':
          result = await this.emailService.send({
            email: task.target_value,
            templateCode: task.template_code,
            templateData: data
          });
          break;

        case 'in_app':
          result = await this.inAppService.create({
            userId: task.target_value,
            type: data.type || 'system',
            title: data.title || '系统通知',
            content: data.content || '',
            summary: data.summary,
            linkUrl: data.linkUrl,
            linkType: data.linkType || 'none',
            relatedType: data.relatedType,
            relatedId: data.relatedId
          });
          break;

        case 'push':
          console.log(`[推送消息] 目标用户: ${task.target_value}, 数据:`, data);
          result = { success: true, mock: true };
          break;

        default:
          throw new Error(`不支持的消息类型: ${task.queue_type}`);
      }

      await query(`
        UPDATE message_queue
        SET status = 'sent', processed_at = NOW(), processed_by = ?
        WHERE id = ?
      `, [`worker_${process.pid}`, task.id]);

      console.log(`[消息队列] 任务完成 ID: ${task.id}, 类型: ${task.queue_type}`);
    } catch (error) {
      console.error(`[消息队列] 任务失败 ID: ${task.id}:`, error.message);

      const newRetryCount = (task.retry_count || 0) + 1;
      const maxRetries = task.max_retries || 3;

      if (newRetryCount >= maxRetries) {
        await query(`
          UPDATE message_queue
          SET status = 'failed', retry_count = ?, error_message = ?, processed_at = NOW()
          WHERE id = ?
        `, [newRetryCount, error.message.slice(0, 500), task.id]);
      } else {
        const retryDelays = [5000, 15000, 30000];
        const delayMs = retryDelays[Math.min(newRetryCount - 1, retryDelays.length - 1)];
        const nextRetry = new Date(Date.now() + delayMs);

        await query(`
          UPDATE message_queue
          SET status = 'pending', retry_count = ?, error_message = ?, next_retry_at = ?
          WHERE id = ?
        `, [newRetryCount, error.message.slice(0, 500), formatMySQLDateTime(nextRetry), task.id]);
      }
    }
  }

  async getQueueStats() {
    const stats = await query(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
        SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled
      FROM message_queue
    `);
    return stats[0] || {};
  }

  async retryFailed(limit = 50) {
    const result = await query(`
      UPDATE message_queue
      SET status = 'pending', retry_count = 0, next_retry_at = NULL
      WHERE status = 'failed'
      LIMIT ?
    `, [limit]);
    return { retriedCount: result.affectedRows };
  }

  async clearCompleted(days = 7) {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const result = await query(
      "DELETE FROM message_queue WHERE status IN ('sent', 'failed', 'cancelled') AND processed_at < ?",
      [formatMySQLDateTime(cutoff)]
    );
    return { clearedCount: result.affectedRows };
  }
}

// ==================== 5. 用户偏好设置服务 (User Notification Settings) ====================

class UserSettingsService {

  async getSettings(userId) {
    let settings = await query(
      'SELECT * FROM user_notification_settings WHERE user_id = ?',
      [userId]
    );

    if (!settings.length) {
      await this._createDefaultSettings(userId);
      settings = await query(
        'SELECT * FROM user_notification_settings WHERE user_id = ?',
        [userId]
      );
    }

    return settings[0];
  }

  async updateSettings(userId, updates) {
    const allowedFields = [
      'sms_enabled', 'email_enabled', 'in_app_enabled', 'push_enabled',
      'order_status_sms', 'order_status_email', 'shipping_update_sms',
      'marketing_sms', 'marketing_email',
      'quiet_start_time', 'quiet_end_time'
    ];

    const updateFields = [];
    const updateValues = [];

    for (const [field, value] of Object.entries(updates)) {
      if (allowedFields.includes(field)) {
        updateFields.push(`${field} = ?`);
        updateValues.push(value);
      }
    }

    if (updateFields.length === 0) {
      throw new Error('没有有效的更新字段');
    }

    updateValues.push(userId);
    await query(
      `UPDATE user_notification_settings SET ${updateFields.join(', ')} WHERE user_id = ?`,
      updateValues
    );

    return await this.getSettings(userId);
  }

  async isChannelEnabled(userId, channel, sceneType = null) {
    const settings = await this.getSettings(userId);

    const channelMap = {
      sms: 'sms_enabled',
      email: 'email_enabled',
      in_app: 'in_app_enabled',
      push: 'push_enabled'
    };

    const channelField = channelMap[channel];
    if (!channelField || !settings[channelField]) return false;

    if (sceneType) {
      const sceneField = `${sceneType}_${channel}`;
      if (settings.hasOwnProperty(sceneField) && !settings[sceneField]) {
        return false;
      }
    }

    if (settings.quiet_start_time && settings.quiet_end_time) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const [startH, startM] = settings.quiet_start_time.split(':').map(Number);
      const [endH, endM] = settings.quiet_end_time.split(':').map(Number);
      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;

      if (startMinutes <= endMinutes) {
        if (currentMinutes >= startMinutes && currentMinutes < endMinutes) return false;
      } else {
        if (currentMinutes >= startMinutes || currentMinutes < endMinutes) return false;
      }
    }

    return true;
  }

  async _createDefaultSettings(userId) {
    await query(`
      INSERT INTO user_notification_settings (user_id, sms_enabled, email_enabled, in_app_enabled, push_enabled,
        order_status_sms, order_status_email, shipping_update_sms, marketing_sms, marketing_email)
      VALUES (?, 1, 1, 1, 1, 1, 1, 1, 0, 0)
    `, [userId]);
  }

  async resetToDefault(userId) {
    await query(`
      UPDATE user_notification_settings SET
        sms_enabled = 1, email_enabled = 1, in_app_enabled = 1, push_enabled = 1,
        order_status_sms = 1, order_status_email = 1, shipping_update_sms = 1,
        marketing_sms = 0, marketing_email = 0,
        quiet_start_time = NULL, quiet_end_time = NULL
      WHERE user_id = ?
    `, [userId]);
    return await this.getSettings(userId);
  }
}

// ==================== 6. 统一通知接口 (Unified Notification Service) ====================

class NotificationService {

  constructor() {
    this.smsService = new SMSService();
    this.emailService = new EmailService();
    this.inAppService = new InAppNotificationService();
    this.settingsService = new UserSettingsService();
    this.queueService = new MessageQueueService(
      this.smsService,
      this.emailService,
      this.inAppService
    );
  }

  async send(options) {
    const {
      userId,
      phone = null,
      email = null,
      channels = ['sms', 'email', 'in_app'],
      type = 'system',
      templateCode = null,
      data = {},
      title = null,
      content = null,
      subject = null,
      sendOptions = {}
    } = options;

    const { priority = 5, delay = 0, immediate = false, senderName = '系统通知', linkUrl = null, linkType = 'none' } = sendOptions;

    const results = { sms: null, email: null, in_app: null };

    const userInfo = await this._getUserInfo(userId);
    const targetPhone = phone || (userInfo?.phone || null);
    const targetEmail = email || (userInfo?.email || null);

    for (const channel of channels) {
      const isEnabled = await this.settingsService.isChannelEnabled(userId, channel, type);

      if (!isEnabled) {
        results[channel] = { skipped: true, reason: '用户已关闭该通道或场景' };
        continue;
      }

      if (immediate) {
        try {
          switch (channel) {
            case 'sms':
              if (targetPhone && templateCode) {
                results.sms = await this.smsService.send({
                  phone: targetPhone,
                  templateCode,
                  templateParams: data,
                  userId
                });
              } else {
                results.sms = { skipped: true, reason: '缺少手机号或模板编码' };
              }
              break;

            case 'email':
              if (targetEmail) {
                results.email = await this.emailService.send({
                  email: targetEmail,
                  templateCode,
                  templateData: data,
                  subject: subject || title,
                  userId
                });
              } else {
                results.email = { skipped: true, reason: '缺少邮箱地址' };
              }
              break;

            case 'in_app':
              results.inApp = await this.inAppService.create({
                userId,
                type: this._mapSceneToType(type),
                title: title || (data.title || '系统通知'),
                content: content || (data.content || ''),
                linkUrl,
                linkType,
                senderName
              });
              break;
          }
        } catch (error) {
          results[channel] = { error: true, message: error.message };
        }
      } else {
        try {
          switch (channel) {
            case 'sms':
              if (targetPhone && templateCode) {
                await this.queueService.enqueue({
                  queueType: 'sms',
                  targetType: 'phone',
                  targetValue: targetPhone,
                  templateCode,
                  data,
                  priority,
                  delayMs: delay
                });
                results.sms = { queued: true };
              } else {
                results.sms = { skipped: true, reason: '缺少手机号或模板编码' };
              }
              break;

            case 'email':
              if (targetEmail) {
                await this.queueService.enqueue({
                  queueType: 'email',
                  targetType: 'email',
                  targetValue: targetEmail,
                  templateCode,
                  data,
                  priority,
                  delayMs: delay
                });
                results.email = { queued: true };
              } else {
                results.email = { skipped: true, reason: '缺少邮箱地址' };
              }
              break;

            case 'in_app':
              await this.queueService.enqueue({
                queueType: 'in_app',
                targetType: 'user_id',
                targetValue: userId,
                data: {
                  ...data,
                  type: this._mapSceneToType(type),
                  title: title || (data.title || '系统通知'),
                  content: content || (data.content || ''),
                  linkUrl,
                  linkType,
                  senderName
                },
                priority,
                delayMs: delay
              });
              results.inApp = { queued: true };
              break;
          }
        } catch (error) {
          results[channel] = { error: true, message: error.message };
        }
      }
    }

    return { success: true, results, timestamp: new Date().toISOString() };
  }

  async _getUserInfo(userId) {
    if (!userId) return null;
    const rows = await query('SELECT id, phone, email, nickname FROM users WHERE id = ?', [userId]);
    return rows[0] || null;
  }

  _mapSceneToType(scene) {
    const map = {
      verify_code: 'system',
      order_status: 'order',
      order_paid: 'order',
      order_shipped: 'order',
      order_delivered: 'order',
      marketing: 'promotion',
      system: 'system',
      reminder: 'reminder',
      activity: 'activity'
    };
    return map[scene] || 'system';
  }

  async sendOrderNotification(orderData) {
    const { userId, orderNo, status, ...rest } = orderData;

    const templates = {
      paid: { sms: 'SMS_ORDER_PAID', email: 'EMAIL_ORDER_CONFIRM', title: '订单支付成功' },
      shipped: { sms: 'SMS_ORDER_SHIPPED', email: 'EMAIL_ORDER_SHIPPED', title: '订单已发货' },
      delivered: { sms: 'SMS_ORDER_DELIVERED', email: null, title: '订单已签收' },
      cancelled: { sms: null, email: null, title: '订单已取消' }
    };

    const config = templates[status];
    if (!config) throw new Error(`不支持的订单状态: ${status}`);

    return this.send({
      userId,
      channels: ['sms', 'email', 'in_app'].filter(ch =>
        ch === 'in_app' || (ch === 'sms' && config.sms) || (ch === 'email' && config.email)
      ),
      type: 'order_status',
      templateCode: config.sms || config.email,
      data: { orderNo, ...rest },
      title: `${config.title} - ${orderNo}`,
      content: `您的订单 ${orderNo} 状态已变更为"${this._getStatusText(status)}"`,
      immediate: true
    });
  }

  _getStatusText(status) {
    const texts = {
      paid: '已支付',
      shipped: '已发货',
      delivered: '已签收',
      cancelled: '已取消'
    };
    return texts[status] || status;
  }

  async broadcast(options) {
    const {
      channels = ['in_app'],
      type = 'system',
      title,
      content,
      templateCode = null,
      data = {},
      targetUsers = null,
      excludeAdmins = true,
      priority = 8
    } = options;

    if (!title) throw new Error('群发标题不能为空');

    let userIds = targetUsers;

    if (!userIds) {
      const sql = excludeAdmins
        ? "SELECT id FROM users WHERE role != 'admin' AND status = 'active'"
        : "SELECT id FROM users WHERE status = 'active'";
      const rows = await query(sql);
      userIds = rows.map(r => r.id);
    }

    if (!userIds || userIds.length === 0) throw new Error('没有目标用户');

    let enqueued = 0;
    const errors = [];

    for (const uid of userIds) {
      try {
        for (const channel of channels) {
          if (channel === 'in_app') {
            await this.queueService.enqueue({
              queueType: 'in_app',
              targetType: 'user_id',
              targetValue: uid,
              data: { type, title, content, senderName: '系统广播' },
              priority
            });
            enqueued++;
          } else if (channel === 'sms' && templateCode) {
            const user = await this._getUserInfo(uid);
            if (user?.phone) {
              await this.queueService.enqueue({
                queueType: 'sms',
                targetType: 'phone',
                targetValue: user.phone,
                templateCode,
                data,
                priority
              });
              enqueued++;
            }
          } else if (channel === 'email' && templateCode) {
            const user = await this._getUserInfo(uid);
            if (user?.email) {
              await this.queueService.enqueue({
                queueType: 'email',
                targetType: 'email',
                targetValue: user.email,
                templateCode,
                data,
                priority
              });
              enqueued++;
            }
          }
        }
      } catch (error) {
        errors.push({ userId: uid, error: error.message });
      }
    }

    return {
      success: true,
      totalTargets: userIds.length,
      enqueued,
      errorCount: errors.length,
      errors: errors.slice(0, 10)
    };
  }
}

const notificationService = new NotificationService();

setTimeout(() => {
  notificationService.queueService.startWorker(5000);
}, 2000);

// ==================== 7. Express.js 路由定义 ====================

router.post('/send', authenticateToken, async (req, res) => {
  try {
    const { channels, type, templateCode, data, title, content, options } = req.body;
    if (!channels || !Array.isArray(channels) || channels.length === 0) {
      return res.status(400).json(generateResponse(400, '请指定至少一个通知通道'));
    }
    const result = await notificationService.send({
      userId: req.user.id,
      channels,
      type: type || 'system',
      templateCode,
      data: data || {},
      title,
      content,
      options: options || {}
    });
    res.json(generateResponse(200, '通知发送请求已处理', result));
  } catch (e) {
    console.error('[发送通知失败]', e.message);
    res.status(500).json(generateResponse(500, '发送通知失败', { error: e.message }));
  }
});

router.get('/', authenticateToken, async (req, res) => {
  try {
    const { page, pageSize, type, isRead, startDate, endDate } = req.query;
    const result = await notificationService.inAppService.getList(req.user.id, {
      page: parseInt(page) || 1,
      pageSize: parseInt(pageSize) || 20,
      type,
      isRead: isRead !== undefined ? (isRead === 'true' || isRead === true) : null,
      startDate,
      endDate
    });
    res.json(generateResponse(200, '获取成功', result));
  } catch (e) {
    console.error('[获取通知列表失败]', e.message);
    res.status(500).json(generateResponse(500, '获取通知列表失败', { error: e.message }));
  }
});

router.get('/unread-count', authenticateToken, async (req, res) => {
  try {
    const counts = await notificationService.inAppService.getUnreadCount(req.user.id);
    res.json(generateResponse(200, '获取成功', counts));
  } catch (e) {
    console.error('[获取未读数量失败]', e.message);
    res.status(500).json(generateResponse(500, '获取未读数量失败', { error: e.message }));
  }
});

router.put('/:id/read', authenticateToken, async (req, res) => {
  try {
    const result = await notificationService.inAppService.markAsRead(req.params.id, req.user.id);
    res.json(generateResponse(200, result.message, result));
  } catch (e) {
    const msg = e.message === '通知不存在' ? '通知不存在' : '标记已读失败';
    res.status(e.message === '通知不存在' ? 404 : 500).json(generateResponse(e.message === '通知不存在' ? 404 : 500, msg, { error: e.message }));
  }
});

router.put('/read-all', authenticateToken, async (req, res) => {
  try {
    const result = await notificationService.inAppService.markAllAsRead(req.user.id);
    res.json(generateResponse(200, result.message, result));
  } catch (e) {
    res.status(500).json(generateResponse(500, '操作失败', { error: e.message }));
  }
});

router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const result = await notificationService.inAppService.deleteNotification(req.params.id, req.user.id);
    res.json(generateResponse(200, result.message));
  } catch (e) {
    const code = e.message === '通知不存在' ? 404 : 500;
    res.status(code).json(generateResponse(code, e.message, { error: e.message }));
  }
});

router.get('/settings', authenticateToken, async (req, res) => {
  try {
    const settings = await notificationService.settingsService.getSettings(req.user.id);
    res.json(generateResponse(200, '获取成功', settings));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取设置失败', { error: e.message }));
  }
});

router.put('/settings', authenticateToken, async (req, res) => {
  try {
    const settings = await notificationService.settingsService.updateSettings(req.user.id, req.body);
    res.json(generateResponse(200, '设置更新成功', settings));
  } catch (e) {
    res.status(400).json(generateResponse(400, e.message, { error: e.message }));
  }
});

const adminRouter = express.Router();

adminRouter.use(authenticateToken, authenticateAdmin);

adminRouter.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 20, type, isRead, userId, keyword } = req.query;
    let sql = `
      SELECT n.*, u.nickname as user_nickname, u.phone as user_phone
      FROM notifications n
      LEFT JOIN users u ON n.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (type) { sql += ' AND n.notification_type = ?'; params.push(type); }
    if (isRead !== undefined) { sql += ' AND n.is_read = ?'; params.push(isRead === 'true' ? 1 : 0); }
    if (userId) { sql += ' AND n.user_id = ?'; params.push(userId); }
    if (keyword) {
      sql += " AND (n.title LIKE ? OR n.content LIKE ? OR u.nickname LIKE ?)";
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    sql += ' ORDER BY n.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(pageSize) || 20, (parseInt(page) - 1) * (parseInt(pageSize) || 20));

    const list = await query(sql, params);
    const countSql = `SELECT COUNT(*) as count FROM notifications n LEFT JOIN users u ON n.user_id = u.id WHERE 1=1`;
    const countParams = [];
    if (type) { countSql += ' AND n.notification_type = ?'; countParams.push(type); }
    if (isRead !== undefined) { countSql += ' AND n.is_read = ?'; countParams.push(isRead === 'true' ? 1 : 0); }
    if (userId) { countSql += ' AND n.user_id = ?'; countParams.push(userId); }
    if (keyword) {
      countSql += " AND (n.title LIKE ? OR n.content LIKE ? OR u.nickname LIKE ?)";
      const kw = `%${keyword}%`;
      countParams.push(kw, kw, kw);
    }
    const total = await query(countSql, countParams);

    res.json(generateResponse(200, '获取成功', {
      list,
      pagination: {
        current: parseInt(page),
        pageSize: parseInt(pageSize) || 20,
        total: total[0].count,
        totalPages: Math.ceil(total[0].count / (parseInt(pageSize) || 20))
      }
    }));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取通知列表失败', { error: e.message }));
  }
});

adminRouter.post('/broadcast', async (req, res) => {
  try {
    const { channels, type, title, content, templateCode, data, targetUsers, priority } = req.body;
    if (!title) return res.status(400).json(generateResponse(400, '群发标题不能为空'));
    const result = await notificationService.broadcast({
      channels: channels || ['in_app'],
      type: type || 'system',
      title,
      content: content || '',
      templateCode,
      data: data || {},
      targetUsers,
      priority: priority || 8
    });
    res.json(generateResponse(200, '群发任务已创建', result));
  } catch (e) {
    res.status(500).json(generateResponse(500, '群发失败', { error: e.message }));
  }
});

adminRouter.get('/sms-logs', async (req, res) => {
  try {
    const { page = 1, pageSize = 20, phone, status, startDate, endDate } = req.query;
    let sql = `
      SELECT sl.*, mt.template_name, u.nickname as user_nickname
      FROM sms_logs sl
      LEFT JOIN message_templates mt ON sl.template_id = mt.id
      LEFT JOIN users u ON sl.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (phone) { sql += ' AND sl.phone LIKE ?'; params.push(`%${phone}%`); }
    if (status) { sql += ' AND sl.status = ?'; params.push(status); }
    if (startDate) { sql += ' AND sl.created_at >= ?'; params.push(startDate); }
    if (endDate) { sql += ' AND sl.created_at <= ?'; params.push(endDate); }

    sql += ' ORDER BY sl.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(pageSize) || 20, (parseInt(page) - 1) * (parseInt(pageSize) || 20));

    const list = await query(sql, params);

    const countSql = 'SELECT COUNT(*) as count FROM sms_logs sl WHERE 1=1';
    const countParams = [];
    if (phone) { countSql += ' AND sl.phone LIKE ?'; countParams.push(`%${phone}%`); }
    if (status) { countSql += ' AND sl.status = ?'; countParams.push(status); }
    if (startDate) { countSql += ' AND sl.created_at >= ?'; countParams.push(startDate); }
    if (endDate) { countSql += ' AND sl.created_at <= ?'; countParams.push(endDate); }
    const total = await query(countSql, countParams);

    res.json(generateResponse(200, '获取成功', {
      list,
      pagination: {
        current: parseInt(page),
        pageSize: parseInt(pageSize) || 20,
        total: total[0].count,
        totalPages: Math.ceil(total[0].count / (parseInt(pageSize) || 20))
      }
    }));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取短信日志失败', { error: e.message }));
  }
});

adminRouter.get('/email-logs', async (req, res) => {
  try {
    const { page = 1, pageSize = 20, email, status, startDate, endDate } = req.query;
    let sql = `
      SELECT el.*, mt.template_name, u.nickname as user_nickname
      FROM email_logs el
      LEFT JOIN message_templates mt ON el.template_id = mt.id
      LEFT JOIN users u ON el.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (email) { sql += ' AND el.email LIKE ?'; params.push(`%${email}%`); }
    if (status) { sql += ' AND el.status = ?'; params.push(status); }
    if (startDate) { sql += ' AND el.created_at >= ?'; params.push(startDate); }
    if (endDate) { sql += ' AND el.created_at <= ?'; params.push(endDate); }

    sql += ' ORDER BY el.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(pageSize) || 20, (parseInt(page) - 1) * (parseInt(pageSize) || 20));

    const list = await query(sql, params);

    const countSql = 'SELECT COUNT(*) as count FROM email_logs el WHERE 1=1';
    const countParams = [];
    if (email) { countSql += ' AND el.email LIKE ?'; countParams.push(`%${email}%`); }
    if (status) { countSql += ' AND el.status = ?'; countParams.push(status); }
    if (startDate) { countSql += ' AND el.created_at >= ?'; countParams.push(startDate); }
    if (endDate) { countSql += ' AND el.created_at <= ?'; countParams.push(endDate); }
    const total = await query(countSql, countParams);

    res.json(generateResponse(200, '获取成功', {
      list,
      pagination: {
        current: parseInt(page),
        pageSize: parseInt(pageSize) || 20,
        total: total[0].count,
        totalPages: Math.ceil(total[0].count / (parseInt(pageSize) || 20))
      }
    }));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取邮件日志失败', { error: e.message }));
  }
});

adminRouter.get('/message-templates', async (req, res) => {
  try {
    const { channel, type, status } = req.query;
    let sql = 'SELECT * FROM message_templates WHERE 1=1';
    const params = [];

    if (channel) { sql += ' AND channel = ?'; params.push(channel); }
    if (type) { sql += ' AND template_type = ?'; params.push(type); }
    if (status) { sql += ' AND status = ?'; params.push(status); }

    sql += ' ORDER BY channel ASC, template_type ASC, created_at DESC';

    const list = await query(sql, params);
    res.json(generateResponse(200, '获取成功', list));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取模板列表失败', { error: e.message }));
  }
});

adminRouter.post('/message-templates', async (req, res) => {
  try {
    const {
      templateCode, templateName, channel, templateType,
      subject, content, variables, smsSignName, smsTemplateCode,
      sendLimit, cooldownSeconds, isDefault = 0
    } = req.body;

    const missing = validateRequired(['templateCode', 'templateName', 'channel', 'templateType', 'content'], req.body);
    if (missing) {
      return res.status(400).json(generateResponse(400, `缺少必要字段: ${missing.join(', ')}`));
    }

    const validChannels = ['sms', 'email', 'in_app', 'push'];
    if (!validChannels.includes(channel)) {
      return res.status(400).json(generateResponse(400, '无效的通道类型'));
    }

    const validTypes = ['verify_code', 'order_status', 'marketing', 'system', 'reminder'];
    if (!validTypes.includes(templateType)) {
      return res.status(400).json(generateResponse(400, '无效的模板类型'));
    }

    const existing = await query('SELECT id FROM message_templates WHERE template_code = ?', [templateCode]);
    if (existing.length) {
      return res.status(400).json(generateResponse(400, '模板编码已存在'));
    }

    await query(`
      INSERT INTO message_templates (
        template_code, template_name, channel, template_type,
        subject, content, variables, sms_sign_name, sms_template_code,
        status, is_default, send_limit, cooldown_seconds
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)
    `, [
      templateCode, templateName, channel, templateType,
      subject, content, variables ? JSON.stringify(variables) : null,
      smsSignName, smsTemplateCode, isDefault,
      sendLimit || 0, cooldownSeconds || 60
    ]);

    const rows = await query("SELECT * FROM message_templates WHERE template_code = ?", [templateCode]);

    console.log(`[创建消息模板] ${templateName} (${templateCode})`);

    res.status(201).json(generateResponse(201, '模板创建成功', rows[0]));
  } catch (e) {
    console.error('[创建消息模板失败]', e.message);
    res.status(500).json(generateResponse(500, '创建模板失败', { error: e.message }));
  }
});

adminRouter.put('/message-templates/:id', async (req, res) => {
  try {
    const templateId = req.params.id;
    const {
      templateName, subject, content, variables, smsSignName,
      smsTemplateCode, status, sendLimit, cooldownSeconds, isDefault
    } = req.body;

    const exists = await query('SELECT id FROM message_templates WHERE id = ?', [templateId]);
    if (!exists.length) return res.status(404).json(generateResponse(404, '模板不存在'));

    const updates = [];
    const values = [];

    if (templateName !== undefined) { updates.push('template_name = ?'); values.push(templateName); }
    if (subject !== undefined) { updates.push('subject = ?'); values.push(subject); }
    if (content !== undefined) { updates.push('content = ?'); values.push(content); }
    if (variables !== undefined) { updates.push('variables = ?'); values.push(JSON.stringify(variables)); }
    if (smsSignName !== undefined) { updates.push('sms_sign_name = ?'); values.push(smsSignName); }
    if (smsTemplateCode !== undefined) { updates.push('sms_template_code = ?'); values.push(smsTemplateCode); }
    if (status !== undefined) { updates.push('status = ?'); values.push(status); }
    if (sendLimit !== undefined) { updates.push('send_limit = ?'); values.push(sendLimit); }
    if (cooldownSeconds !== undefined) { updates.push('cooldown_seconds = ?'); values.push(cooldownSeconds); }
    if (isDefault !== undefined) { updates.push('is_default = ?'); values.push(isDefault); }

    if (updates.length === 0) return res.status(400).json(generateResponse(400, '没有要更新的字段'));

    values.push(templateId);
    await query(`UPDATE message_templates SET ${updates.join(', ')} WHERE id = ?`, values);

    const rows = await query('SELECT * FROM message_templates WHERE id = ?', [templateId]);
    res.json(generateResponse(200, '更新成功', rows[0]));
  } catch (e) {
    res.status(500).json(generateResponse(500, '更新模板失败', { error: e.message }));
  }
});

adminRouter.delete('/message-templates/:id', async (req, res) => {
  try {
    const templateId = req.params.id;
    const exists = await query('SELECT id FROM message_templates WHERE id = ?', [templateId]);
    if (!exists.length) return res.status(404).json(generateResponse(404, '模板不存在'));

    await query("UPDATE message_templates SET status = 'disabled' WHERE id = ?", [templateId]);
    res.json(generateResponse(200, '模板已禁用'));
  } catch (e) {
    res.status(500).json(generateResponse(200, '操作失败', { error: e.message }));
  }
});

adminRouter.get('/queue/stats', async (req, res) => {
  try {
    const stats = await notificationService.queueService.getQueueStats();
    res.json(generateResponse(200, '获取成功', stats));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取队列统计失败', { error: e.message }));
  }
});

adminRouter.post('/queue/retry-failed', async (req, res) => {
  try {
    const { limit = 50 } = req.body;
    const result = await notificationService.queueService.retryFailed(limit);
    res.json(generateResponse(200, '重试任务已重新入队', result));
  } catch (e) {
    res.status(500).json(generateResponse(500, '重试失败', { error: e.message }));
  }
});

adminRouter.get('/queue/tasks', async (req, res) => {
  try {
    const { page = 1, pageSize = 20, status, queueType } = req.query;
    let sql = 'SELECT * FROM message_queue WHERE 1=1';
    const params = [];

    if (status) { sql += ' AND status = ?'; params.push(status); }
    if (queueType) { sql += ' AND queue_type = ?'; params.push(queueType); }

    sql += ' ORDER BY priority ASC, created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(pageSize) || 20, (parseInt(page) - 1) * (parseInt(pageSize) || 20));

    const list = await query(sql, params);
    const total = await query('SELECT COUNT(*) as count FROM message_queue WHERE 1=1');
    const totalFiltered = status || queueType
      ? await query(`SELECT COUNT(*) as count FROM message_queue WHERE 1=1 ${
          status ? ' AND status = ?' : ''}${queueType ? ' AND queue_type = ?' : ''}`,
        [...(status ? [status] : []), ...(queueType ? [queueType] : [])])
      : total;

    res.json(generateResponse(200, '获取成功', {
      list,
      pagination: {
        current: parseInt(page),
        pageSize: parseInt(pageSize) || 20,
        total: totalFiltered[0]?.count || total[0].count,
        totalPages: Math.ceil((totalFiltered[0]?.count || total[0].count) / (parseInt(pageSize) || 20))
      }
    }));
  } catch (e) {
    res.status(500).json(generateResponse(500, '获取队列表失败', { error: e.message }));
  }
});

export default { router, adminRouter, NotificationService, notificationService };
