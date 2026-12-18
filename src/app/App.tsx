import { Component, Suspense, useSyncExternalStore, type ReactNode } from "react";
import { TopBar } from "@/components/layout/TopBar";
import { Sidebar } from "@/components/layout/Sidebar";
import { Loading } from "@/components/ui";
import { useRoute } from "./router";
import { PAGES } from "./pages";
import { useBackground } from "./background";
import { bugReportUrl, crashArmed, log, onCrashArm } from "@/services/diagnostics";
import { openUrl } from "@/services/platform";

class Boundary extends Component<{ children: ReactNode; page: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    log("error", `crash:${this.props.page}`, `${error.name}: ${error.message}${info.componentStack ? ` | ${info.componentStack.trim().split("\n").slice(0, 4).join(" < ")}` : ""}`);
  }
  componentDidUpdate(prev: { page: string }) {
    if (prev.page !== this.props.page && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card m-6 p-6">
        <div className="title-display text-lg text-bad">This page crashed</div>
        <pre className="mt-3 whitespace-pre-wrap text-[12px] text-ink-2">{this.state.error.message}</pre>
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
          <button type="button" className="btn" onClick={() => openUrl(bugReportUrl())}>Report this bug</button>
        </div>
        <p className="mt-2 text-[11.5px] text-ink-3">Opens a GitHub issue pre-filled with the app version, your OS and the error log. You can review it before sending.</p>
      </div>
    );
  }
}

/** Debug hook target: `bdc.simulateCrash()` makes the current page throw once, to exercise the crash screen and report. */
function CrashProbe() {
  const armed = useSyncExternalStore(onCrashArm, crashArmed);
  if (armed) throw new Error("Simulated crash (bdc.simulateCrash)");
  return null;
}

export function App() {
  const route = useRoute();
  useBackground(); // alert schedulers + market refresh run regardless of the visible page
  const page = PAGES.find((p) => p.id === route.page) ?? PAGES[0];
  const View = page.component;
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar active={page.id} />
        <main className="min-w-0 flex-1 overflow-auto bg-frame">
          <div className="@container mx-auto h-full max-w-[1680px] p-5 max-[1150px]:p-3">
            <Boundary page={page.id}>
              <Suspense fallback={<Loading />}>
                <CrashProbe />
                <View />
              </Suspense>
            </Boundary>
          </div>
        </main>
      </div>
    </div>
  );
}