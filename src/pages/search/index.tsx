import { useState, useEffect } from 'react';
import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro from '@tarojs/taro';
import api from '@/services/api';
import { Product } from '@/types';
import ProductCard from '@/components/ProductCard';
import Empty from '@/components/Empty';
import Loading from '@/components/Loading';
import styles from './index.module.scss';

const HISTORY_KEY = 'search_history';

export default function SearchPage() {
  const [keyword, setKeyword] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const h = Taro.getStorageSync(HISTORY_KEY) || [];
    setHistory(Array.isArray(h) ? h : []);
  }, []);

  const saveHistory = (kw: string) => {
    if (!kw.trim()) return;
    const next = [kw, ...history.filter((k) => k !== kw)].slice(0, 10);
    setHistory(next);
    Taro.setStorageSync(HISTORY_KEY, next);
  };

  const clearHistory = () => {
    setHistory([]);
    Taro.removeStorageSync(HISTORY_KEY);
  };

  const search = async (kw?: string) => {
    const q = (kw ?? keyword).trim();
    if (!q) return;
    setKeyword(q);
    setLoading(true);
    setSearched(true);
    try {
      const res = await api.get<{ list: Product[] }>('/products', { search: q, pageSize: 50 });
      setProducts(res.list || []);
      saveHistory(q);
    } catch (e) {
      Taro.showToast({ title: '搜索失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className={styles.page}>
      <View className={styles.header}>
        <View className={styles.searchBox}>
          <Text className={styles.searchIcon}>🔍</Text>
          <Input
            className={styles.input}
            value={keyword}
            placeholder="搜索商品名称"
            confirmType="search"
            onInput={(e) => setKeyword(e.detail.value)}
            onConfirm={() => search()}
          />
          {keyword && (
            <Text className={styles.clear} onClick={() => setKeyword('')}>
              ✕
            </Text>
          )}
        </View>
        <Text className={styles.cancel} onClick={() => Taro.navigateBack()}>
          取消
        </Text>
      </View>

      {!searched ? (
        <ScrollView scrollY className={styles.scroll}>
          {history.length > 0 && (
            <View className={styles.section}>
              <View className={styles.sectionHeader}>
                <Text className={styles.sectionTitle}>搜索历史</Text>
                <Text className={styles.clearText} onClick={clearHistory}>
                  清空
                </Text>
              </View>
              <View className={styles.tags}>
                {history.map((h) => (
                  <View key={h} className={styles.tag} onClick={() => search(h)}>
                    <Text className={styles.tagText}>{h}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          <View className={styles.section}>
            <Text className={styles.sectionTitle}>热门搜索</Text>
            <View className={styles.tags}>
              {['西装', '连衣裙', '外套', '衬衫', '裤装'].map((t) => (
                <View key={t} className={styles.tag} onClick={() => search(t)}>
                  <Text className={styles.tagText}>{t}</Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      ) : (
        <ScrollView scrollY className={styles.scroll}>
          {loading ? (
            <Loading />
          ) : products.length > 0 ? (
            <View className={styles.grid}>
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </View>
          ) : (
            <Empty text={`未找到「${keyword}」相关商品`} />
          )}
        </ScrollView>
      )}
    </View>
  );
}
