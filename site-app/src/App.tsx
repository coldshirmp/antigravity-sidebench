import { useEffect, useRef, useState, type ReactNode } from 'react'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'

import { COPY, DOWNLOAD_FILE, DOWNLOAD_URL, INSTALL_COMMANDS, REPO, UNZIP_COMMANDS, type Lang } from './copy'
import { CHANGELOG } from './changelog'
import {
  GitHubMark,
  IconArrowRight,
  IconArrowUpRight,
  IconChevronRight,
  IconCheck,
  IconCopy,
  IconDownload,
  IconFileCode,
  IconFolderGit,
  IconFolderOpen,
  IconGitBranch,
  IconGitCompare,
  IconLogo,
  IconMoon,
  IconSun,
  IconTerminal,
} from './icons'

type Pane = 'editor' | 'diff' | 'terminal'
type Theme = 'light' | 'dark'

const THEME_KEY = 'sidebench.theme'

/** The sub-path build sits in `liquid-glass/`, so the classic site is one level up. */
const CLASSIC_URL = import.meta.env.BASE_URL.replace(/liquid-glass\/$/, '')

const FEATURE_ICONS = [
  IconFolderGit,
  IconFolderOpen,
  IconFileCode,
  IconGitCompare,
  IconGitBranch,
  IconTerminal,
]

/** The theme resolved before paint in index.html; the toggle only changes it. */
function readTheme(): Theme {
  const stamped = document.documentElement.dataset.theme
  if (stamped === 'light' || stamped === 'dark') return stamped
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Content fades up as it enters the viewport; reduced motion keeps it still. */
function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const node = host.current
    if (!node) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          setShown(true)
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.06 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={host}
      className={`${className} transition-[opacity,transform] duration-[700ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
        shown ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
      }`}
    >
      {children}
    </div>
  )
}

const KEY = 'text-[var(--code-key)]'
const STR = 'text-[var(--code-str)]'
const FN = 'text-[var(--code-fn)]'
const COMMENT = 'text-[var(--code-comment)]'

const CODE_LINES: ReactNode[] = [
  <>
    <span className={KEY}>import</span> {'{ readdir }'} <span className={KEY}>from</span>{' '}
    <span className={STR}>'node:fs/promises'</span>;
  </>,
  <>
    <span className={KEY}>import</span> path <span className={KEY}>from</span> <span className={STR}>'node:path'</span>;
  </>,
  <>&nbsp;</>,
  <span className={`${COMMENT} italic`}>// One level per expand, so node_modules</span>,
  <span className={`${COMMENT} italic`}>// costs nothing until you open it.</span>,
  <>
    <span className={KEY}>export async function</span> <span className={FN}>listChildren</span>(dir) {'{'}
  </>,
  <>
    {'  '}
    <span className={KEY}>const</span> entries = <span className={KEY}>await</span> <span className={FN}>readdir</span>(dir, {'{'}
  </>,
  <>
    {'    '}withFileTypes: <span className={KEY}>true</span>,
  </>,
  <>  {'}'});</>,
  <>
    {'  '}
    <span className={KEY}>return</span> entries
  </>,
  <>
    {'    '}.<span className={FN}>filter</span>((entry) =&gt; !entry.
    <span className={FN}>isSymbolicLink</span>())
  </>,
  <>
    {'    '}.<span className={FN}>map</span>((entry) =&gt; ({'{'}
  </>,
  <>
    {'      '}abs: path.<span className={FN}>join</span>(dir, entry.name),
  </>,
  <>
    {'      '}type: entry.<span className={FN}>isDirectory</span>() ? <span className={STR}>'directory'</span> :{' '}
    <span className={STR}>'file'</span>,
  </>,
  <>    {'}'}));</>,
  <>{'}'}</>,
]

const TREE = [
  { name: 'assets', depth: 0, open: true, dir: true },
  { name: 'fonts', depth: 1 },
  { name: 'src', depth: 0, open: true, dir: true },
  { name: 'server.mjs', depth: 1, active: true },
  { name: 'git.mjs', depth: 1 },
  { name: 'terminal.mjs', depth: 1 },
  { name: 'node_modules', depth: 0, dir: true },
  { name: '.git', depth: 0, dir: true },
  { name: 'dist', depth: 0, dir: true },
  { name: 'README.md', depth: 0 },
  { name: 'package.json', depth: 0 },
]

