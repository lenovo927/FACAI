import Taro from '@tarojs/taro';
import { mockRequest } from '@/data/mockApi';

// 生产环境请替换为真实后端域名，例如 https://api.yourdomain.com/api
const API_BASE = 'http://localhost:3001/api';
const isWeb = typeof Taro.getEnv === 'function' && Taro.getEnv() === 'WEB';

interface ApiResponse<T = any> {
  code: number;
  message: string;
  data: T;
  timestamp: number;
}

async function getToken(): Promise<string | null> {
  try {
    return Taro.getStorageSync('facai_token') || null;
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  Taro.setStorageSync('facai_token', token);
}

export function clearToken() {
  Taro.removeStorageSync('facai_token');
}

async function request<T = any>(url: string, options: Taro.request.Option = {}): Promise<T> {
  const token = await getToken();
  const method = (options.method || 'GET') as string;
  const body = options.data;

  // H5 / Web 预览环境使用本地 Mock 数据，避免跨域和本地服务不可达问题
  if (isWeb) {
    return mockRequest<T>(url, method, body);
  }

  const header: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.header as Record<string, string>),
  };
  if (token) {
    header.Authorization = `Bearer ${token}`;
  }

  const res = await Taro.request({
    url: `${API_BASE}${url}`,
    method: options.method || 'GET',
    data: options.data,
    header,
  });

  const data = res.data as ApiResponse<T>;
  if (res.statusCode === 401) {
    clearToken();
    Taro.navigateTo({ url: '/pages/login/index' });
    throw new Error('登录已过期，请重新登录');
  }

  if (!res.statusCode || res.statusCode >= 400 || (data.code && data.code !== 200)) {
    throw new Error(data.message || `请求失败 (${res.statusCode})`);
  }

  // 兼容直接返回数组/对象的老接口
  if (data.code === 200 && 'data' in data) {
    return data.data;
  }
  return data as unknown as T;
}

export const api = {
  get: <T = any>(url: string, params?: Record<string, string | number | undefined>) => {
    const qs = params
      ? '?' +
        Object.entries(params)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
          .join('&')
      : '';
    return request<T>(url + qs);
  },
  post: <T = any>(url: string, body?: unknown) => request<T>(url, { method: 'POST', data: body }),
  put: <T = any>(url: string, body?: unknown) => request<T>(url, { method: 'PUT', data: body }),
  patch: <T = any>(url: string, body?: unknown) => request<T>(url, { method: 'PATCH', data: body }),
  delete: <T = any>(url: string) => request<T>(url, { method: 'DELETE' }),
};

export default api;
