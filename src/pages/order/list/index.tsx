import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { Order, OrderStatus } from '@/types';
import Price from '@/components/Price';
import Empty from '@/components/Empty';
import Loading from '@/components/Loading';
import styles from './index.module.scss';

const STATUS_MAP: Record<OrderStatus, string> = {
  pending: '待付款',
  paid: '待发货',
  shipping: '待收货',
  delivered: '已送达',
  completed: '已完成',
  cancelled: '已取消',
};

const TABS = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待付款' },
  { key: 'paid', label: '待发货' },
  { key: 'shipping', label: '待收货' },
  { key: 'completed', label: '已完成' },
];

export default function OrderListPage() {
  const { status: queryStatus } = Taro.getCurrentInstance().router?.params || {};
  const [active, setActive] = useState(queryStatus || 'all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get<Order[]>('/orders/my', { status: active });
      setOrders(res || []);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, [active]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useDidShow(() => {
    fetchOrders();
  });

  return (
    <View className={styles.page}>
      <View className={styles.tabs}>
        {TABS.map((t) => (
          <View
            key={t.key}
            className={`${styles.tab} ${active === t.key ? styles.tabActive : ''}`}
            onClick={() => setActive(t.key)}
          >
            <Text>{t.label}</Text>
          </View>
        ))}
      </View>
      {loading ? (
        <Loading />
      ) : orders.length === 0 ? (
        <Empty text="暂无订单" />
      ) : (
        <ScrollView scrollY style={{ height: 'calc(100vh - 88rpx)' }}>
          {orders.map((order) => (
            <View key={order.id} className={styles.order} onClick={() => Taro.navigateTo({ url: `/pages/order/detail/index?id=${order.id}` })}>
              <View className={styles.orderHeader}>
                <Text>订单号：{order.order_no}</Text>
                <Text className={styles.status}>{STATUS_MAP[order.status]}</Text>
              </View>
              {order.items.map((item) => (
                <View key={item.id} className={styles.item}>
                  <Image className={styles.thumb} src={item.product_image} mode="aspectFill" />
                  <View className={styles.info}>
                    <Text className={styles.name}>{item.product_name}</Text>
                    <Text className={styles.sku}>
                      {item.selected_size} / {item.selected_color} x{item.quantity}
                    </Text>
                  </View>
                </View>
              ))}
              <View className={styles.orderFooter}>
                <View className={styles.total}>
                  <Text>共{order.items.reduce((s, i) => s + i.quantity, 0)}件 实付：</Text>
                  <Price value={order.total_amount} size="md" />
                </View>
                {order.status === 'shipping' && (
                  <View
                    className={styles.action}
                    onClick={(e) => {
                      e.stopPropagation();
                      Taro.navigateTo({ url: `/pages/express/track/index?id=${order.id}` });
                    }}
                  >
                    <Text>查看物流</Text>
                  </View>
                )}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