export default function App() {
  const [lang, setLang] = useState<Lang>('zh')
  const [pane, setPane] = useState<Pane>('editor')
  const [theme, setTheme] = useState<Theme>(readTheme)
  const t = COPY[lang]

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* storage blocked; the theme still applies for this visit */
    }
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#070b14' : '#f3f6fc')
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh' : 'en'
  }, [lang])

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        <span className="backdrop-field" />
        <span className="backdrop-field" />
        <span className="backdrop-field" />
      </div>

      <header className="sticky top-0 z-30 border-b border-hair bg-[var(--header-bg)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <a className="flex items-center gap-2.5 text-[15px] font-semibold text-ink no-underline" href="#top">
            <IconLogo className="size-5" />
            <span className="whitespace-nowrap">antigravity-sidebench</span>
            <span className="hidden rounded-full border border-line px-2 py-px font-mono text-[10px] font-normal text-mute sm:inline">
              0.1.3
            </span>
          </a>

          <div className="flex items-center gap-2">
            <nav className="mr-2 hidden items-center gap-1 md:flex" aria-label="Primary">
              <a className="rounded-lg px-3 py-2 text-[13.5px] text-soft transition-colors hover:bg-panel hover:text-ink" href="#features">
                {t.nav.features}
              </a>
              <a className="rounded-lg px-3 py-2 text-[13.5px] text-soft transition-colors hover:bg-panel hover:text-ink" href="#install">
                {t.nav.install}
              </a>
              <a className="rounded-lg px-3 py-2 text-[13.5px] text-soft transition-colors hover:bg-panel hover:text-ink" href="#keys">
                {t.nav.keys}
              </a>
              <a className="hidden rounded-lg px-3 py-2 text-[13.5px] text-soft transition-colors hover:bg-panel hover:text-ink lg:inline-block" href="#changelog">
                {t.nav.changelog}
              </a>
            </nav>

            <span className="hidden sm:block">
              <GlassButton asChild size="sm" material="clear">
                <a href={CLASSIC_URL}>
                  {t.nav.classic}
                  <IconArrowRight />
                </a>
              </GlassButton>
            </span>

            <span className="hidden sm:block">
              <GlassButton asChild size="sm" material="clear">
                <a href={REPO} target="_blank" rel="noopener noreferrer" aria-label={t.nav.github}>
                  <GitHubMark className="size-4" />
                  <span className="hidden sm:inline">{t.nav.github}</span>
                  <IconArrowUpRight className="hidden shrink-0 sm:block" />
                </a>
              </GlassButton>
            </span>

            <GlassButton
              size="sm"
              material="clear"
              className="w-8 !px-0"
              aria-label={theme === 'dark' ? (lang === 'zh' ? '切换到浅色' : 'Switch to light') : lang === 'zh' ? '切换到深色' : 'Switch to dark'}
              icon={theme === 'dark' ? <IconSun /> : <IconMoon />}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            />

            <GlassButton size="sm" material="clear" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
              {t.language}
            </GlassButton>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto w-full max-w-6xl px-5 pb-8 sm:px-8">
        <section className="grid items-center gap-10 pt-14 pb-10 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-14 lg:pt-24 lg:pb-16">
          <Reveal>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-mute uppercase">{t.hero.eyebrow}</p>
            <h1 className="mt-4 max-w-[19ch] text-[clamp(2.1rem,1.5rem+2.4vw,3.2rem)] leading-[1.08] font-semibold tracking-[-0.03em] text-ink">
              {t.hero.title}
            </h1>
            <p className="mt-5 max-w-[48ch] text-[16.5px] leading-relaxed text-soft">{t.hero.lede}</p>

            <div className="mt-8 flex flex-wrap items-center gap-2">
              <GlassButton asChild size="lg" material="tinted" className="bg-[#2f6bff] text-white">
                <a href="#install">{t.hero.install}</a>
              </GlassButton>
              <GlassButton asChild size="lg" material="clear">
                <a href={REPO} target="_blank" rel="noopener noreferrer">
                  <GitHubMark className="size-[18px]" />
                  {t.hero.source}
                  <IconArrowUpRight />
                </a>
              </GlassButton>
            </div>

            <p className="mt-6 text-xs text-mute">{t.hero.meta}</p>
          </Reveal>

          <Reveal>
            <figure className="relative m-0">
              <div aria-hidden className="pointer-events-none absolute -inset-8 rounded-[3rem] bg-[radial-gradient(55%_55%_at_50%_45%,rgba(79,140,255,0.28),transparent_72%)] blur-2xl" />
              <div className="relative rounded-2xl border border-line bg-panel p-3 shadow-[var(--panel-shadow)] backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3">
                  <span className="flex items-center gap-2 text-[12px] text-soft">
                    <IconFolderGit className="size-4 text-mute" />
                    antigravity-sidebench
                  </span>
                  <GlassTabs
                    aria-label={t.panel.label}
                    size="lg"
                    value={pane}
                    onValueChange={setPane}
                    options={[
                      { value: 'editor', label: t.panel.editor, icon: <IconFileCode /> },
                      { value: 'diff', label: t.panel.diff, icon: <IconGitCompare /> },
                      { value: 'terminal', label: t.panel.terminal, icon: <IconTerminal /> },
                    ]}
                  />
                </div>

                <div className="grid overflow-hidden rounded-xl border border-hair bg-code sm:grid-cols-[156px_minmax(0,1fr)]">
                  <ul className="hidden border-r border-hair p-2 sm:block">
                    {TREE.map((row) => (
                      <li
                        key={row.name}
                        className={`flex h-6 items-center gap-1.5 rounded px-1 text-[12px] ${
                          row.active ? 'bg-[#2f6bff]/18 font-medium text-ink' : 'text-soft'
                        }`}
                        style={{ paddingLeft: 4 + row.depth * 16 }}
                      >
                        <IconChevronRight className={`size-3 shrink-0 text-mute ${row.open ? 'rotate-90' : ''}`} />
                        {row.dir ? (
                          <IconFolderOpen className="size-3.5 shrink-0 text-mute" />
                        ) : (
                          <IconFileCode className={`size-3.5 shrink-0 ${row.active ? 'text-[#2f6bff]' : 'text-mute'}`} />
                        )}
                        <span className="truncate">{row.name}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="min-w-0">
                    <div className="flex h-8 items-center justify-between border-b border-hair px-3 font-mono text-[11px] text-mute">
                      <span>
                        {pane === 'editor' ? 'server.mjs' : pane === 'diff' ? 'src/server.mjs' : 'pwsh'}
                      </span>
                      {pane === 'diff' ? (
                        <span>
                          <span className="text-[var(--add-fg)]">+2</span>{' '}
                          <span className="text-[#cf222e] dark:text-[#f85149]">−0</span>
                        </span>
                      ) : null}
                    </div>

                    {pane === 'editor' ? (
                      <pre className="m-0 overflow-x-auto px-3.5 py-3 font-mono text-[11px] leading-[1.75] text-ink">
                        <code>
                          {CODE_LINES.map((line, i) => (
                            <span key={i} className="flex">
                              <span className="mr-3 inline-block w-[1.8em] shrink-0 text-right text-mute/70 select-none">
                                {i + 1}
                              </span>
                              <span className="whitespace-pre">{line}</span>
                            </span>
                          ))}
                        </code>
                      </pre>
                    ) : null}

                    {pane === 'diff' ? (
                      <div className="overflow-x-auto py-2 font-mono text-[11px] leading-[1.75]">
                        <p className="m-0 px-2.5 py-1 text-mute">@@ -204,9 +204,11 @@ listChildren(dir)</p>
                        <p className="m-0 px-2.5 text-soft">
                          <span className="inline-block w-[1.2em] text-mute/60"> </span>  const items = [];
                        </p>
                        <p className="m-0 px-2.5 text-soft">
                          <span className="inline-block w-[1.2em] text-mute/60"> </span>  let truncated = false;
                        </p>
                        <p className="m-0 bg-[var(--add-bg)] px-2.5 text-ink">
                          <span className="inline-block w-[1.2em] text-[var(--add-fg)]">+</span>  // Every file is
                          listed, binaries included.
                        </p>
                        <p className="m-0 bg-[var(--add-bg)] px-2.5 text-ink">
                          <span className="inline-block w-[1.2em] text-[var(--add-fg)]">+</span>  if (entry.isFile())
                          items.push({'{'} abs: full {'}'});
                        </p>
                        <p className="m-0 px-2.5 text-soft">
                          <span className="inline-block w-[1.2em] text-mute/60"> </span>  return {'{'} items,
                          truncated {'}'};
                        </p>
                      </div>
                    ) : null}

                    {pane === 'terminal' ? (
                      <div className="min-h-[268px] bg-[var(--term-bg)] px-3.5 py-3 font-mono text-[11.5px] leading-[1.8]">
                        <p className="m-0 whitespace-pre text-ink">
                          <span className="text-[var(--add-fg)]">PS C:\project\antigravity-sidebench&gt;</span> npm test
                        </p>
                        <p className="m-0 whitespace-pre text-soft">&gt; node scripts/test.mjs</p>
                        <p className="m-0 whitespace-pre text-soft">All checks passed.</p>
                        <p className="m-0 whitespace-pre text-ink">
                          <span className="text-[var(--add-fg)]">PS C:\project\antigravity-sidebench&gt;</span>{' '}
                          <span className="inline-block h-[1.05em] w-[0.55em] translate-y-[0.16em] animate-[blink_1.1s_steps(1,end)_infinite] bg-ink/80" />
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2 px-1 pt-2.5 font-mono text-[10.5px] text-mute">
                  <span>UTF-8</span>
                  <span>·</span>
                  <span>{lang === 'zh' ? '已保存' : 'Saved'}</span>
                  <span className="ml-auto">Ctrl+P</span>
                </div>
              </div>
            </figure>
          </Reveal>
        </section>

        <section id="features" className="border-t border-hair py-16 lg:py-24">
          <Reveal className="max-w-[60ch]">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-mute uppercase">{t.features.eyebrow}</p>
            <h2 className="mt-3 text-[clamp(1.55rem,1.3rem+1vw,2rem)] leading-tight font-semibold tracking-[-0.02em] text-ink">
              {t.features.title}
            </h2>
            <p className="mt-3 max-w-[56ch] text-[15.5px] text-soft">{t.features.lede}</p>
          </Reveal>

          <ul className="mt-9 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.items.map((item, i) => {
              const Icon = FEATURE_ICONS[i]
              return (
                <li
                  key={item.title}
                  className="rounded-2xl border border-hair bg-panel p-5 transition-colors hover:border-line hover:bg-panel-strong"
                >
                  <span className="mb-3.5 flex size-9 items-center justify-center rounded-xl border border-hair bg-panel-strong text-[#2f6bff]">
                    <Icon className="size-[18px]" />
                  </span>
                  <h3 className="text-[15px] font-semibold text-ink">{item.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-soft">{item.body}</p>
                </li>
              )
            })}
          </ul>
        </section>

        <section id="install" className="border-t border-hair py-16 lg:py-24">
          <Reveal className="max-w-[60ch]">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-mute uppercase">{t.install.eyebrow}</p>
            <h2 className="mt-3 text-[clamp(1.55rem,1.3rem+1vw,2rem)] leading-tight font-semibold tracking-[-0.02em] text-ink">
              {t.install.title}
            </h2>
            <p className="mt-3 max-w-[56ch] text-[15.5px] text-soft">{t.install.lede}</p>
          </Reveal>

          <div className="mt-9 max-w-3xl">
            <ol className="m-0 grid list-none gap-7 p-0">
              <li className="relative pl-11">
                <span className="absolute -top-0.5 left-0 grid size-7 place-items-center rounded-full border border-line font-mono text-[11px] text-soft">
                  1
                </span>
                <h3 className="text-[15px] font-semibold text-ink">{t.install.s1.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-soft">{t.install.s1.body}</p>
                <div className="mt-3">
                  <GlassButton
                    asChild
                    size="md"
                    material="tinted"
                    className="h-auto! bg-[#2f6bff] py-2.5 text-white"
                    icon={<IconDownload />}
                    iconPosition="start"
                  >
                    <a href={DOWNLOAD_URL} className="text-left">
                      <span className="flex flex-col items-start gap-[3px] whitespace-normal">
                        <span className="text-sm leading-tight">{t.install.download}</span>
                        <span className="font-mono text-[11px] leading-tight font-normal break-words text-white/85">
                          {DOWNLOAD_FILE} · {t.install.size}
                        </span>
                      </span>
                    </a>
                  </GlassButton>
                </div>
              </li>

              <li className="relative pl-11">
                <span className="absolute -top-0.5 left-0 grid size-7 place-items-center rounded-full border border-line font-mono text-[11px] text-soft">
                  2
                </span>
                <h3 className="text-[15px] font-semibold text-ink">{t.install.s2.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-soft">{t.install.s2.body}</p>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-hair bg-code px-3.5 py-3 font-mono text-[12px] leading-[1.8] whitespace-pre-wrap break-words text-ink">
                  <code>{UNZIP_COMMANDS}</code>
                </pre>
                <div className="mt-2.5">
                  <CopyCommands
                    text={UNZIP_COMMANDS}
                    idle={t.install.copy}
                    done={t.install.copied}
                    failed={lang === 'zh' ? '复制失败' : 'Copy failed'}
                  />
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-mute">{t.install.s2.note}</p>
              </li>

              <li className="relative pl-11">
                <span className="absolute -top-0.5 left-0 grid size-7 place-items-center rounded-full border border-line font-mono text-[11px] text-soft">
                  3
                </span>
                <h3 className="text-[15px] font-semibold text-ink">{t.install.s3.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-soft">{t.install.s3.body}</p>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-hair bg-code px-3.5 py-3 font-mono text-[12px] leading-[1.8] whitespace-pre-wrap break-words text-ink">
                  <code>{INSTALL_COMMANDS}</code>
                </pre>
                <div className="mt-2.5">
                  <CopyCommands
                    text={INSTALL_COMMANDS}
                    idle={t.install.copy}
                    done={t.install.copied}
                    failed={lang === 'zh' ? '复制失败' : 'Copy failed'}
                  />
                </div>
              </li>

              <li className="relative pl-11">
                <span className="absolute -top-0.5 left-0 grid size-7 place-items-center rounded-full border border-line font-mono text-[11px] text-soft">
                  4
                </span>
                <h3 className="text-[15px] font-semibold text-ink">{t.install.s4.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-soft">{t.install.s4.body}</p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-mute">{t.install.s4.note}</p>
              </li>
            </ol>
          </div>
        </section>

        <section id="keys" className="border-t border-hair py-16 lg:py-20">
          <Reveal className="max-w-[60ch]">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-mute uppercase">{t.keys.eyebrow}</p>
            <h2 className="mt-3 text-[clamp(1.55rem,1.3rem+1vw,2rem)] leading-tight font-semibold tracking-[-0.02em] text-ink">
              {t.keys.title}
            </h2>
          </Reveal>

          <dl className="mt-7 m-0 max-w-2xl">
            {t.keys.items.map((item) => (
              <div key={item.body} className="flex items-baseline gap-5 border-t border-hair py-4 first:border-t-line">
                <dt className="flex w-28 shrink-0 gap-1">
                  {item.keys.map((key) => (
                    <kbd
                      key={key}
                      className="min-w-6 rounded-md border border-line border-b-2 bg-panel-strong px-1.5 py-0.5 text-center font-mono text-[11px] text-ink"
                    >
                      {key}
                    </kbd>
                  ))}
                </dt>
                <dd className="m-0 text-[14.5px] text-soft">{item.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="changelog" className="border-t border-hair py-16 lg:py-20">
          <Reveal className="max-w-[60ch]">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-mute uppercase">{t.changelog.eyebrow}</p>
            <h2 className="mt-3 text-[clamp(1.55rem,1.3rem+1vw,2rem)] leading-tight font-semibold tracking-[-0.02em] text-ink">
              {t.changelog.title}
            </h2>
            <p className="mt-3 max-w-[56ch] text-[15.5px] text-soft">{t.changelog.lede}</p>
          </Reveal>

          <ol className="mt-7 m-0 max-w-3xl list-none p-0">
            {CHANGELOG.map((release, index) => (
              <li
                key={release.version}
                className="border-t border-hair py-5 first:border-t-line first:pt-0 first:pb-6"
              >
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-[13.5px] font-semibold text-ink">v{release.version}</span>
                  {index === 0 ? (
                    <span className="rounded-full border border-line bg-panel px-2 py-px text-[10px] font-semibold tracking-[0.08em] text-[#2f6bff] uppercase">
                      {t.changelog.latest}
                    </span>
                  ) : null}
                  <time className="font-mono text-[11.5px] text-mute" dateTime={release.date}>
                    {release.date}
                  </time>
                </div>
                <ul className="mt-2.5 m-0 grid list-none gap-2 p-0">
                  {(lang === 'zh' && release.zh.length ? release.zh : release.en).map((line) => (
                    <li key={line} className="relative pl-4 text-[14px] leading-relaxed text-soft">
                      <span aria-hidden className="absolute top-[0.72em] left-0.5 h-px w-2 bg-mute" />
                      {line}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <section id="limits" className="border-t border-hair py-16 lg:py-20">
          <Reveal className="max-w-[60ch]">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-mute uppercase">{t.limits.eyebrow}</p>
            <h2 className="mt-3 text-[clamp(1.55rem,1.3rem+1vw,2rem)] leading-tight font-semibold tracking-[-0.02em] text-ink">
              {t.limits.title}
            </h2>
          </Reveal>

          <ul className="mt-7 grid max-w-3xl list-none gap-3.5 p-0">
            {t.limits.items.map((item) => (
              <li key={item} className="relative pl-5 text-[14.5px] leading-relaxed text-soft">
                <span aria-hidden className="absolute top-[0.7em] left-0.5 h-px w-2.5 bg-mute" />
                {item}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-hair py-9">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 text-[12.5px] text-mute sm:px-8">
          <span className="flex items-center gap-2 font-medium text-ink">
            <IconLogo className="size-4" />
            antigravity-sidebench
          </span>

          <p className="m-0 flex flex-wrap gap-5">
            <a
              className="flex items-center gap-1.5 text-soft no-underline hover:text-ink"
              href={REPO}
              target="_blank"
              rel="noopener noreferrer"
            >
              <GitHubMark className="size-4" />
              GitHub
              <IconArrowUpRight className="size-3.5" />
            </a>
            <a
              className="flex items-center gap-1.5 text-soft no-underline hover:text-ink"
              href={`${REPO}#readme`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.footer.docs}
              <IconArrowUpRight className="size-3.5" />
            </a>
            <a
              className="flex items-center gap-1.5 text-soft no-underline hover:text-ink"
              href={`${REPO}/blob/main/LICENSE`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.footer.license}
              <IconArrowUpRight className="size-3.5" />
            </a>
            <a className="flex items-center gap-1.5 text-soft no-underline hover:text-ink" href={CLASSIC_URL}>
              {t.footer.classic}
              <IconArrowRight className="size-3.5" />
            </a>
          </p>

          <p className="m-0 basis-full max-w-[82ch] leading-relaxed">{t.footer.fine}</p>
        </div>
      </footer>
    </>
  )
}

// A copy button under a command block: the label says whether the text reached the clipboard.
function CopyCommands({ text, idle, done, failed }: { text: string; idle: string; done: string; failed: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const id = setTimeout(() => setState('idle'), 2200)
    return () => clearTimeout(id)
  }, [state])

  const run = async () => {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(text)
      setState('done')
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <GlassButton
        size="sm"
        material="clear"
        iconPosition="start"
        icon={state === 'done' ? <IconCheck /> : <IconCopy />}
        onClick={run}
      >
        {state === 'done' ? done : state === 'failed' ? failed : idle}
      </GlassButton>
      <span role="status" className="sr-only">
        {state === 'done' ? done : state === 'failed' ? failed : ''}
      </span>
    </>
  )
}
