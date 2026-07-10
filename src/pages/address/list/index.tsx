import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { ShippingAddress } from '@/types';
import Empty from '@/components/Empty';
import styles from './index.module.scss';

export default function AddressListPage() {
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const { from } = Taro.getCurrentInstance().router?.params || {};

  const fetchAddresses = useCallback(async () => {
    try {
      const res = await api.get<ShippingAddress[]>('/addresses');
      setAddresses(res || []);
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    }
  }, []);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  useDidShow(() => {
    fetchAddresses();
  });

  const remove = async (id: string) => {
    try {
      await api.delete(`/addresses/${id}`);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '删除失败', icon: 'none' });
    }
  };

  const selectAddress = (addr: ShippingAddress) => {
    if (from === 'checkout') {
      Taro.setStorageSync('checkout_address', addr.id);
      Taro.navigateBack();
    }
  };

  return (
    <View className={styles.page}>
      {addresses.length === 0 ? (
        <Empty text="暂无收货地址" />
      ) : (
        <ScrollView scrollY style={{ height: 'calc(100vh - 144rpx)' }}>
          {addresses.map((addr) => (
            <View key={addr.id} className={styles.item} onClick={() => selectAddress(addr)}>
              <View className={styles.header}>
                <Text className={styles.name}>{addr.receiver_name}</Text>
                <Text className={styles.phone}>{addr.phone}</Text>
              </View>
              <Text className={styles.address}>
                {addr.is_default ? <Text className={styles.defaultTag}>默认</Text> : null}
                {addr.province}
                {addr.city}
                {addr.district}
                {addr.detail_address}
              </Text>
              <View className={styles.actions}>
                <Text
                  className={styles.action}
                  onClick={(e) => {
                    e.stopPropagation();
                    Taro.navigateTo({ url: `/pages/address/edit/index?id=${addr.id}` });
                  }}
                >
                  编辑
                </Text>
                <Text
                  className={styles.action}
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(addr.id);
                  }}
                >
                  删除
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
      <View className={styles.addBtn} onClick={() => Taro.navigateTo({ url: '/pages/address/edit/index' })}>
        <Text>新建地址</Text>
      </View>
    </View>
  );
}
