import { Component, type ReactNode } from "react";

/** Keeps a crash in one page from blanking the whole app; offers a reload. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey?: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto grid min-h-[60vh] max-w-[560px] place-content-center px-6 text-center">
        <span className="label">Something broke</span>
        <h1 className="mt-3 text-[28px] tracking-[-0.02em]">This page hit an error.</h1>
        <p className="mt-2 text-[14px] text-muted">{this.state.error.message}</p>
        <button onClick={() => location.reload()} className="btn-brand press mx-auto mt-6 h-11 rounded-full px-5 text-[14px] font-medium">Reload</button>
      </div>
    );
  }
}
