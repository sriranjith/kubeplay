import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Icon } from './Icon'
import { Practice } from './practice/Practice'
import './styles.css'

const params = new URLSearchParams(window.location.search)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <header className="topbar">
      <a className="brand" href="/"><span className="brand-icon"><Icon name="logo" size={21} /></span><span>kubeplay<span className="brand-period">.</span></span></a>
      <a className="top-quiz" href="#local-setup"><Icon name="terminal" size={16} /> Local setup</a>
    </header>
    <main className="content">
      <Practice stageId={params.get('practice')} mode={params.get('mode') ?? 'local'} followOnLessons={[]} standalone />
    </main>
  </StrictMode>,
)
