import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { Product, Category } from '@/types';
import ProductCard from '@/components/ProductCard';
import Loading from '@/components/Loading';
import Empty from '@/components/Empty';
import styles from './index.module.scss';

export default function HomePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [catRes, prodRes] = await Promise.all([
        api.get<Category[]>('/categories'),
        api.get<{ list: Product[] }>('/products', { pageSize: 10 }),
      ]);
      setCategories(catRes.filter((c) => !c.parent_id).slice(0, 8));
      setProducts(prodRes.list || []);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useDidShow(() => {
    fetchData();
  });

  const goCategory = (id: string) => {
    Taro.switchTab({ url: '/pages/category/index' });
    if (id) {
      Taro.setStorageSync('selected_category', id);
    }
  };

  return (
    <ScrollView scrollY className={styles.page} style={{ height: '100vh' }}>
      <View className={styles.header}>
        <View
          className={styles.search}
          onClick={() => Taro.navigateTo({ url: '/pages/category/index' })}
        >
          <Text className={styles.searchText}>搜索商品</Text>
        </View>
      </View>

      <View className={styles.banner}>
        <Image
          className={styles.bannerImage}
          src="https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&h=400&fit=crop"
          mode="aspectFill"
        />
      </View>

      <View className={styles.section}>
        <Text className={styles.sectionTitle}>商品分类</Text>
        <View className={styles.categories}>
          {categories.map((cat) => (
            <View key={cat.id} className={styles.categoryItem} onClick={() => goCategory(cat.id)}>
              <View className={styles.categoryIcon}>
                <Text style={{ fontSize: '40rpx' }}>✨</Text>
              </View>
              <Text className={styles.categoryName}>{cat.name}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className={styles.section}>
        <Text className={styles.sectionTitle}>为你推荐</Text>
        {loading ? (
          <Loading />
        ) : products.length === 0 ? (
          <Empty text="暂无商品" />
        ) : (
          <View className={styles.grid}>
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
