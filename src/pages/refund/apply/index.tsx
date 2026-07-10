import { useState } from 'react';
import { View, Text, Textarea, Radio, RadioGroup, Label } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import api from '@/services/api';
import styles from './index.module.scss';

export default function RefundApplyPage() {
  const { orderId } = useRouter().params;
  const [type, setType] = useState<'refund' | 'return'>('refund');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!reason.trim()) {
      Taro.showToast({ title: '请填写售后原因', icon: 'none' });
      return;
    }
    try {
      setLoading(true);
      await api.post(`/orders/${orderId}/refund`, { type, reason });
      Taro.showToast({ title: '申请已提交', icon: 'success' });
      setTimeout(() => Taro.navigateBack(), 800);
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '提交失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className={styles.page}>
      <View className={styles.card}>
        <Text className={styles.label}>售后类型</Text>
        <RadioGroup className={styles.types} onChange={(e) => setType(e.detail.value as any)}>
          <Label className={styles.typeItem}>
            <Radio value="refund" checked={type === 'refund'} />
            <Text>仅退款</Text>
          </Label>
          <Label className={styles.typeItem}>
            <Radio value="return" checked={type === 'return'} />
            <Text>退货退款</Text>
          </Label>
        </RadioGroup>
      </View>

      <View className={styles.card}>
        <Text className={styles.label}>售后原因</Text>
        <Textarea
          className={styles.textarea}
          value={reason}
          onInput={(e) => setReason(e.detail.value)}
          placeholder="请描述您遇到的问题"
          maxlength={200}
        />
      </View>

      <View className={`${styles.submit} ${loading ? styles.disabled : ''}`} onClick={!loading ? submit : undefined}>
        <Text className={styles.submitText}>提交申请</Text>
      </View>
    </View>
  );
}
