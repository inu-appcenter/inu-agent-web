/**
 * 챗불이 에이전트가 할 수 있는 일 전체 카탈로그.
 * inu-agent-core의 실제 도구·스킬·브라우저 어댑터 범위와 일치시킨다.
 */

export type Requirement = "none" | "account" | "app";

export type CategoryId = "academic" | "library" | "campus" | "community" | "automation";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "academic", label: "학사·포털" },
  { id: "library", label: "도서관" },
  { id: "campus", label: "캠퍼스 생활" },
  { id: "community", label: "공지·비교과" },
  { id: "automation", label: "알림·자동화" },
];

export const REQUIREMENT_LABEL: Record<Requirement, string> = {
  none: "바로 사용",
  account: "계정 연동",
  app: "앱 알림",
};

export const REQUIREMENT_NOTE: Record<Exclude<Requirement, "none">, string> = {
  account: "INTIP·유니돔 앱이나 PC Chrome 확장 프로그램에서 학생 계정을 연동하면 이용할 수 있어요.",
  app: "빈자리 감시와 정시·키워드 알림은 INTIP·유니돔 앱에서 푸시 알림으로 받을 수 있어요.",
};

export interface CapabilityExample {
  prompt: string;
  followUp?: string;
  requiresConfirmation?: boolean;
}

export interface MultiTurnScenario {
  id: string;
  category: CategoryId;
  title: string;
  summary: string;
  requires: Requirement;
  requiresConfirmation?: boolean;
  capabilityIds: string[];
  turns: { prompt: string; requiresConfirmation?: boolean }[];
  searchKeywords: string[];
}

export interface Capability {
  id: string;
  category: CategoryId;
  title: string;
  summary: string;
  requires: Requirement;
  searchKeywords: string[];
  examples: CapabilityExample[];
  limitation?: string;
}

export const MULTI_TURN_SCENARIOS: MultiTurnScenario[] = [
  {
    id: "flow-grad-english",
    category: "academic",
    title: "졸업 가능 여부와 공인영어 취득일 연속 확인",
    summary: "이수 학점을 먼저 확인한 뒤, 어학 자격증 취득일과 졸업사정 진행현황까지 이어서 봅니다.",
    requires: "account",
    capabilityIds: ["portal-basic", "portal-erp"],
    searchKeywords: ["졸업", "이수학점", "공인영어", "토익", "졸업사정", "자격증"],
    turns: [
      { prompt: "내 이수학점과 졸업 학점을 알려줘" },
      { prompt: "나 공인영어 언제 땄어?" },
      { prompt: "내 졸업사정 진행현황 확인해줘" },
    ],
  },
  {
    id: "flow-starinu",
    category: "community",
    title: "STARinU 비교과 탐색부터 조건 확인·신청까지",
    summary: "신청 가능한 비교과를 찾고 교육 일정과 모집 인원을 확인한 뒤 바로 신청합니다.",
    requires: "account",
    requiresConfirmation: true,
    capabilityIds: ["starinu"],
    searchKeywords: ["비교과", "스타인유", "starinu", "마일리지", "유니포인트", "신청"],
    turns: [
      { prompt: "지금 신청할 수 있는 비교과 프로그램 찾아줘" },
      { prompt: "취업 관련 프로그램 상세 일정이랑 신청 인원 알려줘" },
      { prompt: "그 프로그램 신청해줘", requiresConfirmation: true },
    ],
  },
  {
    id: "flow-syllabus",
    category: "academic",
    title: "강의계획서 검색 → 학과·교수 확인 → PDF 받기",
    summary: "개설 강의를 찾은 뒤 원하는 학과 분반으로 좁히고 강의계획서 파일을 내려받습니다.",
    requires: "account",
    capabilityIds: ["notices", "portal-basic"],
    searchKeywords: ["강의계획서", "실라버스", "pdf", "개설강의", "분반", "교수"],
    turns: [
      { prompt: "알고리즘 개설 강의 찾아줘" },
      { prompt: "컴퓨터공학부 분반 교수님 누구야?" },
      { prompt: "강의계획서 PDF 받아줘" },
    ],
  },
  {
    id: "flow-notice-alert",
    category: "automation",
    title: "학사 규정·공지 조회 후 키워드 알림 구독",
    summary: "전과·장학 같은 공지와 규정을 확인하고 새 글이 올라올 때 알림을 받도록 등록합니다.",
    requires: "app",
    capabilityIds: ["rules", "notices", "alerts"],
    searchKeywords: ["전과", "장학금", "공지", "키워드", "알림", "구독"],
    turns: [
      { prompt: "전과 신청 조건이랑 일정 공지 찾아줘" },
      { prompt: "전과 공지 올라오면 알림 받게 키워드 등록해줘" },
    ],
  },
  {
    id: "flow-study-room",
    category: "library",
    title: "스터디룸 빈 시간 확인 → 예약 → 내역 조회",
    summary: "원하는 날짜와 호실의 예약 가능 시간을 확인한 뒤 승인을 거쳐 예약을 확정합니다.",
    requires: "account",
    requiresConfirmation: true,
    capabilityIds: ["library-action"],
    searchKeywords: ["스터디룸", "205호", "예약", "도서관", "취소"],
    turns: [
      { prompt: "내일 오후 2시에 205호 스터디룸 예약 가능한지 확인해줘" },
      { prompt: "그 시간으로 예약해줘", requiresConfirmation: true },
      { prompt: "내 스터디룸 예약 내역 보여줘" },
    ],
  },
  {
    id: "flow-seat-cycle",
    category: "library",
    title: "열람실 좌석 배정 → 남은 시간 확인 → 연장",
    summary: "빈 좌석을 골라 배정받고, 이용 중 남은 시간을 확인한 뒤 연장합니다.",
    requires: "account",
    requiresConfirmation: true,
    capabilityIds: ["library-seats", "library-action"],
    searchKeywords: ["열람실", "좌석", "배정", "연장", "반납", "남은시간"],
    turns: [
      { prompt: "제1열람실 빈 좌석 하나 배정해줘", requiresConfirmation: true },
      { prompt: "내 열람실 좌석 남은 시간 알려줘" },
      { prompt: "내 좌석 연장해줘", requiresConfirmation: true },
    ],
  },
  {
    id: "flow-campus-combo",
    category: "campus",
    title: "등교·식사 복합 질문과 조건 바꿔 이어묻기",
    summary: "한 문장에 여러 정보를 묶어 묻거나, 답변을 본 뒤 식당·정류장 조건만 바꿔 다시 묻습니다.",
    requires: "none",
    capabilityIds: ["cafeteria", "bus", "calendar"],
    searchKeywords: ["날씨", "버스", "학식", "식당", "기숙사", "정문", "복합"],
    turns: [
      { prompt: "오늘 송도 날씨랑 인천대 정문 버스 도착 정보 같이 알려줘" },
      { prompt: "오늘 학생식당 점심 메뉴 알려줘" },
      { prompt: "그럼 2기숙사 식당은?" },
    ],
  },
];

