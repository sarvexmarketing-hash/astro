import { api, setToken, clearToken, getRefreshToken } from '../lib/api-client';
import { signOutFirebase } from '../lib/firebase';
import { User } from '../lib/types';

export const authService = {
  async register(data: { email?: string; phone?: string; password: string; fullName: string; role?: string }) {
    const res = await api.post('/auth/register', { ...data, role: data.role || 'customer' });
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

  async googleAuth(idToken: string) {
    const res = await api.post('/auth/google', { idToken });
    if (res.data?.accessToken) {
      setToken(res.data.accessToken, res.data.refreshToken);
    }
    return res.data;
  },

  async firebaseAuth(idToken: string) {
    const res = await api.post('/auth/firebase', { idToken });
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
      // Ignore network errors on logout
    } finally {
      await signOutFirebase();
      clearToken();
    }
  },
};
