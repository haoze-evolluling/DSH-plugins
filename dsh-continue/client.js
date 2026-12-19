window.__ModuleLoader__.load({
  id: '@haoze-evolluling/dsh-continue',

  factory: (require) => {
    const NS = 'continue.menu'

    const COMMAND = 'continue'

    const PATCHED = Symbol.for('@haoze-evolluling/dsh-continue/menu-row')

    const en = { label: 'Continue', description: 'Resume the interrupted task' }

    const zh = { label: '继续', description: '继续上次被中断的任务' }

    const PLAY_SYMBOL = 'dsw-icon-play-outline-regular'

    const PLAY_ARTWORK = {
      ring: 'M8 14.5C11.5899 14.5 14.5 11.5899 14.5 8C14.5 4.41015 11.5899 1.5 8 1.5C4.41015 1.5 1.5 4.41015 1.5 8C1.5 11.5899 4.41015 14.5 8 14.5Z',
      triangle: 'M10.3329 7.91346C10.3996 7.95195 10.3996 8.04818 10.3329 8.08667L6.78304 10.1362C6.71638 10.1747 6.63304 10.1266 6.63304 10.0496L6.63304 5.95055C6.63304 5.87357 6.71638 5.82546 6.78304 5.86395L10.3329 7.91346Z',
    }

    function playGlyph() {
      try {
        const primitives = require('@deepseek-ai/dsh-client-ui-primitives')
        if (typeof primitives.IconPlayOutlineRegular === 'function') return primitives.IconPlayOutlineRegular
      } catch {
      }
      const React = require('react')
      const draw = (props) => React.createElement('path', { stroke: 'currentColor', strokeWidth: 1, vectorEffect: 'non-scaling-stroke', ...props })
      return ({ size = 16, className }) => React.createElement(
        'svg',
        { width: size, height: size, className, viewBox: '0 0 16 16', fill: 'none', 'data-icon': PLAY_SYMBOL, 'aria-hidden': 'true' },
        draw({ d: PLAY_ARTWORK.ring }),
        draw({ d: PLAY_ARTWORK.triangle }),
      )
    }

    function builderOwner(service) {
      let proto = Object.getPrototypeOf(service)
      while (proto !== null) {
        if (Object.hasOwn(proto, 'candidates')) return proto
        proto = Object.getPrototypeOf(proto)
      }
      return undefined
    }

    function namesRow(query, label) {
      const title = label.toLowerCase()
      return query.split(/\s+/u).every(term => title.includes(term))
    }

    return {
      name: 'continue-menu',

      inject: ['commandUi', 'locale'],

      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'continue: menu copy')

        const t = ctx.locale.bind(NS)
        const owner = builderOwner(ctx.commandUi)
        if (owner === undefined) return
        const installed = owner.candidates
        const base = installed[PATCHED] ?? installed
        const icon = playGlyph()

        const candidates = async function candidates(session, req) {
          const rows = await base.call(this, session, req)
          if (!Array.isArray(rows)) return rows
          const face = {
            label: t('label'),
            description: t('description'),
            icon,
          }
          let painted = false
          const next = rows.map((row) => {
            if (row === null || typeof row !== 'object' || row.name !== COMMAND) return row
            painted = true
            return { ...row, ...face }
          })
          if (painted) return next
          const query = typeof req?.query === 'string' ? req.query.trim().toLowerCase() : ''
          if (query === '' || !namesRow(query, face.label)) return next
          let listed = false
          try {
            const all = await base.call(this, session, { ...req, query: '' })
            listed = Array.isArray(all) && all.some(row => row?.name === COMMAND)
          } catch {
            listed = false
          }
          if (listed) next.push({ name: COMMAND, ...face })
          return next
        }
        candidates[PATCHED] = base

        ctx.effect(() => {
          owner.candidates = candidates
          return () => {
            if (owner.candidates === candidates) owner.candidates = base
          }
        }, 'continue: menu row')
      },
    }
  },
})