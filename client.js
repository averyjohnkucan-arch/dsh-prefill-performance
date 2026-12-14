// The documented replacement point is the activity entry. The usage and
// context entries keep their original components, settings and positions.
window.__ModuleLoader__.load({
  id: 'dsh-prefill-performance',
  factory(require) {
    const { createElement: h, Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } = require('react')
    const { createPortal } = require('react-dom')
    const dock = 'conversation.composer.dock'
    const ns = 'prefill-performance'
    const labels = {
      en: {
        name: 'Prefill performance (PP)',
        short: 'PP {speed}',
        estimate: '≈{speed}',
        turn: '{count} turn', turns: '{count} turns',
        step: '{count} step', steps: '{count} steps',
        missing: 'No sample yet',
        hint: 'New input tokens divided by time to first token. Includes queue and network time.',
        waiting: 'Waiting for a completed request with fresh input and a first-token time.',
      },
      zh: {
        name: '预填充速度 (PP)',
        missing: '暂无样本',
        short: 'PP {speed}',
        estimate: '≈{speed}',
        hint: '新输入的词元数除以首个词元的等待时间。包含排队和网络耗时。',
        waiting: '等待一次包含新输入且记录了首个词元时间的完整请求。',
      },
      ja: {
        name: 'プリフィル速度 (PP)',
        missing: '測定待ち',
        hint: '新規入力トークン数を最初のトークンまでの時間で割った値。待機時間と通信時間を含みます。',
        waiting: '新規入力と最初のトークンまでの時間が記録されたリクエストを待っています。',
      },
      es: {
        name: 'Velocidad de prellenado (PP)',
        missing: 'Sin datos aún',
        hint: 'Tokens nuevos de entrada divididos por el tiempo hasta el primer token. Incluye espera y red.',
        waiting: 'Se necesita una solicitud completada con entrada nueva y tiempo hasta el primer token.',
      },
      fr: {
        name: 'Vitesse de préremplissage (PP)',
        missing: 'En attente',
        hint: 'Nouveaux jetons en entrée divisés par le délai du premier jeton, attente et réseau inclus.',
        waiting: 'En attente d’une requête terminée avec une nouvelle entrée et un délai au premier jeton.',
      },
      de: {
        name: 'Prefill-Leistung (PP)',
        missing: 'Noch keine Daten',
        hint: 'Neue Eingabetokens geteilt durch die Zeit bis zum ersten Token, einschließlich Wartezeit und Netzwerk.',
        waiting: 'Warten auf eine abgeschlossene Anfrage mit neuer Eingabe und Zeit bis zum ersten Token.',
      },
      ru: {
        name: 'Скорость предзаполнения (PP)',
        missing: 'Пока нет данных',
        hint: 'Число новых входных токенов, делённое на время до первого токена, включая очередь и сеть.',
        waiting: 'Ожидается завершённый запрос с новыми данными и временем до первого токена.',
      },
      pt: {
        name: 'Velocidade de pré-preenchimento (PP)',
        missing: 'Sem dados ainda',
        hint: 'Tokens novos de entrada divididos pelo tempo até o primeiro token, incluindo espera e rede.',
        waiting: 'Aguardando uma solicitação concluída com nova entrada e tempo até o primeiro token.',
      },
    }

    // Keep the single-line dock height and the statistics panel's type scale.
    const css = `
.dsh-pp-anchor { display:inline-flex; min-width:0; font-size:12px; line-height:20px; anchor-name:var(--dsh-pp-origin) }
.dsh-pp-pill {
  display:inline-flex; align-items:center; gap:6px; box-sizing:border-box; max-width:100%;
  min-width:0; padding:1px 8px; border:none; border-radius:8px; background:transparent;
  color:var(--dsw-alias-label-tertiary); font:inherit; font-variant-numeric:tabular-nums;
  line-height:inherit; white-space:nowrap;
}
button.dsh-pp-pill { cursor:pointer }
button.dsh-pp-pill:is(:hover,[aria-expanded=true]) {
  background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-secondary);
}
.dsh-pp-pill:focus-visible { outline:2px solid var(--dsw-alias-label-secondary); outline-offset:1px }
.dsh-pp-icon { flex:none; width:14px; height:14px }
.dsh-pp-counts, .dsh-pp-rates { min-width:0; overflow:hidden; text-overflow:ellipsis }
.dsh-pp-counts { flex-shrink:100 }
.dsh-pp-short { display:none }
.dsh-pp-sep { color:var(--dsw-alias-label-caption); padding:0 6px }
.dsh-pp-counts .dsh-pp-sep { padding-right:0 }
.dsh-pp-panel, .dsh-pp-tooltip {
  position:fixed; z-index:1100; box-sizing:border-box; margin:0; width:max-content;
  max-width:min(440px, calc(100vw - 24px)); max-height:calc(100dvh - 24px);
  padding:16px; border-radius:16px; overflow:auto; overflow-wrap:anywhere;
  color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-menu-group-header-fill, var(--dsw-alias-bg-layer-2));
  backdrop-filter:blur(20px); box-shadow:0 0 0 1px var(--dsw-alias-border-l1), 0 6px 24px var(--dsw-alias-bg-mask-2);
  font-size:12px; line-height:18px; font-variant-numeric:tabular-nums;
}
.dsh-pp-panel { min-width:min(300px, calc(100vw - 24px)) }
.dsh-pp-panel:focus { outline:none }
.dsh-pp-note { max-width:268px; margin:8px 0 0; color:var(--dsw-alias-label-tertiary) }
.dsh-pp-tooltip { padding:5px 9px; border-radius:8px; pointer-events:none }
@supports (bottom:anchor(top)) and (anchor-name:--pp) {
  .dsh-pp-panel, .dsh-pp-tooltip {
    position-anchor:var(--dsh-pp-origin); inset:12px 12px max(12px, calc(anchor(top) + 8px)) max(12px, anchor(left));
    height:fit-content; justify-self:start; align-self:end;
    position-try-fallbacks:--dsh-pp-right, --dsh-pp-below;
  }
  @position-try --dsh-pp-right { left:12px; right:12px; justify-self:end }
  @position-try --dsh-pp-below { inset:calc(anchor(bottom) + 8px) 12px 12px; justify-self:center; max-height:calc(100dvh - 24px) }
}
.dsh-pp-heading {
  display:flex; align-items:center; justify-content:space-between; gap:16px;
  font-weight:500; color:var(--dsw-alias-label-primary); padding-bottom:8px; margin-bottom:10px;
  border-bottom:1px solid var(--dsw-alias-border-l2);
}
.dsh-pp-heading > span:first-child { display:inline-flex; align-items:center; gap:6px }
.dsh-pp-heading > span:last-child { text-align:right }
.dsh-pp-panel dl { margin:0; display:grid; grid-template-columns:minmax(0,1fr) auto; gap:6px 16px }
.dsh-pp-panel dt { margin:0; color:var(--dsw-alias-label-tertiary) }
.dsh-pp-panel dd { margin:0; text-align:right; white-space:nowrap }
@media (max-width:560px) {
  .dsh-pp-counts { display:none }
  .dsh-pp-anchor .dsh-pp-pill { padding-inline:4px }
}
@media (max-width:470px) {
  .dsh-pp-pill .dsh-pp-icon, .dsh-pp-long { display:none }
  .dsh-pp-short { display:inline }
  .dsh-pp-anchor { flex-shrink:0.5 }
  .dsh-pp-sep { padding-inline:4px }
}
`

    function Gauge() {
      return h('svg', {
        className: 'dsh-pp-icon', viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', 'aria-hidden': true,
      }, h('path', { d: 'M3.2 12.4a6.2 6.2 0 1 1 9.6 0M8 8.6l3-3.4' }),
      h('circle', { cx: 8, cy: 8.6, r: 1, fill: 'currentColor', stroke: 'none' }))
    }

    function duration(ms, t) {
      const sec = ms / 1000
      if (sec < 60) return t('duration.compactSeconds', { seconds: Math.round(sec * 10) / 10 })
      const whole = Math.round(sec)
      return t('duration.compactMinutes', { minutes: Math.floor(whole / 60), seconds: whole % 60 })
    }

    function formatRate(value, t) {
      const tps = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
      if (value > 0 && tps === 0) return '<0.1'
      return String(tps).replace(/\B(?=(\d{3})+(?!\d))/g, t('number.groupSeparator'))
    }

    // A React portal is required for fixed panels inside the contained composer.
    // Measure only our trigger and panel. All listeners live just while open.
    function Popup({ trigger, dismiss, id, origin, title, hint, children }) {
      const panel = useRef(null)
      useLayoutEffect(() => {
        const element = panel.current
        const button = trigger.current
        if (title) element.focus({ preventScroll: true })
        if (CSS.supports('(bottom:anchor(top)) and (anchor-name:--pp)')) return
        function place() {
          const rect = button.getBoundingClientRect()
          const width = document.documentElement.clientWidth
          const height = document.documentElement.clientHeight
          const above = rect.top - 20
          const below = height - rect.bottom - 20
          const flip = above < element.scrollHeight && below > above
          element.style.maxHeight = Math.max(0, flip ? below : above) + 'px'
          element.style.left = Math.max(12, Math.min(rect.left, width - element.offsetWidth - 12)) + 'px'
          element.style.top = (flip ? rect.bottom + 8 : Math.max(12, rect.top - 8 - element.offsetHeight)) + 'px'
        }
        place()
        const observer = new ResizeObserver(place)
        observer.observe(button)
        observer.observe(element)
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          observer.disconnect()
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [trigger, title])

      useEffect(() => {
        function outside(e) {
          if (!trigger.current?.contains(e.target) && !panel.current?.contains(e.target)) dismiss()
        }
        function key(e) {
          if (e.key === 'Escape') {
            if (panel.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true })
            dismiss()
          }
        }
        document.addEventListener('pointerdown', outside, true)
        document.addEventListener('click', outside, true)
        document.addEventListener('keydown', key)
        document.addEventListener('focusin', outside)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          document.removeEventListener('click', outside, true)
          document.removeEventListener('keydown', key)
          document.removeEventListener('focusin', outside)
        }
      }, [trigger, dismiss])

      return createPortal(h('div', {
        ref: panel, id, role: title ? 'dialog' : 'tooltip', 'aria-label': title,
        tabIndex: title ? -1 : undefined, style: origin,
        'aria-describedby': title ? id + '-hint' : undefined,
        className: title ? 'dsh-pp-panel' : 'dsh-pp-tooltip',
      }, children, title && h('span', { id: id + '-hint', hidden: true }, hint)), document.body)
    }

    function Activity({ stats, rate, t, pp, compact, language }) {
      const trigger = useRef(null)
      const id = useId()
      const origin = { '--dsh-pp-origin': '--dsh-pp-' + id.replace(/[^a-zA-Z0-9_-]/g, '') }
      const [popup, setPopup] = useState(null)
      const dismiss = useCallback(() => setPopup(null), [])
      const open = popup === 'dialog'
      const counts = language === 'en'
        ? pp(stats.turns === 1 ? 'turn' : 'turns', { count: stats.turns }) + ' ' +
          pp(stats.steps === 1 ? 'step' : 'steps', { count: stats.steps })
        : t('stats.counts', { turns: stats.turns, steps: stats.steps })
      const decode = stats.decodeMs > 0 ? formatRate(stats.decodeTokens * 1000 / stats.decodeMs, t) : null
      const tps = decode && t('message.tokensPerSecond', { tps: decode })
      const measured = Number.isFinite(rate) && rate > 0
      const value = measured ? pp('estimate', { speed: t('message.tokensPerSecond', { tps: formatRate(rate, t) }) }) : '—'
      const hint = pp(measured ? 'hint' : 'waiting')
      const reading = pp('short', { speed: value })
      const text = [!compact && counts, tps, reading].filter(Boolean).join(' · ')
      const title = t('stats.dialog.title')
      const accessible = [!compact && title, !compact && counts, tps, pp('name'), measured ? value : hint].filter(Boolean).join(', ')
      const sep = h('span', { className: 'dsh-pp-sep', 'aria-hidden': true }, '·')

      function showFull() {
        if (open) return
        const spans = trigger.current.querySelectorAll('.dsh-pp-counts, .dsh-pp-rates, .dsh-pp-long')
        if ([...spans].some(el => !el.getClientRects().length || el.scrollWidth > el.clientWidth)) setPopup('tooltip')
      }
      function row(label, number, help) {
        return h(Fragment, null, h('dt', { title: help }, label), h('dd', { title: help }, number))
      }
      const control = compact
        ? { tabIndex: 0, role: 'group', onClick: showFull }
        : {
            type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': open,
            'aria-controls': open ? id : undefined, onClick: () => setPopup(open ? null : 'dialog'),
          }
      return h('span', { className: 'dsh-pp-anchor', 'data-composer-stat': 'activity', style: origin },
        h('style', null, css),
        h(compact ? 'span' : 'button', {
          ...control, ref: trigger, className: 'dsh-pp-pill', 'aria-label': accessible,
          onMouseEnter: showFull, onFocus: showFull,
          onMouseLeave: () => { if (popup === 'tooltip') dismiss() },
          onBlur: () => { if (popup === 'tooltip') dismiss() },
        }, h(Gauge),
        !compact && h('span', { className: 'dsh-pp-counts' }, counts, sep),
        h('span', { className: 'dsh-pp-rates' },
          tps && h('span', { className: 'dsh-pp-long' }, tps),
          tps && h('span', { className: 'dsh-pp-short' }, measured ? decode : tps),
          tps && sep,
          h('span', { 'data-stat': 'pp' }, reading))),
        popup === 'tooltip' && h(Popup, { trigger, id, origin, dismiss }, text),
        open && h(Popup, { trigger, id, origin, title, hint, dismiss },
          h('div', { className: 'dsh-pp-heading' }, h('span', null, h(Gauge), title), h('span', null, counts)),
          h('dl', { 'data-session-stats-details': true },
            stats.llmMs > 0 && row(t('stats.dialog.llmTime'), duration(stats.llmMs, t)),
            stats.toolMs > 0 && row(t('stats.dialog.toolTime'), duration(stats.toolMs, t)),
            stats.ttftSteps > 0 && row(t('stats.dialog.ttft'), duration(stats.ttftMs / stats.ttftSteps, t)),
            tps && row(t('stats.dialog.speed'), tps),
            row(pp('name'), measured ? value : pp('missing'), hint)),
          !measured && h('p', { className: 'dsh-pp-note' }, hint)))
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        const dictionaries = Object.fromEntries(Object.entries(labels).map(([lang, dict]) => [lang, { ...labels.en, ...dict }]))
        ctx.effect(() => ctx.locale.register(ns, dictionaries))
        const pp = ctx.locale.bind(ns)
        const chatSettings = ctx.configForms.get('ui-chat')
        ctx.slots.inject(dock, () => {
          const original = ctx.slots.entries(dock).find(entry =>
            entry.options.id === 'activity' && entry.registrant === '@deepseek-ai/dsh-client-ui-chat')
          // Share Chat's live performance preference when the original is present.
          // The accepted settings snapshot also covers late Chat activation.
          const inject = original?.inject ?? (() => ({ hooks: { performanceUsage: chatSettings } }))
          function PrefillActivity(props) {
            const mode = props.usePerformanceUsage(s => typeof s === 'string' ? s : s.value?.performanceUsage)
            const stats = props.useProjection('sessionStats')
            const rate = props.useProjection('prefillPerformance')
            if (!stats || rate === undefined) return original ? h(original.component, props) : null
            if (!stats.steps && !stats.decodeMs) return null
            const compact = mode === 'compact'
            return h(Activity, {
              key: props.sessionId + (compact ? '/compact' : '/detailed'),
              stats, rate, compact, t: props.t, pp, language: ctx.locale.getSnapshot().active,
            })
          }
          return ctx.slots.register({
            name: dock, id: 'activity', order: 0, priority: -1, locale: 'chat', inject,
          }, PrefillActivity)
        })
      },
    }
  },
})
