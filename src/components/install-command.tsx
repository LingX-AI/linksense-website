import { Check, Copy, Terminal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { SiteCopy } from '../content/en'

export function InstallCommand({ hosting }: { hosting: SiteCopy['hosting'] }) {
  const code = useRef<HTMLElement>(null)
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'manual'>('idle')

  useEffect(() => {
    if (status !== 'copied') return
    const timer = window.setTimeout(() => setStatus('idle'), 2200)
    return () => window.clearTimeout(timer)
  }, [status])

  async function copyCommand() {
    const command = code.current?.textContent
    if (!command || status === 'copying') return
    setStatus('copying')
    try {
      await navigator.clipboard.writeText(command)
      setStatus('copied')
    } catch {
      setStatus('manual')
      if (code.current) window.getSelection()?.selectAllChildren(code.current)
    }
  }

  const copied = status === 'copied'
  return (
    <section aria-labelledby="install-title"
      className="mt-7 min-w-0 rounded-3xl border border-white/10 bg-night px-5 py-5 text-white shadow-xl shadow-night/10 sm:px-7 sm:py-6 min-[72rem]:col-start-2 min-[72rem]:row-span-3 min-[72rem]:row-start-1 min-[72rem]:mt-0 min-[72rem]:self-center">
      <div className="flex items-center justify-between gap-2">
        <h2 id="install-title" className="flex items-center gap-2 font-display text-lg leading-tight font-semibold">
          <Terminal className="shrink-0 text-night-accent max-[23rem]:hidden" size={20} aria-hidden="true" />
          {hosting.install}
        </h2>
        <button type="button" onClick={copyCommand} aria-disabled={status === 'copying'}
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white/10 px-3 transition-[background-color,scale] hover:bg-white/20 focus-visible:outline-night-accent motion-safe:active:scale-[0.96] sm:px-4">
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          <span className="text-sm font-semibold" aria-live="polite">{copied ? hosting.copied : hosting.copyCommand}</span>
        </button>
      </div>
      <div className="my-4 flex items-baseline gap-3 border-y border-white/15 py-5 font-mono text-[0.8125rem] leading-6 sm:text-sm">
        <span aria-hidden="true" className="text-night-accent select-none">$</span>
        <code ref={code} dir="ltr" translate="no" className="min-w-0 [overflow-wrap:anywhere] select-all">
          curl -fsSL https://linksense.org/<wbr />manager/install.sh | sh
        </code>
      </div>
      <p className="text-sm leading-relaxed text-pretty text-night-muted" role="status">
        {status === 'manual' ? hosting.manualCopy : hosting.installHint}
      </p>
    </section>
  )
}
