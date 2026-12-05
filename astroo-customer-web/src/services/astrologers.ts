import { api } from '../lib/api-client';
import { Astrologer } from '../lib/types';

export const astrologersService = {
  async list(params?: {
    search?: string;
    specialization?: string;
    language?: string;
    isOnline?: boolean;
    service?: string;
    muhurat?: boolean;
    is_muhurat_eligible?: boolean;
    limit?: number;
    offset?: number;
    throwOnError?: boolean;
  }): Promise<Astrologer[]> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.set('search', params.search);
    if (params?.specialization) searchParams.set('specialization', params.specialization);
    if (params?.language) searchParams.set('language', params.language);
    if (params?.isOnline) searchParams.set('isOnline', 'true');
    if (params?.service) searchParams.set('service', params.service);
    if (params?.muhurat) searchParams.set('muhurat', 'true');
    if (params?.is_muhurat_eligible) searchParams.set('is_muhurat_eligible', 'true');
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.offset) searchParams.set('offset', String(params.offset));

    const qs = searchParams.toString();
    const url = `/astrologers${qs ? `?${qs}` : ''}`;

    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await api.get(url);
        return res.data || [];
      } catch (err) {
        lastErr = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
      }
    }

    console.warn('Failed to fetch astrologers after retries:', lastErr);
    if (params?.throwOnError) {
      throw lastErr instanceof Error ? lastErr : new Error('Failed to fetch astrologers');
    }
    return [];
  },

  async getById(id: string): Promise<Astrologer> {
    const res = await api.get(`/astrologers/${id}`);
    return res.data;
  },
};
