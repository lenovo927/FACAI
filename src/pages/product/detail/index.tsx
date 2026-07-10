import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, Swiper, SwiperItem } from '@tarojs/components';
import Taro from '@tarojs/taro';
import api from '@/services/api';
import { Product, Review } from '@/types';
import Price from '@/components/Price';
import Loading from '@/components/Loading';
import styles from './index.module.scss';

export default function ProductDetailPage() {
  const { id } = Taro.getCurrentInstance().router?.params || {};
  const [product, setProduct] = useState<Product | null>(null);
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewSummary, setReviewSummary] = useState({ total: 0, average: '0.0' });

  const fetchProduct = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<Product>(`/products/${id}`);
      setProduct(res);
      if (res.sizes?.length) setSize(res.sizes[0]);
      if (res.colors?.length) setColor(res.colors[0].name);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    }
  }, [id]);

  const fetchReviews = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<{ list: Review[]; summary: { total: number; average: string } }>(`/products/${id}/reviews`);
      setReviews(res.list || []);
      setReviewSummary(res.summary || { total: 0, average: '0.0' });
    } catch (e) {
      console.error(e);
    }
  }, [id]);

  useEffect(() => {
    fetchProduct();
    fetchReviews();
  }, [fetchProduct, fetchReviews]);

  const addToCart = async () => {
    if (!product) return;
    try {
      await api.post('/cart', {
        productId: product.id,
        quantity,
        selectedSize: size,
        selectedColor: color,
      });
      Taro.showToast({ title: '已加入购物车', icon: 'success' });
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加入失败', icon: 'none' });
    }
  };

  const buyNow = async () => {
    if (!product) return;
    await addToCart();
    Taro.switchTab({ url: '/pages/cart/index' });
  };

  if (!product) return <Loading />;

  return (
    <View className={styles.page}>
      <Swiper className={styles.swiper} indicatorDots autoplay>
        {product.images.map((img, idx) => (
          <SwiperItem key={idx}>
            <Image className={styles.image} src={img} mode="aspectFill" />
          </SwiperItem>
        ))}
      </Swiper>

      <View className={styles.info}>
        <View className={styles.priceRow}>
          <Price value={product.price} original={product.original_price} size="lg" />
        </View>
        <Text className={styles.name}>{product.name}</Text>
        <View className={styles.meta}>
          <Text>销量 {product.sales}</Text>
          <Text>库存 {product.stock}</Text>
        </View>
      </View>

      <View className={styles.panel}>
        <Text className={styles.panelTitle}>尺码</Text>
        <View className={styles.options}>
          {product.sizes.map((s) => (
            <Text
              key={s}
              className={`${styles.option} ${size === s ? styles.optionActive : ''}`}
              onClick={() => setSize(s)}
            >
              {s}
            </Text>
          ))}
        </View>
      </View>

      <View className={styles.panel}>
        <Text className={styles.panelTitle}>颜色</Text>
        <View className={styles.options}>
          {product.colors.map((c) => (
            <Text
              key={c.name}
              className={`${styles.option} ${color === c.name ? styles.optionActive : ''}`}
              onClick={() => setColor(c.name)}
            >
              {c.name}
            </Text>
          ))}
        </View>
      </View>

      <View className={styles.panel}>
        <Text className={styles.panelTitle}>数量</Text>
        <View className={styles.quantity}>
          <View className={styles.qtyBtn} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
            <Text>-</Text>
          </View>
          <Text className={styles.qtyValue}>{quantity}</Text>
          <View className={styles.qtyBtn} onClick={() => setQuantity((q) => q + 1)}>
            <Text>+</Text>
          </View>
        </View>
      </View>

      <View className={styles.panel}>
        <Text className={styles.panelTitle}>商品评价</Text>
        <View className={styles.reviewSummary}>
          <Text className={styles.reviewScore}>{reviewSummary.average}</Text>
          <Text className={styles.reviewCount}>{reviewSummary.total} 条评价</Text>
        </View>
        {reviews.length === 0 ? (
          <Text className={styles.desc}>暂无评价</Text>
        ) : (
          reviews.slice(0, 3).map((r) => (
            <View key={r.id} className={styles.reviewItem}>
              <View className={styles.reviewHeader}>
                <Text className={styles.reviewUser}>{r.user_phone?.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') || '匿名用户'}</Text>
                <Text className={styles.reviewRating}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
              </View>
              <Text className={styles.reviewContent}>{r.content || '用户未填写评价内容'}</Text>
              <Text className={styles.reviewDate}>{new Date(r.created_at).toLocaleDateString()}</Text>
            </View>
          ))
        )}
      </View>

      <View className={styles.panel}>
        <Text className={styles.panelTitle}>商品详情</Text>
        <Text className={styles.desc}>{product.description || '暂无详情'}</Text>
      </View>

      <View className={styles.footer}>
        <View className={styles.btnSecondary} onClick={addToCart}>
          <Text>加入购物车</Text>
        </View>
        <View className={styles.btnPrimary} onClick={buyNow}>
          <Text>立即购买</Text>
        </View>
      </View>
    </View>
  );
}
