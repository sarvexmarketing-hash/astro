"use client"

import { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Loader2, RefreshCw } from "lucide-react"
import { api } from "@/lib/api-client"

export default function SettingsPage() {
  const [loading, setLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  const [lowBalanceWarningSeconds, setLowBalanceWarningSeconds] = useState("120")
  const [rechargeTriggerSeconds, setRechargeTriggerSeconds] = useState("60")
  const [paymentGraceSeconds, setPaymentGraceSeconds] = useState("120")
  const [minConsultationMinutes, setMinConsultationMinutes] = useState("1")
  const [rechargePackagesInput, setRechargePackagesInput] = useState("100, 200, 300, 500, 1000")
  const [defaultChatRate, setDefaultChatRate] = useState("20")
  const [defaultCallRate, setDefaultCallRate] = useState("25")

  const loadSettings = async () => {
    setLoading(true)
    try {
      const res = await api.get("/admin/settings")
      const d = res?.data
      if (d) {
        setLowBalanceWarningSeconds(String(d.lowBalanceWarningSeconds ?? 120))
        setRechargeTriggerSeconds(String(d.rechargeTriggerSeconds ?? 60))
        setPaymentGraceSeconds(String(d.paymentGraceSeconds ?? 120))
        setMinConsultationMinutes(String(d.minConsultationMinutes ?? 1))
        if (Array.isArray(d.rechargePackages)) {
          setRechargePackagesInput(d.rechargePackages.join(", "))
        }
        setDefaultChatRate(String(d.defaultChatRate ?? 20))
        setDefaultCallRate(String(d.defaultCallRate ?? 25))
      }
    } catch {
      toast.error("Failed to load platform settings")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  const parsedPackages = rechargePackagesInput
    .split(",")
    .map((s) => Math.round(Number(s.trim())))
    .filter((n) => Number.isFinite(n) && n >= 10)

  const handleSave = async () => {
    if (parsedPackages.length === 0) {
      toast.error("Please configure at least one recharge package (minimum ₹10)")
      return
    }
    setIsSaving(true)
    try {
      const res = await api.put("/admin/settings", {
        lowBalanceWarningSeconds: Number(lowBalanceWarningSeconds),
        rechargeTriggerSeconds: Number(rechargeTriggerSeconds),
        paymentGraceSeconds: Number(paymentGraceSeconds),
        minConsultationMinutes: Number(minConsultationMinutes),
        rechargePackages: parsedPackages,
        defaultChatRate: Number(defaultChatRate),
        defaultCallRate: Number(defaultCallRate),
      })
      if (res?.success) {
        toast.success("Platform billing and recharge settings saved")
        await loadSettings()
      } else {
        toast.error(res?.error || "Failed to save settings")
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save settings")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Platform Billing &amp; Recharge Settings</h1>
          <p className="text-muted-foreground">
            Configure low-balance thresholds, payment grace periods, recharge packages, and default call/chat pricing.
          </p>
        </div>
        <Button variant="outline" onClick={loadSettings} disabled={loading} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading configuration...
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>In-Session Wallet Monitoring &amp; Pricing Rules</CardTitle>
            <CardDescription>
              Controls automatic Stage 1 warning, Stage 2 recharge panel trigger, payment grace pauses, and default pricing.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <Label htmlFor="warning-secs">Stage 1: Low Balance Warning Timing (seconds left)</Label>
              <Input
                id="warning-secs"
                type="number"
                min="15"
                max="1800"
                value={lowBalanceWarningSeconds}
                onChange={(e) => setLowBalanceWarningSeconds(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Displays a subtle warning when remaining talk/chat time drops below this threshold (default 120s).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="trigger-secs">Stage 2: Auto Recharge Panel Trigger (seconds left)</Label>
              <Input
                id="trigger-secs"
                type="number"
                min="10"
                max="600"
                value={rechargeTriggerSeconds}
                onChange={(e) => setRechargeTriggerSeconds(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Automatically opens the in-call / in-chat recharge panel when remaining time drops below this threshold (default 60s).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="grace-secs">Payment Grace Period (seconds)</Label>
              <Input
                id="grace-secs"
                type="number"
                min="30"
                max="600"
                value={paymentGraceSeconds}
                onChange={(e) => setPaymentGraceSeconds(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Session stays paused without disconnecting or overbilling while the customer completes Razorpay payment (default 120s).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="min-duration">Minimum Consultation Balance (minutes)</Label>
              <Input
                id="min-duration"
                type="number"
                min="1"
                max="60"
                value={minConsultationMinutes}
                onChange={(e) => setMinConsultationMinutes(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Minimum wallet balance (in minutes of rate) required before starting a new chat or call (default 1 min).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="chat-rate">Default Chat Pricing (₹/minute)</Label>
              <Input
                id="chat-rate"
                type="number"
                min="1"
                max="1000"
                step="0.5"
                value={defaultChatRate}
                onChange={(e) => setDefaultChatRate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="call-rate">Default Call Pricing (₹/minute)</Label>
              <Input
                id="call-rate"
                type="number"
                min="1"
                max="1000"
                step="0.5"
                value={defaultCallRate}
                onChange={(e) => setDefaultCallRate(e.target.value)}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="packages">Recharge Packages (INR Base Amounts, comma-separated)</Label>
              <Input
                id="packages"
                type="text"
                value={rechargePackagesInput}
                onChange={(e) => setRechargePackagesInput(e.target.value)}
                placeholder="100, 200, 300, 500, 1000"
              />
              <p className="text-xs text-muted-foreground">
                Preview (with single 18% GST):{" "}
                {parsedPackages.map((amt) => `₹${amt} (+GST = ₹${(amt * 1.18).toFixed(2)})`).join(" • ")}
              </p>
            </div>
          </CardContent>
          <CardFooter className="border-t px-6 py-4 bg-muted/20">
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving Settings..." : "Save Configuration"}
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  )
}
