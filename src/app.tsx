import React, { useEffect, useState } from 'react';
import { useDidShow, useDidHide } from '@tarojs/taro';
import PrivacyPopup from '@/components/PrivacyPopup';
// 全局样式
import './app.scss';

function App(props) {
  const [mounted, setMounted] = useState(false);
  // 可以使用所有的 React Hooks
  useEffect(() => {
    setMounted(true);
  }, []);

  // 对应 onShow
  useDidShow(() => {});

  // 对应 onHide
  useDidHide(() => {});

  return (
    <>
      {props.children}
      {mounted && <PrivacyPopup />}
    </>
  );
}

export default App;
