import { api } from '../lib/api-client';
import { PayoutAccount } from '../lib/types';

export const payoutsService = {
  async listAccounts(): Promise<{ status: string; data: PayoutAccount[] }> {
    const res = await api.get('/payouts/accounts');
    return {
      status: res.status || 'not_connected',
      data: res.data || [],
    };
  },

  async addAccount(data: {
    accountType: 'bank_account' | 'upi';
    accountHolderName: string;
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
  }): Promise<{ message?: string; data: PayoutAccount }> {
    const res = await api.post('/payouts/accounts', data);
    return { message: res.message, data: res.data };
  },

  async retryVerification(accountId: string): Promise<{ message?: string; data: PayoutAccount }> {
    const res = await api.post(`/payouts/accounts/${accountId}/verify`);
    return { message: res.message, data: res.data };
  },

  async requestPayout(data: { amount: number; payoutAccountId?: string; idempotencyKey?: string }) {
    const res = await api.post('/payouts/request', {
      amount: data.amount,
      payoutAccountId: data.payoutAccountId,
      idempotencyKey:
        data.idempotencyKey || `wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    });
    return res.data;
  },
};
