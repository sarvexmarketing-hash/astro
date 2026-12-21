"use client"

import { useState, useEffect } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Loader2, RefreshCw, CheckCircle2, XCircle, Building2, Coins, Receipt } from "lucide-react"
import { api } from "@/lib/api-client"
import { toast } from "sonner"

export default function PaymentsPage() {
  const [activeTab, setActiveTab] = useState<"recharges" | "payouts" | "banks" | "consultations">("recharges")
  const [statusFilter, setStatusFilter] = useState("all")
  const [reconFilter, setReconFilter] = useState("all")
  const [loading, setLoading] = useState(true)

  const [recharges, setRecharges] = useState<any[]>([])
  const [rechargeSummary, setRechargeSummary] = useState<any>(null)
  const [payouts, setPayouts] = useState<any[]>([])
  const [payoutSummary, setPayoutSummary] = useState<any>(null)
  const [bankAccounts, setBankAccounts] = useState<any[]>([])
  const [consultations, setConsultations] = useState<any[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadAll = async () => {
    setLoading(true)
    try {
      const [rchRes, payRes, bankRes, consRes] = await Promise.all([
        api.get(`/admin/recharges?status=${statusFilter}&filter=${reconFilter}&limit=100`).catch(() => null),
        api.get(`/admin/payouts`).catch(() => null),
        api.get(`/admin/bank-accounts`).catch(() => null),
        api.get(`/admin/consultations?limit=80`).catch(() => null),
      ])

      if (rchRes?.success) {
        setRecharges(rchRes.data || [])
        setRechargeSummary(rchRes.summary || null)
      }
      if (payRes?.success) {
        setPayouts(payRes.data || [])
        setPayoutSummary(payRes.summary || null)
      }
      if (bankRes?.success) {
        setBankAccounts(bankRes.data || [])
      }
      if (consRes?.success) {
        setConsultations(consRes.data || [])
      }
    } catch (err) {
      console.error("Error loading admin financial data:", err)
      toast.error("Failed to load financial monitoring data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [statusFilter, reconFilter])

  const handleReconcilePayment = async (paymentOrOrderId: string) => {
    try {
      setBusyId(paymentOrOrderId)
      const res = await api.post(`/admin/payments/${encodeURIComponent(paymentOrOrderId)}/reconcile`, {})
      if (res?.success) {
        toast.success(res.message || "Payment reconciled successfully")
        await loadAll()
      } else {
        toast.error(res?.error || "Reconciliation failed")
      }
    } catch (err: any) {
      toast.error(err?.message || "Reconciliation failed")
    } finally {
      setBusyId(null)
    }
  }

  const handleRefundPayment = async (paymentId: string) => {
    const reason = window.prompt("Enter refund reason:", "Duplicate or erroneous payment")
    if (!reason) return
    try {
      setBusyId(paymentId)
      const res = await api.post(`/admin/payments/${encodeURIComponent(paymentId)}/refund`, { reason })
      if (res?.success) {
        toast.success(res.message || "Refund processed successfully")
        await loadAll()
      } else {
        toast.error(res?.error || "Refund failed")
      }
    } catch (err: any) {
      toast.error(err?.message || "Refund failed")
    } finally {
      setBusyId(null)
    }
  }

  const handlePayoutAction = async (
    id: string,
    action: "APPROVE" | "PROCESSING" | "COMPLETE" | "FAIL" | "REJECT"
  ) => {
    const bankReference =
      action === "COMPLETE"
        ? window.prompt("Enter bank UTR / NEFT reference ID (optional):", `UTR_${Date.now()}`) || undefined
        : undefined
    const notes =
      action === "FAIL" || action === "REJECT"
        ? window.prompt("Enter failure or rejection reason:") || undefined
        : undefined

    try {
      setBusyId(id)
      const res = await api.post(`/admin/payouts/${id}/process`, {
        action,
        bankReference,
        notes,
      })
      if (res?.success) {
        toast.success(res.message || `Withdrawal updated (${action})`)
        await loadAll()
      } else {
        toast.error(res?.error || "Failed to update withdrawal")
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update withdrawal")
    } finally {
      setBusyId(null)
    }
  }

  const handleBankVerify = async (id: string, status: "verified" | "verification_failed") => {
    const reason =
      status === "verification_failed"
        ? window.prompt("Reason for verification failure:") || "Bank details mismatch"
        : undefined
    try {
      setBusyId(id)
      const res = await api.put(`/admin/bank-accounts/${id}/verify`, { status, reason })
      if (res?.success) {
        toast.success(res.message || `Bank account marked ${status}`)
        await loadAll()
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update bank verification")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Payments, GST & Withdrawals Monitor</h1>
          <p className="text-muted-foreground">
            Inspect customer recharges, 18% GST tax breakdowns, vendor bank verification, and payout requests.
          </p>
        </div>
        <Button onClick={loadAll} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <Receipt className="h-4 w-4 text-emerald-600" /> Gross Collected (Paid)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ₹{Number(rechargeSummary?.totalGrossAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {rechargeSummary?.paidCount || 0} paid • {rechargeSummary?.failedOrRefundedCount || 0} failed/refunded
            </p>
            {(Number(rechargeSummary?.uncreditedSuccessCount || 0) > 0 || Number(rechargeSummary?.duplicateCount || 0) > 0) && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">
                ⚠ {rechargeSummary?.uncreditedSuccessCount || 0} uncredited success • {rechargeSummary?.duplicateCount || 0} duplicate
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <Coins className="h-4 w-4 text-amber-600" /> GST Collected (18%)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-700">
              ₹{Number(rechargeSummary?.totalGstAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Base Credited: ₹{Number(rechargeSummary?.totalBaseAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-orange-600" /> Pending Withdrawals
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              ₹{Number(payoutSummary?.processingTotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {payoutSummary?.pendingCount || 0} active withdrawal request(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Settled / Failed Payouts
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-700">
              ₹{Number(payoutSummary?.completedTotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-rose-600 mt-1">
              Failed/Reversed: ₹{Number(payoutSummary?.failedTotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        {(
          [
            { id: "recharges", label: `Customer Recharges & GST (${recharges.length})` },
            { id: "payouts", label: `Withdrawal Requests (${payouts.length})` },
            { id: "banks", label: `Vendor Bank Verification (${bankAccounts.length})` },
            { id: "consultations", label: `Consultations Ledger (${consultations.length})` },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            variant={activeTab === tab.id ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}

        {activeTab === "recharges" && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All Payments" },
                { id: "uncredited_success", label: `Uncredited Success (${rechargeSummary?.uncreditedSuccessCount || 0})` },
                { id: "duplicates", label: `Duplicates (${rechargeSummary?.duplicateCount || 0})` },
                { id: "failed", label: "Failed" },
                { id: "refunded", label: "Refunds" },
                { id: "reconciliation_required", label: "Needs Review" },
              ] as const
            ).map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={reconFilter === f.id ? "default" : "outline"}
                onClick={() => setReconFilter(f.id)}
                className="h-8 text-xs"
              >
                {f.label}
              </Button>
            ))}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 border rounded-md text-xs bg-background"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading financial records...
        </div>
      ) : activeTab === "recharges" ? (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order / Invoice</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead className="text-right">Base (Credit)</TableHead>
                <TableHead className="text-right">GST (18%)</TableHead>
                <TableHead className="text-right">Total Paid</TableHead>
                <TableHead>Lifecycle & Credit</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recharges.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No recharge or payment transactions found.
                  </TableCell>
                </TableRow>
              ) : (
                recharges.map((r) => {
                  const lifecycle = r.lifecycle_status || String(r.status || "").toUpperCase();
                  const isRecharge = !r.purpose || r.purpose === "wallet_recharge" || r.purpose === "wallet_topup";
                  const isMissingCredit = r.status === "paid" && isRecharge && !r.wallet_credited;
                  return (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">
                      <div className="font-semibold">{r.order_id}</div>
                      {r.payment_id && <div className="text-muted-foreground">{r.payment_id}</div>}
                      {r.invoice_number && <div className="text-emerald-700">{r.invoice_number}</div>}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{r.customer_name || "Seeker"}</div>
                      <div className="text-muted-foreground">{r.customer_phone || r.customer_email || r.user_id?.slice(0, 8)}</div>
                    </TableCell>
                    <TableCell className="text-xs capitalize">
                      <div>{String(r.purpose || "").replace(/_/g, " ")}</div>
                      {r.duplicate_of_payment_id && (
                        <Badge variant="destructive" className="mt-1 text-[10px]">Duplicate Suspect</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">₹{Number(r.base_amount).toFixed(2)}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-amber-700">₹{Number(r.gst_amount).toFixed(2)}</TableCell>
                    <TableCell className="text-right font-bold text-xs">₹{Number(r.amount).toFixed(2)}</TableCell>
                    <TableCell className="space-y-1">
                      <Badge
                        variant={
                          lifecycle === "SUCCESS" ? "default" : lifecycle === "FAILED" || lifecycle === "REFUNDED" ? "destructive" : "secondary"
                        }
                      >
                        {lifecycle}
                      </Badge>
                      {isRecharge && (
                        <div className={`text-[10px] font-semibold ${r.wallet_credited ? "text-emerald-700" : isMissingCredit ? "text-rose-600" : "text-muted-foreground"}`}>
                          {r.wallet_credited ? "Wallet Credited" : isMissingCredit ? "MISSING WALLET CREDIT" : "Not Credited"}
                        </div>
                      )}
                      {r.refund_status && (
                        <div className="text-[10px] text-purple-700">Refund: {r.refund_status}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {lifecycle !== "REFUNDED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === r.order_id}
                            onClick={() => handleReconcilePayment(r.order_id)}
                            className="h-7 px-2 text-xs"
                          >
                            Reconcile
                          </Button>
                        )}
                        {r.status === "paid" && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyId === r.id}
                            onClick={() => handleRefundPayment(r.id)}
                            className="h-7 px-2 text-xs"
                          >
                            Refund
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      ) : activeTab === "payouts" ? (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Txn UID</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Masked Bank / IFSC</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Vendor Wallet</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payouts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No withdrawal requests submitted yet.
                  </TableCell>
                </TableRow>
              ) : (
                payouts.map((p) => {
                  const statusUpper = String(p.status || "").toUpperCase()
                  const isOpen = ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING"].includes(statusUpper)
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs">
                        <div className="font-semibold">{p.transaction_uid || p.id.slice(0, 8)}</div>
                        <div className="text-muted-foreground">{new Date(p.created_at).toLocaleDateString()}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{p.provider_name || "Astrologer"}</div>
                        <div className="text-muted-foreground">{p.provider_phone || p.provider_email}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        <div>{p.bank_name || "Bank"} • {p.account_number_masked || "N/A"}</div>
                        <div className="text-muted-foreground">{p.ifsc_code || ""}</div>
                      </TableCell>
                      <TableCell className="text-right font-bold text-xs">₹{Number(p.amount).toFixed(2)}</TableCell>
                      <TableCell className="text-right text-xs">
                        <div>Avail: ₹{Number(p.provider_available_balance || 0).toFixed(2)}</div>
                        <div className="text-muted-foreground">Pend: ₹{Number(p.provider_pending_payout_amount || 0).toFixed(2)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            statusUpper === "COMPLETED"
                              ? "default"
                              : statusUpper === "FAILED" || statusUpper === "REJECTED"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {statusUpper}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {isOpen ? (
                          <div className="flex flex-wrap gap-1">
                            {statusUpper === "REQUESTED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === p.id}
                                onClick={() => handlePayoutAction(p.id, "APPROVE")}
                              >
                                Approve
                              </Button>
                            )}
                            <Button
                              size="sm"
                              disabled={busyId === p.id}
                              onClick={() => handlePayoutAction(p.id, "COMPLETE")}
                            >
                              Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyId === p.id}
                              onClick={() => handlePayoutAction(p.id, "FAIL")}
                            >
                              Fail/Reverse
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">{p.bank_reference_id || p.failure_reason || "Settled"}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      ) : activeTab === "banks" ? (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vendor</TableHead>
                <TableHead>Bank & Holder</TableHead>
                <TableHead>Masked Account</TableHead>
                <TableHead>IFSC</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bankAccounts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No vendor bank accounts linked yet.
                  </TableCell>
                </TableRow>
              ) : (
                bankAccounts.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{b.provider_name}</div>
                      <div className="text-muted-foreground">{b.provider_phone || b.provider_email}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{b.bank_name || "Bank"}</div>
                      <div className="text-muted-foreground">{b.account_holder_name}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{b.account_number_masked || b.upi_id || "••••"}</TableCell>
                    <TableCell className="font-mono text-xs uppercase">{b.ifsc_code || "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          b.verification_status === "verified"
                            ? "default"
                            : b.verification_status === "verification_failed"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {b.verification_status}
                      </Badge>
                      {b.failure_reason && <div className="text-[10px] text-rose-600 mt-1 max-w-xs">{b.failure_reason}</div>}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1.5">
                        {b.verification_status !== "verified" && (
                          <Button
                            size="sm"
                            disabled={busyId === b.id}
                            onClick={() => handleBankVerify(b.id, "verified")}
                            className="gap-1"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                          </Button>
                        )}
                        {b.verification_status !== "verification_failed" && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyId === b.id}
                            onClick={() => handleBankVerify(b.id, "verification_failed")}
                            className="gap-1"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Consultation ID</TableHead>
                <TableHead>Customer → Astrologer</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Admin (75%)</TableHead>
                <TableHead className="text-right">Vendor (25%)</TableHead>
                <TableHead>State</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {consultations.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-xs">{c.id.slice(0, 8)}...</TableCell>
                  <TableCell className="text-xs">
                    {c.customer_name || "Customer"} → <strong>{c.astrologer_name || "Astrologer"}</strong>
                  </TableCell>
                  <TableCell className="text-xs uppercase">{c.type}</TableCell>
                  <TableCell className="text-right font-mono text-xs">₹{Number(c.total_amount || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right font-mono text-xs">₹{Number(c.platform_fee || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-emerald-700">₹{Number(c.astrologer_earnings || 0).toFixed(2)}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{c.state}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
