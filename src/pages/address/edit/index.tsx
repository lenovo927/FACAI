import { useState, useEffect, useCallback } from 'react';
import { View, Text, Input, Switch, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import api from '@/services/api';
import { ShippingAddress } from '@/types';
import styles from './index.module.scss';

export default function AddressEditPage() {
  const { id } = Taro.getCurrentInstance().router?.params || {};
  const [form, setForm] = useState({
    receiver_name: '',
    phone: '',
    province: '',
    city: '',
    district: '',
    detail_address: '',
    is_default: 0,
  });

  const fetchAddress = useCallback(async () => {
    if (!id) return;
    const res = await api.get<ShippingAddress[]>('/addresses');
    const addr = res.find((a) => a.id === id);
    if (addr) {
      setForm({
        receiver_name: addr.receiver_name,
        phone: addr.phone,
        province: addr.province,
        city: addr.city,
        district: addr.district,
        detail_address: addr.detail_address,
        is_default: addr.is_default ? 1 : 0,
      });
    }
  }, [id]);

  useEffect(() => {
    fetchAddress();
  }, [fetchAddress]);

  const save = async () => {
    const { receiver_name, phone, province, city, district, detail_address } = form;
    if (!receiver_name || !phone || !province || !city || !district || !detail_address) {
      Taro.showToast({ title: '请填写完整地址', icon: 'none' });
      return;
    }
    try {
      if (id) {
        await api.put(`/addresses/${id}`, form);
      } else {
        await api.post('/addresses', form);
      }
      Taro.showToast({ title: '保存成功', icon: 'success' });
      setTimeout(() => Taro.navigateBack(), 800);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '保存失败', icon: 'none' });
    }
  };

  const update = (key: string, value: string | number) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <View className={styles.page}>
      <View className={styles.form}>
        <View className={styles.row}>
          <Text className={styles.label}>收件人</Text>
          <Input
            className={styles.input}
            placeholder="姓名"
            value={form.receiver_name}
            onInput={(e) => update('receiver_name', e.detail.value)}
          />
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>手机号</Text>
          <Input
            className={styles.input}
            type="number"
            maxlength={11}
            placeholder="手机号"
            value={form.phone}
            onInput={(e) => update('phone', e.detail.value)}
          />
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>省</Text>
          <Input
            className={styles.input}
            placeholder="省"
            value={form.province}
            onInput={(e) => update('province', e.detail.value)}
          />
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>市</Text>
          <Input
            className={styles.input}
            placeholder="市"
            value={form.city}
            onInput={(e) => update('city', e.detail.value)}
          />
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>区/县</Text>
          <Input
            className={styles.input}
            placeholder="区/县"
            value={form.district}
            onInput={(e) => update('district', e.detail.value)}
          />
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>详细地址</Text>
          <Input
            className={styles.input}
            placeholder="街道、门牌号"
            value={form.detail_address}
            onInput={(e) => update('detail_address', e.detail.value)}
          />
        </View>
        <View className={styles.defaultRow}>
          <Text className={styles.label}>设为默认</Text>
          <Switch
            checked={!!form.is_default}
            onChange={(e) => update('is_default', e.detail.value ? 1 : 0)}
          />
        </View>
      </View>
      <Button className={styles.saveBtn} onClick={save}>
        保存
      </Button>
    </View>
  );
}
