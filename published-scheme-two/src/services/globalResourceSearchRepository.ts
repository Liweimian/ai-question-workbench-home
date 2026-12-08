import {
  globalResourceSearchGroupLabels,
  globalResourceSearchGroupOrder,
  globalResourceSearchIndex,
  globalResourceSearchKnownTopics,
} from '../data/globalResourceSearchData'
import type {
  GlobalResourceSearchIndexItem,
  GlobalSearchGroupType,
  GlobalSearchNavigationTarget,
} from '../data/globalResourceSearchData'
import type { Question } from '../prototype/types'

export type { GlobalSearchGroupType, GlobalSearchNavigationTarget } from '../data/globalResourceSearchData'

export const GLOBAL_SEARCH_RESULT_LIMIT = 50

export type GlobalSearchIntent = 'resource' | 'question' | 'compose'
export type GlobalSearchSimulation = 'success' | 'empty' | 'error'
export type GlobalSearchRequestStatus = 'idle' | 'loading' | 'success' | 'error'

export interface ParsedGlobalSearchCondition {
  id: string
  label: string
  source: 'query' | 'context'
  sourceText?: string
  removable: boolean
}

export interface ParsedGlobalResourceSearchQuery {
  rawQuery: string
  normalizedQuery: string
  effectiveQuery?: string
  intent: GlobalSearchIntent
  subject?: string
  grade?: string
  volume?: string
  textbook?: string
  topic?: string
  focus?: string
  questionType?: string
  difficulty?: string
  preferredDifficulty?: string
  region?: string
  years?: number[]
  paperType?: string
  position?: string
  clarification?: string
  refinement?: boolean
  more?: boolean
  excludedResultIds?: string[]
  resourceTypes: GlobalSearchGroupType[]
  strictResourceTypes: boolean
  searchTerms: string[]
  conditions: ParsedGlobalSearchCondition[]
}

export interface GlobalResourceSearchHit {
  id: string
  groupType: GlobalSearchGroupType
  title: string
  meta: string
  sourceLabel: string
  questionCount?: number
  question?: Question
  sources?: GlobalResourceSearchIndexItem['sources']
  matchedLabel: string
  matchedSections?: string[]
  actionLabel: string
  target: GlobalSearchNavigationTarget
  score: number
}

export interface GlobalResourceSearchGroup {
  type: GlobalSearchGroupType
  label: string
  total: number
  items: GlobalResourceSearchHit[]
}

export interface GlobalResourceSearchResult {
  query: string
  parsed: ParsedGlobalResourceSearchQuery
  groups: GlobalResourceSearchGroup[]
  total: number
  attachmentMatch?: { cutCount: number; matchedCount: number; demo: boolean }
  demoFallback?: boolean
  limitReached?: boolean
  matchedTypeCount: number
  searchedAt: number
}

export interface GlobalResourceSearchRequest {
  query: string
  currentScope?: string
  signal?: AbortSignal
  latencyMs?: number
  resolutionLatencyMs?: number
  simulate?: GlobalSearchSimulation
  intentOverride?: Exclude<GlobalSearchIntent, 'compose'>
  previousQuery?: ParsedGlobalResourceSearchQuery
  previousResultIds?: readonly string[]
  resolvedQuery?: ParsedGlobalResourceSearchQuery
}

export interface GlobalResourceSearchRepository {
  parse(query: string, currentScope?: string, intentOverride?: Exclude<GlobalSearchIntent, 'compose'>): ParsedGlobalResourceSearchQuery
  resolve?(request: GlobalResourceSearchRequest): Promise<ParsedGlobalResourceSearchQuery>
  search(request: GlobalResourceSearchRequest): Promise<GlobalResourceSearchResult>
}

export type GlobalResourceSearchErrorCode = 'INVALID_QUERY' | 'REQUEST_FAILED' | 'ABORTED'

export class GlobalResourceSearchError extends Error {
  readonly code: GlobalResourceSearchErrorCode

  constructor(code: GlobalResourceSearchErrorCode, message: string) {
    super(message)
    this.name = 'GlobalResourceSearchError'
    this.code = code
  }
}

const resourceTypePatterns: Array<{
  type: Exclude<GlobalSearchGroupType, 'question'>
  pattern: RegExp
}> = [
  { type: 'workbook', pattern: /(?:练习册|作业本|教辅)/ },
  { type: 'sync', pattern: /(?:同步练习|同步题|课时练习)/ },
  { type: 'special', pattern: /(?:专项练习|专题练习|专练|专项|专题)/ },
  { type: 'paper', pattern: /(?:试卷|卷子|模拟卷|真题|月考|期中|期末|中考|半期考|单元测试)/ },
]

const subjectCandidates = [
  '小学数学',
  '初中数学',
  '高中数学',
  '小学语文',
  '初中语文',
  '高中语文',
  '小学英语',
  '初中英语',
  '高中英语',
]

