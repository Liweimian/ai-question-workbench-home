import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { MetisButton, MetisInput, MetisMessage, MetisRadio, MetisDropdown } from '@yuanfudao/metis-web-component'
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronRight,
  ChevronDown,
  Clock3,
  FileText,
  History,
  Layers3,
  ListTree,
  LoaderCircle,
  MessageCircle,
  Search,
  Plus,
  Sparkles,
  SquarePen,
  Target,
  X,
} from 'lucide-react'
import { globalResourceSearchGroupLabels } from '../data/globalResourceSearchData'
import type { GlobalSearchGroupType } from '../data/globalResourceSearchData'
import type { Question } from '../prototype/types'
import {
  GlobalResourceSearchError,
  GLOBAL_SEARCH_RESULT_LIMIT,
  searchAttachmentSimilarQuestions,
  globalResourceSearchRepository,
} from '../services/globalResourceSearchRepository'
import type {
  GlobalResourceSearchHit,
  GlobalResourceSearchRepository,
  GlobalResourceSearchResult,
  GlobalSearchIntent,
  GlobalSearchRequestStatus,
  ParsedGlobalResourceSearchQuery,
  ParsedGlobalSearchCondition,
} from '../services/globalResourceSearchRepository'
import {
  ImageQuestionSearchPanel,
  useImageQuestionSearch,
  validateQuestionAttachment,
} from './ImageQuestionSearchPanel'
import type { ImageQuestionSearchState } from './ImageQuestionSearchPanel'
import {
  readSearchConversations,
  saveSearchConversations,
  updateSearchConversations,
} from '../utils/aiSearchConversations'
import type { SearchConversation, SearchConversationMessage } from '../utils/aiSearchConversations'

const RECENT_SEARCH_STORAGE_KEY = 'ai-question-global-resource-searches'
const MAX_RECENT_SEARCHES = 10
const RECENT_SEARCH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const DEFAULT_VISIBLE_WORKBOOK_SECTIONS = 3
type SearchWorkspaceStatus = GlobalSearchRequestStatus | 'clarifying'

interface SearchOptions {
  intentOverride?: Exclude<GlobalSearchIntent, 'compose'>
  previousQuery?: ParsedGlobalResourceSearchQuery
  previousResultIds?: readonly string[]
  recordMessage?: boolean
}

interface RecentSearchEntry {
  query: string
  label?: string
  searchedAt: number
}

const resultIconMap = {
  question: ListTree,
  workbook: BookOpen,
  sync: Layers3,
  special: Target,
  paper: FileText,
} satisfies Record<GlobalSearchGroupType, typeof Search>

function searchReply(result: GlobalResourceSearchResult) {
  if (result.attachmentMatch) return `已切分 ${result.attachmentMatch.cutCount} 道题，找到 ${result.total} 道相似题，每道原题仅返回相似度最高的一道${result.attachmentMatch.demo ? '（演示数据）' : ''}。`
  if (result.demoFallback) return `为你展示 ${result.total} ${result.parsed.intent === 'resource' ? '套资源' : '道题目'}（演示数据，用于体验搜索和添加流程）。`
  const labels = result.parsed.conditions
    .filter((condition) => condition.source === 'query' && condition.id !== 'resource:question')
    .map((condition) => condition.label)
    .slice(0, 6)
  const scope = labels.length ? `「${labels.join('、')}」` : '当前条件'
  const kind = result.parsed.intent === 'question' ? '题目' : '资源'
  if (result.total === 0) {
    if (result.parsed.more) return `已继续按${scope}查找，暂时没有更多匹配的${kind}。`
    return `按${scope}暂时没有找到匹配的${kind}，可以补充其他线索或调整条件。`
  }
  const count = `${result.total} ${result.parsed.intent === 'question' ? '道题目' : '套资源'}`
  if (result.parsed.more) return `继续按${scope}查找，新找到 ${count}。`
  return `已按${scope}找到 ${count}。`
}

function readRecentSearches(): RecentSearchEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_SEARCH_STORAGE_KEY) ?? '[]')
    const now = Date.now()
    return Array.isArray(parsed)
      ? parsed.flatMap((item): RecentSearchEntry[] => {
          if (typeof item === 'string' && item.trim()) return [{ query: item.trim(), searchedAt: now }]
          if (item && typeof item === 'object' && typeof item.query === 'string' && typeof item.searchedAt === 'number') {
            return item.query.trim() && now - item.searchedAt <= RECENT_SEARCH_RETENTION_MS
              ? [{
                  query: item.query.trim(),
                  label: typeof item.label === 'string' ? item.label : undefined,
                  searchedAt: item.searchedAt,
                }]
              : []
          }
          return []
        }).slice(0, MAX_RECENT_SEARCHES)
      : []
  } catch {
    return []
  }
}

function persistRecentSearches(searches: RecentSearchEntry[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(searches.slice(0, MAX_RECENT_SEARCHES)))
  } catch {
    // Storage may be unavailable in private or embedded environments; search still works.
  }
}

export interface GlobalResourceSearchBarProps {
  value: string
  panelId: string
  expanded: boolean
  loading?: boolean
  disabled?: boolean
  placeholder?: string
  onChange: (value: string) => void
  onFocus: () => void
  onSubmit: () => void
  onClear: () => void
  onImageSearch: () => void
}

