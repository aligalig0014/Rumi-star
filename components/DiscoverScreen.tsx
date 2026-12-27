import React, { useState, useEffect } from 'react';
import { Search, Trophy, Flame, Gift, Radio, Users } from 'lucide-react';
import { api } from '../services/api';
import { CompactUser } from '../types';
import { VideoVipFrame, SuperAdminIdTag, CoinSellerIdTag } from './VideoVipFrame';

interface DiscoverScreenProps {
  onEnterRoom: (roomId: string, meta?: { title?: string; coverUrl?: string }) => void;
  onSelectUser: (userId: string) => void;
}

export const DiscoverScreen: React.FC<DiscoverScreenProps> = ({
  onEnterRoom,
  onSelectUser,
}) => {
  const [query, setQuery] = useState('');
  const [searchRooms, setSearchRooms] = useState<Record<string, unknown>[]>([]);
  const [searchUsers, setSearchUsers] = useState<CompactUser[]>([]);
  const [searching, setSearching] = useState(false);

  const [rankTab, setRankTab] = useState<'popularity' | 'gifters'>('popularity');
  const [topPopularity, setTopPopularity] = useState<CompactUser[]>([]);
  const [topGifters, setTopGifters] = useState<CompactUser[]>([]);

  useEffect(() => {
    api.getRankings().then((res) => {
      setTopPopularity(res.topPopularity);
      setTopGifters(res.topGifters);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchRooms([]);
      setSearchUsers([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.search(trimmed);
        setSearchRooms(res.rooms);
        setSearchUsers(res.users);
      } catch {
        // ignore
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const activeList = rankTab === 'popularity' ? topPopularity : topGifters;

  return (
    <div className="space-y-6 pb-8 text-slate-900">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search rooms, usernames, or 6-digit User IDs..."
          className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-blue-200 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:outline-none focus:border-blue-500"
        />
      </div>

      {/* Search Results */}
      {query.trim() && (
        <section className="space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {searching ? 'Searching...' : `Search Results (${searchRooms.length} rooms, ${searchUsers.length} users)`}
          </div>

          {searchRooms.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {searchRooms.map((r) => (
                <button
                  key={String(r.id)}
                  type="button"
                  onClick={() =>
                    onEnterRoom(String(r.id), {
                      title: String(r.title || ''),
                      coverUrl: String(r.cover_url || ''),
                    })
                  }
                  className="w-full p-3 rounded-2xl bg-white hover:bg-blue-50/80 border border-blue-200/80 shadow-sm flex items-center justify-between text-left transition"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span>{String(r.title)}</span>
                      {Array.isArray(r.tags) &&
                        (r.tags as string[]).slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-semibold text-blue-700 leading-none"
                          >
                            #{tag}
                          </span>
                        ))}
                    </div>
                    <div className="text-xs text-slate-600">
                      Host: {String(r.owner_name)} • {String(r.category)} • {String(r.country)}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1">
                    <Radio className="w-3.5 h-3.5" /> Join
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchUsers.length > 0 && (
            <div className="space-y-2">
              {searchUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onSelectUser(u.id)}
                  className="w-full p-3 rounded-2xl bg-white hover:bg-blue-50/80 border border-blue-200/80 shadow-sm flex items-center justify-between text-left transition"
                >
                  <div className="flex items-center gap-3">
                    <VideoVipFrame
                      src={u.avatar_url}
                      name={u.username}
                      svipLevel={u.svip_level}
                      vipLevel={u.vip_level}
                      equippedFrame={u.equipped_frame}
                      selectedFrameId={u.selected_frame_id}
                      frameEquipped={u.frame_equipped !== 0}
                      size="xs"
                      showBadge={false}
                    />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">{u.username}</span>
                        {Number(u.super_admin_badge || 0) === 1 && <SuperAdminIdTag size="xs" />}
                        {Number(u.coin_seller_badge || 0) === 1 && <CoinSellerIdTag size="xs" />}
                      </div>
                      <div className="text-xs text-slate-600">
                        ID: {u.unique_uid} • Lv.{u.user_level} • {u.country}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-blue-600">View</span>
                </button>
              ))}
            </div>
          )}

          {!searching && searchRooms.length === 0 && searchUsers.length === 0 && (
            <div className="p-5 rounded-2xl bg-white border border-blue-200 text-center text-xs text-slate-600 shadow-sm">
              No matching users or voice rooms found for &ldquo;{query}&rdquo;.
            </div>
          )}
        </section>
      )}

      {/* Rankings Leaderboard */}
      <section className="bg-white border border-blue-200/90 rounded-3xl p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="font-display text-lg font-bold text-slate-900">RUMI STAR Rankings</h2>
          </div>

          <div className="flex gap-1 p-1 rounded-xl bg-blue-50 border border-blue-200/80">
            <button
              type="button"
              onClick={() => setRankTab('popularity')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                rankTab === 'popularity'
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-blue-700'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Popularity
            </button>
            <button
              type="button"
              onClick={() => setRankTab('gifters')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                rankTab === 'gifters'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow-sm'
                  : 'text-slate-600 hover:text-blue-700'
              }`}
            >
              <Gift className="w-3.5 h-3.5" />
              Top Gifters
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {activeList.map((u, idx) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onSelectUser(u.id)}
              className="w-full p-3 rounded-2xl bg-[#F6F9FF] hover:bg-blue-50 border border-blue-100 flex items-center gap-3 text-left transition"
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-display font-extrabold text-xs shrink-0 ${
                  idx === 0
                    ? 'bg-amber-400 text-black'
                    : idx === 1
                    ? 'bg-slate-300 text-black'
                    : idx === 2
                    ? 'bg-orange-500 text-white'
                    : 'bg-blue-100 text-blue-800'
                }`}
              >
                {idx + 1}
              </div>
              <VideoVipFrame
                src={u.avatar_url}
                name={u.username}
                svipLevel={u.svip_level}
                vipLevel={u.vip_level}
                equippedFrame={u.equipped_frame}
                selectedFrameId={u.selected_frame_id}
                frameEquipped={u.frame_equipped !== 0}
                size="xs"
                showBadge={false}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-bold text-slate-900 truncate">{u.username}</span>
                  {Number(u.super_admin_badge || 0) === 1 && <SuperAdminIdTag size="xs" />}
                  {Number(u.coin_seller_badge || 0) === 1 && <CoinSellerIdTag size="xs" />}
                  {u.vip_level > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold">
                      VIP {u.vip_level}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-600">
                  ID: {u.unique_uid} • Lv.{u.user_level}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-extrabold text-blue-700 tabular-nums">
                  {rankTab === 'popularity'
                    ? (u.popularity || 0).toLocaleString()
                    : (u.total_gifted || 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 flex items-center justify-end gap-1">
                  <Users className="w-3 h-3" />
                  {rankTab === 'popularity' ? 'Popularity' : 'Coins Sent'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
