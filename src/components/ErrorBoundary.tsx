import React, { ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public declare props: Props;
  public state: State = {
    hasError: false,
    errorMessage: null,
  };
  public declare setState: (state: State) => void;

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-red-200 rounded-2xl p-8 shadow-sm text-center space-y-4">
            <div className="bg-red-50 p-3 rounded-full inline-flex">
              <AlertCircle className="h-8 w-8 text-red-600" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Unable to complete operation</h1>
            <p className="text-sm text-slate-600 break-words">
              {this.state.errorMessage?.startsWith('{')
                ? 'A cloud database permission or configuration check prevented this action. Please verify your sign-in session and try again.'
                : this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: null })}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Return to Application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
