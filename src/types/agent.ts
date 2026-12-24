export type Role = "user" | "assistant" | "system";

export interface CardBadge {
  text: string;
  theme?: "primary" | "success" | "warning" | "danger" | "neutral";
}

export interface MetricCardItem {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface MetricCardData {
  card_type: "METRIC_CARD";
  title: string;
  badge?: CardBadge;
  main_metric?: MetricCardItem;
  sub_details?: MetricCardItem[];
  action_link?: { label: string; url: string };
}

export interface StatusCardData {
  card_type: "STATUS_CARD";
  title: string;
  status: string;
  progress_percent?: number;
  time_remaining?: string;
  primary_action_label?: string;
  action_id?: string;
}

export interface ListItemData {
  title: string;
  subtitle?: string;
  tag?: string;
  link?: string;
}

export interface ListCardData {
  card_type: "LIST_CARD";
  title: string;
  items: ListItemData[];
  footer_text?: string;
}

export interface ActionCardData {
  card_type: "ACTION_CARD";
  title: string;
  description: string;
  confirm_label: string;
  cancel_label?: string;
  action_payload: Record<string, any>;
}

export interface ComponentCardData {
  card_type: "COMPONENT_CARD";
  type: string;
  title?: string;
  data: Record<string, any>;
  link?: { label: string; route: string };
}

export type GenerativeCard =
  | MetricCardData
  | StatusCardData
  | ListCardData
  | ActionCardData
  | ComponentCardData;

export interface ClientActionRequest {
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  headers?: Record<string, string>;
  params?: Record<string, any>;
  body?: any;
}

export interface ClientActionInstruction {
  action_id: string;
  session_id?: string;
  auth_domain: "LIBRARY" | "PORTAL" | "LMS" | "DORM" | "STARINU" | "NONE";
  protocol: "HTTP_REST" | "NEXACRO_SSV" | "BROWSER_SNAPSHOT" | "BROWSER_ACTION";
  action_type?: "READ" | "QUERY" | "MUTATION" | "DOWNLOAD" | "BROWSE";
  requires_confirmation?: boolean;
  ui_label?: string;
  browse_goal?: string;
  /** 서버 request_confirmation 단계에서 이미 사용자가 승인한 변경 작업 */
  user_confirmed?: boolean;
  request: ClientActionRequest;
  extraction_rules?: Record<string, any>;
}

export interface ClientActionResult {
  action_id: string;
  session_id?: string;
  success: boolean;
  status_code?: number;
  data?: any;
  error_code?: string;
  error_message?: string;
}

export interface AgentToolStatus {
  id: string;
  category: string;
  title: string;
  state: "running" | "completed" | "cancelled";
}

export interface TimelineItem {
  id: string;
  type: "thinking" | "tool";
  text: string;
  category?: string;
  state?: "running" | "completed" | "cancelled";
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Agent Task Runtime (멀티턴 작업: 되묻기 / 승인 / 계획)
// ---------------------------------------------------------------------------

export type AgentTaskStatus =
  | "running"
  | "awaiting_user"
  | "awaiting_confirmation"
  | "awaiting_action"
  | "completed"
  | "failed";

export interface AskUserPayload {
  question: string;
  options: string[];
  allow_free_text: boolean;
}

export interface ConfirmationPayload {
  confirmation_id: string;
  title: string;
  summary: string;
  details: { label: string; value: string }[];
  confirm_label: string;
  cancel_label: string;
  /** 승인 대상이 단말기 화면의 요소면 그 위치 (작업 화면에서 강조) */
  browser_target?: { tab_key: string; ref: string; label?: string } | null;
}

/** 에이전트가 학생 단말기의 학교 사이트 화면을 쓴 기록 (작업 화면 카드) */
export interface BrowserSessionInfo {
  /** 단말기 작업 화면 키 = 서버 Task ID */
  taskId: string;
  lastUrl?: string;
  lastStep: string;
}

export interface PlanItem {
  content: string;
  status: "pending" | "in_progress" | "completed";
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  cards?: GenerativeCard[];
  actionInstruction?: ClientActionInstruction;
  isStreaming?: boolean;
  /** 사용자가 응답/조회를 직접 중단한 메시지인지 */
  stopped?: boolean;
  suggestedActions?: string[];
  timestamp: string;
  thinking?: string;
  toolStatuses?: AgentToolStatus[];
  timeline?: TimelineItem[];
  /** 에이전트가 이 답변에서 사용자에게 되물은 질문 */
  ask?: AskUserPayload;
  /** 실행 전 승인 요청과 처리 결과 */
  confirmation?: ConfirmationPayload;
  confirmationState?: "pending" | "approved" | "rejected";
  /** 여러 단계 작업의 할 일 목록 */
  plan?: PlanItem[];
  /** 단말기 작업 화면 (실시간 보기 · 넘겨받기) */
  browserSession?: BrowserSessionInfo;
  /** 서버 영속 메시지 ID (딥링크 포커스·피드백·읽음 처리용) */
  serverMessageId?: number;
  /** 선제적 제안(선톡) 여부 */
  isProactive?: boolean;
  /** 선톡 출처 유형 (NOTICE_ALERT | MORNING_BRIEF | RECIPE) */
  sourceType?: string;
  /** 선톡 피드백 상태 */
  feedback?: "NONE" | "HELPFUL" | "DISMISSED" | "MUTE_TOPIC";
  /** 선톡 하단 원탭 실행 버튼 목록 */
  actions?: Array<{ type: string; label: string; prompt?: string; url?: string }>;
  /** 서버 읽음 처리 시각 */
  readAt?: string | null;
}

export interface ChatRoom {
  id: string;
  title: string;
  createdAt: number;
  messages: ChatMessage[];
  /** 서버 Agent Task ID (task 런타임 사용 시) */
  taskId?: string;
  taskStatus?: AgentTaskStatus;
}

export type AIState = 'closed' | 'listening' | 'recognized' | 'thinking' | 'answering' | 'expanded';

export interface ChildToHostMessage {
  type: 'AI_STATE_CHANGE';
  state: AIState;
  payload?: {
    recognizedText?: string;
    cardHeight?: number;
  };
}

export interface HostToChildMessage {
  type: 'HOST_COMMAND';
  action: 'TRIGGER_OPEN' | 'FORCE_CLOSE' | 'SET_EXPANDED' | 'SET_HALF' | 'RESUME';
  state?: AIState;
}
