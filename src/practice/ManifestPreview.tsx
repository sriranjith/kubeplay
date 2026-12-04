import { useEffect, useState } from 'react'
import { Icon } from '../Icon'
import { sitePath } from '../sitePath'

type Preview = { yaml: string } | { error: true }

export function ManifestPreview({ file, initiallyOpen }: { file: string; initiallyOpen: boolean }) {
  const href = sitePath(`practice/${file}`)
  const [requested, setRequested] = useState(initiallyOpen)
  const [preview, setPreview] = useState<Preview>()

  useEffect(() => {
    if (!requested) return
    const controller = new AbortController()

    async function load() {
      try {
        const response = await fetch(href, { signal: controller.signal })
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error('Manifest unavailable')
        const yaml = await response.text()
        if (!controller.signal.aborted) setPreview({ yaml })
      } catch {
        if (!controller.signal.aborted) setPreview({ error: true })
      }
    }

    void load()
    return () => controller.abort()
  }, [href, requested])

  return (
    <details className="practice-manifest" open={initiallyOpen} onToggle={(event) => {
      if (event.currentTarget.open) setRequested(true)
    }}>
      <summary><Icon name="book" size={15} /><span>{file}</span><span className="manifest-format">YAML</span><Icon name="chevron" size={14} /></summary>
      {preview && 'yaml' in preview ? <pre tabIndex={0} aria-label={`Contents of ${file}`}><code>{preview.yaml}</code></pre>
        : <p className="manifest-message" role="status">{preview ? 'The preview is unavailable. Try opening the file directly.' : 'Loading YAML…'}</p>}
      <div className="manifest-footer"><a className="practice-download" href={href} download>Download {file} <Icon name="external" size={14} /></a></div>
    </details>
  )
}
