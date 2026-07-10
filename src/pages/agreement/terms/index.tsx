import { View, Text, ScrollView } from '@tarojs/components';
import styles from './index.module.scss';

export default function TermsPage() {
  return (
    <ScrollView scrollY className={styles.page} style={{ height: '100vh' }}>
      <View className={styles.card}>
        <Text className={styles.title}>用户协议</Text>
        <Text className={styles.p}>
          欢迎使用發財商城！本协议是您与發財商城之间关于使用本小程序服务的协议。
        </Text>
        <Text className={styles.h2}>1. 服务说明</Text>
        <Text className={styles.p}>
          我们为您提供商品浏览、下单购买、在线支付、物流查询、售后退款等电商服务。
        </Text>
        <Text className={styles.h2}>2. 账户注册</Text>
        <Text className={styles.p}>
          您可以通过微信授权或手机号注册账户，需保证提供的信息真实、准确、完整。
        </Text>
        <Text className={styles.h2}>3. 交易规则</Text>
        <Text className={styles.p}>
          您下单后，我们将根据订单信息安排发货。商品价格和库存以实际下单页面为准。
        </Text>
        <Text className={styles.h2}>4. 售后服务</Text>
        <Text className={styles.p}>
          我们支持七天无理由退货（特殊商品除外），具体规则以商品详情页说明为准。
        </Text>
        <Text className={styles.h2}>5. 协议变更</Text>
        <Text className={styles.p}>
          我们可能会根据业务需要修改本协议，修改后会通过公告或弹窗提示您。
        </Text>
      </View>
    </ScrollView>
  );
}
