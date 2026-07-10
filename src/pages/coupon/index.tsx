import { useState, useEffect } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { Coupon } from '@/types';
import Loading from '@/components/Loading';
import Empty from '@/components/Empty';
import styles from './index.module.scss';

export default function CouponCenterPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get<Coupon[]>('/coupons');
      setCoupons(res || []);
    } catch (e) {
      Taro.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useDidShow(() => {
    load();
  });

  const claim = async (id: string) => {
    try {
      await api.post(`/coupons/${id}/claim`, {});
      Taro.showToast({ title: '领取成功', icon: 'success' });
      load();
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '领取失败', icon: 'none' });
    }
  };

  if (loading) return <Loading />;

  return (
    <ScrollView scrollY className={styles.page} style={{ height: '100vh' }}>
      {coupons.length === 0 ? (
        <Empty text="暂无可用优惠券" />
      ) : (
        <View className={styles.list}>
          {coupons.map((c) => (
            <View key={c.id} className={styles.card}>
              <View className={styles.left}>
                <Text className={styles.value}>
                  {c.type === 'fixed' ? `¥${c.value}` : `${c.value}折`}
                </Text>
                <Text className={styles.min}>满{c.min_order_amount}可用</Text>
              </View>
              <View className={styles.right}>
                <Text className={styles.name}>{c.name}</Text>
                <Text className={styles.time}>
                  有效期至 {new Date(c.end_time).toLocaleDateString()}
                </Text>
              </View>
              <View
                className={`${styles.btn} ${(c as any).claimed ? styles.disabled : ''}`}
                onClick={() => !(c as any).claimed && claim(c.id)}
              >
                <Text className={styles.btnText}>
                  {(c as any).claimed ? '已领取' : '领取'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
