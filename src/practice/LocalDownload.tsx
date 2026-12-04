import { useState } from 'react'
import { Icon } from '../Icon'
import { sitePath } from '../sitePath'

const downloads = [
  { title: 'Mac · Apple silicon', file: 'kubeplay-macos-arm64.zip' },
  { title: 'Mac · Intel', file: 'kubeplay-macos-x64.zip' },
  { title: 'Linux · Intel / AMD', file: 'kubeplay-linux-x64.zip' },
  { title: 'Linux · ARM64', file: 'kubeplay-linux-arm64.zip' },
]

export function LocalDownload({ stage }: { stage: string }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="launcher-download">
      <button className="primary-button" type="button" aria-expanded={expanded} aria-controls="launcher-options" onClick={() => setExpanded(!expanded)}>
        <Icon name="terminal" size={16} /> Run on this computer
      </button>
      {expanded && <section id="launcher-options" className="launcher-options" aria-label="Run Guided Practice locally">
        <p><strong>First time?</strong> Download the ZIP, extract it, then open <strong>Start Kubeplay</strong>. The walkthrough opens in your browser automatically.</p>
        <div className="practice-files">
          {downloads.map(({ title, file }) => <a className="outline-button" href={sitePath(`downloads/${file}`)} download key={file}>{title}<Icon name="external" size={13} /></a>)}
        </div>
        <p>Already running the launcher? <a href={`http://127.0.0.1:43157/?practice=${stage}&mode=local#workbench`}>Open the local walkthrough <Icon name="arrow" size={14} /></a></p>
        <p className="practice-setup-note">Requires a Docker-compatible runtime. Windows learners can use the browser simulator.</p>
      </section>}
    </div>
  )
}
