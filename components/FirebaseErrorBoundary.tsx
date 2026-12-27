import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  public readonly props: Readonly<Props>;
  public state: State;

  constructor(props: Props) {
    super(props);
    this.props = props;
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Something went wrong while syncing your account.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error.includes('permission')
          ? 'Account cloud sync permission check failed. Please sign in again.'
          : parsed.error;
      }
    } catch {
      if (error?.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('RUMI STAR ErrorBoundary caught error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#0b0416] text-white flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-3xl bg-[#160a2b] border border-amber-400/25 p-6 text-center shadow-2xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7 text-rose-400" />
            </div>
            <h2 className="text-xl font-black text-white">RUMI STAR</h2>
            <p className="text-xs text-slate-300 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-amber-500 font-bold text-sm text-white flex items-center justify-center gap-2 hover:brightness-110 transition"
            >
              <RefreshCw className="w-4 h-4" />
              Reload RUMI STAR
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
