import { useState, useEffect } from 'react';
import { View, Text, Textarea, Image } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import api from '@/services/api';
import { Order, OrderItem } from '@/types';
import Loading from '@/components/Loading';
import styles from './index.module.scss';

export default function ReviewPage() {
  const { params } = useRouter();
  const orderId = params.orderId || '';
  const [order, setOrder] = useState<Order | null>(null);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    api.get<Order>(`/orders/${orderId}`).then(setOrder).catch(() => Taro.showToast({ title: '加载失败', icon: 'none' }));
  }, [orderId]);

  useEffect(() => {
    if (order?.items?.length) {
      setSelectedProductId(order.items[0].product_id);
    }
  }, [order]);

  const submit = async () => {
    if (!selectedProductId || !order) return;
    try {
      setSubmitting(true);
      await api.post(`/products/${selectedProductId}/reviews`, { orderId, rating, content, images: [] });
      Taro.showToast({ title: '评价成功', icon: 'success' });
      setTimeout(() => Taro.navigateBack(), 800);
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '评价失败', icon: 'none' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!order) return <Loading />;

  const renderStars = () => {
    return (
      <View className={styles.stars}>
        {[1, 2, 3, 4, 5].map((s) => (
          <Text key={s} className={styles.star} onClick={() => setRating(s)}>
            {s <= rating ? '★' : '☆'}
          </Text>
        ))}
      </View>
    );
  };

  return (
    <View className={styles.page}>
      <View className={styles.section}>
        <Text className={styles.sectionTitle}>选择要评价的商品</Text>
        {order.items.map((item: OrderItem) => (
          <View
            key={item.product_id}
            className={`${styles.item} ${selectedProductId === item.product_id ? styles.itemActive : ''}`}
            onClick={() => setSelectedProductId(item.product_id)}
          >
            <Image className={styles.thumb} src={item.product_image} mode="aspectFill" />
            <View className={styles.info}>
              <Text className={styles.name}>{item.product_name}</Text>
              <Text className={styles.sku}>
                {item.selected_size} / {item.selected_color}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View className={styles.section}>
        <Text className={styles.sectionTitle}>评分</Text>
        {renderStars()}
      </View>

      <View className={styles.section}>
        <Text className={styles.sectionTitle}>评价内容</Text>
        <Textarea
          className={styles.textarea}
          value={content}
          onInput={(e) => setContent(e.detail.value)}
          placeholder="说说商品质量、物流体验..."
          maxlength={500}
        />
      </View>

      <View className={styles.footer}>
        <View className={`${styles.submit} ${submitting ? styles.disabled : ''}`} onClick={submit}>
          <Text className={styles.submitText}>{submitting ? '提交中...' : '提交评价'}</Text>
        </View>
      </View>
    </View>
  );
}
