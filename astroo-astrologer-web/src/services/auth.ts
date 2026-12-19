import { api, setToken, clearToken, getRefreshToken } from '../lib/api-client';
import { signOutFirebase } from '../lib/firebase';
import { User } from '../lib/types';

export const authService = {
  async register(data: { email?: string; phone?: string; password: string; fullName: string; avatarUrl?: string }) {
    const res = await api.post('/auth/register', { ...data, role: 'astrologer' });
    if (res.data?.accessToken) {
      setToken(res.data.accessToken, res.data.refreshToken);
    }
    return res.data;
  },

  async login(data: { email?: string; phone?: string; password: string }) {
    const res = await api.post('/auth/login', data);
    if (res.data?.accessToken) {
      setToken(res.data.accessToken, res.data.refreshToken);
    }
    return res.data;
  },

  async firebaseAuth(idToken: string) {
    const res = await api.post('/auth/firebase', { idToken });
    const role = res.data?.user?.role;
    if (role && !['astrologer', 'admin', 'super_admin'].includes(role)) {
      throw new Error('This mobile number is not registered as an Astrologer. Please apply for verification first.');
    }
    if (res.data?.accessToken) {
      setToken(res.data.accessToken, res.data.refreshToken);
    }
    return res.data;
  },

  async me(): Promise<User | null> {
    try {
      const res = await api.get('/auth/me');
      const u = res.data;
      if (!u) return null;
      return {
        ...u,
        fullName: u.fullName || u.full_name || '',
        avatarUrl: u.avatarUrl || u.avatar_url || '',
      };
    } catch {
      return null;
    }
  },

  async logout(): Promise<void> {
    try {
      const refreshToken = getRefreshToken();
      await api.post('/auth/logout', refreshToken ? { refreshToken } : undefined);
    } catch {
      // Ignore
    } finally {
      await signOutFirebase();
      clearToken();
    }
  },
};
