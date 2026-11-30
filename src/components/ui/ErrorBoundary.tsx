import { Component, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error) => ReactNode);
  resetKey?: unknown;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.error && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ error: null });
    }
  }

  handleGoHome = () => {
    try {
      const raw = window.localStorage.getItem("bw-tracker-v2");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          window.localStorage.setItem(
            "bw-tracker-v2",
            JSON.stringify({ ...parsed, tab: "today", mobileView: "home", mobileExerciseId: null }),
          );
        }
      }
    } catch {
      // Ignore storage errors and still navigate home
    }
    window.location.assign("/");
  };

  render() {
    if (this.state.error) {
      if (typeof this.props.fallback === "function") {
        return this.props.fallback(this.state.error);
      }
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }
      return (
        <main className="mobile-status-screen" role="alert">
          <section className="mobile-status-card">
            <span className="mobile-status-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5" />
                <path d="M12 16h.01" />
              </svg>
            </span>
            <h1>Something went wrong</h1>
            <p>HTF hit an unexpected error. Your workout data is saved locally — reload to continue.</p>
            <div className="mobile-status-actions">
              <button type="button" className="primary" onClick={() => window.location.reload()}>
                Reload
              </button>
              <button type="button" className="mobile-status-link" onClick={this.handleGoHome}>
                Go to Home
              </button>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
