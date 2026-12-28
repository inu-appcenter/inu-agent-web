/**
 * 챗불이 에이전트가 할 수 있는 일 카탈로그.
 * inu-agent-core의 실제 도구·감시 규칙·자기 제어 도구 범위와 일치시킨다.
 */

export type Requirement = "none" | "portal" | "app";

export type CategoryId = "proactive" | "academic" | "campus" | "community";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
}

export interface Capability {
  id: string;
  category: CategoryId;
  title: string;
  summary: string;
  requires: Requirement;
  examples: string[];
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "proactive", label: "먼저 챙겨줘요" },
  { id: "academic", label: "학사·이러닝" },
  { id: "campus", label: "도서관·캠퍼스" },
  { id: "community", label: "공지·비교과" },
];

export const REQUIREMENT_LABEL: Record<Exclude<Requirement, "none">, string> = {
  portal: "포털 연동",
  app: "앱 전용",
};

/** 구버전 ?guide=<id> 북마크가 들어왔을 때 해당 카테고리로 연결한다. */
export const LEGACY_GUIDE_CATEGORY_MAP: Record<string, CategoryId> = {
  rules: "academic",
  "portal-basic": "academic",
  "portal-erp": "academic",
  lms: "academic",
  "library-seats": "campus",
  "library-action": "campus",
  cafeteria: "campus",
  bus: "campus",
  calendar: "campus",
  directory: "campus",
  notices: "community",
  starinu: "community",
  "campus-sites": "community",
  alerts: "proactive",
};

export const CAPABILITIES: Capability[] = [
  // 먼저 챙겨줘요
  {
    id: "watch-alerts",
    category: "proactive",
    title: "성적·과제·빈자리 자동 감시",
    summary: "공지·열람실은 서버에서, 성적·과제는 내 기기에서 확인하고 변화가 있을 때 알려드려요.",
    requires: "app",
    examples: [
      "확정전 성적 나오면 알려줘",
      "힐링존 빈자리 나면 알려줘",
      "매주 월요일 아침에 학과 새 공지 정리해줘",
    ],
  },
  {
    id: "briefing-loops",
    category: "proactive",
    title: "아침 브리핑 · 마감 챙기기",
    summary: "정한 시각에 학과 공지·일정·과제·도서 반납일을 묶어 보내고 마감 항목을 추적해요.",
    requires: "app",
    examples: [
      "내 마감 할 일 목록 보여줘",
      "아침 브리핑 8시 반으로 바꿔줘",
      "내가 걸어둔 자동 감시 목록 보여줘",
    ],
  },
  {
    id: "memory-settings",
    category: "proactive",
    title: "기억 · 에이전트 설정",
    summary: "내 학과·관심사·목표를 기억해 두고 방해금지 시간과 알림 설정을 대화로 바꿔요.",
    requires: "portal",
    examples: [
      "나 컴퓨터공학부 4학년이고 취업 공지 관심 있는 거 기억해줘",
      "방해금지 밤 11시부터 아침 7시로 설정해줘",
      "나에 대해 기억하고 있는 거 보여줘",
    ],
  },

  // 학사·이러닝
  {
    id: "portal-records",
    category: "academic",
    title: "학적 · 성적 · 졸업 · 시간표",
    summary: "이수학점, 졸업사정, 공인영어 취득일, 확정전 성적, 장학·등록금, 강의계획서 PDF를 조회해요.",
    requires: "portal",
    examples: [
      "내 졸업사정 진행현황 확인해줘",
      "오늘 내 공강 시간 언제야?",
      "내 학번 졸업 요건이랑 지금 내 졸업진도 비교해서 남은 학점 계산해줘",
    ],
  },
  {
    id: "lms-erp",
    category: "academic",
    title: "이러닝 과제 · 통합정보 메뉴",
    summary: "마감 임박 과제·퀴즈, 수강 강좌 출석 현황을 확인하고 통합정보 메뉴 안내를 도와줘요.",
    requires: "portal",
    examples: [
      "이번 주 마감인 이러닝 과제 있어?",
      "통합정보 출석인정 신청 방법 알려줘",
      "이러닝 과목별 내 출석 현황 확인해줘",
    ],
  },
  {
    id: "academic-rules",
    category: "academic",
    title: "학칙 · 학사 규정",
    summary: "복수전공, 전과, 휴학, 조기졸업 요건을 근거 조항과 함께 안내해요.",
    requires: "none",
    examples: [
      "복수전공 신청 자격이 어떻게 돼?",
      "일반휴학 최대 몇 학기까지 가능해?",
    ],
  },

  // 도서관·캠퍼스
  {
    id: "library",
    category: "campus",
    title: "열람실 · 스터디룸 · 대출 도서",
    summary: "남은 좌석 조회부터 배정·연장·반납, 스터디룸 예약·취소, 대출 도서 반납일까지 확인해요.",
    requires: "portal",
    examples: [
      "학산도서관 열람실 남은 좌석 알려줘",
      "내일 오전 10시 205호 스터디룸 예약 가능한지 확인해줘",
      "학산도서관에 파이썬 관련 책 대출 가능한 거 있는지 청구기호까지 찾아줘",
    ],
  },
  {
    id: "campus-life",
    category: "campus",
    title: "학식 · 버스 · 날씨 · 연락처",
    summary: "교내 식당 메뉴, 정류장 버스·셔틀 도착, 송도 날씨, 학과 사무실·교수님 연락처를 안내해요.",
    requires: "none",
    examples: [
      "오늘 학생식당 점심 메뉴 알려줘",
      "송도 날씨랑 인천대 정문 버스 같이 알려줘",
      "컴공 과사 전화번호 알려줘",
    ],
  },

  // 공지·비교과
  {
    id: "notices-search",
    category: "community",
    title: "공지 · 개설강의 · 교내 사이트",
    summary: "학교·학과·총학·취업·국제교류원·생활원 공지와 개설강의·동아리·분실물을 통합 검색해요.",
    requires: "none",
    examples: [
      "최근 장학금 공지 찾아줘",
      "취업경력개발원 최근 추천채용 공고 보여줘",
      "이번 학기 파이썬 개설 강의 찾아줘",
    ],
  },
  {
    id: "starinu",
    category: "community",
    title: "STARinU 비교과 · 마일리지",
    summary: "신청 가능한 비교과 탐색, 일정·인원 확인, 바로 신청과 유니포인트 조회를 도와줘요.",
    requires: "portal",
    examples: [
      "지금 신청할 수 있는 비교과 프로그램 찾아줘",
      "내 STARinU 유니포인트 현황 알려줘",
    ],
  },
];

