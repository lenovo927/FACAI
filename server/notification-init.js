/**
 * 消息通知服务集成模块
 * 将消息服务挂载到Express应用
 */

import express from 'express';
import messageServiceModule from './message-service.js';

const { router: notificationRouter, adminRouter: notificationAdminRouter, NotificationService } = messageServiceModule;

/**
 * 初始化消息通知服务
 * @param {express.Application} app - Express应用实例
 */
export function initNotificationService(app) {
  console.log('🔔 正在初始化消息通知服务...');

  // 挂载用户端路由
  app.use('/api/notifications', notificationRouter);

  // 挂载管理员路由（使用子路径避免与其他admin路由冲突）
  app.use('/api/admin/notifications', notificationAdminRouter);

  // 将NotificationService暴露给全局（供其他模块调用）
  app.locals.notificationService = NotificationService;

  console.log('✅ 消息通知服务已启用');
  console.log('   📲 短信通道: ' + (process.env.ALIYUN_ACCESS_KEY_ID ? '已配置(阿里云)' : '模拟模式'));
  console.log('   📧 邮件通道: ' + (process.env.SMTP_HOST ? `已配置(${process.env.SMTP_HOST})` : '模拟模式'));
  console.log('   🔔 站内信: 已启用');
  console.log('   📋 API端点:');
  console.log('      用户: /api/notifications/* (9个接口)');
  console.log('      管理: /api/admin/notifications/*, sms-logs, email-logs 等 (13个接口)');
}

export default initNotificationService;