export function GlobalResourceSearchBar({
  value,
  panelId,
  expanded,
  loading = false,
  disabled = false,
  placeholder = '说说你想找什么题、练习或试卷',
  onChange,
  onFocus,
  onSubmit,
  onClear,
  onImageSearch,
}: GlobalResourceSearchBarProps) {
  return (
    <div className="global-resource-search-bar" role="search" aria-label="AI智搜">
      <Search className="global-resource-search-leading-icon" size={17} aria-hidden="true" />
      <span className="global-resource-search-name">AI智搜</span>
      <MetisInput
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        aria-label="AI智搜"
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && value.trim() && !loading && !disabled) {
            event.preventDefault()
            onSubmit()
          }
        }}
      />
      {value ? (
        <MetisButton
          type="borderless"
          className="global-resource-search-clear"
          icon={<X size={15} />}
          aria-label="清空搜索"
          title="清空搜索"
          disabled={disabled}
          onClick={onClear}
        />
      ) : null}
      <MetisButton type="borderless" className="global-resource-search-image" icon={<Plus size={17} />}
        aria-label="上传图片、PDF或Word" title="上传图片、PDF或Word" disabled={disabled || loading} onClick={onImageSearch} />
      <MetisButton
        type="primary"
        className="global-resource-search-submit"
        icon={<Search size={16} />}
        loading={loading}
        disabled={disabled || loading || !value.trim()}
        aria-label="搜索 AI智搜"
        title="AI智搜"
        onClick={onSubmit}
        data-track="/click/aiQuestionHome/globalResourceSearch | AI智搜 | query#STRING"
      />
    </div>
  )
}

export interface GlobalResourceSearchWorkspaceProps {
  clarificationCard?: ReactNode
  id: string
  style?: CSSProperties
  presentation?: 'popover' | 'task'
  status: SearchWorkspaceStatus
  query: string
  submittedQuery: string
  parsed: ParsedGlobalResourceSearchQuery | null
  result: GlobalResourceSearchResult | null
  errorMessage?: string
  recentSearches: RecentSearchEntry[]
  disabled?: boolean
  onQueryChange: (value: string) => void
  onSubmit: () => void
  onClear: () => void
  onNewSearch: () => void
  conversationTitle: string
  messages: SearchConversationMessage[]
  conversations: SearchConversation[]
  activeConversationId: string
  onSelectConversation: (conversation: SearchConversation) => void
  onCancel: () => void
  onImageSearch: () => void
  onSuggestionSelect: (query: string) => void
  onRetry: () => void
  onResultSelect: (hit: GlobalResourceSearchHit) => void
  onAddQuestion?: (question: Question) => Promise<boolean>
  onAddQuestions?: (questions: Question[]) => Promise<boolean>
  addedQuestionIds?: ReadonlySet<string>
  addingQuestions?: boolean
  onOpenCompose: (prompt: string) => void
  onSearchExisting: (query: string) => void
  onRemoveCondition?: (condition: ParsedGlobalSearchCondition) => void
  onClose: () => void
  onViewAllGroup?: (type: GlobalSearchGroupType, result: GlobalResourceSearchResult) => void
  imageSearch?: ImageQuestionSearchState | null
  onRetryImageSearch?: () => void
  onReplaceImage?: () => void
  onRemoveImage?: () => void
}

