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
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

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

      {/* Authoritative Fixed Muhurat Catalog */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-600" /> Fixed Muhurat Pricing Catalog (Backend Controlled)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {muhuratServices.map((s) => (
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
        <CardHeader>
          <CardTitle>Customer Muhurat Bookings ({muhuratBookings.length})</CardTitle>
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
                    <TableHead className="text-right">Fixed Price</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Assigned Pandit</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {muhuratBookings.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs">
                        <div className="font-bold">{b.service_icon || "🕉️"} {b.event_name || b.service_name}</div>
                        {b.telugu_name && <div className="text-amber-700">{b.telugu_name}</div>}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{b.customer_display_name || "Customer"}</div>
                        <div className="text-muted-foreground">{b.customer_contact_phone || b.customer_contact_email}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{String(b.start_date || "").slice(0, 10)}</div>
                        <div className="text-muted-foreground">{b.place || "—"}</div>
                      </TableCell>
                      <TableCell className="text-right font-bold text-xs">
                        ₹{Number(b.amount).toLocaleString("en-IN")}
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
                              status: e.target.value ? "assigned" : undefined,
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
                      </TableCell>
                      <TableCell>
                        <select
                          disabled={updatingId === b.id}
                          value={b.status || "pending_payment"}
                          onChange={(e) => handleUpdateBooking(b.id, { status: e.target.value })}
                          className="px-2 py-1 border rounded text-xs bg-background"
                        >
                          <option value="pending_payment">pending_payment</option>
                          <option value="confirmed">confirmed</option>
                          <option value="assigned">assigned</option>
                          <option value="completed">completed</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
