import { useEffect, useCallback } from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api, { clearToken } from '@/services/api';
import { useAuthStore } from '@/store/auth';
import styles from './index.module.scss';

export default function MinePage() {
  const { user, setAuth, clearAuth } = useAuthStore();

  const fetchProfile = useCallback(async () => {
    try {
      const res = await api.get<{ id: string; phone: string; nickname: string }>('/user/profile');
      setAuth(res, '');
    } catch {
      clearAuth();
    }
  }, [setAuth, clearAuth]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useDidShow(() => {
    fetchProfile();
  });

  const logout = () => {
    clearToken();
    clearAuth();
    Taro.showToast({ title: '已退出', icon: 'success' });
  };

  return (
    <View className={styles.page}>
      <View className={styles.header} onClick={() => user && Taro.navigateTo({ url: '/pages/profile/edit/index' })}>
        <View className={styles.avatar}>
          <Text className={styles.avatarText}>{user?.nickname?.[0] || '我'}</Text>
        </View>
        <View className={styles.userInfo}>
          <Text className={styles.nickname}>{user?.nickname || '未登录'}</Text>
          {user?.phone && <Text className={styles.phone}>{user.phone}</Text>}
        </View>
      </View>

      <View className={styles.menu}>
        <View className={styles.menuItem} onClick={() => Taro.navigateTo({ url: '/pages/order/list/index?status=all' })}>
          <View className={styles.menuIcon}>📦</View>
          <Text className={styles.menuText}>全部订单</Text>
        </View>
        <View className={styles.menuItem} onClick={() => Taro.navigateTo({ url: '/pages/order/list/index?status=pending' })}>
          <View className={styles.menuIcon}>💳</View>
          <Text className={styles.menuText}>待付款</Text>
        </View>
        <View className={styles.menuItem} onClick={() => Taro.navigateTo({ url: '/pages/order/list/index?status=shipping' })}>
          <View className={styles.menuIcon}>🚚</View>
          <Text className={styles.menuText}>待收货</Text>
        </View>
      </View>

      <View className={styles.list}>
        <View className={styles.listItem} onClick={() => Taro.navigateTo({ url: '/pages/coupon/index' })}>
          <Text className={styles.listText}>领券中心</Text>
          <Text className={styles.listArrow}>›</Text>
        </View>
        <View className={styles.listItem} onClick={() => Taro.navigateTo({ url: '/pages/address/list/index' })}>
          <Text className={styles.listText}>收货地址</Text>
          <Text className={styles.listArrow}>›</Text>
        </View>
        <View className={styles.listItem} onClick={() => Taro.navigateTo({ url: '/pages/order/list/index' })}>
          <Text className={styles.listText}>我的订单</Text>
          <Text className={styles.listArrow}>›</Text>
        </View>
        <View className={styles.listItem} onClick={() => Taro.navigateTo({ url: '/pages/refund/list/index' })}>
          <Text className={styles.listText}>我的售后</Text>
          <Text className={styles.listArrow}>›</Text>
        </View>
      </View>

      {user ? (
        <View className={styles.loginBtn} onClick={logout}>
          <Text>退出登录</Text>
        </View>
      ) : (
        <View className={styles.loginBtn} onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>
          <Text>立即登录</Text>
        </View>
      )}
    </View>
  );
}
