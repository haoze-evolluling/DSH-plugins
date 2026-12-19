const registrations = []
globalThis.window = {
  __ModuleLoader__: {
    load(registration) {
      registrations.push(registration)
    },
  },
}

await import(new URL('../client.js', import.meta.url).href)

if (registrations.length !== 1) throw new Error(`expected one registration, got ${registrations.length}`)
const registration = registrations[0]
if (registration.id !== '@haoze-evolluling/dsh-rollback') throw new Error(`unexpected module id ${registration.id}`)

const React = {
  createElement: () => null,
}
const { cuts } = registration.factory(() => React)
for (const name of ['cutBefore', 'cutSeqOf', 'messageIndexOf', 'seedDraft']) {
  if (typeof cuts?.[name] !== 'function') throw new Error(`the bundle does not expose cuts.${name}`)
}

function turn(number, start, end) {
  return {
    turn: number,
    start: start === undefined ? undefined : { type: 'turn/start', seq: start, data: { turn: number } },
    end: end === undefined ? undefined : { type: 'turn/end', seq: end, data: { turn: number } },
    status: end === undefined ? 'open' : 'closed',
    steps: [],
  }
}

function snapshot(turns, users, assistants) {
  const byTurn = new Map(turns.map(value => [value.turn, value]))
  const nodes = new Map()
  for (const [messageId, seq, turnNumber, text] of users) {
    nodes.set(messageId, {
      kind: 'user',
      data: { messageId, seq, content: text === undefined ? [] : [{ type: 'text', text }] },
      location: { kind: 'step', turn: byTurn.get(turnNumber), step: { turn: turnNumber, step: 1 } },
    })
  }
  for (const [messageId, seq, turnNumber] of assistants) {
    nodes.set(messageId, {
      kind: 'assistant-step',
      data: { finalNode: { messageId, seq } },
      location: { kind: 'step', turn: byTurn.get(turnNumber), step: { turn: turnNumber, step: 1 } },
    })
  }
  const values = [...nodes.values()]
  return { nodes: { values: () => values }, timeline: { turnOrder: turns.map(t => t.turn), turns: byTurn } }
}

const control = snapshot(
  [turn(1, 4, 20), turn(2, 22, 28)],
  [['u1', 8, 1, '只回复A'], ['u2', 25, 2, '再补充一句 B']],
  [['a1', 12, 1], ['a2', 26, 2]],
)

const opening = snapshot(
  [turn(1, 4, 20)],
  [['u1', 8, 1, '你好']],
  [['a1', 12, 1]],
)

const windowed = snapshot(
  [turn(4, 40, 60), turn(5, 64, 80)],
  [['u4', 44, 4, '第四轮'], ['u5', 66, 5, '第五轮']],
  [['a4', 50, 4], ['a5', 70, 5]],
)

const generating = snapshot(
  [turn(1, 4, 20), turn(2, 22)],
  [['u1', 8, 1, '只回复A'], ['u2', 25, 2, '再补充一句 B']],
  [['a1', 12, 1], ['a2', 26, 2]],
)

let failed = 0
for (const [label, view, messageId, expected] of [
  ['opening prompt restarts the conversation', opening, 'u1', 'restart'],
  ['first reply keeps its prompt', opening, 'a1', 'message:11'],
  ['second prompt cuts at the finished turn', control, 'u2', 'turn:20'],
  ['first prompt of a longer session restarts', control, 'u1', 'restart'],
  ['second reply keeps its prompt', control, 'a2', 'message:25'],
  ['windowed prompt cuts at its predecessor', windowed, 'u5', 'turn:60'],
  ['windowed first loaded prompt stays unverified', windowed, 'u4', ''],
  ['generating prompt is unavailable', generating, 'u2', ''],
  ['generating reply is unavailable', generating, 'a2', ''],
]) {
  const actual = cuts.cutBefore(view, messageId)
  const ok = actual === expected
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}

for (const [label, view, messageId, expected] of [
  ['opening prompt restores itself', opening, 'u1', '你好'],
  ['first reply restores its prompt', opening, 'a1', '你好'],
  ['second reply restores its own prompt', control, 'a2', '再补充一句 B'],
]) {
  const actual = cuts.messageIndexOf(view).get(messageId)?.draft
  const ok = actual === expected
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}

