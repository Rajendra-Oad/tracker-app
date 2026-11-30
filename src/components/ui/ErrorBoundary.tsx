import { Component, type ReactNode } from "react";
import { dateKey } from "../../features/dashboard/utils/dashboardUtils";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error) => ReactNode);
  resetKey?: unknown;
}

interface ErrorBoundaryState {
  error: Error | null;
  copied: boolean;
  exportNote: string;
}

const ISSUES_URL = "https://github.com/Rajendra-Oad/tracker-app/issues/new";

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null, copied: false, exportNote: "" };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error, copied: false, exportNote: "" };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.error && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ error: null, copied: false, exportNote: "" });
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

  handleExportData = () => {
    try {
      const raw = window.localStorage.getItem("bw-tracker-v2");
      if (!raw) {
        this.setState({ exportNote: "No local workout data found on this device." });
        return;
      }
      const blob = new Blob([raw], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `htf-backup-${dateKey(new Date())}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      this.setState({ exportNote: "Backup downloaded." });
    } catch {
      this.setState({ exportNote: "Could not export data from this browser." });
    }
  };

  handleCopyDetails = async () => {
    const err = this.state.error;
    const details = [
      `Error: ${err?.name || "Error"}: ${err?.message || "Unknown error"}`,
      `URL: ${window.location.href}`,
      `Time: ${new Date().toISOString()}`,
      err?.stack ? `\nStack:\n${err.stack}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(details);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      this.setState({ exportNote: "Could not copy to clipboard." });
    }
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
            <span className="mobile-status-illustration" aria-hidden="true">
              <svg
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9.5 12v8M6 14v4M22.5 12v8M26 14v4M9.5 16h13" />
                <path d="M16 5.5v2M22.5 7.5l-1.2 1.5M9.5 7.5l1.2 1.5" opacity="0.7" />
              </svg>
            </span>
            <h1>That didn&apos;t work</h1>
            <p>
              HTF hit an unexpected snag. Your workout data is saved locally — reload to continue.
            </p>
            <div className="mobile-status-actions">
              <button type="button" className="primary" onClick={() => window.location.reload()}>
                Reload
              </button>
              <button type="button" className="secondary" onClick={this.handleGoHome}>
                Go to Home
              </button>
              <button type="button" className="secondary" onClick={this.handleExportData}>
                Export my data
              </button>
            </div>
            {this.state.exportNote && (
              <p className="mobile-status-note" role="status">
                {this.state.exportNote}
              </p>
            )}
            <div className="mobile-status-support">
              <button type="button" className="mobile-status-link" onClick={this.handleCopyDetails}>
                {this.state.copied ? "Copied error details" : "Copy error details"}
              </button>
              <span aria-hidden="true">·</span>
              <a
                className="mobile-status-link"
                href={ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Report problem
              </a>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