export const CAPABILITIES: Capability[] = [
  // 학사·포털
  {
    id: "rules",
    category: "academic",
    title: "학사 규정·졸업 요건",
    summary: "학칙과 학사 규정을 근거 조항과 함께 안내",
    requires: "none",
    searchKeywords: ["학칙", "규정", "졸업요건", "복수전공", "부전공", "전과", "조기졸업", "휴학", "복학", "공결", "출석인정"],
    examples: [
      { prompt: "컴퓨터공학과 졸업 요건 알려줘" },
      { prompt: "복수전공 신청 자격이 어떻게 돼?" },
      { prompt: "전과 신청 조건이랑 주의할 점 알려줘" },
      { prompt: "조기졸업 하려면 조건이 뭐야?" },
      { prompt: "일반휴학은 최대 몇 학기까지 돼?" },
      { prompt: "공결 처리 어케함" },
    ],
  },
  {
    id: "portal-basic",
    category: "academic",
    title: "학적·성적·시간표·등록금",
    summary: "학적 정보, 지도교수, 성적·이수학점, 시간표·공강, 장학·등록금, 강의계획서",
    requires: "account",
    searchKeywords: ["학적", "지도교수", "성적", "평점", "학점", "이수학점", "시간표", "공강", "장학금", "등록금", "강의계획서", "pdf"],
    examples: [
      { prompt: "내 학적 정보 알려줘", followUp: "지도교수님 연구실 위치랑 연락처도 찾아줘" },
      { prompt: "이번 학기 성적 알려줘" },
      { prompt: "전체 누적 평점 알려줘" },
      { prompt: "내 이수학점과 졸업 학점을 알려줘", followUp: "나 졸업할 수 있어?" },
      { prompt: "내 시간표 보여줘" },
      { prompt: "오늘 내 공강 시간 언제야?" },
      { prompt: "이번 학기 장학금 내역 확인해줘" },
      { prompt: "등록금 납부 내역 확인해줘" },
      { prompt: "자료구조 강의계획서 PDF 다운로드해줘" },
    ],
  },
  {
    id: "portal-erp",
    category: "academic",
    title: "통합정보 세부 메뉴 탐색",
    summary: "공인영어 취득일, 졸업사정, 확정전 성적, 강의평가, 공결·시설신고·생활원",
    requires: "account",
    searchKeywords: [
      "통합정보", "포털", "erp", "공인영어", "토익", "자격증", "졸업사정", "확정전", "강의평가",
      "수강신청이력", "장바구니", "출석인정", "공결", "사회봉사", "졸업유예", "증명서",
      "에어컨", "고장신고", "시설", "생활원", "상벌점", "외박",
    ],
    limitation: "증빙 파일 첨부나 증명서 PDF 직접 인쇄는 통합정보 화면에서 직접 진행해 주세요.",
    examples: [
      { prompt: "나 공인영어 언제 땄어?" },
      { prompt: "내 졸업사정 진행현황 확인해줘" },
      { prompt: "확정전 성적 뜸?" },
      { prompt: "강의평가 지금 기간임?" },
      { prompt: "내 수강신청 이력 좀" },
      { prompt: "통합정보 출석인정 신청 화면 들어가서 어떤 항목 입력해야 하는지 봐줘" },
      { prompt: "등록금 낸거 증명서 뽑아야되는데" },
      { prompt: "강의실 에어컨 고장났는데 어디다 신고해" },
      { prompt: "사회봉사 신청 기간이나 확인서 메뉴 열어줘" },
      { prompt: "생활원 내 호실 배정이랑 상벌점 내역 확인해줘" },
      { prompt: "이번 주말 기숙사 외박 신청해줘", requiresConfirmation: true },
    ],
  },
  {
    id: "lms",
    category: "academic",
    title: "이러닝 과제·강좌",
    summary: "이번 학기 수강 강좌와 마감이 다가오는 과제·퀴즈 일정",
    requires: "account",
    searchKeywords: ["이러닝", "lms", "과제", "마감", "퀴즈", "강좌", "사이버강의"],
    limitation: "강의 동영상 진도율 조회는 아직 지원하지 않아요.",
    examples: [
      { prompt: "이번 주 마감인 이러닝 과제 있어?" },
      { prompt: "이번 학기 수강 강좌 보여줘" },
      { prompt: "이러닝에서 다가오는 과제랑 퀴즈 일정 정리해줘" },
      { prompt: "오늘 마감되는 이러닝 과제 있는지 확인해줘" },
    ],
  },

  // 도서관
  {
    id: "library-seats",
    category: "library",
    title: "열람실 현황·도서 검색",
    summary: "학산도서관 열람실·노트북실·힐링존 남은 좌석과 소장 도서 검색",
    requires: "none",
    searchKeywords: ["도서관", "학산도서관", "열람실", "노트북실", "힐링존", "좌석", "빈자리", "책", "도서"],
    examples: [
      { prompt: "학산도서관 열람실 남은 좌석 알려줘" },
      { prompt: "제1열람실 빈자리 몇 개야?" },
      { prompt: "힐링존 자리 남았어?" },
      { prompt: "노트북열람실 지금 자리 있어?" },
      { prompt: "학산도서관에서 운영체제 관련 도서 검색해줘" },
    ],
  },
  {
    id: "library-action",
    category: "library",
    title: "좌석 배정·연장·스터디룸 예약",
    summary: "열람실 빈 좌석 배정·연장·반납과 스터디룸 시간대 조회·예약·취소",
    requires: "account",
    searchKeywords: ["도서관", "열람실", "좌석배정", "좌석연장", "좌석반납", "스터디룸", "예약", "취소", "205호"],
    examples: [
      { prompt: "내 열람실 좌석 남은 시간 알려줘" },
      { prompt: "제1열람실 빈 좌석 하나 배정해줘", requiresConfirmation: true },
      { prompt: "내 좌석 연장해줘", requiresConfirmation: true },
      { prompt: "내 열람실 좌석 반납해줘", requiresConfirmation: true },
      { prompt: "내일 오후 2시에 205호 스터디룸 예약 가능한지 확인해줘", followUp: "그 시간으로 예약해줘" },
      { prompt: "내 스터디룸 예약 내역 보여줘" },
      { prompt: "예약한 스터디룸 취소해줘", requiresConfirmation: true },
    ],
  },

  // 캠퍼스 생활
  {
    id: "cafeteria",
    category: "campus",
    title: "학식 메뉴",
    summary: "학생식당, 1·2기숙사, 27호관, 사범대 식당의 오늘·내일 메뉴",
    requires: "none",
    searchKeywords: ["학식", "밥", "점심", "저녁", "조식", "중식", "석식", "학생식당", "기숙사식당", "27호관", "사범대"],
    examples: [
      { prompt: "오늘 학생식당 점심 메뉴 알려줘", followUp: "그럼 2기숙사 식당은?" },
      { prompt: "오늘 1기숙사 식당 저녁 메뉴 뭐야?" },
      { prompt: "내일 27호관 식당 메뉴 보여줘" },
      { prompt: "오늘 사범대 식당 점심 뭐 나와?" },
      { prompt: "오늘 학생식당이랑 1기숙사 식당 조식 비교해줘" },
    ],
  },
  {
    id: "bus",
    category: "campus",
    title: "버스·셔틀 도착",
    summary: "인천대입구역, 정문, 공대, 자연대 정류장 도착 정보와 셔틀 안내",
    requires: "none",
    searchKeywords: ["버스", "셔틀", "인천대입구역", "정문", "공대", "자연대", "정류장", "도착", "날씨"],
    examples: [
      { prompt: "인천대입구역 2번 출구 버스 도착 정보 알려줘" },
      { prompt: "인천대 정문 정류장 버스 언제 와?" },
      { prompt: "공대 앞 버스 몇 분 뒤에 와?" },
      { prompt: "자연대 정류장 버스 도착 정보 확인해줘" },
      { prompt: "지금 셔틀버스 언제 오는지 알려줘" },
      { prompt: "오늘 송도 날씨랑 인천대 정문 버스 도착 정보 같이 알려줘" },
    ],
  },
  {
    id: "calendar",
    category: "campus",
    title: "학사일정·송도 날씨",
    summary: "수강신청·시험·방학 같은 학사일정과 송도 캠퍼스 날씨·미세먼지",
    requires: "none",
    searchKeywords: ["학사일정", "일정", "중간고사", "기말고사", "수강신청", "개강", "종강", "날씨", "미세먼지", "송도"],
    examples: [
      { prompt: "이번 달 학사일정 뭐 있어?" },
      { prompt: "중간고사 기간이 언제야?" },
      { prompt: "다음 학기 수강신청 일정 나왔어?" },
      { prompt: "오늘 송도 날씨랑 미세먼지 어때?" },
      { prompt: "오늘 비 오는지랑 기온 알려줘" },
    ],
  },
  {
    id: "directory",
    category: "campus",
    title: "교내 연락처·교수 검색",
    summary: "학과 사무실, 행정 부서, 교수님 전화번호·이메일·연구실 위치",
    requires: "none",
    searchKeywords: ["연락처", "전화번호", "과사", "학과사무실", "교수", "이메일", "연구실", "부서"],
    examples: [
      { prompt: "컴공 과사 전화번호 알려줘" },
      { prompt: "학생지원과 장학 담당 연락처 뭐야?" },
      { prompt: "전과 담당 행정 부서 전화번호 찾아줘" },
      { prompt: "컴퓨터공학부 홍길동 교수님 연구실 위치랑 이메일 알려줘" },
    ],
  },

  // 공지·비교과
  {
    id: "notices",
    category: "community",
    title: "공지사항·개설강의·동아리",
    summary: "학교·학과·장학 공지, 이번 학기 개설 강의, 동아리·분실물 통합 검색",
    requires: "none",
    searchKeywords: ["공지", "장학금", "수강신청", "학과공지", "개설강의", "동아리", "분실물", "검색"],
    examples: [
      { prompt: "최근 장학금 공지 찾아줘" },
      { prompt: "수강신청 관련 공지 있어?" },
      { prompt: "컴퓨터공학부 최근 학과 공지 보여줘" },
      { prompt: "이번 학기 파이썬 관련 개설 강의 찾아줘" },
      { prompt: "교내 코딩 동아리 뭐 있는지 찾아줘" },
      { prompt: "최근 올라온 교내 분실물 목록 확인해줘" },
    ],
  },
  {
    id: "starinu",
    category: "community",
    title: "STARinU 비교과",
    summary: "신청 가능한 비교과 탐색, 상세 일정 확인, 신청, 유니포인트 조회",
    requires: "account",
    searchKeywords: ["비교과", "스타인유", "starinu", "유니포인트", "마일리지", "핵심역량", "직무분석", "신청"],
    examples: [
      { prompt: "지금 신청할 수 있는 비교과 프로그램 찾아줘" },
      { prompt: "취업이나 자격증 관련 비교과 프로그램 추천해줘" },
      { prompt: "신청 가능한 비교과 중에 직무 관련 프로그램 일정이랑 인원 알려줘" },
      { prompt: "선택한 비교과 프로그램 신청해줘", requiresConfirmation: true },
      { prompt: "내 STARinU 유니포인트 마일리지 현황 알려줘" },
    ],
  },
  {
    id: "campus-sites",
    category: "community",
    title: "교내 사이트 안내",
    summary: "취업경력개발원, 국제교류원, 생활원, 일반대학원, 입학안내 공지 탐색",
    requires: "none",
    searchKeywords: ["취업", "채용", "추천채용", "국제교류원", "교환학생", "생활원", "기숙사", "입퇴사", "대학원", "입학"],
    examples: [
      { prompt: "취업경력개발원에 올라온 최근 추천채용 공고 찾아줘" },
      { prompt: "국제교류원 교환학생 모집 공지 확인해줘" },
      { prompt: "생활원 기숙사 입퇴사 공지랑 생활 수칙 알려줘" },
      { prompt: "인천대학교 일반대학원 모집 일정 찾아줘" },
      { prompt: "인천대 편입학 모집요강 어디서 봐?" },
    ],
  },

  // 알림·자동화
  {
    id: "alerts",
    category: "automation",
    title: "빈자리 감시·정시 알림·브리핑",
    summary: "열람실·스터디룸 빈자리 감시, 정시 루틴 알림, 아침 데일리 브리프, 공지 키워드 구독",
    requires: "app",
    searchKeywords: ["알림", "감시", "빈자리", "힐링존", "취소표", "정시", "루틴", "데일리브리프", "키워드", "구독"],
    examples: [
      { prompt: "힐링존 자리 나면 알려줘" },
      { prompt: "205호 스터디룸 취소표 나오면 알려줘" },
      { prompt: "평일 오전 11시 30분에 학식 알림 보내줘" },
      { prompt: "평일 오전 8시에 정문 버스 도착 알림 설정해줘" },
      { prompt: "아침 8시 30분 데일리 브리프 설정 확인해줘" },
      { prompt: "장학금 공지 올라오면 알림 받게 키워드 등록해줘" },
      { prompt: "내가 설정한 알림이랑 감시 목록 보여줘" },
    ],
  },
];

