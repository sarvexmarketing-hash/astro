export const WALLET_GST_RATE = 0.18;

export interface WalletGstBreakdown {
  baseAmount: number;
  gstAmount: number;
  totalAmount: number;
}

export function computeWalletRechargeGst(baseAmount: number): WalletGstBreakdown {
  const cleanBase = Math.round(Math.max(0, Number(baseAmount) || 0) * 100) / 100;
  const gstAmount = Math.round(cleanBase * WALLET_GST_RATE * 100) / 100;
  const totalAmount = Math.round((cleanBase + gstAmount) * 100) / 100;
  return {
    baseAmount: cleanBase,
    gstAmount,
    totalAmount,
  };
}
