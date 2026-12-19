import { randomUUID } from 'node:crypto'

export const name = 'continue'
export const inject = ['commands']

const CONTINUE_PROMPT = 'The app was quit while you were working. Please continue from where you left off.'

const SOURCE_KIND = 'continue'

const USAGE = '/continue takes no arguments'

function continueMessage() {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: CONTINUE_PROMPT }],
    source: { kind: SOURCE_KIND },
  }
}

function executeContinue(invocation) {
  if (invocation.rawInput.trim() !== '') return { kind: 'error', text: USAGE }
  if (invocation.signal.aborted) return { kind: 'error', text: '/continue cancelled.' }
  if (invocation.agent.status !== 'idle') {
    return {
      kind: 'error',
      text: '/continue is unavailable while the agent is working: the continuation would only queue behind the current turn.',
    }
  }
  invocation.agent.followup(continueMessage())
  return { kind: 'success' }
}

export function apply(ctx) {
  ctx.effect(() => ctx.commands.register({
    definitionId: 'continue',
    name: 'continue',
    description: 'Resume the interrupted task',
    handler: executeContinue,
  }), 'continue: /continue lifecycle')
}