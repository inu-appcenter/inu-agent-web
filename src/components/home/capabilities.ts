import type { LucideIcon } from "lucide-react";
import {
  Award,
  BellRing,
  BookOpen,
  Bus,
  CalendarDays,
  GraduationCap,
  Laptop,
  Megaphone,
  Phone,
  UserRound,
  Utensils,
} from "lucide-react";

/**
 * 챗불이 에이전트가 할 수 있는 일. inu-agent-core에서 실제로 동작을 확인한 것만 둔다(PRODUCT.md 표 참고).
 * 도구가 없는 일(좌석 배정 신청, 스터디룸 예약, 이러닝 출석)과 검증되지 않은 일(외박 신청)은 넣지 않는다.
 */

/** 이 기능을 쓰려면 무엇이 필요한가 */
export type Requirement =
  | "none" // 누구나
  | "account" // 학생 계정: 앱 웹뷰 또는 PC 확장
  | "extension" // PC 확장에서만(브라우저 조작)
  | "app"; // 앱 푸시가 필요

export interface Capability {
  id: string;
  title: string;
  summary: string;
  icon: LucideIcon;
  requires: Requirement;
  examples: string[];
}

export const CAPABILITIES: Capability[] = [
  {
    id: "cafeteria",
    title: "학식 메뉴",
    summary: "학생식당, 1·2기숙사, 27호관, 사범대 식당의 오늘·내일 메뉴",
    icon: Utensils,
    requires: "none",
    examples: ["오늘 학생식당 점심 메뉴 알려줘", "오늘 1기숙사 식당 저녁 메뉴 뭐야?", "내일 27호관 식당 메뉴 보여줘"],
  },
  {
    id: "bus",
    title: "버스 도착",
    summary: "인천대입구역, 정문, 자연대, 공대 정류장의 실시간 도착 정보",
    icon: Bus,
    requires: "none",
    examples: [
      "인천대입구역 2번 출구 버스 도착 정보 알려줘",
      "인천대 정문 정류장 버스 언제 와?",
      "공대 앞 버스 몇 분 뒤에 와?",
    ],
  },
  {
    id: "library",
    title: "도서관 좌석",
    summary: "학산도서관 열람실·노트북실·힐링존의 실시간 남은 좌석",
    icon: BookOpen,
    requires: "none",
    examples: ["학산도서관 열람실 남은 좌석 알려줘", "제1열람실 빈자리 몇 개야?", "힐링존 자리 남았어?"],
  },
  {
    id: "rules",
    title: "학사 규정·졸업 요건",
    summary: "학칙과 학사 규정을 근거 조항과 함께 안내",
    icon: GraduationCap,
    requires: "none",
    examples: [
      "컴퓨터공학과 졸업 요건 알려줘",
      "복수전공 신청 자격이 어떻게 돼?",
      "조기졸업 하려면 조건이 뭐야?",
      "일반휴학은 최대 몇 학기까지 돼?",
    ],
  },
  {
    id: "calendar",
    title: "학사일정·날씨",
    summary: "수강신청·시험 기간 같은 학사일정과 송도 캠퍼스 날씨",
    icon: CalendarDays,
    requires: "none",
    examples: ["이번 달 학사일정 뭐 있어?", "중간고사 기간이 언제야?", "오늘 송도 날씨랑 미세먼지 어때?"],
  },
  {
    id: "notices",
    title: "공지사항 찾기",
    summary: "학교·학과 공지와 교내 자료 통합 검색",
    icon: Megaphone,
    requires: "none",
    examples: ["최근 장학금 공지 찾아줘", "수강신청 관련 공지 있어?"],
  },
  {
    id: "directory",
    title: "교내 연락처",
    summary: "학과 사무실과 행정 부서 전화번호·위치",
    icon: Phone,
    requires: "none",
    examples: ["컴공 과사 전화번호 알려줘", "학생지원과 장학 담당 연락처 뭐야?"],
  },
  {
    id: "lms",
    title: "이러닝 과제·강의",
    summary: "마감이 다가오는 과제와 이번 학기 수강 강좌",
    icon: Laptop,
    requires: "account",
    examples: ["이번 주 마감인 이러닝 과제 있어?", "이번 학기 수강 강좌 보여줘"],
  },
  {
    id: "portal",
    title: "학적·성적·등록금",
    summary: "학적 상태, 학기 성적, 시간표, 장학금, 등록금",
    icon: UserRound,
    requires: "account",
    examples: ["이번 학기 성적 알려줘", "내 시간표 보여줘", "이번 학기 장학금 내역 확인해줘"],
  },
  {
    id: "my-seat",
    title: "내 도서관 좌석",
    summary: "배정받은 좌석 확인과 이용 시간 연장",
    icon: BookOpen,
    requires: "account",
    examples: ["내 열람실 좌석 남은 시간 알려줘", "내 좌석 연장해줘"],
  },
  {
    id: "starinu",
    title: "STARinU 비교과",
    summary: "신청할 수 있는 비교과 프로그램을 찾고 신청까지",
    icon: Award,
    requires: "extension",
    examples: ["지금 신청할 수 있는 비교과 프로그램 찾아줘"],
  },
  {
    id: "alerts",
    title: "빈자리·정시 알림",
    summary: "열람실 빈자리가 나거나 정한 시각이 되면 앱으로 알림",
    icon: BellRing,
    requires: "app",
    examples: ["힐링존 자리 나면 알려줘", "평일 오전 11시 30분에 학식 알림 보내줘"],
  },
];

export const REQUIREMENT_NOTE: Record<Exclude<Requirement, "none">, string> = {
  account: "INTIP·유니돔 앱이나 PC 확장 프로그램에서 학생 계정으로 확인해요.",
  extension: "PC Chrome의 INU 캠퍼스 확장 프로그램이 있어야 해요.",
  app: "알림은 INTIP·유니돔 앱에서만 받을 수 있어요.",
};

/** 홈 화면 추천 질문. 시간대에 따라 지금 필요한 것을 앞에 둔다. */
export function suggestedPrompts(now: Date, accountAvailable: boolean): { label: string; prompt: string; icon: LucideIcon }[] {
  const h = now.getHours();
  const lunch = { label: "오늘 점심 학식", prompt: "오늘 학생식당 점심 메뉴 알려줘", icon: Utensils };
  const dinner = { label: "오늘 저녁 학식", prompt: "오늘 저녁 학식 메뉴 알려줘", icon: Utensils };
  const bus = { label: "인천대입구역 버스", prompt: "인천대입구역 2번 출구 버스 도착 정보 알려줘", icon: Bus };
  const seats = { label: "열람실 남은 좌석", prompt: "학산도서관 열람실 남은 좌석 알려줘", icon: BookOpen };
  const calendar = { label: "이번 달 학사일정", prompt: "이번 달 학사일정 뭐 있어?", icon: CalendarDays };
  const rules = { label: "졸업 요건", prompt: "졸업 요건 알려줘", icon: GraduationCap };
  const lms = { label: "마감 임박 과제", prompt: "이번 주 마감인 이러닝 과제 있어?", icon: Laptop };

  let list =
    h >= 7 && h < 10
      ? [bus, lunch, seats, calendar, rules]
      : h >= 10 && h < 14
        ? [lunch, seats, bus, calendar, rules]
        : h >= 16 && h < 20
          ? [dinner, bus, seats, calendar, rules]
          : [seats, lunch, calendar, bus, rules];

  if (accountAvailable) list = [...list.slice(0, 3), lms, ...list.slice(3)];
  return list;
}