function SearchConditions({
  parsed,
  label = '查找条件',
}: {
  parsed: ParsedGlobalResourceSearchQuery | null
  onRemove?: (condition: ParsedGlobalSearchCondition) => void
  label?: string
}) {
  if (!parsed?.conditions.length) return null
  return (
    <div className="global-resource-search-conditions" aria-label="已解析的搜索条件">
      <span>{label}</span>
      <div>
        {parsed.conditions.map((item) => (
          <span className="global-resource-search-condition" key={item.id}>{item.label}</span>
        ))}
      </div>
    </div>
  )
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getHighlightTerms(parsed: ParsedGlobalResourceSearchQuery) {
  return Array.from(new Set([
    ...parsed.conditions.filter((item) => item.source === 'query').map((item) => item.sourceText),
    parsed.topic,
    ...parsed.searchTerms,
  ].filter((item): item is string => Boolean(item?.trim())))).sort((left, right) => right.length - left.length)
}

function HighlightedText({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi')
  return <>{text.split(pattern).map((part, index) => terms.some((term) => term.toLowerCase() === part.toLowerCase()) ? <mark key={`${part}-${index}`}>{part}</mark> : part)}</>
}

function ResourceSearchResult({
  hit,
  icon: Icon,
  highlightTerms,
  onSelect,
}: {
  hit: GlobalResourceSearchHit
  icon: typeof Search
  highlightTerms: string[]
  onSelect: (hit: GlobalResourceSearchHit) => void
}) {
  const [sectionsExpanded, setSectionsExpanded] = useState(false)
  const sections = hit.groupType === 'workbook' ? hit.matchedSections ?? [] : []
  const visibleSections = sectionsExpanded ? sections : sections.slice(0, DEFAULT_VISIBLE_WORKBOOK_SECTIONS)

  return (
    <article className={`global-resource-search-result${sections.length > 0 ? ' has-sections' : ''}`}>
      <button type="button" className="global-resource-search-result-main" onClick={() => onSelect(hit)}>
        <span className="global-resource-search-result-icon"><Icon size={18} /></span>
        <span className="global-resource-search-result-copy">
          <strong>{globalResourceSearchGroupLabels[hit.groupType]}　<HighlightedText text={hit.title} terms={highlightTerms} /></strong>
        </span>
        <span className="global-resource-search-result-source">
          <b>{hit.actionLabel}<ChevronRight size={14} /></b>
        </span>
      </button>
      {sections.length > 0 ? (
        <div className="global-resource-search-workbook-sections" aria-label="命中章节">
          {visibleSections.map((section) => (
            <button type="button" key={section} onClick={() => onSelect({ ...hit, target: { ...hit.target, anchorLabel: section } })}>
              <HighlightedText text={section} terms={highlightTerms} /><ChevronRight size={13} />
            </button>
          ))}
          {sections.length > DEFAULT_VISIBLE_WORKBOOK_SECTIONS ? (
            <button type="button" className="is-toggle" onClick={() => setSectionsExpanded((current) => !current)}>
              {sectionsExpanded ? '收起章节' : `查看全部 ${sections.length} 个命中章节`}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

function QuestionSearchResult({
  hit,
  index,
  onAdd,
  onSimilar,
  onSourceSelect,
  isAdded = false,
  disabled = false,
}: {
  hit: GlobalResourceSearchHit
  index: number
  onAdd?: (question: Question) => Promise<boolean>
  onSimilar: (query: string) => void
  onSourceSelect: (hit: GlobalResourceSearchHit) => void
  isAdded?: boolean
  disabled?: boolean
}) {
  const [favorite, setFavorite] = useState(false)
  const [analysisOpen, setAnalysisOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState(false)
  const question = hit.question
  if (!question) return null

  const addQuestion = async () => {
    if (!onAdd || adding || added || isAdded || disabled) return
    setAdding(true)
    try {
      const success = await onAdd(question)
      if (success) setAdded(true)
    } catch {
      MetisMessage.error('添加失败，请重试')
    } finally { setAdding(false) }
  }

  return (
    <article className="global-resource-search-question">
      <div className="global-resource-search-question-meta">
        {question.type} / {question.difficulty} / {question.estimatedMinutes}分钟
      </div>
      {hit.sources?.length ? (
        <div className="global-resource-search-question-source">
          <MetisDropdown trigger={['click']} menu={{ items: hit.sources.map(source => ({ key: source.id, label: source.label })), onClick: ({ key }) => {
            const source = hit.sources?.find(item => item.id === key)
            if (source) onSourceSelect({ ...hit, groupType: source.target.view as GlobalSearchGroupType, target: source.target, title: source.label })
          } }}>
            <button type="button" className="ai-search-source-trigger" aria-label="查看题目来源"><span>来源：{question.sourceLabel || hit.sources[0].label}</span><span>（{hit.sources.length}个来源）</span><ChevronDown size={13} /></button>
          </MetisDropdown>
        </div>
      ) : question.sourceLabel || question.sourceDetail ? (
        <div className="global-resource-search-question-source"><small>来源：{Array.from(new Set([question.sourceLabel, question.sourceDetail].filter(Boolean))).join(' · ')}</small></div>
      ) : null}
      <div className="global-resource-search-question-stem"><b>{index + 1}.</b><span>{question.stem}</span></div>
      {question.options?.length ? (
        <div className="global-resource-search-question-options">
          {question.options.map((option) => <span key={option}>{option}</span>)}
        </div>
      ) : null}
      {analysisOpen ? (
        <div className="global-resource-search-question-analysis"><strong>解析：</strong>{question.analysis}</div>
      ) : null}
      <footer>
        <span>知识点：{question.knowledgePoint}</span>
        <div>
          <button type="button" aria-label="更多操作">•••</button>
          <button type="button" className={favorite ? 'is-active' : ''} onClick={() => setFavorite((value) => !value)}>{favorite ? '已收藏' : '收藏'}</button>
          <button type="button" className={analysisOpen ? 'is-active' : ''} onClick={() => setAnalysisOpen((value) => !value)}>解析</button>
          <button type="button" onClick={() => onSimilar(`${question.knowledgePoint}相似题`)}>相似题</button>
          <button type="button" className="is-add" disabled={!onAdd || disabled || adding || added || isAdded} onClick={() => { void addQuestion() }}>{added || isAdded ? '已添加' : adding ? '添加中…' : '＋ 添加'}</button>
        </div>
      </footer>
    </article>
  )
}

function SearchResultList({ result, onResultSelect, onAddQuestion, onAddQuestions, addedQuestionIds, addingQuestions, onSimilar, onRemoveCondition }: {
  result: GlobalResourceSearchResult
  onResultSelect: (hit: GlobalResourceSearchHit) => void
  onAddQuestion?: (question: Question) => Promise<boolean>
  onAddQuestions?: (questions: Question[]) => Promise<boolean>
  addedQuestionIds?: ReadonlySet<string>
  addingQuestions?: boolean
  onSimilar: (query: string) => void
  onRemoveCondition?: (condition: ParsedGlobalSearchCondition) => void
}) {
  const id = useId()
  const [bulkAdding, setBulkAdding] = useState(false)
  const [locallyAdded, setLocallyAdded] = useState<Set<string>>(new Set())
  const isQuestions = result.parsed.intent === 'question'
  const hits = result.groups.flatMap(group => group.items)
    .filter(hit => isQuestions ? hit.groupType === 'question' : hit.groupType !== 'question')
    .filter((hit, index, all) => all.findIndex(other => other.id === hit.id) === index)
    .slice(0, GLOBAL_SEARCH_RESULT_LIMIT)
  const visible = hits
  const isAdded = (question: Question) => addedQuestionIds ? addedQuestionIds.has(question.id) : locallyAdded.has(question.id)
  const pending = hits.flatMap(hit => hit.question && !isAdded(hit.question) ? [hit.question] : [])
    .filter((question, index, all) => all.findIndex(other => other.id === question.id) === index)
  const busy = Boolean(addingQuestions || bulkAdding)
  const addOne = async (question: Question) => {
    if (!onAddQuestion || busy || isAdded(question)) return false
    const success = await onAddQuestion(question)
    if (success) setLocallyAdded(current => new Set([...current, question.id]))
    return success
  }
  const addAll = async () => {
    if (!onAddQuestions || busy || !pending.length) return
    setBulkAdding(true)
    try {
      if (await onAddQuestions(pending)) setLocallyAdded(current => new Set([...current, ...pending.map(question => question.id)]))
    } catch { MetisMessage.error('添加失败，请重试') }
    finally { setBulkAdding(false) }
  }
  return <div className="global-resource-search-results">
    <SearchConditions parsed={result.parsed} onRemove={onRemoveCondition} />
    <div className="global-resource-search-group-list">
      {result.groups.map(group => {
        const items = visible.filter(hit => hit.groupType === group.type)
        if (!items.length) return null
        const Icon = resultIconMap[group.type]
        return <section className="global-resource-search-group" key={group.type} aria-labelledby={group.type === 'question' ? `${id}-${group.type}` : undefined}>
          {group.type === 'question' ? <header><h3 id={`${id}-${group.type}`}><Icon size={16} />单题 <span>{hits.length}</span></h3>      {isQuestions ? <MetisButton type="primary" disabled={!onAddQuestions || busy || !pending.length} onClick={() => { void addAll() }}>
        {bulkAdding ? '添加中…' : !pending.length ? '已添加全部' : `添加全部（${pending.length}）`}
      </MetisButton> : null}</header> : null}
          <div className="global-resource-search-result-list">
            {items.map(hit => hit.groupType === 'question' ? <QuestionSearchResult key={hit.id} hit={hit} index={hits.indexOf(hit)} onAdd={addOne} onSourceSelect={onResultSelect} onSimilar={onSimilar} isAdded={hit.question ? isAdded(hit.question) : false} disabled={busy} />
              : <ResourceSearchResult key={hit.id} hit={hit} icon={Icon} highlightTerms={getHighlightTerms(result.parsed)} onSelect={onResultSelect} />)}
          </div>
        </section>
      })}
    </div>

  </div>
}

function SearchClarificationCard({ parsed, onConfirm }: {
  parsed: ParsedGlobalResourceSearchQuery
  onConfirm: (scope: string) => void
}) {
  const [subject, setSubject] = useState(parsed.subject ?? '')
  const [grade, setGrade] = useState(parsed.grade ?? '')
  const [volume, setVolume] = useState(parsed.volume ?? '')
  const subjects = ['语文', '数学', '英语', '物理', '化学', '生物', '政治', '历史', '地理', '道德与法治']
  const grades = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三']
  const fields = [
    { label: '学科', known: parsed.subject, value: subject, options: subjects, change: setSubject },
    { label: '年级', known: parsed.grade, value: grade, options: grades, change: setGrade },
    { label: '册次', known: parsed.volume, value: volume, options: ['上册', '下册'], change: setVolume },
  ]
  let number = 0
  return <section className="ai-search-clarification-card" aria-label="搜索信息确认">
    <span className="ai-search-confirm-badge"><AlertCircle size={18} />信息确认</span>
    <strong>请确认搜索信息</strong>
    {fields.filter(field => field.known).map(field => <p key={field.label}>{field.label}：{field.known}</p>)}
    {fields.filter(field => !field.known).map(field => <div className="ai-search-confirm-field" key={field.label}>
      <h4>{++number}.{field.label}</h4>
      <MetisRadio.Group aria-label={`确认${field.label}`} value={field.value} onChange={event => field.change(event.target.value)}>
        {field.options.map(value => <MetisRadio key={value} value={value}>{value}</MetisRadio>)}
      </MetisRadio.Group>
    </div>)}
    <footer><span>请确认以上信息后继续搜索。</span><MetisButton type="primary" disabled={!subject || !grade || !volume} onClick={() => onConfirm(`${grade}${subject}${volume}`)}>确认</MetisButton></footer>
  </section>

}

function SuggestionWorkspace({
  query,
  recentSearches,
  onSelect,
}: {
  query: string
  recentSearches: RecentSearchEntry[]
  onSelect: (query: string) => void
}) {
  const compactQuery = query.trim()
  return (
    <div className="global-resource-search-suggestions">
      {compactQuery ? (
        <section aria-labelledby="global-search-current-query">
          <h3 id="global-search-current-query">搜索当前内容</h3>
          <button type="button" className="global-resource-search-suggestion is-current" onClick={() => onSelect(compactQuery)}>
            <Search size={16} />
            <span>搜索“{compactQuery}”</span>
            <small>回车搜索</small>
          </button>
        </section>
      ) : recentSearches.length > 0 ? (
        <section aria-labelledby="global-search-recent-title">
          <h3 id="global-search-recent-title"><Clock3 size={15} />最近搜索</h3>
          <div className="global-resource-search-suggestion-list">
            {recentSearches.map((item) => (
              <button type="button" className="global-resource-search-suggestion" key={item.query} onClick={() => onSelect(item.query)}>
                <Clock3 size={15} /><span>{item.label ?? item.query}</span><ChevronRight size={14} />
              </button>
            ))}
          </div>
        </section>
      ) : null}

    </div>
  )
}

function LoadingWorkspace({
  parsed,
  hasPreviousResults,
  onCancel,
}: {
  parsed: ParsedGlobalResourceSearchQuery | null
  hasPreviousResults: boolean
  onCancel: () => void
}) {
  return (
    <div className="global-resource-search-loading">
      <section className="global-resource-search-progress" aria-label="搜索进度">
        <div className="global-resource-search-progress-top">
          <ol className="global-resource-search-progress-track" role="status" aria-live="polite">
            <li className={`global-resource-search-progress-step ${parsed ? 'is-complete' : 'is-active'}`} aria-current={parsed ? undefined : 'step'}>
              {parsed ? <Check size={16} aria-hidden="true" /> : <LoaderCircle className="is-spinning" size={16} aria-hidden="true" />}
              <span>{parsed ? '已理解搜索需求' : '正在理解你的搜索'}</span>
            </li>
            <li className={`global-resource-search-progress-step${parsed ? ' is-active' : ''}`} aria-current={parsed ? 'step' : undefined}>
              {parsed ? <LoaderCircle className="is-spinning" size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
              <span>{parsed?.intent === 'compose' ? '正在准备组题入口' : parsed ? '正在查题库' : '查询题库'}</span>
            </li>
          </ol>
          <MetisButton type="borderless" onClick={onCancel}>取消搜索</MetisButton>
        </div>
        <SearchConditions parsed={parsed} label="已理解为" />
        {hasPreviousResults ? <p className="global-resource-search-progress-note">正在更新结果，上一轮结果仍可查看</p> : null}
      </section>
      {hasPreviousResults ? null : (
        <div className="global-resource-search-skeleton-list" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div className="global-resource-search-skeleton" key={index}>
              <span /><div><i /><i /><i /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function GlobalResourceSearchWorkspace({
  clarificationCard,
  id,
  style,
  presentation = 'popover',
  status,
  query,
  submittedQuery,
  parsed,
  result,
  errorMessage,
  recentSearches,
  disabled = false,
  onQueryChange,
  onSubmit,
  onClear,
  onNewSearch,
  conversationTitle,
  messages,
  conversations,
  activeConversationId,
  onSelectConversation,
  onCancel,
  onImageSearch,
  onSuggestionSelect,
  onRetry,
  onResultSelect,
  onAddQuestion,
  onAddQuestions,
  addedQuestionIds,
  addingQuestions,
  onOpenCompose,
  onSearchExisting,
  onRemoveCondition,
  onClose,
  onViewAllGroup,
  imageSearch,
  onRetryImageSearch,
  onReplaceImage,
  onRemoveImage,
}: GlobalResourceSearchWorkspaceProps) {
  const hasPreviousResults = Boolean(result?.total)
  const historyMenuRef = useRef<HTMLDetailsElement>(null)
  const threadRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const thread = threadRef.current
    if (!thread) return
    const turns = thread.querySelectorAll<HTMLElement>('[data-search-turn]')
    const latest = turns[turns.length - 1]
    if (latest) thread.scrollTop = Math.max(0, latest.offsetTop - thread.offsetTop - 20)
  }, [activeConversationId, messages.length])


  return (
    <section
      className={`global-resource-search-workspace is-${status} is-${presentation}${presentation === 'task' ? ' has-conversation' : ''}`}
      id={id}
      style={style}
      role="region"
      aria-label="AI智搜"
    >


      {presentation === 'task' ? (
        <nav className="ai-compose-conversation-toolbar" aria-label="智搜对话">
          <button type="button" title="新建对话" aria-label="新建对话" onClick={() => {
            if (historyMenuRef.current) historyMenuRef.current.open = false
            onNewSearch()
          }}><SquarePen size={18} /></button>
          <details ref={historyMenuRef} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) event.currentTarget.open = false
          }} onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.currentTarget.open = false
              event.currentTarget.querySelector('summary')?.focus()
            }
          }}>
            <summary title="历史对话" aria-label="历史对话"><History size={19} /></summary>
            <div className="ai-compose-history-dropdown">
              {conversations.length === 0 ? <p>暂无历史对话</p> : conversations.map((conversation) => (
                <button type="button" key={conversation.id} title={conversation.title}
                  aria-current={conversation.id === activeConversationId ? 'true' : undefined}
                  onClick={() => {
                    onSelectConversation(conversation)
                    if (historyMenuRef.current) historyMenuRef.current.open = false
                  }}>{conversation.title}</button>
              ))}
            </div>
          </details>
          <strong title={conversationTitle}>{conversationTitle}</strong>
        </nav>
      ) : null}

      <div className={presentation === 'task' ? 'ai-search-conversation-thread' : undefined} ref={threadRef}>
      {presentation === 'task' ? (
        <div className="ai-search-conversation-messages" role="log" aria-label="智搜对话记录">
          {messages.map((message) => (
            <div className="ai-search-turn" data-search-turn={message.id} key={message.id}>
              <div className={`ai-search-message is-${message.role}`}>
                {message.attachment ? <div className="ai-search-upload-message">
                  {message.attachment.previewUrl ? <img src={message.attachment.previewUrl} alt={`上传的图片：${message.attachment.fileName}`} /> : <FileText size={28} />}
                  <span>{message.attachment.fileName}</span>
                </div> : <p>{message.role === 'assistant' && message.result ? searchReply(message.result) : message.text}</p>}
              </div>
              {message.result?.attachmentMatch && message.result === result && imageSearch && onRetryImageSearch && onReplaceImage && onRemoveImage ? (
                <ImageQuestionSearchPanel value={imageSearch} demo onRetry={onRetryImageSearch} onReplace={onReplaceImage} onRemove={onRemoveImage} />
              ) : null}
              {message.result && message.result.total > 0 ? (
                <SearchResultList result={message.result} onResultSelect={onResultSelect}
                  onAddQuestion={onAddQuestion} onAddQuestions={onAddQuestions}
                  addedQuestionIds={addedQuestionIds} addingQuestions={addingQuestions}
                  onSimilar={onSuggestionSelect}
                  onRemoveCondition={message.result === result ? onRemoveCondition : undefined} />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {clarificationCard}
      {presentation === 'task' && messages.length === 0 && !imageSearch ? (
        <div className="ai-search-conversation-empty">
          <Search size={24} aria-hidden="true" />
          <h2>你想找什么题或资源？</h2>
          <p>说说知识点、描述一道题，或者查找整套练习和试卷</p>
        </div>
      ) : null}
      {imageSearch && !(presentation === 'task' && result?.attachmentMatch && messages.some(message => message.result === result)) && onRetryImageSearch && onReplaceImage && onRemoveImage ? (
        <ImageQuestionSearchPanel
          value={imageSearch}
          demo
          onRetry={onRetryImageSearch}
          onReplace={onReplaceImage}
          onRemove={onRemoveImage}
        />
      ) : null}

      {presentation === 'popover' && status === 'idle' && !imageSearch ? (
        <SuggestionWorkspace query={''} recentSearches={recentSearches} onSelect={onSuggestionSelect} />
      ) : null}

      {status === 'loading' ? (
        <LoadingWorkspace parsed={parsed} hasPreviousResults={hasPreviousResults} onCancel={onCancel} />
      ) : null}

      {presentation === 'popover' && status === 'clarifying' && parsed?.clarification ? (
        <div className="global-resource-search-clarification" role="status">
          <MessageCircle size={18} aria-hidden="true" />
          <strong>{parsed.clarification}</strong>
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="global-resource-search-state is-error" role="alert">
          <AlertCircle size={28} />
          <strong>搜索失败</strong>
          <p>{errorMessage || '请稍后重试，当前练习不受影响。'}</p>
          <MetisButton type="primary" onClick={onRetry}>重新搜索</MetisButton>
        </div>
      ) : null}

      {status === 'success' && result?.parsed.intent === 'compose' ? (
        <div className="global-resource-search-compose-handoff">
          <span><Sparkles size={21} /></span>
          <div>
            <strong>这句话更像是在组一份练习</strong>
            <p>AI 组题会继续询问题量、难度和题型，并生成练习预览。</p>
            <div>
              <MetisButton type="primary" onClick={() => onOpenCompose(submittedQuery)}>前往 AI 组题</MetisButton>
              <MetisButton type="bordered" onClick={() => onSearchExisting(submittedQuery)}>仍然搜索现有资源</MetisButton>
            </div>
          </div>
        </div>
      ) : null}

      {presentation === 'popover' && result && result.total > 0 && status !== 'idle' ? (
        <SearchResultList result={result} onResultSelect={onResultSelect} onAddQuestion={onAddQuestion}
          onAddQuestions={onAddQuestions} addedQuestionIds={addedQuestionIds} addingQuestions={addingQuestions}
          onSimilar={onSuggestionSelect} onRemoveCondition={onRemoveCondition} />
      ) : null}
      </div>
      {presentation === 'task' ? (
        <div className="ai-search-conversation-composer">
          <GlobalResourceSearchBar
            value={query}
            panelId={id}
            expanded
            loading={status === 'loading'}
            disabled={disabled}
            placeholder={status === 'clarifying' ? '补充信息后继续查找' : messages.length ? '继续补充要求，例如「只看图象题」' : undefined}
            onChange={onQueryChange}
            onFocus={() => undefined}
            onSubmit={onSubmit}
            onClear={onClear}
            onImageSearch={onImageSearch}
          />
        </div>
      ) : null}
    </section>
  )
}

export interface GlobalResourceSearchProps {
  currentScope?: string
  initialQuery?: string
  disabled?: boolean
  className?: string
  repository?: GlobalResourceSearchRepository
  workspaceActive?: boolean
  showTopBar?: boolean
  onSelectResult: (hit: GlobalResourceSearchHit) => void
  onAddQuestion?: (question: Question) => Promise<boolean>
  onAddQuestions?: (questions: Question[]) => Promise<boolean>
  addedQuestionIds?: ReadonlySet<string>
  addingQuestions?: boolean
  onOpenCompose: (prompt: string) => void
  onActivateWorkspace?: () => void
  onRequestCloseWorkspace?: () => void
  onSearchComplete?: (result: GlobalResourceSearchResult) => void
}

export function GlobalResourceSearch({
  currentScope = '初中数学',
  initialQuery = '',
  disabled = false,
  className,
  repository = globalResourceSearchRepository,
  workspaceActive = false,
  showTopBar = true,
  onSelectResult,
  onAddQuestion,
  onAddQuestions,
  addedQuestionIds,
  addingQuestions,
  onOpenCompose,
  onActivateWorkspace,
  onRequestCloseWorkspace,
  onSearchComplete,
}: GlobalResourceSearchProps) {
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const requestRef = useRef<AbortController | null>(null)
  const retryRequestRef = useRef<{ query: string; options: SearchOptions } | null>(null)
  const [pendingClarification, setPendingClarification] = useState<{ query: string; parsed: ParsedGlobalResourceSearchQuery } | null>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(initialQuery)
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [status, setStatus] = useState<SearchWorkspaceStatus>('idle')
  const [parsed, setParsed] = useState<ParsedGlobalResourceSearchQuery | null>(null)
  const [result, setResult] = useState<GlobalResourceSearchResult | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [recentSearchEntries, setRecentSearchEntries] = useState<RecentSearchEntry[]>(readRecentSearches)
  const [conversationId, setConversationId] = useState<string>(() => crypto.randomUUID())
  const [messages, setMessages] = useState<SearchConversationMessage[]>([])
  const [conversations, setConversations] = useState<SearchConversation[]>(readSearchConversations)
  const [panelStyle, setPanelStyle] = useState<CSSProperties>()
  const workspaceVisible = workspaceActive || popoverOpen
  const conversationTitle = messages.find((message) => message.role === 'user')?.text ?? '新对话'

  useEffect(() => () => requestRef.current?.abort(), [])

  useEffect(() => {
    if (messages.length === 0) return
    const record: SearchConversation = {
      id: conversationId,
      title: conversationTitle,
      updatedAt: Date.now(),
      messages,
      parsed: status === 'loading' ? result?.parsed ?? null : parsed,
      result,
      status: status === 'loading' ? result ? 'success' : 'idle' : status,
      query: status === 'clarifying' ? '' : query,
      submittedQuery,
      errorMessage,
    }
    setConversations((current) => {
      const next = updateSearchConversations(current, record)
      saveSearchConversations(next)
      return next
    })
  }, [conversationId, conversationTitle, messages, parsed, result, status, submittedQuery, errorMessage])

  const appendMessage = (role: SearchConversationMessage['role'], text: string, searchResult?: GlobalResourceSearchResult) => {
    setMessages((current) => [...current, { id: crypto.randomUUID(), role, text, result: searchResult }])
  }

  useEffect(() => {
    if (!popoverOpen || workspaceActive) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setPopoverOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopoverOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [popoverOpen, workspaceActive])

  useEffect(() => {
    if (!workspaceVisible) return undefined
    const updatePanelBounds = () => {
      const rootBounds = rootRef.current?.getBoundingClientRect()
      const workspaceElement = rootRef.current?.closest<HTMLElement>('.add-workspace')
      const workspaceBounds = workspaceElement?.getBoundingClientRect()
      if (!rootBounds || !workspaceBounds || !workspaceElement) return
      const scale = workspaceElement.offsetWidth > 0
        ? workspaceBounds.width / workspaceElement.offsetWidth
        : 1
      const draftBounds = className?.includes('is-split-workspace')
        ? rootRef.current?.closest('.workspace-shell')?.querySelector<HTMLElement>(':scope > .editor-scroll')?.getBoundingClientRect()
        : undefined
      const panelRight = Math.min(draftBounds?.left ?? workspaceBounds.right, window.innerWidth)
      if (status === 'idle' && !workspaceActive) {
        const availableWidth = Math.max(280, panelRight - rootBounds.left - 16)
        setPanelStyle({
          left: rootBounds.left / scale,
          right: 'auto',
          width: Math.min(Math.max(rootBounds.width, 440), availableWidth) / scale,
        })
        return
      }
      setPanelStyle({
        left: workspaceBounds.left / scale,
        right: 'auto',
        width: (panelRight - workspaceBounds.left) / scale,
      })
    }
    updatePanelBounds()
    window.addEventListener('resize', updatePanelBounds)
    return () => window.removeEventListener('resize', updatePanelBounds)
  }, [className, status, workspaceActive, workspaceVisible])

  const rememberSearch = (value: string, label?: string) => {
    setRecentSearchEntries((current) => {
      const next = [
        { query: value, label, searchedAt: Date.now() },
        ...current.filter((item) => item.query !== value),
      ].slice(0, MAX_RECENT_SEARCHES)
      persistRecentSearches(next)
      return next
    })
  }

  const runSearch = async (nextQuery: string, options: SearchOptions = {}) => {
    const compactQuery = nextQuery.trim()
    if (!compactQuery || disabled) return

    setPendingClarification(null)
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    retryRequestRef.current = { query: compactQuery, options }
    if (options.recordMessage !== false) appendMessage('user', compactQuery)
    setQuery('')
    setSubmittedQuery(compactQuery)
    if (onActivateWorkspace) {
      setPopoverOpen(false)
      onActivateWorkspace()
    } else {
      setPopoverOpen(true)
    }
    setStatus('loading')
    setErrorMessage('')
    setParsed(null)

    try {
      const request = {
        query: compactQuery,
        currentScope,
        signal: controller.signal,
        intentOverride: options.intentOverride,
        previousQuery: options.previousQuery,
        previousResultIds: options.previousResultIds,
      }
      const resolved = repository.resolve
        ? await repository.resolve(request)
        : repository.parse(compactQuery, currentScope, options.intentOverride)
      if (controller.signal.aborted) return
      setParsed(resolved)
      const vague = !resolved.topic && !resolved.questionType && !resolved.position && !resolved.years?.length && !resolved.region
      if (vague && (!resolved.subject || !resolved.grade || !resolved.volume)) {
        setPendingClarification({ query: compactQuery, parsed: resolved })
        setStatus('clarifying')
        appendMessage('assistant', '请先确认搜索的年级、学科和册次。')
        return
      }
      if (resolved.clarification) {
        setStatus('clarifying')
        appendMessage('assistant', resolved.clarification)
        return
      }

      let nextResult = await repository.search({ ...request, resolvedQuery: resolved })
      if (!nextResult.total && !controller.signal.aborted) {
        const demoIntent = resolved.intent === 'resource' ? 'resource' : 'question'
        const demoParsed = repository.parse('函数', '初中数学', demoIntent)
        if (demoIntent === 'resource' && resolved.resourceTypes.some(type => type !== 'question')) {
          demoParsed.resourceTypes = resolved.resourceTypes.filter(type => type !== 'question')
        }
        const demo = await repository.search({ query: '函数', resolvedQuery: demoParsed, signal: controller.signal })
        nextResult = { ...demo, query: compactQuery, parsed: { ...resolved, intent: demoIntent, clarification: undefined }, demoFallback: true }
      }
      if (controller.signal.aborted) return
      setParsed(nextResult.parsed)
      setResult(nextResult)
      setStatus('success')
      const savedQuery = nextResult.parsed.effectiveQuery ?? compactQuery
      setSubmittedQuery(savedQuery)
      appendMessage('assistant', searchReply(nextResult), nextResult)
      rememberSearch(savedQuery, compactQuery)
      onSearchComplete?.(nextResult)
    } catch (error) {
      if (error instanceof GlobalResourceSearchError && error.code === 'ABORTED') return
      if (controller.signal.aborted) return
      setStatus('error')
      setErrorMessage(error instanceof Error ? error.message : '搜索失败，请稍后重试')
      appendMessage('assistant', '这次搜索未能完成，可以重试。')
    } finally {
      if (requestRef.current === controller) requestRef.current = null
    }
  }

  const { imageSearch, startRecognition, retry: retryImageSearch, clear: clearImageSearch } = useImageQuestionSearch((file) => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setPendingClarification(null)
    setStatus('loading')
    void searchAttachmentSimilarQuestions(file.name, controller.signal).then(nextResult => {
      if (controller.signal.aborted) return
      setParsed(nextResult.parsed)
      setResult(nextResult)
      setStatus('success')
      setSubmittedQuery(file.name)
      appendMessage('assistant', searchReply(nextResult), nextResult)
      onSearchComplete?.(nextResult)
    }).catch(() => {
      if (controller.signal.aborted) return
      setStatus('error')
      setErrorMessage('相似题查找失败，请重新上传或重试')
    }).finally(() => { if (requestRef.current === controller) requestRef.current = null })
  })

  const resetSearch = () => {
    setPendingClarification(null)
    requestRef.current?.abort()
    requestRef.current = null
    retryRequestRef.current = null
    clearImageSearch()
    setQuery('')
    setSubmittedQuery('')
    setParsed(null)
    setResult(null)
    setErrorMessage('')
    setStatus('idle')
    if (!workspaceActive) setPopoverOpen(true)
  }

  const newConversation = () => {
    archiveInterruptedSearch()
    resetSearch()
    setConversationId(crypto.randomUUID())
    setMessages([])
  }

  const selectConversation = (conversation: SearchConversation) => {
    setPendingClarification(null)
    archiveInterruptedSearch()
    requestRef.current?.abort()
    requestRef.current = null
    retryRequestRef.current = null
    clearImageSearch()
    setConversationId(conversation.id)
    setMessages(conversation.messages)
    setQuery('')
    setParsed(conversation.parsed)
    setResult(conversation.result)
    setStatus(conversation.status)
    setSubmittedQuery(conversation.submittedQuery)
    setErrorMessage(conversation.errorMessage)
  }

  const archiveInterruptedSearch = () => {
    if (!requestRef.current || messages.length === 0) return
    const record: SearchConversation = {
      id: conversationId,
      title: conversationTitle,
      updatedAt: Date.now(),
      messages: [...messages, { id: crypto.randomUUID(), role: 'assistant', text: '已取消本次搜索。' }],
      parsed: result?.parsed ?? null,
      result,
      status: result ? 'success' : 'idle',
      query: '',
      submittedQuery: result?.query ?? '',
      errorMessage: '',
    }
    setConversations((current) => {
      const next = updateSearchConversations(current, record)
      saveSearchConversations(next)
      return next
    })
  }

  const cancelSearch = () => {
    requestRef.current?.abort()
    requestRef.current = null
    setStatus(result ? 'success' : 'idle')
    setParsed(result?.parsed ?? null)
    setSubmittedQuery(result?.parsed.effectiveQuery ?? result?.query ?? '')
    setErrorMessage('')
    appendMessage('assistant', '已取消本次搜索。')
  }

  const updateQuery = (value: string) => {
    setQuery(value)
    if (!workspaceActive) setPopoverOpen(true)
  }

  const submitSearch = () => {
    if (!query.trim()) return
    const previousQuery = workspaceActive && parsed?.intent !== 'compose'
      ? parsed ?? result?.parsed
      : undefined
    const previousResultIds = previousQuery
      ? result?.groups.flatMap((group) => group.items.map((item) => item.id))
      : undefined
    void runSearch(query, { previousQuery, previousResultIds })
  }

  const removeCondition = (item: ParsedGlobalSearchCondition) => {
    if (!item.sourceText) return
    const currentSearch = result?.parsed.effectiveQuery ?? result?.parsed.normalizedQuery ?? submittedQuery
    const nextQuery = currentSearch.split(item.sourceText).join(' ').replace(/\s+/g, ' ').trim()
    if (!nextQuery) {
      newConversation()
      return
    }
    const intent = result?.parsed.intent
    void runSearch(nextQuery, { intentOverride: intent === 'compose' ? undefined : intent })
  }

  const selectQuestionImage = (file?: File) => {
    if (!file) return
    const validationMessage = validateQuestionAttachment(file)
    if (validationMessage) {
      MetisMessage.error(validationMessage)
      return
    }
    if (onActivateWorkspace) {
      setPopoverOpen(false)
      onActivateWorkspace()
    } else {
      setPopoverOpen(true)
    }
    requestRef.current?.abort()
    requestRef.current = null
    retryRequestRef.current = null
    setQuery('')
    setSubmittedQuery('')
    setErrorMessage('')
    setStatus('idle')
    setResult(null)
    setParsed(null)
    const uploadId = crypto.randomUUID()
    setMessages(current => [...current, { id: uploadId, role: 'user', text: `上传文件：${file.name}`, attachment: { fileName: file.name } }])
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result !== 'string') return
        const previewUrl = reader.result
        setMessages(current => current.map(message => message.id === uploadId ? { ...message, attachment: { fileName: file.name, previewUrl } } : message))
      }
      reader.readAsDataURL(file)
    }
    startRecognition(file)
  }

  return (
    <div
      className={`global-resource-search${workspaceVisible ? ' is-open' : ''}${showTopBar ? '' : ' is-topbar-hidden'}${className ? ` ${className}` : ''}`}
      ref={rootRef}
    >
      <input
        ref={imageInputRef}
        className="global-resource-search-image-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,.pdf,.doc,.docx"
        aria-label="选择图片、PDF或Word文件"
        onChange={(event) => {
          selectQuestionImage(event.target.files?.[0])
          event.currentTarget.value = ''
        }}
      />
      {showTopBar ? (
        <GlobalResourceSearchBar
          value={query}
          panelId={panelId}
          expanded={workspaceVisible}
          loading={status === 'loading'}
          disabled={disabled}
          onChange={updateQuery}
          onFocus={() => { if (!workspaceActive) { setStatus('idle'); setPopoverOpen(true) } }}
          onSubmit={() => {
            newConversation()
            void runSearch(query)
          }}
          onClear={() => updateQuery('')}
          onImageSearch={() => imageInputRef.current?.click()}
        />
      ) : null}
      {workspaceVisible ? (
        <GlobalResourceSearchWorkspace
          id={panelId}
          style={panelStyle}
          presentation={workspaceActive ? 'task' : 'popover'}
          status={status}
          query={query}
          submittedQuery={submittedQuery}
          parsed={parsed}
          result={result}
          errorMessage={errorMessage}
          clarificationCard={pendingClarification ? <SearchClarificationCard key={pendingClarification.query} parsed={pendingClarification.parsed} onConfirm={(scope) => {
            void runSearch(`${pendingClarification.query} ${scope}`, { previousQuery: pendingClarification.parsed })
          }} /> : undefined}
          recentSearches={recentSearchEntries}
          disabled={disabled}
          onQueryChange={updateQuery}
          onSubmit={submitSearch}
          onClear={() => updateQuery('')}
          onNewSearch={() => {
            newConversation()
            rootRef.current?.querySelector<HTMLInputElement>('.ai-search-conversation-composer input')?.focus()
          }}
          conversationTitle={conversationTitle}
          messages={messages}
          conversations={conversations}
          activeConversationId={conversationId}
          onSelectConversation={selectConversation}
          onCancel={cancelSearch}
          onImageSearch={() => imageInputRef.current?.click()}
          onSuggestionSelect={(value) => {
            if (!workspaceActive) newConversation()
            void runSearch(value)
          }}
          onRetry={() => {
            const lastRequest = retryRequestRef.current
            if (lastRequest) {
              void runSearch(lastRequest.query, { ...lastRequest.options, recordMessage: false })
            } else if (submittedQuery) {
              void runSearch(submittedQuery, { recordMessage: false })
            }
          }}
          onResultSelect={(hit) => {
            setPopoverOpen(false)
            onSelectResult(hit)
          }}
          onAddQuestion={onAddQuestion}
          onAddQuestions={onAddQuestions}
          addedQuestionIds={addedQuestionIds}
          addingQuestions={addingQuestions}
          onOpenCompose={(prompt) => {
            setPopoverOpen(false)
            onOpenCompose(prompt)
          }}
          onSearchExisting={(value) => { void runSearch(value, { intentOverride: 'resource' }) }}
          onRemoveCondition={removeCondition}
          imageSearch={imageSearch}
          onRetryImageSearch={retryImageSearch}
          onReplaceImage={() => imageInputRef.current?.click()}
          onRemoveImage={resetSearch}
          onClose={() => {
            if (workspaceActive) onRequestCloseWorkspace?.()
            else setPopoverOpen(false)
          }}
        />
      ) : null}
    </div>
  )
}
