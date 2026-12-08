import type {
  GlobalResourceSearchResult,
  ParsedGlobalResourceSearchQuery,
} from '../services/globalResourceSearchRepository'

export interface SearchConversationMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  attachment?: { fileName: string; previewUrl?: string }
  result?: GlobalResourceSearchResult
}

export interface SearchConversation {
  id: string
  title: string
  updatedAt: number
  messages: SearchConversationMessage[]
  parsed: ParsedGlobalResourceSearchQuery | null
  result: GlobalResourceSearchResult | null
  status: 'idle' | 'success' | 'error' | 'clarifying'
  query: string
  submittedQuery: string
  errorMessage: string
}

const STORAGE_KEY = 'ai-question-search-conversations-v1'
const MAX_CONVERSATIONS = 12
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export function readSearchConversations(): SearchConversation[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((item): item is SearchConversation => {
      if (!item || typeof item !== 'object') return false
      const validMessages = Array.isArray(item.messages) && item.messages.every((message: SearchConversationMessage) =>
        message && typeof message.id === 'string' && typeof message.text === 'string'
        && (message.role === 'user' || message.role === 'assistant'))
      const validParsed = !item.parsed || (Array.isArray(item.parsed.conditions)
        && Array.isArray(item.parsed.searchTerms) && Array.isArray(item.parsed.resourceTypes))
      const validResult = !item.result || (Array.isArray(item.result.groups) && item.result.parsed
        && Array.isArray(item.result.parsed.conditions) && Array.isArray(item.result.parsed.searchTerms)
        && item.result.groups.every((group: { items: unknown[] }) => group && Array.isArray(group.items)))
      return typeof item.id === 'string' && typeof item.title === 'string'
        && typeof item.updatedAt === 'number' && Date.now() - item.updatedAt < RETENTION_MS
        && ['idle', 'success', 'error', 'clarifying'].includes(item.status)
        && typeof item.query === 'string' && typeof item.submittedQuery === 'string'
        && typeof item.errorMessage === 'string' && validMessages && validParsed && validResult
    }).map(record => {
      if (record.result && !record.messages.some(message => message.result)) {
        const latest = [...record.messages].reverse().find(message => message.role === 'assistant')
        if (latest) latest.result = record.result
      }
      record.messages = record.messages.map(message => {
        const snapshot = message.result
        if (!snapshot) return message
        if (!Array.isArray(snapshot.groups) || !snapshot.parsed || !Array.isArray(snapshot.parsed.conditions) || !Array.isArray(snapshot.parsed.searchTerms)) return { ...message, result: undefined }
        let remaining = 50
        const groups = snapshot.groups.filter(group => group && Array.isArray(group.items) && (snapshot.parsed.intent === 'question' ? group.type === 'question' : group.type !== 'question')).flatMap(group => {
          const items = group.items.slice(0, remaining)
          remaining -= items.length
          return items.length ? [{ ...group, items, total: items.length }] : []
        })
        return { ...message, result: { ...snapshot, groups, total: 50 - remaining, matchedTypeCount: groups.length } }
      })
      return record
    }).sort((left, right) => right.updatedAt - left.updatedAt).slice(0, MAX_CONVERSATIONS)
  } catch {
    return []
  }
}

export function saveSearchConversations(conversations: SearchConversation[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations.slice(0, MAX_CONVERSATIONS)))
  } catch {
    // The active conversation remains usable if local storage is unavailable or full.
  }
}

export function updateSearchConversations(conversations: SearchConversation[], record: SearchConversation) {
  return [record, ...conversations.filter((item) => item.id !== record.id)].slice(0, MAX_CONVERSATIONS)
}
