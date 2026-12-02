export type EntityId = string
export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error'
export type ResourceType = 'workbook' | 'paper' | 'sync' | 'special'
export type LibraryInitialView = ResourceType | 'chapter'
export interface OpenAddOptions {
  libraryView?: LibraryInitialView
  searchKeyword?: string
  chapterNode?: string
  questionId?: string
  questionType?: QuestionType
  difficulty?: Difficulty
}
export type AddQuestionMode = 'menu' | 'resource' | 'district' | 'school' | 'compose' | 'create' | 'upload' | 'personalized' | 'manual'
export type InspectorView = 'info' | 'ai'
export type Difficulty = '基础' | '中等' | '提升'
export type QuestionOrigin = 'question-bank' | 'ai-original' | 'upload' | 'manual'
export type DocumentStatus = '草稿' | '已保存' | '已布置'
export type DocumentSyncState = 'clean' | 'dirty' | 'saving' | 'saved' | 'error'
export type MyResourceKind = '试卷' | '练习' | '题目' | '文件' | '练习册'
export type WorkbenchDocumentKind = '练习' | '试卷'
export type PaperAnswerMode = '原卷作答' | '答题卡作答'
export type DocumentOutputLock = 'download' | 'print' | 'assign' | 'share' | 'answer-sheet'

export interface AnswerSheetState {
  generatedAt?: string
  sourceFingerprint?: string
  outdated?: boolean
  layout?: 'a3-double' | 'a3-single' | 'a4-single'
  infoOpen?: boolean
  updatedAt?: string
}
export type QuestionType = '选择题' | '填空题' | '解答题'

export interface DocumentFormat {
  fontFamily: 'serif' | 'sans' | 'kaiti'
  fontSize: '14' | '16' | '18'
  lineHeight: '1.5' | '1.7' | '2'
  paragraphSpacing: '1' | '1.5' | '2'
  letterSpacing: '0' | '0.5' | '1'
  bold: boolean
  italic: boolean
  underline: boolean
  textAlign: 'left' | 'center' | 'right'
  textColor: string
  listStyle: 'none' | 'bullet' | 'numbered'
  indentLevel: 0 | 1 | 2
}

export const defaultDocumentFormat: DocumentFormat = {
  fontFamily: 'serif',
  fontSize: '16',
  lineHeight: '1.7',
  paragraphSpacing: '1.5',
  letterSpacing: '0',
  bold: false,
  italic: false,
  underline: false,
  textAlign: 'left',
  textColor: '#1f2329',
  listStyle: 'none',
  indentLevel: 0,
}

export interface AiAssistantRun {
  id: EntityId
  prompt: string
  status: Extract<AsyncStatus, 'loading' | 'success' | 'error'>
  activeStep: number
  resultCount: number
  confirmed?: boolean
  errorMessage?: string
}

export interface Question {
  sourceQuestionId?: string
  id: EntityId
  type: QuestionType
  stem: string
  options?: string[]
  answer: string
  analysis: string
  knowledgePoint: string
  difficulty: Difficulty
  estimatedMinutes: number
  score: number
  sourceLabel: string
  sourceDetail?: string
  origin: QuestionOrigin
  verifyStatus?: '待校验' | '已校验'
  usageCount?: number
}

export type QuestionPatch = Partial<Pick<Question, 'stem' | 'options' | 'answer' | 'analysis' | 'score'>>

export interface WorkbenchDocument {
  id: EntityId
  title: string
  gradeSubject: string
  kind?: WorkbenchDocumentKind
  answerMode?: PaperAnswerMode
  answerSheet?: AnswerSheetState
  scoreSettingsConfirmed?: boolean
  outputLocks?: DocumentOutputLock[]
  intro?: string
  format?: DocumentFormat
  sectionTitles?: Partial<Record<QuestionType, string>>
  questions: Question[]
  updatedAt: string
}

export interface HistoryDocumentSummary {
  id: EntityId
  title: string
  gradeSubject: string
  questionCount: number
  updatedAt: string
  savedAtMs?: number
  estimatedMinutes?: number
  schoolStage?: string
  subjectName?: string
  status: DocumentStatus
  assignmentOutdated?: boolean
  origin: 'AI 组题' | '手工组题' | '上传录题'
  kind?: WorkbenchDocumentKind
  answerMode?: PaperAnswerMode
  answerSheet?: AnswerSheetState
}

export interface MyResourceSummary {
  id: EntityId
  title: string
  kind: MyResourceKind
  detail: string
  updatedAt: string
  folder: string
  questionCount?: number
  documentId?: EntityId
  answerMode?: PaperAnswerMode
  hasAnswerSheet?: boolean
}

export interface SaveDocumentResult {
  document: WorkbenchDocument
  status: DocumentStatus
  assignmentOutdated?: boolean
  savedAt: string
}

export interface SourceOption {
  type: ResourceType
  title: string
  description: string
  eyebrow: string
}

export interface SourceRecord {
  id: EntityId
  sourceType: ResourceType
  title: string
  meta: string
  questionCount: number
  highlight?: string
  description?: string
  tags?: string[]
  sourceName?: string
  creatorName?: string
  updatedAt?: string
  usageCount?: number
}

export interface RewriteRequest {
  questionId: EntityId
  instruction: '自定义要求' | '整题改编' | '优化题干' | '换生活情境' | '降低难度' | '提高难度' | '同考点换题' | '优化解析'
  prompt?: string
}

export interface CreateQuestionAllocation {
  id: string
  knowledgePoint: string
  count: number
}

export interface CreateQuestionRequest {
  method: '知识点组合出题' | '逐知识点出题' | '综合情境出题'
  difficulty: Difficulty
  textbook: string
  chapter: string
  allocations: CreateQuestionAllocation[]
}

export interface WorkbenchRepository {
  listHistory(): Promise<HistoryDocumentSummary[]>
  loadDocument(documentId: EntityId): Promise<WorkbenchDocument>
  loadSource(resourceType: ResourceType): Promise<SourceRecord[]>
  addSource(resourceType: ResourceType, sourceId?: EntityId, count?: number, selectedQuestions?: Question[]): Promise<Question[]>
  recognizeUpload(): Promise<Question[]>
  personalizeFromUpload(): Promise<Question[]>
  composeFromBank(prompt: string, currentQuestions?: Question[]): Promise<Question[]>
  createQuestions(request: CreateQuestionRequest): Promise<Question[]>
  createManualQuestion(): Promise<Question>
  rewrite(question: Question, request: RewriteRequest): Promise<Question>
  saveDocument(document: WorkbenchDocument, status: DocumentStatus, assignmentOutdated?: boolean): Promise<SaveDocumentResult>
  assignDocument(document: WorkbenchDocument): Promise<SaveDocumentResult>
  addMyResource(resource: MyResourceSummary): Promise<Question[]>
}
