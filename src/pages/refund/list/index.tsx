import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import Empty from '@/components/Empty';
import Loading from '@/components/Loading';
import styles from './index.module.scss';

interface Refund {
  id: string;
  order_id: string;
  type: 'refund' | 'return';
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  amount: number;
  reject_reason?: string;
  created_at: string;
}

const STATUS_TEXT: Record<string, string> = {
  pending: '审核中',
  approved: '已通过',
  rejected: '已拒绝',
  completed: '已完成',
};

const TYPE_TEXT: Record<string, string> = {
  refund: '仅退款',
  return: '退货退款',
};

export default function RefundListPage() {
  const [list, setList] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get<Refund[]>('/refunds');
      setList(res || []);
    } catch (e) {
      Taro.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useDidShow(() => {
    load();
  });

  if (loading) return <Loading />;

  return (
    <ScrollView scrollY className={styles.page} style={{ height: '100vh' }}>
      {list.length === 0 ? (
        <Empty text="暂无售后记录" />
      ) : (
        <View className={styles.list}>
          {list.map((r) => (
            <View key={r.id} className={styles.card}>
              <View className={styles.header}>
                <Text className={styles.type}>{TYPE_TEXT[r.type]}</Text>
                <Text className={styles.status}>{STATUS_TEXT[r.status]}</Text>
              </View>
              <Text className={styles.order}>订单号：{r.order_id}</Text>
              <Text className={styles.reason}>原因：{r.reason}</Text>
              {r.reject_reason && <Text className={styles.reject}>拒绝原因：{r.reject_reason}</Text>}
              <Text className={styles.amount}>退款金额：¥{Number(r.amount).toFixed(2)}</Text>
              <Text className={styles.time}>{new Date(r.created_at).toLocaleString()}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
