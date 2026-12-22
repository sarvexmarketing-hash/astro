/**
 * Razorpay Standard Web Checkout Integration
 *
 * Dynamically loads checkout.js from Razorpay CDN (never bundled or self-hosted)
 * and opens the standard checkout modal for server-created orders.
 */

import { getToken } from './api-client';

export interface CheckoutPrefill {
  name?: string;
  email?: string;
  contact?: string;
}

export interface OpenCheckoutParams {
  amount: number; // in smallest currency subunit (e.g. paise for INR: 100 paise = ₹1)
  packageId?: string;
  muhuratOrderId?: string;
  consultationId?: string;
  taxInclusive?: boolean;
  currency?: string; // ISO 4217 code (default 'INR')
  name?: string;
  description?: string;
  prefill?: CheckoutPrefill;
  notes?: Record<string, any>;
  themeColor?: string;
  onOrderCreated?: (orderId: string) => void;
  onPending?: (info: { orderId: string; paymentId?: string; message: string }) => void;
  onSuccess: (data: {
    status: string;
    message: string;
    order_id: string;
    payment_id: string;
    payment_record_id?: string;
    invoice_number?: string | null;
    wallet_credited?: number;
    gst_amount?: number;
    total_amount?: number;
    wallet_balance?: number;
  }) => void;
  onError: (errorMessage: string) => void;
  onDismiss?: () => void;
}

/**
 * Dynamically injects checkout.js from Razorpay CDN via a script tag.
 */
export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const existingScript = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true));
      existingScript.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Initiates Razorpay Standard Web Checkout:
 * 1. Calls POST /api/create-order to create order server-side
 * 2. Opens checkout modal with server-returned key_id and order_id
 * 3. On success, calls POST /api/verify-payment for server-side HMAC validation
 * 4. Handles modal dismissal and payment failure events safely
 */
