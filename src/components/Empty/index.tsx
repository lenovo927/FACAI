import { View, Text } from '@tarojs/components';
import styles from './index.module.scss';

interface EmptyProps {
  text?: string;
}

export default function Empty({ text = '暂无数据' }: EmptyProps) {
  return (
    <View className={styles.empty}>
      <Text className={styles.text}>{text}</Text>
    </View>
  );
}
