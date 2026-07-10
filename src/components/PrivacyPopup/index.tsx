import { useState, useEffect } from 'react';
import { View, Text, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import styles from './index.module.scss';

export default function PrivacyPopup() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (process.env.TARO_ENV !== 'weapp') return;
    try {
      Taro.getPrivacySetting({
        success: (res: any) => {
          if (res?.needAuthorization) {
            setVisible(true);
          }
        },
      });
    } catch {
      // 非基础库支持时静默
    }
  }, []);

  const openContract = () => {
    try {
      Taro.openPrivacyContract?.();
    } catch {
      Taro.showToast({ title: '请前往设置查看', icon: 'none' });
    }
  };

  const handleAgree = () => {
    setVisible(false);
  };

  const handleDisagree = () => {
    Taro.showModal({
      title: '提示',
      content: '不同意隐私政策将无法继续使用部分功能',
      showCancel: false,
      confirmText: '我知道了',
    });
  };

  if (!visible) return null;

  return (
    <View className={styles.mask}>
      <View className={styles.popup}>
        <Text className={styles.title}>隐私保护提示</Text>
        <Text className={styles.content}>
          感谢您使用發財商城。我们依据相关法律法规，保护您的个人信息安全。
          使用前请阅读
          <Text className={styles.link} onClick={openContract}>
            《隐私保护指引》
          </Text>
          、
          <Text
            className={styles.link}
            onClick={() => Taro.navigateTo({ url: '/pages/agreement/terms/index' })}
          >
            《用户协议》
          </Text>
          及
          <Text
            className={styles.link}
            onClick={() => Taro.navigateTo({ url: '/pages/agreement/privacy/index' })}
          >
            《隐私政策》
          </Text>
          。如您同意，请点击“同意”开始使用。
        </Text>
        <View className={styles.actions}>
          <Button className={styles.disagree} onClick={handleDisagree}>
            不同意
          </Button>
          <Button
            className={styles.agree}
            openType="agreePrivacyAuthorization"
            onAgreePrivacyAuthorization={handleAgree}
          >
            同意
          </Button>
        </View>
      </View>
    </View>
  );
}
