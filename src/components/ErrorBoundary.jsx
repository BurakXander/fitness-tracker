import { Component } from 'react'

// Bir component çizilirken hata verirse beyaz ekran yerine bu uyarı gösterilir.
// React'te bu özellik yalnızca class component ile yazılabilir.
export default class ErrorBoundary extends Component {
  state = { hasError: false }

  // Hata olunca state'i günceller, render() uyarı ekranını çizer
  static getDerivedStateFromError() {
    return { hasError: true }
  }

  // Geliştiriciye konsolda ayrıntı bırakır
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
