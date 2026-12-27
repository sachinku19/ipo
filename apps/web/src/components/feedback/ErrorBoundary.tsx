import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from './Feedback';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected rendering error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ui:error-boundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px 20px', maxWidth: 640, margin: '0 auto' }}>
          <ErrorState
            title="Something went wrong displaying this page"
            message={this.state.message}
            onRetry={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
          />
        </div>
      );
    }
    return this.props.children;
  }
}