const gradePattern = /(?:[一二三四五六七八九]年级|初[一二三]|高[一二三]|小[一二三四五六])(?:[（(]?[上下](?:册|学期)?[）)]?)?/
const textbookPattern = /(?:人教版|北京课改版|北京版|北师大版|苏教版)/
const questionTypePattern = /(?:选择题|单选题|多选题|填空题|解答题|判断题|计算题|应用题)/
const easierPattern = /(?:更)?(?:简单|容易)(?:一点|一些|点|些)?|较易/
const harderPattern = /更难|难(?:一点|一些|点|些)/
const difficultyPattern = new RegExp(`${easierPattern.source}|${harderPattern.source}|基础|中等|提升|较难|困难`)
const focusPattern = /(?:图[象像]|看图(?![象像])|交点|平移|象限)(?:题)?/
const regionPattern = /北京(?:市)?(?:朝阳区|海淀区)?|上海(?:市)?|天津(?:市)?|重庆(?:市)?|河北(?:省)?|河南(?:省)?|山东(?:省)?|江苏(?:省)?|浙江(?:省)?|广东(?:省)?|深圳(?:市)?|广州(?:市)?|杭州(?:市)?/
const yearPattern = /(?:最近|近|过去)[一二两三四五六七八九十\d]+年|20\d{2}(?:\s*[-—至]\s*20\d{2})?(?:学年|年)/
const paperTypePattern = /中考真题|真题|中考(?:题|卷)|一模|二模|模拟(?:卷|题)?|半期考|期中|期末|月考|单元测试/
const positionPattern = /(?:每个模块(?:的)?)?最后一道(?:选择题|单选题|多选题|填空题|解答题|判断题|计算题|应用题|大题|题)?/g
const refinementPattern = /^(?:这次|接着)?(?:只(?:看|要|搜|找|查)|仅(?:看|要|搜|找|查)?|筛选|换成|改成|改为|换到|再(?:看|筛)|限定(?:为|在)?|限制(?:为|在)?|简单(?:一?点|一些)?|容易(?:一?点|一些)?)/
const clearDifficultyPattern = /不限难度|难度不限|(?:不要|取消)(?:限制难度|难度限制)/
const clearQuestionTypePattern = /不限题型|题型不限|(?:不要|取消)(?:限制题型|题型限制)/
const moreSearchPattern = /^(?:再(?:找|来|搜)(?:几[道题套份张条]|一些)(?:题目|题|资源)?|还有(?:吗|么|呢)?(?=[。！!？?]|$))/
const targetChangePattern = /^(?:还是|改找|改成|改为|换找|换成|换作|(?:就)?按(?:这些|刚才(?:的)?|原来(?:的)?)条件)/
const wholeResourcePattern = /整套|整卷|(?:一|1)(?:套|份|张|本)/
const questionTargetPattern = /独立题目|单题|(?:找|搜|查)题(?:吧|目)?[。！!？?]?$/
const difficultyRank = ['基础', '中等', '提升', '较难', '困难']
const searchActionPattern = /^(?:(?:请|帮我|麻烦|给我|我想|想)\s*)*(?:找|搜|查|看(?!图))/
const newSearchPattern = /^(?:(?:请|帮我|麻烦|给我|我想|想)\s*)*(?:找|搜|查)(?:一|1|\d+)(?:整)?(?:套|份|本|张|道)/
const sourceContinuationPattern = /(?:里|中|内)(?:面)?的?(?:吧|呢)?[。！？!?]?$|^(?:从|限于|限定在|限制在)/
const composePattern = /(?:^|[\s，、。！？])(?:请)?(?:帮我|给我|我想|想要)?(?:(?:AI\s*)?组题|组卷|(?:组|生成|编|出)(?:一|1)?(?:份|套|张)?[^，。]{0,12}(?:练习|作业|练习卷|试卷|卷子))/i
const genericExercisePattern = /(?:章节练习|课时练习|单元练习|练习资源|(?:章节|课时|单元)?作业|练习)/
const questionIntentPattern = /(?:单题|题目|找题|搜题|一道|一题|\d+道|选择题|单选题|多选题|填空题|解答题|判断题|计算题|应用题)/

function normalizeQuery(query: string) {
  return query.trim().replace(/\s+/g, ' ')
}

function compactSearchText(value: string) {
  return value.toLowerCase().replace(/\s+/g, '').replace(/图像/g, '图象')
}

function unique<T>(values: T[]) {
  return Array.from(new Set(values))
}

function firstIncludedCandidate(value: string, candidates: string[]) {
  return candidates.find((candidate) => value.includes(candidate))
}

function matchText(value: string, pattern: RegExp) {
  return value.match(pattern)?.[0]
}

function withoutVolume(value?: string) {
  return value?.replace(/[（(]?[上下](?:册|学期)?[）)]?$/, '')
}

function normalizeGrade(value?: string) {
  const gradeOnly = withoutVolume(value)
  if (!gradeOnly) return undefined
  const aliases: Record<string, string> = {
    '初一': '七年级',
    '初二': '八年级',
    '初三': '九年级',
  }
  return aliases[gradeOnly] ?? gradeOnly
}

