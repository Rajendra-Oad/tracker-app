import { Component, type ReactNode } from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Download } from "lucide-react";
import { STORAGE_VERSION } from "../../app/appState";
import { hydrateAppStateFromDb, resetNavigationInDb } from "../../db/htfDb";
import { dateKey } from "../../features/dashboard/utils/dashboardUtils";
import { Button } from "./button";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error) => ReactNode);
  resetKey?: unknown;
}

interface ErrorBoundaryState {
  error: Error | null;
  exportNote: string;
  iconReplayKey: number;
}

const ISSUES_URL = "https://github.com/Rajendra-Oad/tracker-app/issues/new";

function AnimatedAlertIcon({ replayKey }: { replayKey: number }) {
  return (
    <AlertTriangle
      key={replayKey}
      className="size-7 animate-in zoom-in-75 duration-300"
      aria-hidden="true"
    />
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private toastTimer: number | null = null;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      error: null,
      exportNote: "",
      iconReplayKey: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error, exportNote: "" };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.error && this.props.resetKey !== prevProps.resetKey) {
      this.setState({
        error: null,
        exportNote: "",
      });
    }
  }

  componentWillUnmount() {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
  }

  showToast = (message: string) => {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.setState({ exportNote: message });
    this.toastTimer = window.setTimeout(() => {
      this.setState({ exportNote: "" });
      this.toastTimer = null;
    }, 3000);
  };

  handleReplayIcon = () => {
    this.setState((prev) => ({ iconReplayKey: prev.iconReplayKey + 1 }));
  };

  handleGoHome = async () => {
    try {
      await resetNavigationInDb();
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

  handleExportData = async () => {
    try {
      const dbState = await hydrateAppStateFromDb();
      const raw = dbState
        ? JSON.stringify({ ...dbState, _version: STORAGE_VERSION }, null, 2)
        : window.localStorage.getItem("bw-tracker-v2");
      if (!raw) {
        this.showToast("No local workout data found on this device.");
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
      this.showToast("Backup downloaded.");
    } catch {
      this.showToast("Could not export data from this browser.");
    }
  };

  getReportIssueUrl = () => {
    const err = this.state.error;
    const title = `Crash: ${err?.name || "Error"}: ${err?.message || "Unexpected error"}`.slice(
      0,
      120,
    );
    const safeUrl = `${window.location.origin}${window.location.pathname}`;
    const body = [
      "### What happened",
      "PREZIV hit an unexpected error. (No workout or personal data is included.)",
      "",
      "### Diagnostics",
      `- **Error**: \`${err?.name || "Error"}: ${err?.message || "Unknown error"}\``,
      `- **Page**: ${safeUrl}`,
      `- **Time**: ${new Date().toISOString()}`,
    ]
      .filter(Boolean)
      .join("\n");

    const params = new URLSearchParams({ title, body });
    return `${ISSUES_URL}?${params.toString()}`;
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
        <main
          className="min-h-[100dvh] flex flex-col justify-between px-6 py-10 bg-background text-foreground"
          role="alert"
        >
          <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
            {this.state.exportNote && (
              <div
                key={this.state.exportNote}
                role="status"
                aria-live="polite"
                className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground shadow-lg animate-in fade-in slide-in-from-top-2 duration-200"
              >
                <CheckCircle2 className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
                <span>{this.state.exportNote}</span>
              </div>
            )}
          </div>

          <section className="flex-1 flex flex-col items-center justify-center text-center max-w-sm mx-auto w-full">
            <button
              type="button"
              onClick={this.handleReplayIcon}
              aria-label="Replay warning animation"
              className="size-16 rounded-2xl bg-muted/60 flex items-center justify-center text-foreground cursor-pointer select-none transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AnimatedAlertIcon replayKey={this.state.iconReplayKey} />
            </button>
            <h1 className="text-xl font-semibold mt-5">That didn&apos;t work</h1>
            <p className="text-sm text-muted-foreground mt-2">
              PREZIV hit an unexpected snag. Your workout data is saved locally on this device.
            </p>
            <Button
              type="button"
              className="w-full h-12 rounded-xl font-semibold mt-8"
              onClick={() => window.location.reload()}
            >
              Reload
            </Button>
            <Button
              type="button"
              className="w-full h-10 rounded-xl text-muted-foreground mt-2"
              variant="ghost"
              onClick={this.handleGoHome}
            >
              Go to Home
            </Button>
          </section>

          <footer className="max-w-sm mx-auto w-full pt-6 flex flex-col items-center">
            <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={this.handleExportData}
                className="inline-flex items-center gap-1.5 py-1 px-1.5 rounded-md cursor-pointer hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Export backup</span>
              </button>
              <span aria-hidden="true" className="text-border">
                |
              </span>
              <a
                href={this.getReportIssueUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 py-1 px-1.5 rounded-md hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Report issue</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </footer>
        </main>
      );
    }

    return this.props.children;
  }
}
