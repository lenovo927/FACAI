import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { CartItem } from '@/types';
import Price from '@/components/Price';
import Empty from '@/components/Empty';
import Loading from '@/components/Loading';
import { useCartStore } from '@/store/cart';
import styles from './index.module.scss';

export default function CartPage() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const setCartCount = useCartStore((s) => s.setCount);

  const fetchCart = useCallback(async () => {
    try {
      const res = await api.get<{ items: CartItem[] }>('/cart');
      const list = res.items || [];
      setItems(list);
      setCartCount(list.length);
      setSelected(new Set(list.filter((i) => i.selected).map((i) => i.id)));
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, [setCartCount]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  useDidShow(() => {
    fetchCart();
  });

  const updateQty = async (item: CartItem, delta: number) => {
    const qty = Math.max(1, item.quantity + delta);
    await api.put(`/cart/${item.id}`, { quantity: qty });
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, quantity: qty } : i)));
  };

  const removeItem = async (id: string) => {
    await api.delete(`/cart/${id}`);
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    setCartCount(next.length);
  };

  const toggleSelect = async (item: CartItem) => {
    const next = new Set(selected);
    const isSelected = next.has(item.id);
    if (isSelected) next.delete(item.id);
    else next.add(item.id);
    setSelected(next);
    await api.put(`/cart/${item.id}`, { selected: !isSelected });
  };

  const total = items
    .filter((i) => selected.has(i.id))
    .reduce((sum, i) => sum + i.price * i.quantity, 0);

  const goCheckout = () => {
    const ids = items.filter((i) => selected.has(i.id)).map((i) => i.id);
    if (!ids.length) {
      Taro.showToast({ title: '请选择商品', icon: 'none' });
      return;
    }
    Taro.navigateTo({ url: `/pages/checkout/index?ids=${ids.join(',')}` });
  };

  if (loading) return <Loading />;

  return (
    <View className={styles.page}>
      {items.length === 0 ? (
        <Empty text="购物车是空的" />
      ) : (
        <ScrollView scrollY style={{ height: 'calc(100vh - 144rpx)' }}>
          {items.map((item) => (
            <View key={item.id} className={styles.item}>
              <View
                className={`${styles.checkbox} ${selected.has(item.id) ? styles.checkboxActive : ''}`}
                onClick={() => toggleSelect(item)}
              >
                {selected.has(item.id) && <Text style={{ color: '#fff', fontSize: '24rpx' }}>✓</Text>}
              </View>
              <Image className={styles.thumb} src={item.image} mode="aspectFill" />
              <View className={styles.info}>
                <Text className={styles.name}>{item.name}</Text>
                <Text className={styles.sku}>
                  {item.selected_size} / {item.selected_color}
                </Text>
                <View className={styles.row}>
                  <Price value={item.price} size="md" />
                  <View className={styles.quantity}>
                    <View className={styles.qtyBtn} onClick={() => updateQty(item, -1)}>
                      <Text>-</Text>
                    </View>
                    <Text className={styles.qtyValue}>{item.quantity}</Text>
                    <View className={styles.qtyBtn} onClick={() => updateQty(item, 1)}>
                      <Text>+</Text>
                    </View>
                    <Text className={styles.delete} onClick={() => removeItem(item.id)}>
                      删除
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <View className={styles.footer}>
        <Text className={styles.total}>
          合计：<Text className={styles.totalPrice}>¥{total.toFixed(2)}</Text>
        </Text>
        <View className={styles.checkout} onClick={goCheckout}>
          <Text>去结算</Text>
        </View>
      </View>
    </View>
  );
}
