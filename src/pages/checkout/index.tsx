import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, ScrollView, Input } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import api from '@/services/api';
import { CartItem, ShippingAddress, Order, UserCoupon } from '@/types';
import Price from '@/components/Price';
import Loading from '@/components/Loading';
import Empty from '@/components/Empty';
import styles from './index.module.scss';

export default function CheckoutPage() {
  const { ids } = Taro.getCurrentInstance().router?.params || {};
  const [items, setItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [selectedAddrId, setSelectedAddrId] = useState('');
  const [remark, setRemark] = useState('');
  const [loading, setLoading] = useState(true);
  const [coupons, setCoupons] = useState<UserCoupon[]>([]);
  const [selectedCouponCode, setSelectedCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);

  const init = useCallback(async () => {
    try {
      const cartRes = await api.get<{ items: CartItem[] }>('/cart');
      const cartItems = cartRes.items || [];
      const idList = String(ids || '').split(',').filter(Boolean);
      const selectedItems = cartItems.filter((i) => idList.includes(i.id));
      setItems(selectedItems);

      const [addrRes, couponRes] = await Promise.all([
        api.get<ShippingAddress[]>('/addresses'),
        api.get<UserCoupon[]>('/user/coupons'),
      ]);
      setAddresses(addrRes || []);
      setCoupons(couponRes || []);
      const storedAddrId = Taro.getStorageSync('checkout_address');
      const def =
        (addrRes || []).find((a) => a.id === storedAddrId) ||
        (addrRes || []).find((a) => a.is_default) ||
        addrRes?.[0];
      if (def) setSelectedAddrId(def.id);
      Taro.removeStorageSync('checkout_address');
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '加载失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, [ids]);

  useEffect(() => {
    init();
  }, [init]);

  useDidShow(() => {
    // 从地址列表返回后重新读取默认/已选地址
    const loadAddress = async () => {
      try {
        const addrRes = await api.get<ShippingAddress[]>('/addresses');
        setAddresses(addrRes || []);
        const storedAddrId = Taro.getStorageSync('checkout_address');
        const def =
          (addrRes || []).find((a) => a.id === storedAddrId) ||
          (addrRes || []).find((a) => a.is_default) ||
          addrRes?.[0];
        if (def) setSelectedAddrId(def.id);
        Taro.removeStorageSync('checkout_address');
      } catch (e) {
        console.error(e);
      }
    };
    loadAddress();
  });

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const shippingFee = subtotal >= 199 ? 0 : 12;
  const selectedCoupon = coupons.find((c) => c.code === selectedCouponCode);
  const computedDiscount = selectedCoupon
    ? Math.min(
        selectedCoupon.type === 'fixed'
          ? selectedCoupon.value
          : Number(((subtotal * selectedCoupon.value) / 100).toFixed(2)),
        selectedCoupon.max_discount || Infinity,
        subtotal
      )
    : 0;
  const total = subtotal + shippingFee - computedDiscount;

  const submit = async () => {
    if (!selectedAddrId) {
      Taro.showToast({ title: '请选择收货地址', icon: 'none' });
      return;
    }
    try {
      const order = await api.post<Order>('/orders', {
        cartItemIds: items.map((i) => i.id),
        addressId: selectedAddrId,
        paymentMethod: 'wechat',
        remark,
        couponCode: selectedCouponCode || undefined,
      });
      Taro.redirectTo({ url: `/pages/payment/index?orderId=${order.id}` });
    } catch (e) {
      Taro.showToast({ title: e instanceof Error ? e.message : '下单失败', icon: 'none' });
    }
  };

  const selectedAddress = addresses.find((a) => a.id === selectedAddrId);

  if (loading) return <Loading />;
  if (items.length === 0) {
    return (
      <View className={styles.page}>
        <Empty text="没有选择结算商品" />
      </View>
    );
  }

  return (
    <View className={styles.page}>
      <ScrollView scrollY style={{ height: 'calc(100vh - 144rpx)' }}>
        <View className={styles.card} onClick={() => Taro.navigateTo({ url: '/pages/address/list/index?from=checkout' })}>
          {selectedAddress ? (
            <View className={styles.address}>
              <View className={styles.addressInfo}>
                <Text className={styles.addressName}>
                  {selectedAddress.receiver_name} {selectedAddress.phone}
                </Text>
                <Text className={styles.addressDetail}>
                  {selectedAddress.province}
                  {selectedAddress.city}
                  {selectedAddress.district}
                  {selectedAddress.detail_address}
                </Text>
              </View>
              <Text className={styles.arrow}>›</Text>
            </View>
          ) : (
            <Text className={styles.addressName}>请选择收货地址</Text>
          )}
        </View>

        <View className={styles.card}>
          <Text className={styles.sectionTitle}>商品清单</Text>
          {items.map((item) => (
            <View key={item.id} className={styles.item}>
              <Image className={styles.thumb} src={item.image} mode="aspectFill" />
              <View className={styles.info}>
                <Text className={styles.name}>{item.name}</Text>
                <Text className={styles.sku}>
                  {item.selected_size} / {item.selected_color}
                </Text>
                <Price value={item.price} size="md" />
              </View>
              <Text className={styles.sub}>x{item.quantity}</Text>
            </View>
          ))}
        </View>

        <View className={styles.card}>
          <Text className={styles.sectionTitle}>优惠券</Text>
          {coupons.length === 0 ? (
            <Text className={styles.couponEmpty}>暂无可用优惠券</Text>
          ) : (
            <View className={styles.couponList}>
              <View
                className={`${styles.couponItem} ${selectedCouponCode === '' ? styles.couponActive : ''}`}
                onClick={() => setSelectedCouponCode('')}
              >
                <Text className={styles.couponName}>不使用优惠券</Text>
              </View>
              {coupons.map((c) => (
                <View
                  key={c.user_coupon_id}
                  className={`${styles.couponItem} ${selectedCouponCode === c.code ? styles.couponActive : ''}`}
                  onClick={() => setSelectedCouponCode(c.code)}
                >
                  <Text className={styles.couponName}>{c.name}</Text>
                  <Text className={styles.couponDesc}>
                    {c.type === 'fixed' ? `减${c.value}元` : `${c.value}折`} · 满{c.min_order_amount}可用
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View className={styles.card}>
          <Input
            placeholder="订单备注"
            value={remark}
            onInput={(e) => setRemark(e.detail.value)}
            style={{ fontSize: '28rpx', color: '#1d2129' }}
          />
        </View>

        <View className={styles.card}>
          <View className={styles.totalRow}>
            <Text>商品小计</Text>
            <Text>¥{subtotal.toFixed(2)}</Text>
          </View>
          <View className={styles.totalRow}>
            <Text>运费</Text>
            <Text>{shippingFee === 0 ? '免运费' : `¥${shippingFee.toFixed(2)}`}</Text>
          </View>
          <View className={`${styles.totalRow} ${styles.totalRowStrong}`}>
            <Text>应付总额</Text>
            <Text>¥{total.toFixed(2)}</Text>
          </View>
        </View>
      </ScrollView>

      <View className={styles.footer}>
        <Price value={total} size="lg" />
        <View className={styles.payBtn} onClick={submit}>
          <Text>提交订单</Text>
        </View>
      </View>
    </View>
  );
}
