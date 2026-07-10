import { useState, useEffect } from 'react';
import { View, Text, Input, Button } from '@tarojs/components';
import Taro, { getEnv, useDidShow } from '@tarojs/taro';
import api, { setToken } from '@/services/api';
import { useAuthStore } from '@/store/auth';
import styles from './index.module.scss';

const isWeb = typeof getEnv === 'function' && getEnv() === 'WEB';
const isWeapp = typeof getEnv === 'function' && getEnv() === 'WEAPP';

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [wxLoginCode, setWxLoginCode] = useState('');
  const setAuth = useAuthStore((s) => s.setAuth);

  const refreshWxCode = async () => {
    if (!isWeapp) return;
    try {
      const res = await Taro.login();
      setWxLoginCode(res.code);
    } catch {
      // ignore
    }
  };

  useDidShow(() => {
    refreshWxCode();
  });

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const sendCode = async () => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      Taro.showToast({ title: '请输入正确手机号', icon: 'none' });
      return;
    }
    try {
      await api.post('/auth/send-code', { phone, type: 'login' });
      Taro.showToast({ title: '验证码已发送', icon: 'success' });
      setCountdown(60);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '发送失败', icon: 'none' });
    }
  };

  const login = async () => {
    if (!/^1[3-9]\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) {
      Taro.showToast({ title: '请填写手机号和6位验证码', icon: 'none' });
      return;
    }
    try {
      await api.post('/auth/verify-code', { phone, code });
      const res = await api.post<{ user: { id: string; phone: string; nickname: string }; token: string }>('/auth/code-login', {
        phone,
        code,
      });
      setToken(res.token);
      setAuth(res.user, res.token);
      Taro.showToast({ title: '登录成功', icon: 'success' });
      setTimeout(() => Taro.navigateBack(), 800);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '登录失败', icon: 'none' });
    }
  };

  const wechatLogin = async (phoneCode?: string) => {
    if (!wxLoginCode) await refreshWxCode();
    try {
      const res = await api.post<{ user: { id: string; phone: string; nickname: string }; token: string }>('/auth/wechat-login', {
        code: wxLoginCode,
        phoneCode,
      });
      setToken(res.token);
      setAuth(res.user, res.token);
      Taro.showToast({ title: '登录成功', icon: 'success' });
      setTimeout(() => Taro.navigateBack(), 800);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '登录失败', icon: 'none' });
      refreshWxCode();
    }
  };

  const handleGetPhoneNumber = (e: any) => {
    if (e.detail?.code) {
      wechatLogin(e.detail.code);
    } else {
      Taro.showToast({ title: '需要授权手机号才能登录', icon: 'none' });
    }
  };

  return (
    <View className={styles.page}>
      <Text className={styles.title}>欢迎回来</Text>
      <Text className={styles.subtitle}>手机号验证码登录，安全便捷</Text>

      <View className={styles.form}>
        <Input
          className={styles.input}
          type="number"
          placeholder="请输入手机号"
          maxlength={11}
          value={phone}
          onInput={(e) => setPhone(e.detail.value)}
        />
        <View className={styles.codeRow}>
          <Input
            className={styles.codeInput}
            type="number"
            placeholder="请输入验证码"
            maxlength={6}
            value={code}
            onInput={(e) => setCode(e.detail.value)}
          />
          <Button
            className={`${styles.codeBtn} ${countdown > 0 ? styles.codeBtnDisabled : ''}`}
            onClick={sendCode}
            disabled={countdown > 0}
          >
            {countdown > 0 ? `${countdown}s` : '获取验证码'}
          </Button>
        </View>

        <Button className={styles.submit} onClick={login}>
          登录 / 注册
        </Button>
        {isWeapp && (
          <Button
            className={styles.wechatSubmit}
            openType="getPhoneNumber"
            onGetPhoneNumber={handleGetPhoneNumber}
          >
            微信一键登录
          </Button>
        )}
        <Text className={styles.tip}>未注册手机号将自动创建账号</Text>
        {isWeb && <Text className={styles.tip}>H5 预览默认验证码：123456</Text>}
      </View>
    </View>
  );
}
