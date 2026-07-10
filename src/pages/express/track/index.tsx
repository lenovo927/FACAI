import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro from '@tarojs/taro';
import api from '@/services/api';
import { ExpressInfo, ExpressNode } from '@/types';
import Loading from '@/components/Loading';
import Empty from '@/components/Empty';
import styles from './index.module.scss';

export default function ExpressTrackPage() {
  const { id } = Taro.getCurrentInstance().router?.params || {};
  const [info, setInfo] = useState<ExpressInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTrack = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<ExpressInfo>(`/express/${id}/track`);
      setInfo(res);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchTrack();
  }, [fetchTrack]);

  if (loading) return <Loading />;
  if (!info || info.list.length === 0) return <Empty text="暂无物流信息" />;

  return (
    <ScrollView scrollY className={styles.page} style={{ height: '100vh' }}>
      <View className={styles.header}>
        <Text className={styles.company}>{info.company || '物流信息'}</Text>
        <Text className={styles.number}>运单号：{info.number}</Text>
      </View>
      <View className={styles.timeline}>
        {info.list.map((node: ExpressNode, idx: number) => (
          <View key={idx} className={styles.node}>
            {idx !== info.list.length - 1 && <View className={styles.line} />}
            <View className={`${styles.dot} ${idx === 0 ? styles.dotActive : ''}`} />
            <View className={styles.content}>
              <Text className={`${styles.context} ${idx === 0 ? styles.contextActive : ''}`}>
                {node.context}
              </Text>
              <Text className={styles.time}>{node.time}</Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
