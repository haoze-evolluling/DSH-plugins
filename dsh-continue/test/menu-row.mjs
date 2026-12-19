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
if (registration.id !== '@haoze-evolluling/dsh-continue') throw new Error(`unexpected module id ${registration.id}`)

function moduleTable({ primitives } = {}) {
  const drawn = []
  const React = {
    createElement(type, props, ...children) {
      drawn.push({ type, props, children })
      return { type, props, children }
    },
  }
  return {
    drawn,
    require(spec) {
      if (spec === 'react') return React
      if (spec === '@deepseek-ai/dsh-client-ui-primitives' && primitives !== undefined) return primitives
      throw new Error(`client-modules: require("${spec}") missed the module table`)
    },
  }
}

function SharedPlayIcon({ size = 16, className }) {
  return { type: 'shared-play', props: { size, className } }
}

const table = moduleTable({ primitives: { IconPlayOutlineRegular: SharedPlayIcon } })
const plugin = registration.factory(table.require)
if (plugin.name !== 'continue-menu') throw new Error(`unexpected plugin name ${plugin.name}`)
if (plugin.inject.join(',') !== 'commandUi,locale') throw new Error(`unexpected inject ${plugin.inject}`)

class HostCommandRuntime {
  async candidates(_session, req) {
    const rows = [
      { name: 'compact', label: 'Compact', description: 'Compact older conversation history' },
      { name: 'continue', description: 'Resume the interrupted task' },
    ]
    return req.query === '' ? rows : rows.filter(row => row.name.includes(req.query))
  }
}

const LABELS = {
  zh: { label: '继续', description: '继续上次被中断的任务' },
  en: { label: 'Continue', description: 'Resume the interrupted task' },
}

function seat(language, instance) {
  const state = { language, dicts: undefined }
  const disposers = []
  const ctx = {
    locale: {
      register(ns, dicts) {
        if (ns !== 'continue.menu') throw new Error(`unexpected namespace ${ns}`)
        if (state.dicts !== undefined) throw new Error('the namespace was registered twice')
        state.dicts = dicts
        return () => { state.dicts = undefined }
      },
      bind: () => (key) => {
        if (state.dicts === undefined) throw new Error('the dictionary was disposed while in use')
        return state.dicts[state.language][key]
      },
    },
    commandUi: instance,
    effect(fn) {
      const dispose = fn()
      disposers.push(dispose)
      return dispose
    },
  }
  return { state, ctx, dispose() { for (const dispose of disposers.splice(0).reverse()) dispose() } }
}

async function continueRow(instance, query) {
  const rows = await instance.candidates({}, { query, position: 'leading' })
  return rows.find(row => row.name === 'continue')
}

const instance = new HostCommandRuntime()
const hostMethod = instance.candidates

const zh = seat('zh', instance)
plugin.apply(zh.ctx)

const zhRow = await continueRow(instance, '')
if (zhRow.label !== '继续') throw new Error(`zh label is ${zhRow.label}`)
if (zhRow.description !== '继续上次被中断的任务') throw new Error(`zh description is ${zhRow.description}`)
if (zhRow.icon !== SharedPlayIcon) throw new Error('the row did not adopt the shared play glyph')
const compactRow = (await instance.candidates({}, { query: '', position: 'leading' })).find(row => row.name === 'compact')
if (compactRow.label !== 'Compact' || compactRow.description !== 'Compact older conversation history') {
  throw new Error('an unrelated row was repainted')
}
if (compactRow.icon !== undefined) throw new Error('an unrelated row gained a glyph')

const typed = await continueRow(instance, '继续')
if (typed?.label !== '继续') throw new Error('the translated title did not find its row')
if (typed.icon !== SharedPlayIcon) throw new Error('the row appended for a translated query lost its glyph')

const foreign = await instance.candidates({}, { query: 'comp', position: 'leading' })
if (foreign.length !== 1 || foreign[0].name !== 'compact') throw new Error('the wrapper answered a foreign query')

zh.state.language = 'en'
if ((await continueRow(instance, '')).label !== 'Continue') throw new Error('the language switch did not repaint the row')

const reload = seat('en', instance)
plugin.apply(reload.ctx)
if (instance.candidates === hostMethod) throw new Error('the reload installed nothing')
const outerWrapper = instance.candidates
if ((await continueRow(instance, '')).label !== 'Continue') throw new Error('the reload stopped painting the row')

zh.dispose()
if (instance.candidates !== outerWrapper) throw new Error('a stale disposer clobbered the newer wrapper')
if ((await continueRow(instance, '')).label !== 'Continue') throw new Error('the surviving wrapper stopped painting')

reload.dispose()
if (instance.candidates !== hostMethod) throw new Error('the last disposer did not restore the Host method')
if ((await continueRow(instance, '')).label !== undefined) throw new Error('the restored Host method still paints the row')

class RenamedRuntime {
  async commandRows() { return [{ name: 'continue' }] }
}
const renamed = new RenamedRuntime()
plugin.apply(seat('zh', renamed).ctx)
if ('candidates' in renamed) throw new Error('a renamed builder was patched anyway')

const localTable = moduleTable()
const localPlugin = registration.factory(localTable.require)
const localInstance = new HostCommandRuntime()
localPlugin.apply(seat('zh', localInstance).ctx)
const localRow = await continueRow(localInstance, '')
if (typeof localRow.icon !== 'function') throw new Error('the local fallback drew no glyph')
const drawing = localRow.icon({ size: 14, className: 'glyph' })
if (drawing.type !== 'svg') throw new Error(`the local glyph drew ${drawing.type}`)
if (drawing.props.width !== 14 || drawing.props.height !== 14) throw new Error(`the local glyph ignored its size: ${JSON.stringify(drawing.props)}`)
if (drawing.props['data-icon'] !== 'dsw-icon-play-outline-regular') {
  throw new Error(`the local glyph does not ride the theme symbol: ${drawing.props['data-icon']}`)
}
if (drawing.children.length !== 2) throw new Error(`the local glyph drew ${drawing.children.length} paths, not 2`)
for (const path of drawing.children) {
  if (path.type !== 'path' || typeof path.props.d !== 'string' || path.props.d === '') throw new Error('a local glyph path is empty')
  if (path.props.stroke !== 'currentColor') throw new Error('a local glyph path does not inherit the menu colour')
}

console.log('client.js: all menu-row checks passed')