for (const [label, projection, expected] of [
  ['turn cut', 'turn:20', 20],
  ['message cut', 'message:11', 11],
]) {
  const actual = cuts.cutSeqOf(projection)
  const ok = actual === expected
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}: expected ${expected}, got ${actual}`)
}
for (const label of ['restart', '', 'nonsense']) {
  let threw = false
  try { cuts.cutSeqOf(label) } catch { threw = true }
  if (!threw) failed += 1
  console.log(`${threw ? 'ok  ' : 'FAIL'}  cutSeqOf rejects ${JSON.stringify(label)}`)
}

for (const [label, view, messageId, admittedAt] of [
  ['control second prompt', control, 'u2', 21],
  ['opening prompt', opening, 'u1', 3],
]) {
  const actual = cuts.cutBefore(view, messageId)
  const namesQueue = actual === `turn:${admittedAt}`
  if (namesQueue) failed += 1
  console.log(`${namesQueue ? 'FAIL' : 'ok  '}  ${label}: cut ${JSON.stringify(actual)} does not cut at queue seq ${admittedAt}`)
}

{
  const reusable = snapshot(
    [turn(1, 4, 20)],
    [['u1', 8, 1, '你好']],
    [['a1', 12, 1]],
  )
  const base = reusable.nodes.values()
  let scans = 0
  const tracked = new Proxy(base, {
    get(target, key, receiver) {
      if (key === Symbol.iterator) scans += 1
      return Reflect.get(target, key, receiver)
    },
  })
  const first = { ...reusable, nodes: { values: () => tracked } }
  cuts.messageIndexOf(first)
  cuts.messageIndexOf({ ...first })
  const cached = scans === 1
  if (!cached) failed += 1
  console.log(`${cached ? 'ok  ' : 'FAIL'}  messageIndex is scanned once across publications: ${scans} scan(s)`)

  const draft = cuts.messageIndexOf({ ...first }).get('a1')?.draft
  const draftOk = draft === '你好'
  if (!draftOk) failed += 1
  console.log(`${draftOk ? 'ok  ' : 'FAIL'}  republished snapshot still restores its prompt: expected "你好", got ${JSON.stringify(draft)}`)
}

{
  const before = snapshot(
    [turn(1, 4, 20)],
    [['u1', 8, 1, '你好']],
    [['a1', 12, 1]],
  )
  const after = snapshot(
    [turn(1, 4, 20)],
    [['u1', 8, 1, '你好']],
    [['a1', 12, 1], ['a2', 14, 1]],
  )
  cuts.messageIndexOf(before)
  const found = cuts.messageIndexOf(after).has('a2')
  if (!found) failed += 1
  console.log(`${found ? 'ok  ' : 'FAIL'}  a new Node set rebuilds the index`)
}

for (const [label, ctx, expected] of [
  ['no binding reports the lost draft', { get: () => undefined, sessions: { binding: () => undefined } }, 'rollbackWarnDraftLost'],
  ['blocked draft reports the busy composer', {
    get: () => ({ input: { requestDraftInitialization: () => 'blocked' } }),
    sessions: { binding: () => ({}) },
  }, 'rollbackWarnDraftBusy'],
  ['throwing draft reports the lost draft', {
    get: () => ({ input: { requestDraftInitialization: () => { throw new Error('boom') } } }),
    sessions: { binding: () => ({}) },
  }, 'rollbackWarnDraftLost'],
  ['applied draft reports no warning', {
    get: () => ({ input: { requestDraftInitialization: () => 'applied' } }),
    sessions: { binding: () => ({}) },
  }, undefined],
  ['empty prompt reports no warning',
    { get: () => { throw new Error('must not be reached') }, sessions: { binding: () => undefined } }, undefined],
]) {
  const actual = cuts.seedDraft(ctx, 'child', label.startsWith('empty') ? '' : '原话')
  const ok = actual === expected
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}

{
  const notices = []
  const notified = []
  const conversation = {
    input: {
      requestDraftInitialization: () => 'blocked',
      for: (actx) => ({ notify: (level, text) => { notices.push(actx); notified.push([level, text]) } }),
    },
  }
  const workspaces = { list: { getSnapshot: () => ({ phase: 'ready', items: [] }) } }
  const ctx = {
    get: (name) => name === 'conversation' ? conversation : name === 'workspaces' ? workspaces : undefined,
    sessions: { binding: () => ({ ctx: 'child-scope' }), create: async () => 'child' },
    uiWorkspace: {
      forkSession: async () => 'child',
      openSession: () => {},
      archiveSession: async () => { throw new Error('still running') },
    },
    locale: { bind: () => key => `t:${key}` },
  }
  const result = await cuts.rollbackConversation(ctx, { sessionId: 'src', projection: 'turn:20', prompt: '原话' })
  const shapeOk = result.sessionId === 'child' && result.warnings.length === 2
  if (!shapeOk) failed += 1
  console.log(`${shapeOk ? 'ok  ' : 'FAIL'}  rollback reports both warnings: ${JSON.stringify(result)}`)

  cuts.announceWarnings(ctx, result.sessionId, result.warnings)
  const shown = notified.length === 1 && notified[0][0] === 'error'
    && result.warnings.every(key => notified[0][1].includes(key))
  if (!shown) failed += 1
  console.log(`${shown ? 'ok  ' : 'FAIL'}  warnings reach the opened composer: ${JSON.stringify(notified)}`)

  const addressed = notices.length === 1 && notices[0] === 'child-scope'
  if (!addressed) failed += 1
  console.log(`${addressed ? 'ok  ' : 'FAIL'}  the notice is addressed to the opened Session: ${JSON.stringify(notices)}`)

  notified.length = 0
  cuts.announceWarnings(ctx, 'child', [])
  const silent = notified.length === 0
  if (!silent) failed += 1
  console.log(`${silent ? 'ok  ' : 'FAIL'}  a clean rollback raises no notice`)
}

console.log(failed === 0 ? 'ALL CHECKS PASSED' : `${failed} CHECK(S) FAILED`)
process.exitCode = failed === 0 ? 0 : 1