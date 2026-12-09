import React from 'react'

interface Props {
  children: React.ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-club-ink-deep p-8">
          <div className="card-club p-8 max-w-md text-center">
            <div className="error-boundary-mark mb-4" aria-hidden />
            <h1 className="font-serif text-xl text-club-brass-bright mb-2">会所出现了异常</h1>
            <p className="text-club-parchment-dim text-sm mb-6">
              {this.state.error?.message || '未知错误'}
            </p>
            <button
              onClick={() => {
                this.handleReset()
                window.location.href = '/'
              }}
              className="touch-target px-6 py-3 bg-club-brass text-club-ink font-medium rounded-lg hover:bg-club-brass-bright transition-colors"
            >
              返回大厅
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
