import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { Order, OrderStatus } from '@/types';
import Price from '@/components/Price';
import Loading from '@/components/Loading';
import styles from './index.module.scss';

const STATUS_MAP: Record<OrderStatus, string> = {
  pending: '待付款',
  paid: '待发货',
  shipping: '待收货',
  delivered: '已送达',
  completed: '已完成',
  cancelled: '已取消',
  refunding: '售后中',
  refunded: '已退款',
};

export default function OrderDetailPage() {
  const { id } = Taro.getCurrentInstance().router?.params || {};
  const [order, setOrder] = useState<Order | null>(null);

  const fetchOrder = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<Order>(`/orders/${id}`);
      setOrder(res);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    }
  }, [id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  useDidShow(() => {
    fetchOrder();
  });

  const handleCancel = async () => {
    if (!order) return;
    const { confirm } = await Taro.showModal({ title: '取消订单', content: '确定取消该订单吗？', showCancel: true });
    if (!confirm) return;
    try {
      await api.post(`/orders/${order.id}/cancel`, {});
      Taro.showToast({ title: '已取消', icon: 'success' });
      fetchOrder();
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '取消失败', icon: 'none' });
    }
  };

  const handleConfirmReceipt = async () => {
    if (!order) return;
    const { confirm } = await Taro.showModal({ title: '确认收货', content: '确认已收到商品？', showCancel: true });
    if (!confirm) return;
    try {
      await api.post(`/orders/${order.id}/confirm-receipt`, {});
      Taro.showToast({ title: '已确认收货', icon: 'success' });
      fetchOrder();
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '确认失败', icon: 'none' });
    }
  };

  if (!order) return <Loading />;

  return (
    <View className={styles.page}>
      <ScrollView scrollY className={styles.scroll} style={{ height: 'calc(100vh - 120rpx)' }}>
      <View className={styles.statusCard}>
        <Text className={styles.statusText}>{STATUS_MAP[order.status]}</Text>
      </View>

      {order.shippingAddress && (
        <View className={styles.card}>
          <Text className={styles.sectionTitle}>收货信息</Text>
          <Text className={styles.addressName}>
            {order.shippingAddress.receiver_name} {order.shippingAddress.phone}
          </Text>
          <Text className={styles.addressDetail}>
            {order.shippingAddress.province}
            {order.shippingAddress.city}
            {order.shippingAddress.district}
            {order.shippingAddress.detail_address}
          </Text>
        </View>
      )}

      <View className={styles.card}>
        <Text className={styles.sectionTitle}>商品清单</Text>
        {order.items.map((item) => (
          <View key={item.id} className={styles.item}>
            <Image className={styles.thumb} src={item.product_image} mode="aspectFill" />
            <View className={styles.info}>
              <Text className={styles.name}>{item.product_name}</Text>
              <Text className={styles.sku}>
                {item.selected_size} / {item.selected_color} x{item.quantity}
              </Text>
              <Price value={item.price} size="md" />
            </View>
          </View>
        ))}
      </View>

      <View className={styles.card}>
        <View className={styles.row}>
          <Text>商品小计</Text>
          <Text>¥{order.subtotal.toFixed(2)}</Text>
        </View>
        <View className={styles.row}>
          <Text>运费</Text>
          <Text>¥{order.shipping_fee.toFixed(2)}</Text>
        </View>
        <View className={styles.row}>
          <Text>优惠</Text>
          <Text>-¥{order.discount.toFixed(2)}</Text>
        </View>
        <View className={styles.row}>
          <Text>实付金额</Text>
          <Text className={styles.total}>¥{order.total_amount.toFixed(2)}</Text>
        </View>
      </View>

      {(order.status === 'shipping' || order.status === 'delivered' || order.status === 'completed') && (
        <View className={styles.card}>
          <Text className={styles.sectionTitle}>物流信息</Text>
          <View className={styles.row}>
            <Text>物流公司</Text>
            <Text>{order.tracking_company || '-'}</Text>
          </View>
          <View className={styles.row}>
            <Text>运单号</Text>
            <Text>{order.tracking_number || '-'}</Text>
          </View>
          <View
            className={styles.action}
            onClick={() => Taro.navigateTo({ url: `/pages/express/track/index?id=${order.id}` })}
          >
            <Text>查看物流进度</Text>
          </View>
        </View>
      )}
      </ScrollView>

      <View className={styles.footer}>
        {order.status === 'pending' && (
          <>
            <View className={styles.secondaryBtn} onClick={handleCancel}>
              <Text className={styles.secondaryBtnText}>取消订单</Text>
            </View>
            <View className={styles.payBtn} onClick={() => Taro.navigateTo({ url: `/pages/payment/index?orderId=${order.id}` })}>
              <Text className={styles.payBtnText}>去支付</Text>
            </View>
          </>
        )}
        {order.status === 'shipping' && (
          <>
            <View className={styles.secondaryBtn} onClick={() => Taro.navigateTo({ url: `/pages/express/track/index?id=${order.id}` })}>
              <Text className={styles.secondaryBtnText}>查看物流</Text>
            </View>
            <View className={styles.payBtn} onClick={handleConfirmReceipt}>
              <Text className={styles.payBtnText}>确认收货</Text>
            </View>
          </>
        )}
        {(order.status === 'delivered' || order.status === 'completed') && (
          <>
            <View className={styles.secondaryBtn} onClick={() => Taro.navigateTo({ url: `/pages/express/track/index?id=${order.id}` })}>
              <Text className={styles.secondaryBtnText}>查看物流</Text>
            </View>
            <View className={styles.payBtn} onClick={() => Taro.navigateTo({ url: `/pages/review/index?orderId=${order.id}` })}>
              <Text className={styles.payBtnText}>去评价</Text>
            </View>
          </>
        )}
        {(order.status === 'paid' || order.status === 'shipping' || order.status === 'delivered' || order.status === 'completed') && (
          <View className={styles.secondaryBtn} onClick={() => Taro.navigateTo({ url: `/pages/refund/apply/index?orderId=${order.id}` })}>
            <Text className={styles.secondaryBtnText}>申请售后</Text>
          </View>
        )}
        {order.status === 'cancelled' && (
          <View className={styles.secondaryBtn} onClick={() => Taro.switchTab({ url: '/pages/home/index' })}>
            <Text className={styles.secondaryBtnText}>返回首页</Text>
          </View>
        )}
      </View>
    </View>
  );
}
