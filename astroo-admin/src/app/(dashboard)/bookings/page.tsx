"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Loader2, RefreshCw, Sparkles } from "lucide-react"
import { api } from "@/lib/api-client"
import { toast } from "sonner"

export default function BookingsPage() {
  const [muhuratBookings, setMuhuratBookings] = useState<any[]>([])
  const [muhuratServices, setMuhuratServices] = useState<any[]>([])
  const [astrologers, setAstrologers] = useState<any[]>([])
  const [bookingFilter, setBookingFilter] = useState<string>("all")
  const [historyRows, setHistoryRows] = useState<any[] | null>(null)
  const [selectedDetailsBooking, setSelectedDetailsBooking] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const formatMmSs = (secs: number) => {
    const clamped = Math.max(0, Math.floor(Number(secs) || 0))
    const m = Math.floor(clamped / 60)
    const s = clamped % 60
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  }

  const openHistory = async (bookingId: string) => {
    try {
      const res = await api.get(`/admin/muhurat/bookings/${bookingId}/history`)
      if (res?.success) {
        setHistoryRows(res.data || [])
      }
    } catch {
      toast.error("Failed to fetch booking history")
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const [bookRes, svcRes, astroRes] = await Promise.all([
        api.get("/admin/muhurat/bookings").catch(() => null),
        api.get("/admin/muhurat/services").catch(() => null),
        api.get("/admin/astrologers").catch(() => null),
      ])
      if (bookRes?.success) setMuhuratBookings(bookRes.data || [])
      if (svcRes?.success) setMuhuratServices(svcRes.data || [])
      if (astroRes?.success) {
        setAstrologers((astroRes.data || []).filter((a: any) => a.is_verified))
      }
    } catch {
      toast.error("Failed to load Muhurat bookings")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleUpdateBooking = async (bookingId: string, payload: { status?: string; astrologerId?: string }) => {
    try {
      setUpdatingId(bookingId)
      const res = await api.put(`/admin/muhurat/bookings/${bookingId}`, payload)
      if (res?.success) {
        toast.success("Muhurat booking updated")
        await loadData()
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update booking")
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Muhurat Bookings & Service Pricing</h1>
          <p className="text-muted-foreground">
            Monitor paid Muhurat bookings, authoritative backend pricing, and assign verified Pandits.
          </p>
        </div>
        <Button onClick={loadData} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {/* 50/50 Muhurat Revenue & Commission Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-muted-foreground">Paid Muhurat Bookings</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ₹{muhuratBookings.filter((b) => b.payment_status === "paid").reduce((acc, b) => acc + Number(b.amount || 0), 0).toLocaleString("en-IN")}
            </div>
            <p className="text-xs text-muted-foreground">
              {muhuratBookings.filter((b) => b.payment_status === "paid").length} paid orders
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-muted-foreground">Vendor 50% Commission</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-700">
              ₹{muhuratBookings.filter((b) => b.payment_status === "paid").reduce((acc, b) => acc + Number(b.vendor_commission ?? Number(b.amount || 0) * 0.5), 0).toLocaleString("en-IN")}
            </div>
            <p className="text-xs text-muted-foreground">50% astrologer share across paid Muhurats</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-muted-foreground">Platform 50% Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-700">
              ₹{muhuratBookings.filter((b) => b.payment_status === "paid").reduce((acc, b) => acc + Number(b.platform_commission ?? Number(b.amount || 0) * 0.5), 0).toLocaleString("en-IN")}
            </div>
            <p className="text-xs text-muted-foreground">50% platform Muhurat revenue</p>
          </CardContent>
        </Card>
      </div>

      {/* Authoritative Fixed Muhurat Catalog */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-600" /> Fixed Muhurat Pricing Catalog (Backend Controlled)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {muhuratServices.filter((s) => s.is_active !== false).map((s) => (
              <div key={s.id} className="p-3 rounded-lg border bg-amber-50/40 text-xs space-y-1">
                <div className="font-bold flex items-center justify-between gap-1">
                  <span className="truncate">{s.icon} {s.name}</span>
                  <span className="text-amber-800 shrink-0">₹{Number(s.fixed_price).toLocaleString("en-IN")}</span>
                </div>
                <div className="text-[11px] text-amber-700">{s.telugu_name}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Muhurat Orders Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle>Customer Muhurat Bookings ({muhuratBookings.length})</CardTitle>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "unassigned", label: "Unassigned Paid" },
                { id: "rejected", label: "Vendor Rejected" },
                { id: "assigned", label: "Assigned / Accepted" },
                { id: "completed", label: "Completed" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                variant={bookingFilter === tab.id ? "default" : "outline"}
                onClick={() => setBookingFilter(tab.id)}
                className="h-8 text-xs"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading Muhurat bookings...
            </div>
          ) : muhuratBookings.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">No Muhurat bookings recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service (EN / TE)</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date & Place</TableHead>
                    <TableHead>5-Min Call</TableHead>
                    <TableHead>Muhurat Output</TableHead>
                    <TableHead className="text-right">50/50 Split</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Assigned Pandit</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Audit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {muhuratBookings
                    .filter((b) => {
                      const st = String(b.status || "").toUpperCase()
                      if (bookingFilter === "unassigned") return b.payment_status === "paid" && !b.astrologer_id
                      if (bookingFilter === "rejected") return st === "REJECTED"
                      if (bookingFilter === "assigned") return st === "ASSIGNED" || st === "ACCEPTED" || st === "IN_PROGRESS"
                      if (bookingFilter === "completed") return st === "COMPLETED"
                      return true
                    })
                    .map((b) => {
                      const vShare = Number(b.vendor_commission ?? Number(b.amount || 0) * 0.5)
                      const pShare = Number(b.platform_commission ?? Number(b.amount || 0) * 0.5)
                      const isSubmitted = b.muhurat_submission_status === "SUBMITTED" || Boolean(b.recommended_muhurat_date)
                      return (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs">
                        <div className="font-bold">{b.service_icon || "🕉️"} {b.event_name || b.service_name}</div>
                        {b.telugu_name && <div className="text-amber-700">{b.telugu_name}</div>}
                        {b.assignment_mode && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">{b.assignment_mode}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{b.customer_display_name || "Customer"}</div>
                        <div className="text-muted-foreground">{b.customer_contact_phone || b.customer_contact_email}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>
                          {String(b.start_date || "").slice(0, 10)}
                          {b.requested_time ? ` (${b.requested_time})` : ""}
                        </div>
                        <div className="text-muted-foreground">{b.place || "—"}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{String(b.consultation_status || "NOT_STARTED").replace(/_/g, " ")}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatMmSs(b.consumed_duration_seconds || 0)} / {formatMmSs(b.included_duration_seconds || 300)}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant={isSubmitted ? "default" : "secondary"}>
                          {isSubmitted ? "SUBMITTED" : "PENDING"}
                        </Badge>
                        {isSubmitted && (
                          <div className="mt-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedDetailsBooking(b)}
                              className="h-6 px-2 text-[10px]"
                            >
                              View Details
                            </Button>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        <div className="font-bold">₹{Number(b.amount).toLocaleString("en-IN")}</div>
                        <div className="text-[10px] text-amber-700">
                          V: ₹{vShare.toFixed(0)} {b.commission_credited ? "✓" : ""}
                        </div>
                        <div className="text-[10px] text-emerald-700">P: ₹{pShare.toFixed(0)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={b.payment_status === "paid" ? "default" : "secondary"}>
                          {b.payment_status || "pending"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          disabled={updatingId === b.id}
                          value={b.astrologer_id || ""}
                          onChange={(e) =>
                            handleUpdateBooking(b.id, {
                              astrologerId: e.target.value || undefined,
                              status: e.target.value ? "ASSIGNED" : undefined,
                            })
                          }
                          className="px-2 py-1 border rounded text-xs bg-background"
                        >
                          <option value="">Unassigned</option>
                          {astrologers.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.display_name}
                            </option>
                          ))}
                        </select>
                        {b.vendor_rejection_reason && (
                          <div className="text-[10px] text-rose-600 mt-1">
                            Rejected: {b.vendor_rejection_reason}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <select
                          disabled={updatingId === b.id}
                          value={String(b.status || "PAYMENT_PENDING").toUpperCase()}
                          onChange={(e) => handleUpdateBooking(b.id, { status: e.target.value })}
                          className="px-2 py-1 border rounded text-xs bg-background"
                        >
                          <option value="PAYMENT_PENDING">PAYMENT_PENDING</option>
                          <option value="CONFIRMED">CONFIRMED</option>
                          <option value="ASSIGNED">ASSIGNED</option>
                          <option value="ACCEPTED">ACCEPTED</option>
                          <option value="REJECTED">REJECTED</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => openHistory(b.id)} className="h-7 px-2 text-xs">
                          History
                        </Button>
                      </TableCell>
                    </TableRow>
                      )
                    })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedDetailsBooking && (
        <Card className="border-emerald-300">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Finalized Muhurat Details — {selectedDetailsBooking.event_name || selectedDetailsBooking.service_name}
            </CardTitle>
            <Button size="sm" variant="outline" onClick={() => setSelectedDetailsBooking(null)}>Close</Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><strong>Customer:</strong> {selectedDetailsBooking.customer_display_name || "Seeker"}</div>
            <div><strong>Astrologer:</strong> {selectedDetailsBooking.astrologer_name || "—"}</div>
            <div><strong>Recommended Date:</strong> {String(selectedDetailsBooking.recommended_muhurat_date || "").slice(0, 10)}</div>
            <div><strong>Recommended Time:</strong> {selectedDetailsBooking.recommended_time || "—"}</div>
            <div><strong>Tithi:</strong> {selectedDetailsBooking.tithi || "—"}</div>
            <div><strong>Nakshatra:</strong> {selectedDetailsBooking.nakshatra || "—"}</div>
            <div className="sm:col-span-2"><strong>Suitable Timings:</strong> {selectedDetailsBooking.suitable_timings || "—"}</div>
            <div className="sm:col-span-2"><strong>Additional Instructions:</strong> {selectedDetailsBooking.additional_instructions || "—"}</div>
            <div className="sm:col-span-2"><strong>Astrologer&apos;s Remarks:</strong> {selectedDetailsBooking.astrologer_remarks || "—"}</div>
            <div>
              <strong>50/50 Split:</strong> Vendor ₹{Number(selectedDetailsBooking.vendor_commission || 0).toFixed(2)} • Platform ₹{Number(selectedDetailsBooking.platform_commission || 0).toFixed(2)}
            </div>
            <div>
              <strong>Included 5-Min Call:</strong> {String(selectedDetailsBooking.consultation_status || "NOT_STARTED")} ({formatMmSs(selectedDetailsBooking.consumed_duration_seconds || 0)} used)
            </div>
          </CardContent>
        </Card>
      )}

      {historyRows && (
        <Card className="border-amber-300">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Muhurat Assignment & Status History</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setHistoryRows(null)}>Close</Button>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {historyRows.length === 0 ? (
              <p className="text-muted-foreground">No history events recorded.</p>
            ) : (
              historyRows.map((h) => (
                <div key={h.id} className="p-2.5 rounded-lg border flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold">{h.from_status || "START"} → {h.to_status}</span>
                    {h.astrologer_name && <span className="ml-2 text-emerald-700">Pandit: {h.astrologer_name}</span>}
                    {h.note && <div className="text-muted-foreground">{h.note}</div>}
                  </div>
                  <div className="text-right text-muted-foreground">
                    <div>{h.changed_by_name} ({h.changed_by_role || "system"})</div>
                    <div>{new Date(h.created_at).toLocaleString()}</div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
