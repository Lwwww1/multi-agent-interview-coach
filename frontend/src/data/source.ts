const source = import.meta.env.VITE_ECHO_DATA_SOURCE ?? 'demo'

if (source !== 'demo' && source !== 'http') throw new Error('VITE_ECHO_DATA_SOURCE must be demo or http')

export const usesHttp = source === 'http'

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback
}
