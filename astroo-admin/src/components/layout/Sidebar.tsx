"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import logoImg from "../../../public/logo.png"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { api, getToken } from "@/lib/api-client"
import {
  LayoutDashboard,
  Users,
  Star,
  MessageSquare,
  Calendar,
  CreditCard,
  ShoppingBag,
  FileText,
  Tag,
  LifeBuoy,
  BarChart3,
  Settings,
  ShieldAlert,
  Menu,
  X,
  HelpCircle
} from "lucide-react"

const SIDEBAR_ITEMS = [
  { title: "Dashboard", icon: LayoutDashboard, href: "/", roles: ["admin", "super_admin", "finance", "support"] },
  { title: "Users", icon: Users, href: "/users", roles: ["admin", "super_admin", "support"] },
  { title: "Astrologers", icon: Star, href: "/astrologers", roles: ["admin", "super_admin", "finance", "support"] },
  { title: "Astrologer Verification", icon: ShieldAlert, href: "/astrologers/verification", roles: ["admin", "super_admin"] },
  { title: "Consultations", icon: MessageSquare, href: "/consultations", roles: ["admin", "super_admin", "support"] },
  { title: "Bookings & Muhurat", icon: Calendar, href: "/bookings", roles: ["admin", "super_admin", "support"] },
  { title: "Payments & Payouts", icon: CreditCard, href: "/payments", roles: ["admin", "super_admin", "finance"] },
  { title: "Services & Pooja", icon: Calendar, href: "/services", roles: ["admin", "super_admin"] },
  { title: "Shop & Products", icon: ShoppingBag, href: "/shop", roles: ["admin", "super_admin"] },
  { title: "Content", icon: FileText, href: "/content", roles: ["admin", "super_admin"] },
  { title: "Promotions", icon: Tag, href: "/promotions", roles: ["admin", "super_admin"] },
  { title: "Support", icon: LifeBuoy, href: "/support", roles: ["admin", "super_admin", "support"] },
  { title: "Reports", icon: BarChart3, href: "/reports", roles: ["admin", "super_admin", "finance"] },
  { title: "Admin", icon: ShieldAlert, href: "/admin", roles: ["admin", "super_admin"] },
  { title: "Settings", icon: Settings, href: "/settings", roles: ["admin", "super_admin"] },
  { title: "Enquiries", icon: HelpCircle, href: "/enquiries", roles: ["admin", "super_admin", "support"] },
]

function getRoleFromToken(): string {
  try {
    const token = getToken()
    if (!token) return "admin"
    const payloadPart = token.split(".")[1]
    if (!payloadPart) return "admin"
    const parsed = JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/")))
    return String(parsed.role || "admin").toLowerCase()
  } catch {
    return "admin"
  }
}

export function Sidebar({ className, isMobileOpen, onClose }: { className?: string, isMobileOpen?: boolean, onClose?: () => void }) {
  const pathname = usePathname()
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [userRole, setUserRole] = useState<string>("admin")

  useEffect(() => {
    setUserRole(getRoleFromToken())
  }, [])

  useEffect(() => {
    const fetchPending = async () => {
      try {
        const res = await api.get<{
          success: boolean
          counts?: { pending: number }
        }>('/astrologer-applications/admin?status=pending').catch(() => null)
        if (res?.counts?.pending !== undefined) {
          setPendingCount(res.counts.pending)
        }
      } catch {}
    }

    fetchPending()
    const timer = setInterval(fetchPending, 8000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className={cn("pb-12 h-screen border-r bg-card flex flex-col", className)}>
      <div className="space-y-4 py-4 flex-1 overflow-y-auto">
        <div className="px-3 py-2 flex items-center justify-between lg:justify-start">
          <Link href="/" className="flex items-center gap-2.5 px-4 mb-4">
            <img
              src="/admin/logo.png"
              alt="Astrowave Logo"
              className="h-8 w-8 rounded-lg object-cover shadow-xs border border-amber-300 bg-[#FFE814]"
            />
            <h2 className="text-lg font-bold tracking-tight text-primary">
              ASTROWAVE ADMIN
            </h2>
          </Link>
          {isMobileOpen && onClose && (
            <button onClick={onClose} className="lg:hidden p-2">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="px-3">
          <div className="space-y-1">
            {SIDEBAR_ITEMS.filter((item) => item.roles.includes(userRole)).map((item) => {
              const isActive =
                item.href === "/astrologers"
                  ? pathname === "/astrologers"
                  : pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href))

              const isVerificationItem = item.href === "/astrologers/verification"

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors relative",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <item.icon className={cn("h-4 w-4 shrink-0", isActive ? "text-primary-foreground" : "text-muted-foreground")} />
                  <span className="truncate">{item.title}</span>
                  {isVerificationItem && pendingCount > 0 && (
                    <span className="ml-auto px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white animate-pulse">
                      {pendingCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