function extractVolume(value?: string) {
  if (!value) return undefined
  const volume = value.match(/([上下])(?:册|学期)?[）)]?$/)?.[1]
  if (volume) return `${volume}册`
  return undefined
}

function supportsMockScope(currentScope?: string) {
  return !currentScope || currentScope.includes('初中数学')
}

function condition(
  id: string,
  label: string | undefined,
  source: ParsedGlobalSearchCondition['source'],
  sourceText?: string,
): ParsedGlobalSearchCondition | null {
  if (!label) return null
  return {
    id,
    label,
    source,
    sourceText,
    removable: source === 'query' && Boolean(sourceText),
  }
}

function findTopic(query: string) {
  return globalResourceSearchKnownTopics.find((topic) => query.includes(topic))
}

function resolveYears(sourceText?: string): number[] | undefined {
  if (!sourceText) return undefined
  const explicitYears = Array.from(sourceText.matchAll(/20\d{2}/g), ([year]) => Number(year))
  if (explicitYears.length === 1) return explicitYears
  if (explicitYears.length === 2) {
    const [start, end] = explicitYears.sort((left, right) => left - right)
    return Array.from({ length: end - start + 1 }, (_, index) => start + index)
  }

  const yearCounts: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
  const countText = sourceText.replace(/最近|近|过去|年/g, '')
  const count = yearCounts[countText] ?? Number(countText)
  if (!Number.isInteger(count) || count < 1 || count > 100) return undefined
  const year = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Shanghai' }).format(new Date()))
  return Array.from({ length: count }, (_, index) => year - count + 1 + index)
}

function normalizePaperType(sourceText?: string) {
  if (!sourceText) return undefined
  if (/真题|中考/.test(sourceText)) return '中考真题'
  if (/一模|二模|模拟/.test(sourceText)) return '模拟'
  return sourceText === '半期考' ? '期中' : sourceText
}

