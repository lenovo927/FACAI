import { useState, useEffect } from 'react';
import Taro, { useRouter, useDidShow } from '@tarojs/taro';
import { View, Text, Button, ScrollView } from '@tarojs/components';
import api from '@/services/api';
import Loading from '@/components/Loading';
import Price from '@/components/Price';
import { Order, BankCard, PaymentChannel } from '@/types';
import styles from './index.module.scss';

const CHANNELS: { key: PaymentChannel; label: string; icon: string }[] = [
  { key: 'wechat', label: '微信支付', icon: '💚' },
  { key: 'alipay', label: '支付宝', icon: '💙' },
];

export default function PaymentPage() {
  const { params } = useRouter();
  const orderId = params.orderId || '';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [cards, setCards] = useState<BankCard[]>([]);
  const [channel, setChannel] = useState<PaymentChannel>('wechat');
  const [selectedCardId, setSelectedCardId] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const [orderRes, cardsRes] = await Promise.all([
        api.get<Order>(`/orders/${orderId}`),
        api.get<BankCard[]>('/payments/bank-cards'),
      ]);
      setOrder(orderRes);
      setCards(cardsRes || []);
      const defaultCard = (cardsRes || []).find((c) => c.is_default) || (cardsRes || [])[0];
      if (defaultCard) setSelectedCardId(defaultCard.id);
    } catch (e) {
      Taro.showToast({ title: '加载订单失败', icon: 'none' });
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) load();
  }, [orderId]);

  useDidShow(() => {
    if (orderId) load();
  });

  const handleSubmit = async () => {
    if (!order) return;
    if (channel === 'wechat' && !selectedCardId && cards.length > 0) {
      Taro.showToast({ title: '请选择支付银行卡', icon: 'none' });
      return;
    }
    try {
      setSubmitting(true);
      const res = await api.post('/payments/create', {
        orderId: order.id,
        amount: order.total_amount,
        channel,
        bankCardId: channel === 'wechat' ? selectedCardId : undefined,
      });
      const { paymentId, payParams, mock } = res as any;

      // 微信小程序真实微信支付
      const env = Taro.getEnv?.();
      if (channel === 'wechat' && env === 'WEAPP' && !mock) {
        Taro.requestPayment({
          ...payParams,
          success: () => handleWechatResult(paymentId, 'success'),
          fail: (err: any) => {
            const isCancel = err?.errMsg?.includes('cancel') || err?.errCode === -2;
            handleWechatResult(paymentId, isCancel ? 'cancel' : 'fail');
          },
        });
        return;
      }

      // H5 / 未配置真实密钥时进入结果页，结果页提供模拟操作
      Taro.navigateTo({ url: `/pages/payment/result/index?paymentId=${paymentId}` });
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '创建支付单失败', icon: 'none' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleWechatResult = async (paymentId: string, result: 'success' | 'fail' | 'cancel') => {
    try {
      await api.post(`/payments/${paymentId}/mock-result`, { result });
    } catch (e) {
      console.error(e);
    }
    Taro.navigateTo({ url: `/pages/payment/result/index?paymentId=${paymentId}` });
  };

  if (loading || !order) return <Loading />;

  return (
    <View className={styles.page}>
      <ScrollView scrollY className={styles.scroll}>
        <View className={styles.amountCard}>
          <Text className={styles.label}>支付金额</Text>
          <View className={styles.amount}>
            <Price value={order.total_amount} size="lg" />
          </View>
          <Text className={styles.orderNo}>订单号：{order.order_no}</Text>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>选择支付方式</Text>
          {CHANNELS.map((c) => (
            <View
              key={c.key}
              className={`${styles.channel} ${channel === c.key ? styles.channelActive : ''}`}
              onClick={() => setChannel(c.key)}
            >
              <Text className={styles.channelIcon}>{c.icon}</Text>
              <View className={styles.channelInfo}>
                <Text className={styles.channelName}>{c.label}</Text>
                <Text className={styles.channelTip}>
                  {c.key === 'wechat' ? '推荐微信用户使用' : '推荐支付宝用户使用'}
                </Text>
              </View>
              <View className={`${styles.radio} ${channel === c.key ? styles.radioActive : ''}`} />
            </View>
          ))}
        </View>

        {channel === 'wechat' && cards.length > 0 && (
          <View className={styles.section}>
            <Text className={styles.sectionTitle}>选择支付账户</Text>
            {cards.map((card) => (
              <View
                key={card.id}
                className={`${styles.card} ${selectedCardId === card.id ? styles.cardActive : ''}`}
                onClick={() => setSelectedCardId(card.id)}
              >
                <View className={styles.cardInfo}>
                  <Text className={styles.bankName}>{card.bank_name}</Text>
                  <Text className={styles.cardMask}>
                    {card.card_type === 'credit' ? '信用卡' : '借记卡'} {card.card_no_mask}
                  </Text>
                </View>
                <View className={`${styles.radio} ${selectedCardId === card.id ? styles.radioActive : ''}`} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View className={styles.footer}>
        <Button
          className={styles.submitBtn}
          loading={submitting}
          disabled={submitting}
          onClick={handleSubmit}
        >
          {submitting ? '正在支付...' : `确认支付 ¥${order.total_amount.toFixed(2)}`}
        </Button>
      </View>
    </View>
  );
}
