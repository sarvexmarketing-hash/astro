import { api } from '../lib/api-client';
import { Consultation, ChatMessage } from '../lib/types';

export const consultationsService = {
  async listRequests(): Promise<Consultation[]> {
    try {
      const res = await api.get('/consultations/history?state=REQUESTED');
      return res.data || [];
    } catch {
      return [];
    }
  },

  async accept(id: string): Promise<Consultation> {
    const res = await api.post(`/consultations/${id}/accept`);
    return res.data;
  },

  async end(
    id: string,
    durationSeconds?: number | { durationSeconds?: number; recordingUrl?: string; audioBase64?: string }
  ): Promise<{ data: Consultation; billing: any }> {
    const payload =
      typeof durationSeconds === 'object'
        ? { ...durationSeconds, idempotencyKey: `end_${id}_${Date.now()}` }
        : { durationSeconds, idempotencyKey: `end_${id}_${Date.now()}` };
    const res = await api.post(`/consultations/${id}/end`, payload);
    return res;
  },

  async saveRecording(
    id: string,
    data: { recordingUrl?: string; audioBase64?: string; durationSeconds?: number; callType?: string }
  ): Promise<any> {
    const res = await api.post(`/consultations/${id}/recording`, {
      consultationId: id,
      ...data,
    });
    return res.data;
  },

  async getById(id: string): Promise<Consultation> {
    const res = await api.get(`/consultations/${id}`);
    return res.data;
  },

  async getHistory(): Promise<Consultation[]> {
    const res = await api.get('/consultations/history');
    return res.data || [];
  },

  async getMessages(consultationId: string, limit = 100): Promise<ChatMessage[]> {
    const res = await api.get(`/chat/messages/${consultationId}?limit=${limit}`);
    return res.data || [];
  },

  async sendMessage(data: {
    consultationId: string;
    recipientId?: string;
    content: string;
    mediaUrl?: string;
    messageType?: string;
    id?: string;
  }): Promise<ChatMessage> {
    const res = await api.post('/chat/send', data);
    return res.data || res.message;
  },

  async getKundli(consultationId: string, approximate = false) {
    const res = await api.get(
      `/consultations/${consultationId}/kundli${approximate ? '?approximate=true' : ''}`
    );
    return res.data;
  },

  async saveKundliBirthDetails(
    consultationId: string,
    payload: {
      birthDate: string;
      birthTime?: string | null;
      birthPlace?: string;
      timezone?: string;
      birthTimeUnknown?: boolean;
      generateApproximateIfUnknown?: boolean;
    }
  ) {
    const res = await api.post(`/consultations/${consultationId}/kundli/birth-details`, payload);
    return res.data;
  },

  async listMuhuratOrders() {
    const res = await api.get('/muhurat/astrologer-orders');
    return res.data || [];
  },

  async respondMuhuratOrder(
    id: string,
    action: 'ACCEPT' | 'REJECT' | 'START' | 'COMPLETE',
    reason?: string
  ) {
    const res = await api.post(`/muhurat/astrologer-orders/${id}/respond`, { action, reason });
    return res.data || res;
  },

  async submitMuhuratDetails(
    id: string,
    payload: {
      recommendedDate: string;
      recommendedTime: string;
      tithi: string;
      nakshatra: string;
      suitableTimings: string;
      additionalInstructions?: string;
      astrologerRemarks?: string;
    }
  ) {
    const res = await api.post(`/muhurat/astrologer-orders/${id}/submit-details`, payload);
    return res.data || res;
  },

  async listCallbacks() {
    const res = await api.get('/consultations/callbacks/me');
    return res.data || [];
  },

  async updateCallbackStatus(id: string, status: 'pending' | 'scheduled' | 'completed' | 'cancelled') {
    const res = await api.put(`/consultations/callbacks/${id}`, { status });
    return res.data || res;
  },
};
