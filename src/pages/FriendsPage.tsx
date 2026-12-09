import { useState, useEffect, useCallback } from 'react'
import { useStore } from '@/store/useStore'
import { ports } from '@/game-runtime/index'
import { Avatar, Badge, Button, Input, ConfirmDialog } from '@/design-system/components'
import type { SearchResult } from '@/game-runtime/types'

export function FriendsPage() {
  const friends = useStore((s) => s.friends)
  const friendRequests = useStore((s) => s.friendRequests)
  const sendFriendRequest = useStore((s) => s.sendFriendRequest)
  const acceptFriendRequest = useStore((s) => s.acceptFriendRequest)
  const rejectFriendRequest = useStore((s) => s.rejectFriendRequest)
  const removeFriend = useStore((s) => s.removeFriend)

  const [tab, setTab] = useState<'search' | 'list' | 'requests'>('search')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<SearchResult[]>([])
  const [filter, setFilter] = useState<'all' | 'online' | 'offline'>('all')
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  // Debounced search
  useEffect(() => {
    if (!query.trim()) {
      setResults([])
      return
    }
    setSearching(true)
    const timer = setTimeout(async () => {
      const res = await ports.social.searchUsers(query)
      setResults(res)
      setSearching(false)
    }, 300)
    return () => clearTimeout(timer)
  }, [query])

  const handleSendRequest = async (userId: string) => {
    setActionLoading(userId)
    await sendFriendRequest(userId)
    setActionLoading(null)
    if (query.trim()) {
      const res = await ports.social.searchUsers(query)
      setResults(res)
    }
  }

  const handleAccept = async (reqId: string) => {
    setActionLoading(reqId)
    await acceptFriendRequest(reqId)
    setActionLoading(null)
  }

  const handleReject = async (reqId: string) => {
    setActionLoading(reqId)
    await rejectFriendRequest(reqId)
    setActionLoading(null)
  }

  const handleRemove = async () => {
    if (!confirmRemove) return
    setActionLoading(confirmRemove)
    await removeFriend(confirmRemove)
    setActionLoading(null)
    setConfirmRemove(null)
  }

  const filteredFriends = friends.filter((f) => {
    if (filter === 'online') return f.status === 'online' || f.status === 'in-game'
    if (filter === 'offline') return f.status === 'offline'
    return true
  })

  return (
    <div className="space-y-4 animate-page-enter">
      <h1 className="page-title text-xl">
        会员名册
      </h1>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-lg bg-club-ink/40">
        <TabButton active={tab === 'search'} onClick={() => setTab('search')}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" strokeLinecap="round" /></svg>
          搜索
        </TabButton>
        <TabButton active={tab === 'list'} onClick={() => setTab('list')}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" strokeLinecap="round" strokeLinejoin="round" /></svg>
          名册 {friends.length > 0 && `(${friends.length})`}
        </TabButton>
        <TabButton active={tab === 'requests'} onClick={() => setTab('requests')}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          申请 {friendRequests.length > 0 && (
            <span className="ml-1 inline-flex items-center justify-center w-4 h-4 text-[10px] bg-club-brass text-club-ink rounded-full font-bold animate-badge-pop">
              {friendRequests.length}
            </span>
          )}
        </TabButton>
      </div>

      {/* Search tab */}
      {tab === 'search' && (
        <div className="space-y-4 animate-fade-in">
          <Input
            value={query}
            onChange={setQuery}
            placeholder="搜索账号或昵称…"
            ariaLabel="搜索用户"
            icon={<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" strokeLinecap="round" /></svg>}
          />

          {searching && (
            <div className="flex items-center justify-center py-8">
              <div className="w-6 h-6 border-2 border-club-brass/30 border-t-club-brass rounded-full animate-spin" />
            </div>
          )}

          {!searching && query.trim() && results.length === 0 && (
            <div className="card-club ledger-card p-8 text-center">
              <p className="text-club-parchment-dim/50">未找到匹配的用户</p>
            </div>
          )}

          {!searching && results.length > 0 && (
            <div className="space-y-2">
              {results.map((r, i) => (
              <div key={r.user.id} className="card-club card-club-hover ledger-card p-3 flex items-center gap-3 stagger-item" style={{ animationDelay: `${i * 50}ms` }}>
                  <Avatar id={r.user.avatarId} size={44} ring />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-club-parchment truncate">{r.user.nickname}</p>
                      {r.user.online ? <Badge variant="green">在线</Badge> : <Badge>离线</Badge>}
                    </div>
                    <p className="text-xs text-club-parchment-dim/50 truncate">
                      @{r.user.account} · {r.mutualFriends} 位共同好友
                    </p>
                  </div>
                  <div className="shrink-0">
                    {r.relationship === 'stranger' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={actionLoading === r.user.id}
                        onClick={() => handleSendRequest(r.user.id)}
                      >
                        加好友
                      </Button>
                    )}
                    {r.relationship === 'request-sent' && (
                      <Badge variant="brass">已发送</Badge>
                    )}
                    {r.relationship === 'request-received' && (
                      <Badge variant="blue">对方申请中</Badge>
                    )}
                    {r.relationship === 'friend' && (
                      <Badge variant="green">已是好友</Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {!searching && !query.trim() && (
            <div className="card-club ledger-card p-8 text-center">
              <p className="text-club-parchment-dim/50 mb-2">搜索账号或昵称来添加好友</p>
              <p className="text-xs text-club-parchment-dim/30">试试搜索：alice, bob, charlie…</p>
            </div>
          )}
        </div>
      )}

      {/* Friends list tab */}
      {tab === 'list' && (
        <div className="space-y-3 animate-fade-in">
          <div className="flex gap-2">
            {(['all', 'online', 'offline'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                  filter === f ? 'bg-club-brass/20 text-club-brass-bright border border-club-brass/20' : 'text-club-parchment-dim hover:bg-club-walnut/40 border border-transparent'
                }`}
              >
                {f === 'all' ? '全部' : f === 'online' ? '在线' : '离线'}
              </button>
            ))}
          </div>

          {filteredFriends.length === 0 ? (
            <div className="card-club ledger-card p-8 text-center">
              <p className="text-club-parchment-dim/50">暂无好友</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredFriends.map((f, i) => (
                <div key={f.id} className="card-club card-club-hover ledger-card p-3 flex items-center gap-3 stagger-item" style={{ animationDelay: `${i * 50}ms` }}>
                  <div className="relative">
                    <Avatar id={f.avatarId} size={44} ring />
                    <span
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-club-walnut ${
                        f.status === 'online' ? 'bg-green-500' : f.status === 'in-game' ? 'bg-blue-500' : 'bg-club-stone'
                      }`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-club-parchment truncate">{f.nickname}</p>
                    <p className="text-xs text-club-parchment-dim/50 truncate">
                      @{f.account}
                      {f.status === 'in-game' && ' · 游戏中'}
                    </p>
                  </div>
                  <button
                    onClick={() => setConfirmRemove(f.id)}
                    className="touch-target flex items-center justify-center text-club-parchment-dim hover:text-red-400 transition-colors px-2 rounded-lg hover:bg-club-walnut/40"
                    aria-label={`删除好友 ${f.nickname}`}
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Requests tab */}
      {tab === 'requests' && (
        <div className="space-y-2 animate-fade-in">
          {friendRequests.length === 0 ? (
            <div className="card-club ledger-card p-8 text-center">
              <p className="text-club-parchment-dim/50">暂无好友申请</p>
            </div>
          ) : (
            friendRequests.map((req, i) => (
              <div key={req.id} className="card-club card-club-hover ledger-card p-3 flex items-center gap-3 stagger-item" style={{ animationDelay: `${i * 50}ms` }}>
                <Avatar id={req.fromUser.avatarId} size={44} ring />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-club-parchment truncate">{req.fromUser.nickname}</p>
                  <p className="text-xs text-club-parchment-dim/50 truncate">@{req.fromUser.account} 想加你为好友</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    variant="brass"
                    size="sm"
                    loading={actionLoading === req.id}
                    onClick={() => handleAccept(req.id)}
                  >
                    接受
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={actionLoading === req.id}
                    onClick={() => handleReject(req.id)}
                  >
                    拒绝
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmRemove}
        title="删除好友？"
        message="确定要删除这位好友吗？删除后需要重新发送申请。"
        confirmLabel="删除"
        onConfirm={handleRemove}
        onCancel={() => setConfirmRemove(null)}
      />
    </div>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all duration-[220ms] flex items-center justify-center gap-1.5 ${
        active ? 'bg-club-brass text-club-ink shadow-sm' : 'text-club-parchment-dim hover:text-club-parchment'
      }`}
    >
      {children}
    </button>
  )
}
