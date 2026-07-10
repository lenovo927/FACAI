import { View } from '@tarojs/components';
import styles from './index.module.scss';

export default function Loading() {
  return (
    <View className={styles.loading}>
      <View className={styles.spinner} />
    </View>
  );
}
