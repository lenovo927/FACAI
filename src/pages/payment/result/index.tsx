import { useState, useEffect } from 'react';
import Taro, { useRouter } from '@tarojs/taro';
import { View, Text, Button } from '@tarojs/components';
import api from '@/services/api';
import Loading from '@/components/Loading';
import Price from '@/components/Price';
import { Payment } from '@/types';
import styles from './index.module.scss';

const STATUS_MAP: Record<string, { icon: string; title: string; desc: string }> = {
  success: { icon: '✅', title: '支付成功', desc: '我们将尽快为您发货' },
  failed: { icon: '❌', title: '支付失败', desc: '请检查账户余额或网络后重试' },
  cancelled: { icon: '⚠️', title: '支付已取消', desc: '您已取消本次支付' },
  timeout: { icon: '⏰', title: '支付超时', desc: '订单已超时关闭，请重新下单' },
  pending: { icon: '⏳', title: '等待支付', desc: '请在有效期内完成支付' },
  processing: { icon: '⏳', title: '支付处理中', desc: '正在查询支付结果' },
};

export default function PaymentResultPage() {
  const { params } = useRouter();
  const paymentId = params.paymentId || '';

  const [loading, setLoading] = useState(true);
  const [payment, setPayment] = useState<Payment | null>(null);

  const load = async () => {
    try {
      const res = await api.get<Payment>(`/payments/${paymentId}/status`);
      setPayment(res);
    } catch (e) {
      Taro.showToast({ title: '查询支付状态失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paymentId) load();
  }, [paymentId]);

  useEffect(() => {
    if (!payment || ['success', 'failed', 'cancelled', 'timeout'].includes(payment.status)) return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [payment]);

  const mockResult = async (result: 'success' | 'fail' | 'cancel') => {
    try {
      await api.post(`/payments/${paymentId}/mock-result`, { result });
      load();
    } catch (e) {
      Taro.showToast({ title: '操作失败', icon: 'none' });
    }
  };

  const goOrder = () => {
    if (!payment) return;
    Taro.redirectTo({ url: `/pages/order/detail/index?id=${payment.orderId}` });
  };

  const goHome = () => {
    Taro.switchTab({ url: '/pages/home/index' });
  };

  const retryPay = () => {
    if (!payment) return;
    Taro.redirectTo({ url: `/pages/payment/index?orderId=${payment.orderId}` });
  };

  if (loading || !payment) return <Loading />;

  const meta = STATUS_MAP[payment.status] || STATUS_MAP.pending;
  const isFinal = ['success', 'failed', 'cancelled', 'timeout'].includes(payment.status);
  const isMock = payment.mock !== false;

  return (
    <View className={styles.page}>
      <View className={styles.card}>
        <Text className={styles.icon}>{meta.icon}</Text>
        <Text className={styles.title}>{meta.title}</Text>
        <View className={styles.amount}>
          <Price value={payment.amount} size="lg" />
        </View>
        <Text className={styles.desc}>{meta.desc}</Text>
      </View>

      {!isFinal && (
        <View className={styles.tips}>
          <Text className={styles.tipsTitle}>正在等待支付结果...</Text>
          <Text className={styles.tipsText}>如已完成支付，请稍等片刻</Text>
        </View>
      )}

      {isMock && !isFinal && (
        <View className={styles.mockPanel}>
          <Text className={styles.mockTitle}>测试模拟面板</Text>
          <View className={styles.mockBtns}>
            <Button className={`${styles.mockBtn} ${styles.success}`} onClick={() => mockResult('success')}>
              模拟成功
            </Button>
            <Button className={`${styles.mockBtn} ${styles.fail}`} onClick={() => mockResult('fail')}>
              模拟失败
            </Button>
            <Button className={`${styles.mockBtn} ${styles.cancel}`} onClick={() => mockResult('cancel')}>
              模拟取消
            </Button>
          </View>
        </View>
      )}

      <View className={styles.actions}>
        {payment.status === 'success' && (
          <Button className={styles.primaryBtn} onClick={goOrder}>
            查看订单
          </Button>
        )}
        {['failed', 'cancelled', 'timeout'].includes(payment.status) && (
          <Button className={styles.primaryBtn} onClick={retryPay}>
            重新支付
          </Button>
        )}
        <Button className={styles.ghostBtn} onClick={goHome}>
          返回首页
        </Button>
      </View>
    </View>
  );
}
