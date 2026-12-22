import { api } from '../lib/api-client';
import { Wallet, Transaction } from '../lib/types';

export interface RechargePackageOption {
  id: string;
  label: string;
  baseAmount: number;
  gstRatePercent: number;
  gstAmount: number;
  totalAmount: number;
  popular?: boolean;
}

export const walletService = {
  async getPackages(): Promise<RechargePackageOption[]> {
    const res = await api.get('/wallet/packages');
    return res.data || [];
  },

  async getPackagesWithConfig(): Promise<{
    packages: RechargePackageOption[];
    config: {
      lowBalanceWarningSeconds: number;
      rechargeTriggerSeconds: number;
      paymentGraceSeconds: number;
      minConsultationMinutes: number;
    } | null;
  }> {
    const res = await api.get('/wallet/packages');
    return {
      packages: res.data || [],
      config: res.config || null,
    };
  },

  async getWallet(): Promise<Wallet> {
    const res = await api.get('/wallet');
    return res.data;
  },

  async getTransactions(limit = 50, offset = 0): Promise<Transaction[]> {
    const res = await api.get(`/wallet/transactions?limit=${limit}&offset=${offset}`);
    return res.data || [];
  },

  async getReceipt(paymentOrOrderId: string) {
    const res = await api.get(`/payments/receipt/${encodeURIComponent(paymentOrOrderId)}`);
    return res.data;
  },

  async getPaymentHistory(limit = 20, offset = 0) {
    const res = await api.get(`/payments/history?limit=${limit}&offset=${offset}`);
    return res.data || [];
  },

  async reconcilePayment(orderOrPaymentId: string) {
    const res = await api.post(`/payments/reconcile/${encodeURIComponent(orderOrPaymentId)}`, {});
    return res.data || res;
  },

  async createRechargeOrder(amount: number, packageId?: string) {
    const res = await api.post('/payments/create-order', {
      amount,
      ...(packageId ? { packageId } : {}),
      currency: 'INR',
      purpose: 'wallet_recharge',
      description: `Wallet recharge of ₹${amount}`,
      idempotencyKey: `rech_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    });
    return res.data;
  },

  async verifyPayment(data: { orderId: string; paymentId: string; signature: string }) {
    const res = await api.post('/payments/verify', {
      ...data,
      idempotencyKey: `ver_${data.orderId}_${Date.now()}`,
    });
    return res;
  },
};