/** 홈 화면 추천 질문. 시간대와 계정 연동 여부에 따라 4개만 간결하게 보여준다. */
export function suggestedPrompts(now: Date, accountAvailable: boolean): { label: string; prompt: string }[] {
  const h = now.getHours();
  const lunch = { label: "오늘 점심 학식", prompt: "오늘 학생식당 점심 메뉴 알려줘" };
  const dinner = { label: "오늘 저녁 학식", prompt: "오늘 1기숙사 식당 저녁 메뉴 뭐야?" };
  const bus = { label: "인천대입구역 버스", prompt: "인천대입구역 2번 출구 버스 도착 정보 알려줘" };
  const weatherBus = { label: "송도 날씨와 정문 버스", prompt: "오늘 송도 날씨랑 인천대 정문 버스 도착 정보 같이 알려줘" };
  const seats = { label: "열람실 남은 좌석", prompt: "학산도서관 열람실 남은 좌석 알려줘" };
  const calendar = { label: "이번 달 학사일정", prompt: "이번 달 학사일정 뭐 있어?" };
  const lms = { label: "마감 임박 과제", prompt: "이번 주 마감인 이러닝 과제 있어?" };
  const grad = { label: "내 졸업사정 현황", prompt: "내 졸업사정 진행현황 확인해줘" };

  if (accountAvailable) {
    if (h >= 7 && h < 10) return [weatherBus, lunch, lms, grad];
    if (h >= 10 && h < 14) return [lunch, seats, lms, grad];
    if (h >= 16 && h < 20) return [dinner, bus, lms, grad];
    return [seats, lms, grad, calendar];
  }

  if (h >= 7 && h < 10) return [weatherBus, lunch, seats, calendar];
  if (h >= 10 && h < 14) return [lunch, seats, bus, calendar];
  if (h >= 16 && h < 20) return [dinner, bus, seats, calendar];
  return [seats, lunch, bus, calendar];
}
