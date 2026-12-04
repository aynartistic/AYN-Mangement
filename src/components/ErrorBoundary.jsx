import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error && parsed?.operationType) {
          friendly = `Database ${parsed.operationType} error on "${parsed.path}": ${parsed.error}`;
        }
      } catch {
        // non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#f3f4f0] dark:bg-[#0f110d] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-8">
            <h1 className="text-xl font-bold text-[#222222] dark:text-[#f3f4f0] mb-2">
              Unable to complete operation
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 mb-6 break-words">
              {friendly}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#222222] dark:bg-[#b7f000] text-white dark:text-[#222222] text-sm font-medium rounded-lg hover:bg-neutral-800 dark:hover:bg-[#a5d900] transition-colors cursor-pointer"
            >
              Reload Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