/** 홈 화면 추천 질문. 시간대와 계정 연동 여부에 따라 4개만 간결하게 보여준다. */
export function suggestedPrompts(now: Date, accountAvailable: boolean): { label: string; prompt: string }[] {
  const h = now.getHours();
  const lunch = { label: "오늘 점심 학식", prompt: "오늘 학생식당이랑 27호관 식당 점심 메뉴 뭐야?" };
  const dinner = { label: "오늘 저녁 학식", prompt: "오늘 1기숙사 식당 저녁 메뉴 뭐야?" };
  const bus = { label: "인천대입구역 버스", prompt: "인천대입구역 2번 출구 버스 도착 정보 알려줘" };
  const weatherBus = { label: "송도 날씨와 정문 버스", prompt: "오늘 송도 날씨랑 인천대 정문 버스 도착 정보 같이 알려줘" };
  const seats = { label: "열람실 남은 좌석", prompt: "학산도서관 열람실 남은 좌석 알려줘" };
  const calendar = { label: "이번 달 학사일정", prompt: "이번 달 학사일정 뭐 있어?" };
  const lms = { label: "마감 임박 과제", prompt: "이번 주 마감인 이러닝 과제 있어?" };
  const gradeWatch = { label: "성적 공개 알림", prompt: "확정전 성적 나오면 알려줘" };
  const openLoops = { label: "내 마감 할 일", prompt: "내 마감 할 일 목록 보여줘" };

  if (accountAvailable) {
    if (h >= 7 && h < 10) return [weatherBus, lunch, openLoops, lms];
    if (h >= 10 && h < 14) return [lunch, seats, lms, gradeWatch];
    if (h >= 16 && h < 20) return [dinner, bus, openLoops, gradeWatch];
    return [seats, lms, gradeWatch, calendar];
  }

  if (h >= 7 && h < 10) return [weatherBus, lunch, seats, calendar];
  if (h >= 10 && h < 14) return [lunch, seats, bus, calendar];
  if (h >= 16 && h < 20) return [dinner, bus, seats, calendar];
  return [seats, lunch, bus, calendar];
}
