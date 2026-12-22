import { api } from '../lib/api-client';

export const astrologyService = {
  async generateKundli(data: {
    name: string;
    gender: 'male' | 'female' | 'other';
    birth_date: string;
    birth_time: string;
    birth_place: string;
    latitude: number;
    longitude: number;
    timezone?: string;
    ayanamsha?: string;
  }) {
    const res = await api.post('/astrology/kundli/generate', data);
    return res.data;
  },

  async interpretChart(data: any) {
    const res = await api.post('/astrology/interpret', data);
    return res.data;
  },

  async calculateMuhurat(data: { date: string; latitude?: number; longitude?: number }) {
    const res = await api.post('/astrology/muhurat/calculate', data);
    return res.data;
  },

  async getMuhuratServices() {
    const res = await api.get('/muhurat/services');
    return res.data || [];
  },

  async getMuhuratAstrologers() {
    const res = await api.get('/muhurat/astrologers');
    return res.data || [];
  },

  async createMuhuratOrder(data: {
    serviceId?: string;
    eventType: string;
    eventName?: string;
    startDate: string;
    endDate?: string;
    requestedTime?: string;
    astrologerId?: string;
    place?: string;
    latitude?: number;
    longitude?: number;
    timezone?: string;
    notes?: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    birthDate?: string;
    birthTime?: string;
    birthPlace?: string;
    details?: Record<string, any>;
    initiatePayment?: boolean;
  }) {
    const res = await api.post('/muhurat/orders', data);
    return res.data || res;
  },

  async getMyMuhuratOrders(limit = 50, offset = 0) {
    const res = await api.get(`/muhurat/my-orders?limit=${limit}&offset=${offset}`);
    return res.data || [];
  },

  async startMuhuratIncludedCall(orderId: string) {
    const res = await api.post(`/muhurat/orders/${orderId}/consultation/start`);
    return res.data || res;
  },

  async getDailyHoroscope(sign: string, dateIst?: string) {
    const query = dateIst ? `?date=${encodeURIComponent(dateIst)}` : '';
    const res = await api.get(`/astrology/horoscope/${encodeURIComponent(sign.toLowerCase())}${query}`);
    return res.data;
  },

  async getAllDailyHoroscopes(dateIst?: string) {
    const query = dateIst ? `?date=${encodeURIComponent(dateIst)}` : '';
    const res = await api.get(`/astrology/horoscope${query}`);
    return res.data || [];
  },

  async getSavedKundlis() {
    const res = await api.get('/users/kundlis');
    return res.data || [];
  },

  async saveKundli(data: any) {
    const res = await api.post('/users/kundlis', data);
    return res.data;
  },
};
