"use client"

import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Search, Loader2, Wallet, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api-client"

interface UserProfile {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  avatar_url: string | null
  role: string
  status: string
  wallet_balance?: number | string | null
  created_at: string
}

export default function UsersPage() {
  const [search, setSearch] = useState("")
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [walletUser, setWalletUser] = useState<UserProfile | null>(null)
  const [creditAmount, setCreditAmount] = useState("1000")
  const [creditNote, setCreditNote] = useState("")
  const [crediting, setCrediting] = useState(false)

  useEffect(() => {
    fetchUsers()
  }, [])

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const res = await api.get('/admin/users')
      if (res.success && Array.isArray(res.data)) {
        setUsers(res.data)
      } else {
        setUsers([])
      }
    } catch (err: any) {
      console.error("Error fetching users:", err)
      toast.error("Failed to load users")
    } finally {
      setLoading(false)
    }
  }

  const handleToggleStatus = async (user: UserProfile) => {
    const newStatus = user.status === 'active' ? 'blocked' : 'active'
    try {
      const res = await api.put(`/admin/users/${user.id}`, { status: newStatus })
      if (res.success) {
        toast.success(`User ${newStatus === 'active' ? 'unblocked' : 'blocked'} successfully`)
        fetchUsers()
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update user status')
    }
  }

  const handleOpenCreditModal = (user: UserProfile) => {
    setWalletUser(user)
    setCreditAmount("1000")
    setCreditNote("")
  }

  const handleCreditWallet = async () => {
    if (!walletUser) return
    const amt = Number(creditAmount)
    if (isNaN(amt) || amt <= 0) {
      toast.error("Please enter a valid positive amount")
      return
    }
    try {
      setCrediting(true)
      const res = await api.post<{ success: boolean; data?: { balance: number }; message?: string }>(
        `/admin/users/${walletUser.id}/wallet`,
        {
          amount: amt,
          ...(creditNote.trim() ? { description: creditNote.trim() } : {}),
        }
      )
      if (res.success) {
        const newBal = res.data?.balance ?? (Number(walletUser.wallet_balance || 0) + amt)
        setUsers((prev) =>
          prev.map((u) => (u.id === walletUser.id ? { ...u, wallet_balance: newBal } : u))
        )
        toast.success(res.message || `Added ₹${amt} to ${walletUser.email || walletUser.full_name || 'user'}`)
        setWalletUser(null)
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to credit wallet")
    } finally {
      setCrediting(false)
    }
  }

  const filteredUsers = users.filter(u => 
    (u.full_name?.toLowerCase() || "").includes(search.toLowerCase()) || 
    (u.email?.toLowerCase() || "").includes(search.toLowerCase()) ||
    (u.phone || "").includes(search)
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Users</h1>
          <p className="text-muted-foreground">Manage platform users and their accounts.</p>
        </div>
        <Button onClick={fetchUsers}>Refresh</Button>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search users..."
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Wallet</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="w-[180px] text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading users...
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  No users found
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="flex items-center gap-3">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={user.avatar_url || ""} />
                      <AvatarFallback>{(user.full_name || "U")[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="font-medium">{user.full_name || "Unnamed User"}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{user.email || "No email"}</div>
                    <div className="text-xs text-muted-foreground">{user.phone || "No phone"}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.role === "admin" || user.role === "super_admin" ? "default" : "secondary"}>
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-xs">
                      <Wallet className="h-3 w-3" />
                      ₹{Number(user.wallet_balance || 0).toFixed(2)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.status === "active" ? "outline" : "destructive"}>
                      {user.status || "active"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(user.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                        onClick={() => handleOpenCreditModal(user)}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add ₹
                      </Button>
                      <Button
                        size="sm"
                        variant={user.status === 'active' ? 'destructive' : 'outline'}
                        onClick={() => handleToggleStatus(user)}
                      >
                        {user.status === 'active' ? 'Block' : 'Unblock'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {walletUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-background border rounded-xl shadow-lg max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-amber-600" />
                  Add Wallet Balance
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {walletUser.full_name || "User"} ({walletUser.email || walletUser.phone || walletUser.id})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWalletUser(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="bg-muted/50 rounded-lg px-3 py-2 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Current Balance</span>
              <span className="font-bold text-emerald-700">₹{Number(walletUser.wallet_balance || 0).toFixed(2)}</span>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold">Quick Amounts</label>
              <div className="grid grid-cols-4 gap-2">
                {["100", "500", "1000", "2000"].map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant={creditAmount === preset ? "default" : "outline"}
                    onClick={() => setCreditAmount(preset)}
                    className="cursor-pointer"
                  >
                    ₹{preset}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Amount (₹)</label>
              <Input
                type="number"
                min="1"
                max="100000"
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                placeholder="Enter rupees to add"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Note / Reason (optional)</label>
              <Input
                value={creditNote}
                onChange={(e) => setCreditNote(e.target.value)}
                placeholder="e.g. Promotional credit or support refund"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setWalletUser(null)} disabled={crediting}>
                Cancel
              </Button>
              <Button type="button" onClick={handleCreditWallet} disabled={crediting} className="bg-amber-500 hover:bg-amber-600 text-black font-bold cursor-pointer">
                {crediting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" /> Adding...
                  </>
                ) : (
                  `Add ₹${creditAmount || 0}`
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
