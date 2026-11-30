import { AlertTriangle, RotateCcw } from 'lucide-react';
import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * UI Hardening: React Error Boundary
 * Catches rendering exceptions anywhere in the component tree and renders a calm,
 * high-signal B2B recovery card instead of a blank white screen.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-md p-6 shadow-sm">
            <div className="flex items-center gap-2.5 text-amber-700 mb-3">
              <AlertTriangle className="w-5 h-5" />
              <h2 className="text-sm font-semibold uppercase tracking-wider">
                Interface Recovery Mode
              </h2>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              An unexpected rendering error occurred in the dashboard view. Your data and
              session remain intact.
            </p>
            {this.state.error && (
              <pre className="text-xs font-mono bg-stone-100 text-slate-800 p-3 rounded border border-stone-200 overflow-x-auto mb-4">
                {this.state.error.message}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-900 text-stone-50 rounded hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload Executive Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
