import { View, Text } from '@tarojs/components';
import styles from './index.module.scss';

interface PriceProps {
  value: number;
  original?: number;
  size?: 'sm' | 'md' | 'lg';
}

export default function Price({ value, original, size = 'md' }: PriceProps) {
  const formatted = value.toFixed(2);
  return (
    <View className={`${styles.price} ${styles[size]}`}>
      <Text className={styles.symbol}>¥</Text>
      <Text>{formatted}</Text>
      {original && original > value && (
        <Text className={styles.original}>¥{original.toFixed(2)}</Text>
      )}
    </View>
  );
}
