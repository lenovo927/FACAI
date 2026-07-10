import { View, Text, ScrollView } from '@tarojs/components';
import styles from './index.module.scss';

export default function PrivacyPage() {
  return (
    <ScrollView scrollY className={styles.page} style={{ height: '100vh' }}>
      <View className={styles.card}>
        <Text className={styles.title}>隐私政策</Text>
        <Text className={styles.p}>
          發財商城（以下简称“我们”）非常重视您的个人信息保护。本政策说明我们如何收集、使用、存储和保护您的个人信息。
        </Text>
        <Text className={styles.h2}>1. 信息收集</Text>
        <Text className={styles.p}>
          为向您提供商城服务，我们可能会收集：手机号码、收货地址、订单信息、支付信息、设备信息以及您主动上传的头像、评价内容等。
        </Text>
        <Text className={styles.h2}>2. 信息使用</Text>
        <Text className={styles.p}>
          我们使用您的信息用于身份验证、订单处理、物流跟踪、售后服务、消息通知以及改善产品体验。
        </Text>
        <Text className={styles.h2}>3. 信息共享</Text>
        <Text className={styles.p}>
          我们仅在必要情况下与物流服务商、支付机构共享您的信息，且会要求其遵守保密义务。
        </Text>
        <Text className={styles.h2}>4. 信息保护</Text>
        <Text className={styles.p}>
          我们采用加密存储、访问控制、安全审计等措施保护您的数据安全。
        </Text>
        <Text className={styles.h2}>5. 您的权利</Text>
        <Text className={styles.p}>
          您可以访问、更正、删除您的个人信息，也可以随时注销账户。
        </Text>
      </View>
    </ScrollView>
  );
}
