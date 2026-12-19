window.__ModuleLoader__.load({
  id: '@haoze-evolluling/dsh-rollback',

  meta: () => ({
    stylesheets: {
      'client/rollback.css': {
        text: () => `
.dshx-rb-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(28px + var(--dsh-content-font-delta, 0px));
  height: calc(28px + var(--dsh-content-font-delta, 0px));
  padding: 6px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
}

.dshx-rb-action svg {
  flex: none;
  width: calc(15px + var(--dsh-content-font-delta, 0px));
  height: calc(15px + var(--dsh-content-font-delta, 0px));
}

[data-clock='end'] .dshx-rb-action svg {
  width: calc(16px + var(--dsh-content-font-delta, 0px));
  height: calc(16px + var(--dsh-content-font-delta, 0px));
}

@media (hover: hover) {
  .dshx-rb-action:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}

.dshx-rb-action[data-unavailable] {
  cursor: default;
  opacity: 0.4;
}

@media (hover: hover) {
  .dshx-rb-action[data-unavailable]:hover {
    background: transparent;
    color: var(--dsw-alias-label-tertiary);
  }
}

.dshx-rb-row {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: calc(28px + var(--dsh-content-font-delta, 0px));
}

.dshx-rb-question {
  margin-right: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: calc(20px + var(--dsh-content-font-delta, 0px));
  white-space: nowrap;
}

.dshx-rb-answer {
  padding: 2px 6px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: calc(20px + var(--dsh-content-font-delta, 0px));
  white-space: nowrap;
  cursor: pointer;
}

.dshx-rb-answer[data-secondary] {
  color: var(--dsw-alias-label-tertiary);
}

@media (hover: hover) {
  .dshx-rb-answer:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}

.dshx-rb-status {
  color: var(--dsw-alias-label-tertiary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: calc(20px + var(--dsh-content-font-delta, 0px));
  white-space: nowrap;
}

.dshx-rb-status[data-failed] {
  color: var(--dsw-alias-state-error-primary);
}

.dshx-rb-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
`,
      },
    },
  }),

  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'rollback'

    const EN = {
      rollback: 'Roll back to here',
      rollbackConfirm: 'Roll back conversation?',
      rollbackConfirmAction: 'Roll back',
      rollbackReplyConfirm: 'Roll back this reply?',
      rollbackRestartConfirm: 'Roll back this first message?',
      rollbackDraftNote: 'Your message returns to the input box.',
      rollbackUnverified: 'There is nothing verified to roll back to here.',
      rollbackFailed: 'The conversation could not be rolled back.',
      rollbackBusy: 'Rolling back…',
      rollbackWarnDraftLost: 'Rolled back, but your message did not return to the input box.',
      rollbackWarnDraftBusy: 'Rolled back, but the input box was busy, so your message did not return.',
      rollbackWarnArchive: 'Rolled back, but the previous session was not archived; both remain in the list.',
    }

    const ZH = {
      rollback: '回退到此处之前',
      rollbackConfirm: '回退这段对话？',
      rollbackConfirmAction: '回退',
      rollbackReplyConfirm: '回退这条回复？',
      rollbackRestartConfirm: '回退这条首句消息？',
      rollbackDraftNote: '这句话会放回输入框。',
      rollbackUnverified: '这里没有可核实的回退位置。',
      rollbackFailed: '无法回退这段对话。',
      rollbackBusy: '正在回退…',
      rollbackWarnDraftLost: '已回退，但这句原文没能放回输入框。',
      rollbackWarnDraftBusy: '已回退，但输入框当时不可用，原文没能放回。',
      rollbackWarnArchive: '已回退，但原会话没能归档，两个会话都还在列表里。',
    }

    const FAILURE_TIMEOUT_MS = 8000

    const messageIndexes = new WeakMap()

    function textOf(content) {
      if (!Array.isArray(content)) return ''
      let text = ''
      for (const block of content) {
        if (block === null || typeof block !== 'object') continue
        if (block.type === 'text' && typeof block.text === 'string') text += block.text
      }
      return text
    }

    function messageIndexOf(snapshot) {
      const nodes = snapshot.nodes.values()
      const cached = messageIndexes.get(nodes)
      if (cached !== undefined) return cached
      const located = []
      for (const node of nodes) {
        const location = node.location
        if (location === undefined) continue
        if (location.kind !== 'turn' && location.kind !== 'step') continue
        const turn = location.turn
        if (node.kind === 'user') {
          const { messageId, seq } = node.data
          if (messageId === undefined) continue
          located.push({ messageId, role: 'user', seq, turn, text: textOf(node.data.content) })
        } else if (node.kind === 'assistant-step') {
          const finalNode = node.data.finalNode
          if (finalNode === undefined || finalNode.messageId === undefined) continue
          located.push({ messageId: finalNode.messageId, role: 'assistant', seq: finalNode.seq, turn })
        }
      }
      const earliestUser = new Map()
      const openingText = new Map()
      const index = new Map()
      for (const entry of located) {
        if (entry.role !== 'user') continue
        const seen = earliestUser.get(entry.turn.turn)
        if (seen === undefined || entry.seq < seen) {
          earliestUser.set(entry.turn.turn, entry.seq)
          openingText.set(entry.turn.turn, entry.text)
        }
      }
      for (const entry of located) {
        index.set(entry.messageId, {
          ...entry,
          opensTurn: entry.role === 'user' && earliestUser.get(entry.turn.turn) === entry.seq,
          draft: entry.role === 'user' ? entry.text : (openingText.get(entry.turn.turn) ?? ''),
        })
      }
      messageIndexes.set(nodes, index)
      return index
    }

    const turnEndIndexes = new WeakMap()

    function turnEndSeqs(snapshot) {
      const { timeline } = snapshot
      const cached = turnEndIndexes.get(timeline)
      if (cached !== undefined) return cached
      const found = []
      for (const turn of timeline.turns.values()) {
        if (turn.end !== undefined) found.push(turn.end.seq)
      }
      found.sort((left, right) => left - right)
      turnEndIndexes.set(timeline, found)
      return found
    }

    function previousTurnEnd(snapshot, limit) {
      const seqs = turnEndSeqs(snapshot)
      let low = 0
      let high = seqs.length - 1
      let found
      while (low <= high) {
        const middle = (low + high) >> 1
        if (seqs[middle] < limit) {
          found = seqs[middle]
          low = middle + 1
        } else {
          high = middle - 1
        }
      }
      return found
    }

    function cutBefore(snapshot, messageId) {
      const entry = messageIndexOf(snapshot).get(messageId)
      if (entry === undefined) return ''
      if (entry.turn.status === 'open') return ''
      if (entry.opensTurn) {
        const start = entry.turn.start
        const previous = previousTurnEnd(snapshot, start === undefined ? entry.seq : start.seq)
        if (previous !== undefined) return `turn:${previous}`
        return openingTurn(snapshot, entry.turn) ? 'restart' : ''
      }
      return entry.seq > 0 ? `message:${entry.seq - 1}` : ''
    }

    function openingTurn(snapshot, turn) {
      const first = snapshot.timeline.turnOrder[0]
      return first !== undefined && first === turn.turn && turn.turn === 1
    }

    function workspaceOf(ctx, sessionId) {
      const workspaces = ctx.get('workspaces')
      if (workspaces === undefined) return undefined
      const snapshot = workspaces.list.getSnapshot()
      if (snapshot.phase !== 'ready') return undefined
      for (const workspace of snapshot.items) {
        if (workspace.sessionIds.includes(sessionId)) return workspace.workspaceId
      }
      return undefined
    }

    function seedDraft(ctx, sessionId, prompt) {
      if (prompt === '') return undefined
      const conversation = ctx.get('conversation')
      const binding = ctx.sessions.binding(sessionId)
      if (conversation === undefined || binding === undefined) {
        console.warn('dsh-rollback: draft restore skipped, no live Session binding')
        return 'rollbackWarnDraftLost'
      }
      try {
        const result = conversation.input.requestDraftInitialization(binding, {
          prompt,
          whenDraftExists: 'replace',
        })
        if (result !== 'applied') {
          console.warn(`dsh-rollback: draft restore ${result}`)
          return result === 'blocked' ? 'rollbackWarnDraftBusy' : 'rollbackWarnDraftLost'
        }
        return undefined
      } catch (reason) {
        console.warn('dsh-rollback: draft restore failed:', reason)
        return 'rollbackWarnDraftLost'
      }
    }

    function retireSource(ctx, sessionId) {
      return ctx.uiWorkspace.archiveSession(sessionId).then(() => undefined, (reason) => {
        console.warn('dsh-rollback: source archive skipped:', reason)
        return 'rollbackWarnArchive'
      })
    }

    async function rollbackConversation(ctx, request) {
      const { sessionId, projection, prompt } = request
      const workspaceId = workspaceOf(ctx, sessionId)
      const childId = projection === 'restart'
        ? await ctx.sessions.create({ workspaceId: requiredWorkspace(workspaceId) })
        : await ctx.uiWorkspace.forkSession(sessionId, undefined, { atSeq: cutSeqOf(projection) })
      ctx.uiWorkspace.openSession(childId)
      const warnings = [seedDraft(ctx, childId, prompt)]
      warnings.push(await retireSource(ctx, sessionId))
      return { sessionId: childId, warnings: warnings.filter(key => key !== undefined) }
    }

    function requiredWorkspace(workspaceId) {
      if (workspaceId !== undefined) return workspaceId
      throw new Error('rollback: the Session belongs to no known Workspace')
    }

    function announceWarnings(ctx, childId, warnings) {
      if (warnings.length === 0) return
      const conversation = ctx.get('conversation')
      const binding = ctx.sessions.binding(childId)
      if (conversation === undefined || binding === undefined) return
      try {
        const t = ctx.locale.bind(NS)
        conversation.input.for(binding.ctx).notify('error', warnings.map(key => t(key)).join(' '))
      } catch (reason) {
        console.warn('dsh-rollback: warnings could not be shown:', reason)
      }
    }

    function cutSeqOf(projection) {
      const match = /^(?:turn|message):(\d+)$/u.exec(projection)
      if (match === null) throw new Error(`rollback: malformed cut ${JSON.stringify(projection)}`)
      return Number(match[1])
    }

    function RollbackIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('g', { transform: 'translate(16 0) scale(-1 1)' },
          h('path', {
            'vector-effect': 'non-scaling-stroke',
            d: 'M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5C9.9001 1.5 11.7001 2.3 13.0001 3.6L14.5001 5.1',
          }),
          h('path', {
            'vector-effect': 'non-scaling-stroke',
            d: 'M14.4999 1.5V5.1H10.8999',
          }),
        ),
      )
    }

    function createRollbackAction(ctx) {
      function RollbackAction(props) {
        const { messageId, t, sessionId, useChat, useAccess } = props
        const allowed = useAccess('session/fork')
        const projection = useChat(snapshot => cutBefore(snapshot, messageId))
        const draft = useChat(snapshot => messageIndexOf(snapshot).get(messageId)?.draft ?? '')
        const [phase, setPhase] = React.useState('idle')
        const triggerRef = React.useRef(null)
        const primaryRef = React.useRef(null)
        const previousPhase = React.useRef('idle')
        const uid = React.useId()
        const reasonId = `${uid}-reason`
        const questionId = `${uid}-question`

        const keepsPrompt = projection.startsWith('message:')
        const restarts = projection === 'restart'
        const unavailable = projection === ''
        const busy = phase === 'busy'

        const rollback = React.useCallback(() => {
          if (unavailable || busy) return
          setPhase('busy')
          rollbackConversation(ctx, { sessionId, projection, prompt: draft })
            .then(({ sessionId: childId, warnings }) => { announceWarnings(ctx, childId, warnings) })
            .catch(() => { setPhase('failed') })
        }, [draft, projection, unavailable, busy, sessionId])

        React.useEffect(() => {
          const previous = previousPhase.current
          previousPhase.current = phase
          if (previous === phase) return
          if (phase === 'confirm') primaryRef.current?.focus()
          else triggerRef.current?.focus()
        }, [phase])

        React.useEffect(() => {
          if (phase !== 'failed') return undefined
          const timer = setTimeout(() => { setPhase('idle') }, FAILURE_TIMEOUT_MS)
          return () => { clearTimeout(timer) }
        }, [phase])

        if (!allowed) return null

        const trigger = (inert) => h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'dshx-rb-action',
          'aria-label': t('rollback'),
          'aria-disabled': inert || undefined,
          'aria-describedby': unavailable ? reasonId : undefined,
          'data-unavailable': inert || undefined,
          title: unavailable ? t('rollbackUnverified') : t('rollback'),
          onClick: inert ? undefined : () => { setPhase('confirm') },
        }, h(RollbackIcon))

        if (phase === 'busy' || phase === 'failed') {
          return h('span', { className: 'dshx-rb-row', 'data-action-ongoing': '' },
            trigger(true),
            h('span', {
              className: 'dshx-rb-status',
              role: 'status',
              'data-failed': phase === 'failed' || undefined,
            }, t(phase === 'failed' ? 'rollbackFailed' : 'rollbackBusy')),
          )
        }

        if (phase === 'confirm') {
          return h('span', {
            className: 'dshx-rb-row',
            role: 'group',
            'aria-labelledby': questionId,
            'data-action-ongoing': '',
            onKeyDown: (event) => {
              if (event.key !== 'Escape') return
              event.stopPropagation()
              setPhase('idle')
            },
          },
            h('span', { id: questionId, className: 'dshx-rb-question' },
              t(restarts ? 'rollbackRestartConfirm' : keepsPrompt ? 'rollbackReplyConfirm' : 'rollbackConfirm')),
            h('button', {
              ref: primaryRef,
              type: 'button',
              className: 'dshx-rb-answer',
              title: t('rollbackDraftNote'),
              onClick: rollback,
            }, t('rollbackConfirmAction')),
            h('button', {
              type: 'button',
              className: 'dshx-rb-answer',
              'data-secondary': '',
              onClick: () => { setPhase('idle') },
            }, t('cancel')),
          )
        }

        return h(React.Fragment, null,
          trigger(unavailable),
          unavailable
            ? h('span', { id: reasonId, className: 'dshx-rb-hidden' }, t('rollbackUnverified'))
            : null,
        )
      }
      return RollbackAction
    }

    const cuts = {
      textOf,
      messageIndexOf,
      turnEndSeqs,
      previousTurnEnd,
      cutBefore,
      openingTurn,
      cutSeqOf,
      seedDraft,
      rollbackConversation,
      announceWarnings,
    }

    return {
      cuts,

      inject: ['slots', 'locale', 'uiWorkspace', 'sessions', 'workspaces', 'conversation'],

      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, { en: EN, zh: ZH }),
          'rollback: locale dictionaries',
        )

        const RollbackAction = createRollbackAction(ctx)

        for (const slot of ['conversation.chat.user-actions', 'conversation.chat.assistant-actions']) {
          ctx.slots.inject(slot, () => ctx.slots.register({
            name: slot,
            id: 'rollback',
            order: 15,
            locale: NS,
          }, RollbackAction))
        }
      },
    }
  },
})