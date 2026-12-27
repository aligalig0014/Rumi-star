import React from 'react';
import {
  Home,
  Compass,
  MessageCircle,
  Wallet,
  User,
  Search,
  Plus,
  Shield,
  Trophy,
  Swords,
} from 'lucide-react';
import { View } from '../types';
import { MalikLogoMark } from './WingedFrame';

interface NavigationProps {
  currentView: View;
  setView: (v: View) => void;
  unreadMessages: number;
  onOpenCreateRoom: () => void;
  onOpenAdminPanel: () => void;
  canAccessAdmin?: boolean;
  lightTheme?: boolean;
}

const MOBILE_NAV_ITEMS: { id: View; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: User },
];

const DESKTOP_NAV_ITEMS: { id: View; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'rankings', label: 'Rankings', icon: Trophy },
  { id: 'pk', label: 'PK Arena', icon: Swords },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: User },
];

export const TopBar: React.FC<NavigationProps> = ({
  currentView,
  setView,
  unreadMessages,
  onOpenCreateRoom,
  onOpenAdminPanel,
  canAccessAdmin = false,
  lightTheme = false,
}) => {
  return (
    <header
      className={`sticky top-0 z-30 w-full backdrop-blur-xl border-b transition-colors ${
        lightTheme
          ? 'bg-[#F8FAFF]/95 border-blue-200/80 shadow-sm'
          : 'bg-[#14072b]/95 border-fuchsia-500/20'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Mark */}
        <button
          type="button"
          onClick={() => setView('home')}
          className="text-left hover:opacity-95 transition whitespace-nowrap shrink-0"
        >
          <MalikLogoMark lightTheme={lightTheme} />
        </button>

        {/* Zone 2: Desktop Website Navigation Links */}
        <nav
          aria-label="Primary Website Navigation"
          className="hidden md:flex items-center gap-1 lg:gap-2 overflow-x-auto no-scrollbar"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative px-3 py-2 rounded-xl text-xs lg:text-sm font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                  active
                    ? lightTheme
                      ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-500/25'
                      : 'bg-gradient-to-r from-violet-600/90 to-fuchsia-600/90 text-white shadow-md shadow-fuchsia-700/25'
                    : lightTheme
                    ? 'text-slate-700 hover:text-blue-700 hover:bg-blue-50'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'messages' && unreadMessages > 0 && (
                  <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                    {unreadMessages > 9 ? '9+' : unreadMessages}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setView('discover')}
            className={`md:hidden p-2 rounded-full border transition ${
              lightTheme
                ? 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
            }`}
            aria-label="Search rooms and users"
            title="Search"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenCreateRoom}
            className={`flex items-center gap-1 px-3 py-1.5 md:px-3.5 md:py-2 rounded-full text-[11px] md:text-xs font-extrabold shadow-md hover:brightness-110 transition whitespace-nowrap shrink-0 ${
              lightTheme
                ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-blue-500/25'
                : 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow-amber-500/25'
            }`}
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Go Live</span>
          </button>

          {canAccessAdmin && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className={`p-2 md:px-3 md:py-2 rounded-full border transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                lightTheme
                  ? 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50 shadow-sm'
                  : 'bg-white/5 text-amber-300 border-amber-400/30 hover:bg-amber-400/15'
              }`}
              title="Admin Panel"
              aria-label="Admin Panel"
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline text-xs font-bold">Admin</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export const BottomNav: React.FC<
  Pick<NavigationProps, 'currentView' | 'setView' | 'unreadMessages' | 'lightTheme'>
> = ({ currentView, setView, unreadMessages, lightTheme = false }) => {
  return (
    <nav
      className={`md:hidden fixed bottom-0 inset-x-0 z-30 w-full backdrop-blur-xl border-t pb-[env(safe-area-inset-bottom)] transition-colors ${
        lightTheme
          ? 'bg-[#F8FAFF]/95 border-blue-200/80 shadow-[0_-4px_20px_rgba(37,99,235,0.08)]'
          : 'bg-[#14072b]/95 border-fuchsia-500/25'
      }`}
    >
      <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition ${
                active
                  ? lightTheme
                    ? 'text-blue-700'
                    : 'text-white'
                  : lightTheme
                  ? 'text-slate-500 hover:text-blue-700'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-xl transition ${
                  active
                    ? lightTheme
                      ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-500/25'
                      : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-fuchsia-600/35'
                    : ''
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span
                className={`text-[10px] font-bold tracking-tight ${
                  active ? (lightTheme ? 'text-blue-700' : 'text-fuchsia-300') : ''
                }`}
              >
                {item.label}
              </span>
              {item.id === 'messages' && unreadMessages > 0 && (
                <span
                  className={`absolute top-1 right-4 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-[9px] font-bold text-white flex items-center justify-center border tabular-nums ${
                    lightTheme ? 'border-white' : 'border-[#14072b]'
                  }`}
                >
                  {unreadMessages > 9 ? '9+' : unreadMessages}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
