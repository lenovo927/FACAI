import { View, Text, Image } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Product } from '@/types';
import Price from '@/components/Price';
import styles from './index.module.scss';

interface ProductCardProps {
  product: Product;
}

export default function ProductCard({ product }: ProductCardProps) {
  const goDetail = () => {
    Taro.navigateTo({ url: `/pages/product/detail/index?id=${product.id}` });
  };

  return (
    <View className={styles.card} onClick={goDetail}>
      <Image className={styles.image} src={product.images[0] || ''} mode="aspectFill" />
      <View className={styles.content}>
        <Text className={styles.name}>{product.name}</Text>
        <View className={styles.meta}>
          <Price value={product.price} original={product.original_price} size="md" />
          <Text className={styles.sales}>{product.sales}人付款</Text>
        </View>
      </View>
    </View>
  );
}
