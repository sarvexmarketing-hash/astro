"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Loader2, RefreshCw, PhoneOff, Wifi, PhoneCall, MessageSquare } from "lucide-react"
import { api } from "@/lib/api-client"
import { toast } from "sonner"

export default function ConsultationsPage() {
  const [activeTab, setActiveTab] = useState<"failures" | "availability" | "callbacks" | "all">("failures")
  const [loading, setLoading] = useState(true)
  const [consultations, setConsultations] = useState<any[]>([])
  const [failedCalls, setFailedCalls] = useState<any[]>([])
  const [missedCalls, setMissedCalls] = useState<any[]>([])
  const [vendorAvailability, setVendorAvailability] = useState<any[]>([])
  const [callbackRequests, setCallbackRequests] = useState<any[]>([])

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await api.get("/admin/consultations?limit=100")
      if (res?.success) {
        setConsultations(res.data || [])
        setFailedCalls(res.monitoring?.failedCalls || [])
        setMissedCalls(res.monitoring?.missedCalls || [])
        setVendorAvailability(res.monitoring?.vendorAvailability || [])
        setCallbackRequests(res.monitoring?.callbackRequests || [])
      }
    } catch {
      toast.error("Failed to load consultation monitoring data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const combinedFailures = [...failedCalls]
  for (const m of missedCalls) {
    if (!combinedFailures.some((f) => f.id === m.id)) combinedFailures.push(m)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Voice Calling, Availability & Session Monitor</h1>
          <p className="text-muted-foreground">
            Track live vendor presence heartbeats, missed or failed voice calls, and customer callback requests.
          </p>
        </div>
        <Button onClick={loadData} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <PhoneOff className="h-4 w-4 text-rose-600" /> Failed & Missed Calls
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">{combinedFailures.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {missedCalls.length} missed timeouts • {failedCalls.length} offline/failed attempts
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <Wifi className="h-4 w-4 text-emerald-600" /> Live Astrologers Online
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-700">
              {vendorAvailability.filter((v) => v.is_online).length} / {vendorAvailability.length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {vendorAvailability.filter((v) => v.is_busy).length} currently in busy session
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <PhoneCall className="h-4 w-4 text-amber-600" /> Callback Requests
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-700">
              {callbackRequests.filter((c) => String(c.status || "").toUpperCase() === "PENDING").length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {callbackRequests.length} total requests logged
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-blue-600" /> Recent Sessions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{consultations.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Latest 100 consultation records</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {(
          [
            { id: "failures", label: `Voice Call Failures & Missed (${combinedFailures.length})` },
            { id: "availability", label: `Vendor Availability (${vendorAvailability.length})` },
            { id: "callbacks", label: `Callback Requests (${callbackRequests.length})` },
            { id: "all", label: `All Consultations (${consultations.length})` },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            size="sm"
            variant={activeTab === tab.id ? "default" : "outline"}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading consultation monitoring...
        </div>
      ) : activeTab === "failures" ? (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Astrologer</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Failure Reason</TableHead>
                <TableHead>Charge</TableHead>
                <TableHead>Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {combinedFailures.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No failed or missed calls recorded.
                  </TableCell>
                </TableRow>
              ) : (
                combinedFailures.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{c.customer_name || "Customer"}</div>
                      <div className="text-muted-foreground">{c.customer_phone || c.user_id?.slice(0, 8)}</div>
                    </TableCell>
                    <TableCell className="text-xs font-semibold">{c.astrologer_name || c.astrologer_id?.slice(0, 8)}</TableCell>
                    <TableCell className="text-xs uppercase">{c.type}</TableCell>
                    <TableCell>
                      <Badge variant="destructive">{c.call_failure_reason || "MISSED"}</Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">₹{Number(c.total_amount || 0).toFixed(2)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(c.missed_at || c.created_at).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      ) : activeTab === "availability" ? (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Astrologer</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Sockets</TableHead>
                <TableHead>Last Heartbeat</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendorAvailability.map((v) => {
                const state = v.is_busy ? "BUSY" : v.is_online ? "ONLINE" : (v.availability_state || "OFFLINE");
                return (
                  <TableRow key={v.id}>
                    <TableCell className="text-xs font-bold">{v.display_name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{v.phone || v.email}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          state === "ONLINE" ? "default" : state === "BUSY" ? "secondary" : "destructive"
                        }
                      >
                        {state}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">{Number(v.active_socket_count || 0)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {v.last_heartbeat_at ? new Date(v.last_heartbeat_at).toLocaleString() : "Never"}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      ) : activeTab === "callbacks" ? (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Requested Astrologer</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Requested At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {callbackRequests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No callback requests yet.
                  </TableCell>
                </TableRow>
              ) : (
                callbackRequests.map((cb) => (
                  <TableRow key={cb.id}>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{cb.customer_name || cb.profile_name || "Customer"}</div>
                      <div className="text-muted-foreground">{cb.customer_phone || cb.user_phone}</div>
                    </TableCell>
                    <TableCell className="text-xs font-semibold">{cb.astrologer_name || cb.astrologer_id}</TableCell>
                    <TableCell className="text-xs uppercase">{cb.consultation_type || "call"}</TableCell>
                    <TableCell>
                      <Badge variant={String(cb.status || "").toUpperCase() === "CALLED_BACK" ? "default" : "secondary"}>{cb.status}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(cb.created_at).toLocaleString()}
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
                <TableHead>Customer</TableHead>
                <TableHead>Astrologer</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead className="text-right">Gross (₹)</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {consultations.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="text-xs">{c.customer_name || c.user_id?.slice(0, 8)}</TableCell>
                  <TableCell className="text-xs">{c.astrologer_name || c.astrologer_id?.slice(0, 8)}</TableCell>
                  <TableCell className="text-xs uppercase">{c.type}</TableCell>
                  <TableCell><Badge variant="outline">{c.state}</Badge></TableCell>
                  <TableCell className="text-right text-xs font-mono">{c.total_duration_seconds || 0}s</TableCell>
                  <TableCell className="text-right text-xs font-bold">₹{Number(c.total_amount || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
