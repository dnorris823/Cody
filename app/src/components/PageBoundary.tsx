import { Component, type ReactNode } from "react";

interface State {
  error: Error | null;
}

/**
 * Keeps one broken page from blanking the whole app. The navigation stays
 * usable, and moving to another page clears the error.
 */
export class PageBoundary extends Component<{ children: ReactNode; resetKey: string }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidUpdate(previous: { resetKey: string }) {
    if (previous.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page">
        <h1>This page hit a problem</h1>
        <p className="error">{this.state.error.message}</p>
        <p className="muted">
          Try another page, or reload. If it keeps happening, check the server.
        </p>
      </div>
    );
  }
}
