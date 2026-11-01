import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error(error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="center-screen">
          <h1>Bir şeyler ters gitti 😕</h1>
          <p>Beklenmeyen bir hata oluştu. Ana sayfaya dönmeyi deneyebilirsin.</p>
          <button onClick={() => window.location.assign('/dashboard')}>Ana Sayfaya Dön</button>
        </div>
      )
    }
    return this.props.children
  }
}