import { useState, useEffect, useCallback } from 'react';
import { View, Text, Input, Image } from '@tarojs/components';
import Taro from '@tarojs/taro';
import api from '@/services/api';
import styles from './index.module.scss';

interface Profile {
  id: string;
  phone: string;
  nickname: string;
  avatar: string;
}

export default function ProfileEditPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await api.get<Profile>('/user/profile');
      setProfile(res);
      setNickname(res.nickname || '');
      setAvatar(res.avatar || '');
    } catch (e) {
      Taro.showToast({ title: '加载失败', icon: 'none' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const saveProfile = async () => {
    try {
      await api.put('/user/profile', { nickname, avatar });
      Taro.showToast({ title: '保存成功', icon: 'success' });
      load();
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '保存失败', icon: 'none' });
    }
  };

  const sendCode = async () => {
    if (!/^1[3-9]\d{9}$/.test(newPhone)) {
      Taro.showToast({ title: '请输入正确的手机号', icon: 'none' });
      return;
    }
    try {
      await api.post('/auth/send-code', { phone: newPhone, type: 'change_phone' });
      setCountdown(60);
      Taro.showToast({ title: '验证码已发送', icon: 'none' });
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '发送失败', icon: 'none' });
    }
  };

  const savePhone = async () => {
    if (!code) {
      Taro.showToast({ title: '请输入验证码', icon: 'none' });
      return;
    }
    try {
      await api.post('/auth/verify-code', { phone: newPhone, code });
      await api.put('/user/phone', { phone: newPhone, code });
      Taro.showToast({ title: '手机号已更新', icon: 'success' });
      setNewPhone('');
      setCode('');
      load();
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '更新失败', icon: 'none' });
    }
  };

  return (
    <View className={styles.page}>
      <View className={styles.card}>
        <View className={styles.field}>
          <Text className={styles.label}>头像</Text>
          {avatar ? <Image className={styles.avatar} src={avatar} /> : <View className={styles.avatarPlaceholder} />}
        </View>
        <View className={styles.field}>
          <Text className={styles.label}>头像链接</Text>
          <Input
            className={styles.input}
            value={avatar}
            onInput={(e) => setAvatar(e.detail.value)}
            placeholder="请输入头像图片链接"
          />
        </View>
        <View className={styles.field}>
          <Text className={styles.label}>昵称</Text>
          <Input
            className={styles.input}
            value={nickname}
            onInput={(e) => setNickname(e.detail.value)}
            placeholder="请输入昵称"
            maxlength={20}
          />
        </View>
        <View className={styles.btn} onClick={saveProfile}>
          <Text className={styles.btnText}>保存资料</Text>
        </View>
      </View>

      <View className={styles.card}>
        <Text className={styles.title}>当前手机号</Text>
        <Text className={styles.phone}>{profile?.phone}</Text>
        <View className={styles.field}>
          <Text className={styles.label}>新手机号</Text>
          <Input
            className={styles.input}
            value={newPhone}
            onInput={(e) => setNewPhone(e.detail.value)}
            placeholder="请输入新手机号"
            type="number"
            maxlength={11}
          />
        </View>
        <View className={styles.field}>
          <Text className={styles.label}>验证码</Text>
          <Input
            className={styles.input}
            value={code}
            onInput={(e) => setCode(e.detail.value)}
            placeholder="请输入验证码"
            type="number"
            maxlength={6}
          />
          <View className={styles.codeBtn} onClick={countdown === 0 ? sendCode : undefined}>
            <Text className={styles.codeBtnText}>
              {countdown > 0 ? `${countdown}s` : '获取验证码'}
            </Text>
          </View>
        </View>
        <View className={styles.btn} onClick={savePhone}>
          <Text className={styles.btnText}>更换手机号</Text>
        </View>
      </View>
    </View>
  );
}