function deriveSearchTerms(
  query: string,
  removableParts: Array<string | undefined>,
) {
  let residual = query.toLowerCase().replace(moreSearchPattern, '').replace(targetChangePattern, '')
  // Remove phrases before their component words so a partial token cannot be left behind.
  const parts = unique(removableParts.filter((part): part is string => Boolean(part)))
    .sort((left, right) => right.length - left.length)
  for (const part of parts) {
    residual = residual.split(part.toLowerCase()).join(' ')
  }
  residual = residual
    .replace(/(?:帮我|请|我想|想要|需要|给我|找一下|搜一下|查一下|查找|搜索|检索|查看|找|搜|有没有|相关的|相关|一些|几个|(?:组|生成|编|出)(?:一|1)?(?:份|套|张)?)/g, ' ')
    .replace(/[，,。；;？?！!、/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return unique(residual.split(' ')
    .map((term) => term.replace(refinementPattern, '').replace(/^(?:想)?(?:看看|看下|看一下|看)$/, ''))
    .filter((term) => term.length > 1
      && !/^(?:的题|的资源|这些|这次|相关题目|里(?:面)?的|中(?:间)?的|内(?:面)?的|最好|想|试试|简单些|整套|整卷|[一两二三四五六七八九十\d]+(?:套|份|本|张|道))$/.test(term)))
}

export function parseGlobalResourceSearchQuery(
  rawQuery: string,
  currentScope = '初中数学',
  intentOverride?: Exclude<GlobalSearchIntent, 'compose'>,
): ParsedGlobalResourceSearchQuery {
  const normalizedQuery = normalizeQuery(rawQuery)
  const queryScopedSubject = firstIncludedCandidate(normalizedQuery, subjectCandidates)
  const contextSubject = firstIncludedCandidate(currentScope, subjectCandidates) ?? (currentScope.trim() || undefined)
  const querySubjectName = queryScopedSubject ? undefined : matchText(normalizedQuery, /(?:数学|语文|英语)/)
  const querySubjectText = queryScopedSubject ?? querySubjectName
  const scopedStage = contextSubject?.match(/^(小学|初中|高中)/)?.[0]
  const querySubject = queryScopedSubject ?? (querySubjectName && scopedStage ? `${scopedStage}${querySubjectName}` : undefined)
  const queryGradeText = matchText(normalizedQuery, gradePattern)
  const contextGradeText = matchText(currentScope, gradePattern)
  const selectedGradeText = queryGradeText ?? contextGradeText
  const grade = normalizeGrade(selectedGradeText)
  const attachedVolume = queryGradeText?.slice(withoutVolume(queryGradeText)?.length)
  const queryVolumeText = attachedVolume || matchText(normalizedQuery, /[上下](?:册|学期)/)
  const volume = extractVolume(queryVolumeText) ?? extractVolume(contextGradeText)
  const queryTextbook = matchText(normalizedQuery, textbookPattern)
  const contextTextbook = matchText(currentScope, textbookPattern)
  const topic = findTopic(normalizedQuery)
  const focusText = matchText(normalizedQuery, focusPattern)
  const focusCandidate = focusText ? compactSearchText(focusText.replace(/题$/, '')).replace('看图', '图象') : undefined
  const focus = focusCandidate && !compactSearchText(topic ?? '').includes(focusCandidate) ? focusCandidate : undefined
  const questionType = matchText(normalizedQuery, questionTypePattern)
  const difficultyText = matchText(normalizedQuery, difficultyPattern)
  const preferredDifficulty = difficultyText && easierPattern.test(difficultyText) ? '基础'
    : difficultyText && harderPattern.test(difficultyText) ? '偏难' : undefined
  const difficulty = preferredDifficulty ? undefined : difficultyText
  const regionText = matchText(queryTextbook ? normalizedQuery.replace(queryTextbook, ' ') : normalizedQuery, regionPattern)
  const yearText = matchText(normalizedQuery, yearPattern)
  const sourcePaperText = matchText(normalizedQuery, paperTypePattern)
  const relevanceOnlyPaperType = /(?:期末|期中|月考)(?:复习|备考|复习用)/.test(normalizedQuery)
  const namedResource = globalResourceSearchIndex.find((item) => item.groupType !== 'question'
    && compactSearchText(normalizedQuery).includes(compactSearchText(item.title)))
  const paperType = relevanceOnlyPaperType || (namedResource && namedResource.groupType !== 'paper')
    ? undefined
    : normalizePaperType(sourcePaperText)
  const positionTexts = Array.from(normalizedQuery.matchAll(positionPattern), ([position]) => position)
  const position = positionTexts.length ? positionTexts.join('、') : undefined
  const explicitMatches = resourceTypePatterns.flatMap(({ type, pattern }) => {
    const sourceText = matchText(normalizedQuery, pattern)
    return sourceText ? [{ type, sourceText }] : []
  })
  const genericExerciseText = explicitMatches.length === 0 ? matchText(normalizedQuery, genericExercisePattern) : undefined
  const questionIntentText = matchText(normalizedQuery, questionIntentPattern)
  const questionsWithinResource = /(?:卷|真题|练习册|模块)(?:中|里|内)|(?:期末|期中|月考)(?:复习|备考)/.test(normalizedQuery)
  const wantsWholeResource = wholeResourcePattern.test(normalizedQuery)
  const explicitQuestionIntent = Boolean(position || (questionIntentText
    && (questionsWithinResource || (!wantsWholeResource && explicitMatches.length === 0 && !genericExerciseText))))
  const defaultQuestionIntent = !namedResource && explicitMatches.length === 0
    && Boolean(topic || focus || queryGradeText || preferredDifficulty)
    && !wantsWholeResource
  const detectedComposeIntent = composePattern.test(normalizedQuery)
  const more = moreSearchPattern.test(normalizedQuery)

  let intent: GlobalSearchIntent
  let resourceTypes: GlobalSearchGroupType[]
  let strictResourceTypes = true

  if (!intentOverride && detectedComposeIntent) {
    intent = 'compose'
    resourceTypes = []
  } else if (intentOverride === 'question' || (!intentOverride && (explicitQuestionIntent || defaultQuestionIntent))) {
    intent = 'question'
    resourceTypes = ['question']
  } else if (namedResource) {
    intent = 'resource'
    resourceTypes = [namedResource.groupType]
  } else if (explicitMatches.length > 0) {
    intent = 'resource'
    resourceTypes = unique(explicitMatches.map(({ type }) => type))
  } else if (genericExerciseText || wantsWholeResource || intentOverride === 'resource') {
    intent = 'resource'
    resourceTypes = ['workbook', 'sync', 'special', 'paper']
  } else {
    intent = 'question'
    resourceTypes = ['question']
    strictResourceTypes = false
  }

  const typeConditions: ParsedGlobalSearchCondition[] = intent === 'compose'
    ? []
    : intent === 'question'
      ? [condition('resource:question', '单题', 'query', questionIntentText === questionType || position ? undefined : questionIntentText) as ParsedGlobalSearchCondition]
      : explicitMatches.length > 0
        ? explicitMatches.map(({ type, sourceText }) => condition(
          `resource:${type}`,
          globalResourceSearchGroupLabels[type],
          'query',
          sourceText === sourcePaperText && paperType ? undefined : sourceText,
        ) as ParsedGlobalSearchCondition)
        : genericExerciseText
          ? [condition('resource:exercise', '章节练习资源', 'query', genericExerciseText) as ParsedGlobalSearchCondition]
          : []

  const parsedConditions = [
    condition(
      'subject',
      querySubject ?? contextSubject,
      querySubject ? 'query' : 'context',
      querySubjectText,
    ),
    condition(
      'grade',
      grade,
      queryGradeText ? 'query' : 'context',
      withoutVolume(queryGradeText),
    ),
    condition('volume', volume, queryVolumeText ? 'query' : 'context', queryVolumeText),
    condition(
      'textbook',
      queryTextbook ?? contextTextbook,
      queryTextbook ? 'query' : 'context',
      queryTextbook,
    ),
    condition('topic', topic, 'query', topic),
    condition('focus', focus ? `${focus}相关` : undefined, 'query', focusText),
    condition('questionType', position ? undefined : questionType, 'query', questionType),
    condition('difficulty', preferredDifficulty ? `${preferredDifficulty}优先` : difficulty, 'query', difficultyText),
    condition('region', regionText, 'query', regionText),
    condition('years', yearText, 'query', yearText),
    condition('paperType', paperType, 'query', sourcePaperText),
    condition('position', position, 'query', positionTexts.length === 1 ? positionTexts[0] : undefined),
    ...typeConditions,
  ].filter((item): item is ParsedGlobalSearchCondition => Boolean(item))

  const searchTerms = deriveSearchTerms(normalizedQuery, [
    querySubjectText,
    queryGradeText,
    queryVolumeText,
    queryTextbook,
    topic,
    focus ? focusText : undefined,
    questionType,
    difficultyText,
    regionText,
    yearText,
    sourcePaperText,
    matchText(normalizedQuery, clearDifficultyPattern),
    matchText(normalizedQuery, clearQuestionTypePattern),
    genericExerciseText,
    questionIntentText,
    ...explicitMatches.map(({ sourceText }) => sourceText),
    ...positionTexts,
  ])

  return {
    rawQuery,
    normalizedQuery,
    intent,
    subject: querySubject ?? contextSubject,
    grade,
    volume,
    textbook: queryTextbook ?? contextTextbook,
    topic,
    focus,
    questionType,
    difficulty,
    preferredDifficulty,
    region: regionText,
    years: resolveYears(yearText),
    paperType,
    position,
    more,
    clarification: position && !paperType && !namedResource && !explicitMatches.some(({ type }) => type === 'paper')
      ? '你想找哪张试卷，或者哪类试卷里的题？'
      : more && !topic && !focus && !paperType && !questionType ? '你想继续找哪类题或资源？' : undefined,
    resourceTypes,
    strictResourceTypes,
    searchTerms,
    conditions: parsedConditions,
  }
}

function shouldRefine(query: string, current: ParsedGlobalResourceSearchQuery, previous: ParsedGlobalResourceSearchQuery) {
  if (refinementPattern.test(query) || current.more || getTargetChange(query) || clearDifficultyPattern.test(query) || clearQuestionTypePattern.test(query)) return true
  if (newSearchPattern.test(query)) return false
  if (previous.clarification) return !(current.topic && searchActionPattern.test(query))
  if (current.paperType && sourceContinuationPattern.test(query)) return true

  // A bare filter can refine the current search, while an independently phrased request starts afresh.
  return !searchActionPattern.test(query)
    && !current.topic
    && current.searchTerms.length === 0
    && current.conditions.some(({ id, source }) => source === 'query' && !id.startsWith('resource:') && id !== 'position')
}

function getTargetChange(query: string): Exclude<GlobalSearchIntent, 'compose'> | undefined {
  if (!targetChangePattern.test(query)) return undefined
  if (questionTargetPattern.test(query)) return 'question'
  if (wholeResourcePattern.test(query)) return 'resource'
  if (/^(?:改找|换找)/.test(query) && !sourceContinuationPattern.test(query)
    && !query.includes('最后一道') && resourceTypePatterns.some(({ pattern }) => pattern.test(query))) return 'resource'
  return undefined
}

function hasPaperScope(query: ParsedGlobalResourceSearchQuery) {
  return Boolean(query.paperType || (query.resourceTypes.length === 1 && query.resourceTypes[0] === 'paper'))
}

function resolveQuery(request: GlobalResourceSearchRequest, query: string): ParsedGlobalResourceSearchQuery {
  const current = parseGlobalResourceSearchQuery(query, request.currentScope, request.intentOverride)
  const previous = request.previousQuery
  if (!previous || previous.intent === 'compose' || current.intent === 'compose' || request.intentOverride) return current
  if (!shouldRefine(query, current, previous)) return current

  const targetChange = getTargetChange(query)
  const switchesToResources = targetChange === 'resource' && previous.intent === 'question'
  const requestedResourceTypes = current.resourceTypes.filter((type) => type !== 'question')
  const replacesResourceType = targetChange === 'resource' && requestedResourceTypes.length > 0
  const dropsPaperType = replacesResourceType && !requestedResourceTypes.includes('paper')
  const position = targetChange === 'resource' ? undefined : current.position ?? previous.position
  const paperType = dropsPaperType ? undefined : current.paperType ?? previous.paperType
  const intent = targetChange ?? (position ? 'question' : previous.intent)
  const changesPaperSource = intent === 'resource' && Boolean(current.paperType || (targetChange && paperType))
  const changesResourceType = Boolean(targetChange) || changesPaperSource
  const clearsQuestionType = targetChange === 'resource' || clearQuestionTypePattern.test(query)
  const clearsDifficulty = clearDifficultyPattern.test(query) || switchesToResources
  const currentConditions = current.conditions.filter((item) => item.source === 'query'
    && !item.id.startsWith('resource:')
    && !(targetChange === 'resource' && (item.id === 'position' || item.id === 'questionType')))
  const changed = new Set(currentConditions.map((item) => item.id))
  if (clearsQuestionType) changed.add('questionType')
  if (clearsDifficulty) changed.add('difficulty')
  if (targetChange === 'resource') changed.add('position')
  if (dropsPaperType) changed.add('paperType')
  const subjectChanged = changed.has('subject') && current.subject !== previous.subject
  const topicChanged = subjectChanged || Boolean(current.topic && current.topic !== previous.topic)
  const priorConditions = previous.conditions.filter((item) => !changed.has(item.id)
    && !(topicChanged && item.id === 'focus')
    && !(subjectChanged && item.id === 'topic')
    && !(changesResourceType && item.id.startsWith('resource:')))
  const nextTypeConditions = changesPaperSource
    ? current.conditions.filter(({ id }) => id === 'resource:paper')
    : targetChange ? current.conditions.filter(({ id }) => id.startsWith('resource:')) : []
  if (targetChange === 'resource' && nextTypeConditions.length === 0) {
    nextTypeConditions.push({ id: 'resource:all', label: '整套资源', source: 'query', sourceText: '整套', removable: false })
  }
  const conditions = [...priorConditions, ...currentConditions, ...nextTypeConditions].map((item) => item.id === 'volume' && item.removable
    ? { ...item, sourceText: item.label }
    : item)
  const searchTerms = unique([...(topicChanged ? [] : previous.searchTerms), ...current.searchTerms])
  const effectiveQuery = unique([
    ...conditions.flatMap(({ source, sourceText, label, id }) => source === 'query' && sourceText
      ? [sourceText]
      : id === 'position' ? [label] : []),
    ...searchTerms,
  ]).join(' ')
  return {
    ...current,
    effectiveQuery,
    refinement: true,
    intent,
    subject: changed.has('subject') ? current.subject : previous.subject ?? current.subject,
    grade: changed.has('grade') ? current.grade : previous.grade ?? current.grade,
    volume: changed.has('grade') || changed.has('volume') ? current.volume ?? previous.volume : previous.volume ?? current.volume,
    textbook: changed.has('textbook') ? current.textbook : previous.textbook ?? current.textbook,
    topic: current.topic ?? (subjectChanged ? undefined : previous.topic),
    focus: current.focus ?? (topicChanged ? undefined : previous.focus),
    questionType: targetChange === 'resource' ? undefined : current.questionType ?? (clearsQuestionType ? undefined : previous.questionType),
    difficulty: changed.has('difficulty') ? current.difficulty : previous.difficulty,
    preferredDifficulty: changed.has('difficulty') ? current.preferredDifficulty : previous.preferredDifficulty,
    paperType,
    position,
    region: current.region ?? previous.region,
    years: current.years ?? previous.years,
    clarification: position && !hasPaperScope(previous) && !hasPaperScope(current)
      ? current.clarification ?? previous.clarification
      : undefined,
    resourceTypes: intent === 'question' ? ['question']
      : changesPaperSource ? ['paper'] : replacesResourceType ? requestedResourceTypes : previous.resourceTypes,
    strictResourceTypes: changesResourceType || previous.strictResourceTypes,
    searchTerms,
    conditions,
    excludedResultIds: current.more ? unique([...(previous.excludedResultIds ?? []), ...(request.previousResultIds ?? [])]) : undefined,
  }
}

function matchesQuestionType(item: GlobalResourceSearchIndexItem, questionType: string) {
  const question = item.question
  if (!question) return false
  if (questionType === '单选题') return question.type === '选择题' && /^[A-Z]$/.test(question.answer.trim())
  if (questionType === '多选题') return question.type === '选择题' && /^[A-Z](?:[、,， ]?[A-Z])+$/.test(question.answer.trim())
  return question.type === questionType || (/计算题|应用题/.test(questionType) && item.searchText.includes(questionType))
}

function matchesSourceFilters(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery) {
  const source = item.sourceRecord
  const sourceText = source ? [source.title, source.meta, ...(source.tags ?? [])].join(' ') : item.question?.sourceDetail ?? ''

  if (parsed.region) {
    const normalized = sourceText.replace(/市|省/g, '')
    if (!normalized.includes(parsed.region.replace(/市|省/g, ''))) return false
  }
  if (parsed.years) {
    const years = resolveYears(sourceText.match(/20\d{2}(?:\s*[-—至]\s*20\d{2})?\s*(?:学年|年)/)?.[0])
    if (!years?.some((year) => parsed.years?.includes(year))) return false
  }
  if (parsed.paperType) {
    const paperType = normalizePaperType(source?.highlight && source.sourceType === 'paper' ? source.highlight : matchText(sourceText, paperTypePattern))
    if (paperType !== parsed.paperType) return false
  }
  return true
}

function itemMatchesQuery(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery) {
  const text = compactSearchText(item.searchText)

  if (parsed.subject && item.subject !== parsed.subject) return false
  if (parsed.grade && item.grade !== parsed.grade) return false
  if (parsed.volume && item.volume && item.volume !== parsed.volume) return false

  if (parsed.topic && !text.includes(compactSearchText(parsed.topic))) return false
  if (parsed.focus && !text.includes(compactSearchText(parsed.focus))) return false
  if (parsed.questionType && item.groupType === 'question' && !matchesQuestionType(item, parsed.questionType)) return false
  if (parsed.difficulty && item.groupType === 'question' && !text.includes(compactSearchText(parsed.difficulty))) return false

  if (!parsed.topic && parsed.searchTerms.length > 0) {
    const matchesResidualTerms = parsed.searchTerms.every((term) => text.includes(compactSearchText(term)))
    if (!matchesResidualTerms) return false
  }

  if (parsed.textbook && item.textbook && item.textbook !== parsed.textbook) return false

  return matchesSourceFilters(item, parsed)
}

function scoreItem(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery) {
  const text = compactSearchText(item.searchText)
  const title = compactSearchText(item.title)
  let score = Math.min(20, Math.log10(item.popularity + 1) * 5)

  if (parsed.topic) {
    const topic = compactSearchText(parsed.topic)
    if (title.includes(topic)) score += 120
    else if (item.sections.some((section) => compactSearchText(section).includes(topic))) score += 100
    else if (item.knowledgePoints.some((point) => compactSearchText(point).includes(topic))) score += 90
  }
  for (const term of parsed.searchTerms) {
    const compactTerm = compactSearchText(term)
    if (title.includes(compactTerm)) score += 45
    else if (text.includes(compactTerm)) score += 24
  }
  if (parsed.grade && text.includes(compactSearchText(parsed.grade))) score += 16
  if (parsed.volume && text.includes(compactSearchText(parsed.volume))) score += 8
  if (parsed.textbook && text.includes(compactSearchText(parsed.textbook))) score += 18
  if (parsed.questionType && text.includes(compactSearchText(parsed.questionType))) score += 20
  if (parsed.difficulty && text.includes(compactSearchText(parsed.difficulty))) score += 12
  if (parsed.preferredDifficulty === '偏难') {
    const difficulty = item.question?.difficulty ?? difficultyRank.find((level) => item.meta.includes(level))
    if (difficulty) score += Math.max(0, difficultyRank.indexOf(difficulty)) * 20
  } else if (parsed.preferredDifficulty && (item.question?.difficulty === parsed.preferredDifficulty || item.meta.includes(parsed.preferredDifficulty))) score += 30
  return Math.round(score * 100) / 100
}

function matchingAnchor(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery) {
  if (parsed.focus) {
    const focus = compactSearchText(parsed.focus)
    const matched = item.sections.find((section) => compactSearchText(section).includes(focus))
      ?? item.knowledgePoints.find((point) => compactSearchText(point).includes(focus))
    if (matched) return matched
  }
  const topic = parsed.topic ? compactSearchText(parsed.topic) : ''
  if (topic) {
    return item.sections.find((section) => compactSearchText(section).includes(topic))
      ?? item.knowledgePoints.find((point) => compactSearchText(point).includes(topic))
  }
  return item.target.anchorLabel ?? item.sections[0] ?? item.knowledgePoints[0]
}

function matchingSections(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery) {
  if (item.groupType !== 'workbook') return []
  const terms = [parsed.topic, ...parsed.searchTerms].filter((term): term is string => Boolean(term))
  if (terms.length === 0) return item.sections
  const matched = item.sections.filter((section) => terms.some((term) => compactSearchText(section).includes(compactSearchText(term))))
  return matched.length > 0 ? matched : item.sections
}

function matchedLabel(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery, anchor?: string) {
  if (item.groupType === 'question') {
    return `知识点：${item.knowledgePoints[0] ?? anchor ?? '相关知识点'}`
  }
  if (item.groupType === 'paper') {
    const topic = parsed.topic ?? item.knowledgePoints[0] ?? '相关考点'
    return `匹配内容：${topic}`
  }
  if (item.groupType === 'special') return `匹配专题：${anchor ?? item.title}`
  return `匹配章节：${anchor ?? item.tags[0] ?? '相关章节'}`
}

function actionLabel(type: GlobalSearchGroupType) {
  if (type === 'question') return '查看并选题'
  if (type === 'paper') return '查看试卷'
  return '进入命中位置'
}

function toSearchHit(item: GlobalResourceSearchIndexItem, parsed: ParsedGlobalResourceSearchQuery): GlobalResourceSearchHit {
  const anchor = matchingAnchor(item, parsed)
  const keyword = parsed.topic ?? (parsed.searchTerms.length > 0 ? parsed.searchTerms.join(' ') : undefined)
  return {
    id: item.id,
    groupType: item.groupType,
    title: item.title,
    meta: item.meta,
    sourceLabel: item.sourceLabel,
    questionCount: item.questionCount,
    question: item.question,
    sources: item.sources,
    matchedLabel: matchedLabel(item, parsed, anchor),
    matchedSections: matchingSections(item, parsed),
    actionLabel: actionLabel(item.groupType),
    target: {
      ...item.target,
      anchorLabel: anchor ?? item.target.anchorLabel,
      keyword,
      subject: parsed.subject,
      grade: parsed.grade,
      textbook: parsed.textbook,
      questionType: parsed.questionType,
      difficulty: parsed.difficulty,
    },
    score: scoreItem(item, parsed),
  }
}

function emptyResult(query: string, parsed: ParsedGlobalResourceSearchQuery): GlobalResourceSearchResult {
  return {
    query,
    parsed,
    groups: [],
    total: 0,
    matchedTypeCount: 0,
    searchedAt: Date.now(),
  }
}

function waitForMockLatency(latencyMs: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GlobalResourceSearchError('ABORTED', '搜索已取消'))
      return
    }
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, Math.max(0, latencyMs))
    const onAbort = () => {
      globalThis.clearTimeout(timer)
      reject(new GlobalResourceSearchError('ABORTED', '搜索已取消'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function resolveGlobalResourceSearch(
  request: GlobalResourceSearchRequest,
): Promise<ParsedGlobalResourceSearchQuery> {
  const query = normalizeQuery(request.query)
  if (!query) throw new GlobalResourceSearchError('INVALID_QUERY', '请输入要查找的题目或资源')

  await waitForMockLatency(request.resolutionLatencyMs ?? 440, request.signal)
  return resolveQuery(request, query)
}

export async function searchGlobalResources(
  request: GlobalResourceSearchRequest,
): Promise<GlobalResourceSearchResult> {
  const query = normalizeQuery(request.query)
  if (!query) throw new GlobalResourceSearchError('INVALID_QUERY', '请输入要查找的题目或资源')

  const parsed = request.resolvedQuery ?? resolveQuery(request, query)
  await waitForMockLatency(request.latencyMs ?? (request.resolvedQuery ? 720 : 420), request.signal)

  if (request.simulate === 'error') {
    throw new GlobalResourceSearchError('REQUEST_FAILED', '搜索失败，请稍后重试')
  }
  if (request.simulate === 'empty' || parsed.intent === 'compose' || parsed.clarification) return emptyResult(query, parsed)
  if (!supportsMockScope(parsed.subject)) return emptyResult(query, parsed)
  // The prototype search index has no verified original-paper question order.
  if (parsed.position) return emptyResult(query, parsed)

  const requestedTypes = parsed.resourceTypes.length > 0 ? parsed.resourceTypes : globalResourceSearchGroupOrder
  const groupOrder = unique(requestedTypes).filter((type) => parsed.intent === 'question' ? type === 'question' : type !== 'question')
  const groupTypes = new Set(groupOrder)
  const excluded = new Set(parsed.excludedResultIds)
  const matches = globalResourceSearchIndex
    .filter((item) => groupTypes.has(item.groupType) && !excluded.has(item.id) && itemMatchesQuery(item, parsed))
    .map((item) => toSearchHit(item, parsed))
    .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title, 'zh-CN'))
  const hits = matches.slice(0, GLOBAL_SEARCH_RESULT_LIMIT)

  const groups = groupOrder.flatMap((type) => {
    const items = hits.filter((hit) => hit.groupType === type)
    return items.length > 0
      ? [{ type, label: globalResourceSearchGroupLabels[type], total: items.length, items }]
      : []
  })

  return {
    query,
    parsed,
    groups,
    total: hits.length,
    limitReached: matches.length > hits.length,
    matchedTypeCount: groups.length,
    searchedAt: Date.now(),
  }
}

export const globalResourceSearchRepository: GlobalResourceSearchRepository = {
  parse: parseGlobalResourceSearchQuery,
  resolve: resolveGlobalResourceSearch,
  search: searchGlobalResources,
}


/** Demo adapter for the existing cut-question → top-one image-similarity service.
 * Production must supply one match (or no match) per actual detected question.
 * This fixture demonstrates three detected questions; it does not inspect pixels.
 */
export async function searchAttachmentSimilarQuestions(fileName: string, signal?: AbortSignal): Promise<GlobalResourceSearchResult> {
  const result = await searchGlobalResources({ query: '函数', currentScope: '初中数学', intentOverride: 'question', signal })
  const items = result.groups.flatMap(group => group.items).filter(hit => hit.question).slice(0, 3)
  return { ...result, query: fileName, groups: items.length ? [{ type: 'question', label: '单题', total: items.length, items }] : [],
    total: items.length, matchedTypeCount: items.length ? 1 : 0, limitReached: false,
    parsed: { ...result.parsed, rawQuery: fileName, conditions: [], searchTerms: [] },
    attachmentMatch: { cutCount: 3, matchedCount: items.length, demo: true } }
}