export async function openRazorpayStandardCheckout(params: OpenCheckoutParams): Promise<void> {
  const {
    amount,
    packageId,
    muhuratOrderId,
    consultationId,
    taxInclusive,
    currency = 'INR',
    name = 'Astrowave',
    description = 'Astrowave Consultation & Services',
    prefill = {},
    notes = {},
    themeColor = '#F7C93E',
    onOrderCreated,
    onPending,
    onSuccess,
    onError,
    onDismiss,
  } = params;

  // Guard against duplicate callbacks from Razorpay handler / dismiss / failure events
  let settled = false;
  const finishSuccess = (payload: any) => {
    if (settled) return;
    settled = true;
    onSuccess(payload);
  };
  const finishPending = (info: { orderId: string; paymentId?: string; message: string }) => {
    if (settled) return;
    settled = true;
    if (onPending) {
      onPending(info);
    } else {
      onError(info.message);
    }
  };
  const finishError = (msg: string) => {
    if (settled) return;
    settled = true;
    onError(msg);
  };
  const finishDismiss = () => {
    if (settled) return;
    settled = true;
    onDismiss?.();
  };

  // 1. Ensure checkout.js script is loaded from CDN
  const isLoaded = await loadRazorpayScript();
  if (!isLoaded || !(window as any).Razorpay) {
    finishError('Unable to load Razorpay payment gateway. Please check your internet connection.');
    return;
  }

  // 2. Call backend to create Razorpay Order
  let createOrderData: { order_id: string; amount: number; currency: string; key_id: string };
  try {
    const token = getToken();
    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      reqHeaders['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch('/api/create-order', {
      method: 'POST',
      headers: reqHeaders,
      credentials: 'include',
      body: JSON.stringify({
        amount,
        ...(packageId ? { packageId } : {}),
        ...(muhuratOrderId ? { muhuratOrderId } : {}),
        ...(consultationId ? { consultationId } : {}),
        ...(taxInclusive ? { taxInclusive: true } : {}),
        currency,
        notes: {
          ...notes,
          ...(packageId ? { package_id: packageId } : {}),
          ...(muhuratOrderId ? { muhurat_order_id: muhuratOrderId } : {}),
          ...(consultationId ? { consultation_id: consultationId } : {}),
          order_id: notes.order_id || `order_${Date.now()}`,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.order_id) {
      finishError(data.error || 'Failed to create payment order. Please try again.');
      return;
    }
    createOrderData = data;
    onOrderCreated?.(data.order_id);
  } catch (err: any) {
    finishError(err.message || 'Network error while initiating payment.');
    return;
  }

  // 3. Configure Checkout modal options with key_id and order_id from backend
  const options = {
    key: createOrderData.key_id,
    amount: createOrderData.amount,
    currency: createOrderData.currency || 'INR',
    name,
    description,
    order_id: createOrderData.order_id,
    prefill: {
      name: prefill.name || '',
      email: prefill.email || '',
      contact: prefill.contact || '',
    },
    notes: {
      ...notes,
      order_id: createOrderData.order_id,
    },
    theme: {
      color: themeColor,
    },
    handler: async (response: {
      razorpay_payment_id: string;
      razorpay_order_id: string;
      razorpay_signature: string;
    }) => {
      const token = getToken();
      const verifyHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        verifyHeaders['Authorization'] = `Bearer ${token}`;
      }

      const verifyPayload = JSON.stringify({
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_order_id: response.razorpay_order_id,
        razorpay_signature: response.razorpay_signature,
      });

      try {
        // 4. Verify signature & capture server-side with retry for transient network errors
        let verifyRes: Response | null = null;
        let verifyData: any = {};

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            verifyRes = await fetch('/api/verify-payment', {
              method: 'POST',
              headers: verifyHeaders,
              credentials: 'include',
              body: verifyPayload,
            });
            verifyData = await verifyRes.json().catch(() => ({}));
            if (verifyRes.ok || (verifyRes.status >= 400 && verifyRes.status < 500)) {
              break;
            }
          } catch (netErr) {
            if (attempt === 2) throw netErr;
          }
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }

        if (verifyRes?.ok && (verifyData.status === 'success' || verifyData.success)) {
          finishSuccess(verifyData);
          return;
        }

        // Verification failed — trigger reconciliation/auto-refund check so funds aren't stranded
        const reconcileRes = await fetch('/api/reconcile-payment', {
          method: 'POST',
          headers: verifyHeaders,
          credentials: 'include',
          body: JSON.stringify({ razorpay_order_id: response.razorpay_order_id }),
        }).catch(() => null);
        const reconcileData = reconcileRes ? await reconcileRes.json().catch(() => ({})) : {};

        if (reconcileData?.settled) {
          finishSuccess({
            status: 'success',
            message: 'Payment verified and wallet credited',
            order_id: response.razorpay_order_id,
            payment_id: reconcileData.payment_id || response.razorpay_payment_id,
            wallet_credited: reconcileData.wallet_credited_amount,
            gst_amount: reconcileData.gst_amount,
            total_amount: reconcileData.total_amount,
            wallet_balance: reconcileData.wallet_balance,
            invoice_number: reconcileData.invoice_number,
          });
          return;
        }

        if (reconcileData?.refunded) {
          finishError(
            'Payment could not be completed and any debited amount has been automatically refunded.'
          );
          return;
        }

        if (reconcileData?.status === 'pending' || reconcileData?.lifecycle_status === 'PENDING') {
          finishPending({
            orderId: response.razorpay_order_id,
            paymentId: reconcileData.payment_id || response.razorpay_payment_id,
            message:
              'Payment is pending confirmation from your bank. Tap "Recheck Payment" without paying twice.',
          });
          return;
        }

        finishError(
          verifyData.error ||
            'Payment could not be confirmed yet. Tap "Recheck Payment" or retry.'
        );
      } catch (err: any) {
        // Network failure during verify: reconcile before showing failure
        try {
          const reconcileRes = await fetch('/api/reconcile-payment', {
            method: 'POST',
            headers: verifyHeaders,
            credentials: 'include',
            body: JSON.stringify({ razorpay_order_id: response.razorpay_order_id }),
          });
          const reconcileData = await reconcileRes.json().catch(() => ({}));
          if (reconcileData?.settled) {
            finishSuccess({
              status: 'success',
              message: 'Payment verified and wallet credited',
              order_id: response.razorpay_order_id,
              payment_id: reconcileData.payment_id || response.razorpay_payment_id,
              wallet_credited: reconcileData.wallet_credited_amount,
              gst_amount: reconcileData.gst_amount,
              total_amount: reconcileData.total_amount,
              wallet_balance: reconcileData.wallet_balance,
              invoice_number: reconcileData.invoice_number,
            });
            return;
          }
          if (reconcileData?.status === 'pending' || reconcileData?.lifecycle_status === 'PENDING') {
            finishPending({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              message: 'Network interrupted while checking payment. Tap "Recheck Payment" to confirm credit.',
            });
            return;
          }
        } catch {
          // ignore secondary check failure
        }
        finishError(
          `${err.message || 'Network interruption during payment check.'} If amount was debited, tap "Recheck Payment".`
        );
      }
    },
    modal: {
      ondismiss: async () => {
        if (settled) return;
        // Check if user completed payment on UPI app before closing modal cleanly
        try {
          const token = getToken();
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (token) headers['Authorization'] = `Bearer ${token}`;

          const reconcileRes = await fetch('/api/reconcile-payment', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify({ razorpay_order_id: createOrderData.order_id }),
          });
          const reconcileData = await reconcileRes.json().catch(() => ({}));
          if (reconcileData?.settled) {
            finishSuccess({
              status: 'success',
              message: 'Payment confirmed and wallet credited',
              order_id: createOrderData.order_id,
              payment_id: reconcileData.payment_id || '',
              wallet_credited: reconcileData.wallet_credited_amount,
              gst_amount: reconcileData.gst_amount,
              total_amount: reconcileData.total_amount,
              wallet_balance: reconcileData.wallet_balance,
              invoice_number: reconcileData.invoice_number,
            });
            return;
          }
        } catch {
          // ignore
        }

        finishDismiss();
      },
    },
  };

  const rzp = new (window as any).Razorpay(options);

  // 5. Register payment failure listener: report failure to trigger auto-refund if gateway captured funds
  rzp.on('payment.failed', async (failureResponse: any) => {
    if (settled) return;
    const errorDescription =
      failureResponse?.error?.description || 'Payment was unsuccessful. You may try again.';
    const errorCode = failureResponse?.error?.code || 'PAYMENT_FAILED';
    const metaOrderId = failureResponse?.error?.metadata?.order_id || createOrderData.order_id;
    const metaPaymentId = failureResponse?.error?.metadata?.payment_id;

    try {
      const token = getToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const failRes = await fetch('/api/report-payment-failure', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          razorpay_order_id: metaOrderId,
          razorpay_payment_id: metaPaymentId,
          error_code: errorCode,
          error_description: errorDescription,
        }),
      });
      const failData = await failRes.json().catch(() => ({}));
      if (failData?.status === 'paid') {
        finishSuccess({
          status: 'success',
          message: 'Payment confirmed and wallet credited',
          order_id: metaOrderId,
          payment_id: metaPaymentId || '',
        });
        return;
      }
      if (failData?.refunded) {
        finishError(
          `Payment failed, but your bank account was debited. An automatic refund (${failData.refund_id || 'initiated'}) has been triggered to return the amount.`
        );
        return;
      }
    } catch {
      // Fall back to reporting the gateway error message
    }

    finishError(errorDescription);
  });

  rzp.open();
}

