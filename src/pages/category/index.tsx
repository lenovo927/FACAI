import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { Product, Category } from '@/types';
import ProductCard from '@/components/ProductCard';
import Loading from '@/components/Loading';
import Empty from '@/components/Empty';
import styles from './index.module.scss';

export default function CategoryPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeId, setActiveId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCategories = useCallback(async () => {
    const res = await api.get<Category[]>('/categories');
    const roots = res.filter((c) => !c.parent_id);
    setCategories(roots);
    const stored = Taro.getStorageSync('selected_category');
    setActiveId(stored || roots[0]?.id || '');
    Taro.removeStorageSync('selected_category');
  }, []);

  const fetchProducts = useCallback(async (categoryId: string) => {
    if (!categoryId) return;
    try {
      setLoading(true);
      const res = await api.get<{ list: Product[] }>('/products', {
        category: categoryId,
        pageSize: 20,
      });
      setProducts(res.list || []);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useDidShow(() => {
    fetchCategories();
    fetchProducts(activeId);
  });

  useEffect(() => {
    fetchProducts(activeId);
  }, [activeId, fetchProducts]);

  return (
    <View className={styles.page}>
      <ScrollView scrollY className={styles.sidebar}>
        {categories.map((cat) => (
          <View
            key={cat.id}
            className={`${styles.sideItem} ${activeId === cat.id ? styles.sideItemActive : ''}`}
            onClick={() => setActiveId(cat.id)}
          >
            <Text>{cat.name}</Text>
          </View>
        ))}
      </ScrollView>
      <ScrollView scrollY className={styles.content}>
        {loading ? (
          <Loading />
        ) : products.length === 0 ? (
          <Empty text="该分类暂无商品" />
        ) : (
          <View className={styles.grid}>
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
