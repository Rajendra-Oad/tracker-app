import { Component, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CheckCircle2, Download } from "lucide-react";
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
    <motion.svg
      key={replayKey}
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      initial={{ scale: 0.85, rotate: -6, opacity: 0.7 }}
      animate={{
        scale: [0.85, 1.06, 1],
        rotate: [-6, 5, -3, 0],
        opacity: 1,
      }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.path
        d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"
        initial={{ pathLength: 0.25, opacity: 0.5 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      />
      <motion.path
        d="M12 9v4"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.24, delay: 0.16, ease: "easeOut" }}
      />
      <motion.path
        d="M12 17h.01"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 1.3, 1], opacity: 1 }}
        transition={{ duration: 0.22, delay: 0.28, ease: "easeOut" }}
      />
    </motion.svg>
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
    const body = [
      "### What happened",
      "HTF hit an unexpected error.",
      "",
      "### Diagnostics",
      `- **Error**: \`${err?.name || "Error"}: ${err?.message || "Unknown error"}\``,
      `- **URL**: ${window.location.href}`,
      `- **Time**: ${new Date().toISOString()}`,
      err?.stack ? `\n\`\`\`\n${err.stack.slice(0, 1500)}\n\`\`\`` : "",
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
            <AnimatePresence>
              {this.state.exportNote && (
                <motion.div
                  key={this.state.exportNote}
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: -20, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -16, scale: 0.96 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground shadow-lg"
                >
                  <CheckCircle2 className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
                  <span>{this.state.exportNote}</span>
                </motion.div>
              )}
            </AnimatePresence>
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
              HTF hit an unexpected snag. Your workout data is saved locally on this device.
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
