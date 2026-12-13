import React, { useEffect, useRef, useState } from "react";
import { ComponentCardData } from "../../types/agent";
import {
  AlertCircle,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  KeyRound,
  LogIn,
  Puzzle,
  RotateCcw,
  Smartphone,
  Users,
} from "lucide-react";
import {
  handleAppNavigation,
  isExtensionAgentEnvironment,
  isMobileAppEnvironment,
} from "../../utils/navigation";
import { createWebBridgeClient } from "@inu-appcenter/inu-action-core/web";
import { openIntipAppOrStore } from "../../utils/appLauncher";
import { openIntipPopupSso } from "../../utils/ssoBridge";
import { Button, LinkButton } from "../m3/Button";
import {
  Badge,
  CardActions,
  CardBody,
  CardHeader,
  CardList,
  CardNote,
  CardRow,
  Meter,
  ResultCard,
  Stat,
  type Tone,
} from "./CardParts";
import { isTrustedMessage, postToParent } from "../../utils/trustedMessage";

const cardWebBridge = createWebBridgeClient();

interface Props {
  data: ComponentCardData;
  onAction?: (actionId: string) => void;
  onConfirmAction?: (payload: Record<string, any>) => void;
  onRetry?: (query?: string) => void;
  lastUserQuery?: string;
}

type CardProps = Props & { cardData: Record<string, any> };

/** 카드 하단의 "바로가기" 링크 버튼 */
const FooterLink: React.FC<{ label: string; route: string }> = ({ label, route }) => (
  <CardActions className="pt-0">
    <Button variant="text" onClick={() => handleAppNavigation(route)}>
      {label}
      <ExternalLink />
    </Button>
  </CardActions>
);

/** 앱 웹뷰 또는 부모 iframe으로 실행 지시를 보낸다 */
const postAgentAction = (instruction: { action_id: string } & Record<string, any>) => {
  if ((window as any).ReactNativeWebView) {
    (window as any).ReactNativeWebView.postMessage(
      JSON.stringify({
        type: "executeAgentAction",
        payload: { instruction },
        requestId: instruction.action_id,
      }),
    );
  } else if (typeof window !== "undefined" && window.parent && window.parent !== window) {
    postToParent({
        type: "EXECUTE_AGENT_ACTION",
        instruction,
        requestId: instruction.action_id,
      });
  }
};

// 1. 도서관 열람실 잔여 좌석 (LIBRARY_ROOMS)
const LibraryRoomsCard: React.FC<CardProps> = ({ data, cardData }) => {
  const rawRooms = Array.isArray(cardData.rooms) ? cardData.rooms : Array.isArray(cardData) ? cardData : [];

  return (
    <ResultCard label="학산도서관 열람실 좌석">
      <CardHeader icon={BookOpen} title="학산도서관 열람실 좌석" subtitle="지금 남은 좌석" />
      {rawRooms.length === 0 ? (
        <CardBody>
          <p className="text-body-md text-on-surface-variant">
            열람실 정보를 불러오는 중이거나 운영 시간이 아닙니다.
          </p>
        </CardBody>
      ) : (
        <CardList label="열람실">
          {rawRooms.slice(0, 8).map((room: any, idx: number) => {
            const name = room.name || `열람실 ${idx + 1}`;
            const total = room.total_seats ?? room.seats?.total ?? room.totalSeats ?? 0;
            const available = room.available_seats ?? room.seats?.available ?? room.availableSeats ?? 0;
            const occupied =
              room.occupied_seats ?? room.seats?.occupied ?? room.occupiedSeats ?? Math.max(0, total - available);

            const percent = total > 0 ? Math.round((occupied / total) * 100) : 0;
            const isFull = available <= 0 && total > 0;
            const isBusy = percent >= 80;
            const tone: Tone = isFull ? "error" : isBusy ? "tertiary" : "primary";
            const badgeText = isFull ? "만석" : isBusy ? "혼잡" : "여유";
            const roomUrl = room.id ? `/services/library?roomId=${room.id}&tab=seats` : "/services/library";

            return (
              <CardRow
                key={room.id ?? idx}
                title={name}
                supporting={
                  <span className="tabular-nums">
                    <span className="font-semibold text-on-surface">{available}</span> / {total}석 남음
                  </span>
                }
                trailing={<Badge tone={tone}>{badgeText}</Badge>}
                // 막대는 "남은 좌석" 비율이라 글자(○석 남음)와 같은 방향으로 읽힌다
                below={<Meter percent={100 - percent} tone={tone} label={`${name} 남은 좌석 ${100 - percent}%`} />}
                onClick={() => handleAppNavigation(roomUrl)}
              />
            );
          })}
        </CardList>
      )}
      {data.link && (
        <FooterLink label={data.link.label || "학산도서관 바로가기"} route={data.link.route || "/services/library"} />
      )}
    </ResultCard>
  );
};

// 2. 도서관 좌석 배정 확인 (LIBRARY_SEAT_CONFIRM)
const LibrarySeatConfirmCard: React.FC<CardProps> = ({ cardData, onConfirmAction, onAction }) => {
  const rName = cardData.roomName || "열람실";
  const sNo = cardData.seatNo ? `${cardData.seatNo}번 ` : "";
  const roomId = cardData.roomId;

  const handleConfirm = () => {
    const payload = {
      action: "RESERVE_SEAT",
      roomId,
      roomName: rName,
      seatNo: cardData.seatNo,
    };

    if (onConfirmAction) {
      onConfirmAction(payload);
    } else if (onAction) {
      onAction("lib_reserve_action");
    }

    // 모바일 웹뷰 네이티브 브릿지 호출 (도서관 계정 SSO 연동 세션으로 즉시 배정)
    const seatId = cardData.seatId || cardData.seatNo || 1;
    postAgentAction({
      action_id: `act_reserve_seat_${seatId}_${Date.now()}`,
      auth_domain: "LIBRARY",
      protocol: "HTTP_REST",
      request: {
        url: "https://lib.inu.ac.kr/pyxis-api/1/api/seat-charges",
        method: "POST",
        body: {
          seatId: Number(seatId),
          smufMethodCode: "MOBILE",
        },
      },
    });
  };

  return (
    <ResultCard label="좌석 배정 신청 확인">
      <CardHeader icon={BookOpen} title="좌석 배정을 신청할까요?" tone="tertiary" />
      <CardBody className="space-y-3 pt-2">
        <div>
          <div className="text-body-md text-on-surface-variant">신청할 좌석</div>
          <div className="text-title-lg text-on-surface">
            {rName} <span className="text-primary">{sNo}좌석</span>
          </div>
        </div>
        <CardNote>
          버튼을 누르면 INTIP 앱의 보안 세션으로 학산도서관 좌석 배정을 바로 신청해요.
        </CardNote>
      </CardBody>
      <CardActions className="pt-0">
        <Button onClick={handleConfirm}>
          <CheckCircle2 />
          배정 신청하기
        </Button>
      </CardActions>
    </ResultCard>
  );
};

// 2-B. 스터디룸 예약 확인 (LIBRARY_STUDY_ROOM_CONFIRM)
const StudyRoomConfirmCard: React.FC<CardProps> = ({ cardData }) => {
  const roomName = cardData.roomName || "스터디룸";
  const date = cardData.date || "오늘";
  const beginTime = cardData.beginTime || "";
  const endTime = cardData.endTime || "";
  const timeStr = beginTime && endTime ? `${beginTime} ~ ${endTime}` : beginTime || "이용 시간 미정";

  const handleStudyConfirm = () => {
    postAgentAction({
      action_id: `act_reserve_study_room_${cardData.roomId || 9}_${Date.now()}`,
      auth_domain: "LIBRARY",
      protocol: "HTTP_REST",
      request: {
        url: "https://lib.inu.ac.kr/pyxis-api/1/api/room-charges",
        method: "POST",
        body: {
          roomId: cardData.roomId || 9,
          roomUseSectionId: 1,
          beginTime: `${date} ${beginTime}`,
          endTime: `${date} ${endTime}`,
          companionCnt: 1,
          patronMessage: "학습 및 회의",
          smufMethodCode: "MOBILE",
        },
      },
    });
  };

  return (
    <ResultCard label="스터디룸 예약 확인">
      <CardHeader icon={Users} title="스터디룸을 예약할까요?" tone="tertiary" />
      <CardBody className="space-y-3 pt-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body-md">
          <dt className="text-on-surface-variant">스터디룸</dt>
          <dd className="font-semibold text-on-surface">{roomName}</dd>
          <dt className="text-on-surface-variant">날짜</dt>
          <dd className="text-on-surface">{date}</dd>
          <dt className="text-on-surface-variant">시간</dt>
          <dd className="tabular-nums text-on-surface">{timeStr}</dd>
        </dl>
        <CardNote>
          버튼을 누르면 INTIP 앱의 보안 세션으로 학산도서관 스터디룸 예약을 바로 접수해요.
        </CardNote>
      </CardBody>
      <CardActions className="pt-0">
        <Button onClick={handleStudyConfirm}>
          <CheckCircle2 />
          예약 신청하기
        </Button>
      </CardActions>
    </ResultCard>
  );
};

// 2-C. 스터디룸 목록 (LIBRARY_STUDY_ROOMS)
const StudyRoomsCard: React.FC<CardProps> = ({ data, cardData }) => {
  const rawRooms = Array.isArray(cardData.rooms) ? cardData.rooms : Array.isArray(cardData) ? cardData : [];
  const notice = cardData.notice || "스터디룸 예약은 1회 최대 2시간 가능합니다. (이용 시작 20분 내 입실 필수)";

  return (
    <ResultCard label="학산도서관 스터디룸">
      <CardHeader icon={Users} title="학산도서관 스터디룸" />
      <CardBody className="pb-2 pt-1">
        <CardNote>{notice}</CardNote>
      </CardBody>
      {rawRooms.length === 0 ? (
        <CardBody>
          <p className="text-body-md text-on-surface-variant">스터디룸 정보를 불러오는 중입니다.</p>
        </CardBody>
      ) : (
        <CardList label="스터디룸">
          {rawRooms.map((room: any, idx: number) => {
            const tags: string[] = Array.isArray(room.tags) ? room.tags : [];
            const roomUrl = room.id ? `/services/library?roomId=${room.id}&tab=study` : "/services/library?tab=study";
            return (
              <CardRow
                key={room.id ?? idx}
                title={room.name || `스터디룸 ${idx + 1}`}
                supporting={[room.location || "학산도서관", ...tags].join(" · ")}
                trailing={<Badge tone="neutral">{room.quota || "정원 미정"}</Badge>}
                onClick={() => handleAppNavigation(roomUrl)}
              />
            );
          })}
        </CardList>
      )}
      {data.link && (
        <FooterLink
          label={data.link.label || "스터디룸 전체보기"}
          route={data.link.route || "/services/library?tab=study"}
        />
      )}
    </ResultCard>
  );
};

// 3. 학적 정보 (ACADEMIC_INFO)
const AcademicInfoCard: React.FC<CardProps> = ({ data, cardData }) => {
  const studentName = cardData.koreanName || cardData.name || cardData.studentName || cardData.korNm || "학우님";
  const studentId =
    cardData.studentId ||
    cardData.id ||
    cardData.stdNo ||
    cardData.hakbeon ||
    (cardData.entryYear ? `${cardData.entryYear}학번` : "");
  const department =
    cardData.departmentName || cardData.department || cardData.dept || cardData.major || cardData.deptName || "";
  const college = cardData.collegeName || cardData.colgNm || "";
  const status = cardData.enrollmentStatus || cardData.status || cardData.academicStatus || "재학";
  const subStatus = cardData.latestEnrollmentChange || cardData.flSchregModGbn || "";
  const credits = cardData.acquiredCredits || cardData.totalCredits || cardData.credits || "";
  const gpa = cardData.gradeAverage || cardData.gpa || cardData.mrksAvg || "";
  const semester =
    cardData.completedSemesterCount ||
    cardData.completedSemesterName ||
    (cardData.grade ? `${cardData.grade}학년` : "");
  const advisor = cardData.advisorProfessorName || cardData.advisor || cardData.profNm || "";

  const displayAffiliation = [college, department].filter(Boolean).join(" ");
  const badgeText = subStatus && subStatus !== status ? `${status} · ${subStatus}` : status;

  return (
    <ResultCard label="학적 정보">
      <CardHeader
        icon={GraduationCap}
        title={
          <>
            {studentName}
            {studentId && <span className="ml-2 text-body-md font-normal text-on-surface-variant">{studentId}</span>}
          </>
        }
        subtitle={displayAffiliation || undefined}
        badge={<Badge>{badgeText}</Badge>}
      />
      <CardBody className="space-y-2 pt-2">
        <dl className="grid grid-cols-3 gap-2">
          <Stat label="취득 학점" value={credits ? `${credits}학점` : "-"} />
          <Stat label="평점 평균" value={gpa ? `${gpa}` : "-"} emphasis />
          <Stat label="이수 학기" value={semester || "-"} />
        </dl>
        {advisor && <p className="px-1 text-body-md text-on-surface-variant">지도교수 {advisor} 교수님</p>}
      </CardBody>
      {data.link && <FooterLink label={data.link.label || "학적 정보 상세보기"} route={data.link.route || "/mypage"} />}
    </ResultCard>
  );
};

// 4. 이러닝 과제 (LMS_ASSIGNMENTS)
const LmsAssignmentsCard: React.FC<CardProps> = ({ cardData }) => {
  const events = Array.isArray(cardData.events) ? cardData.events : Array.isArray(cardData) ? cardData : [];

  return (
    <ResultCard label="이러닝 과제와 일정">
      <CardHeader
        icon={FileText}
        title="이러닝 과제와 일정"
        badge={<Badge tone="neutral">{events.length}건</Badge>}
      />
      {events.length === 0 ? (
        <CardBody>
          <p className="text-body-md text-on-surface-variant">마감 예정인 과제나 일정이 없습니다.</p>
        </CardBody>
      ) : (
        <CardList label="과제">
          {events.slice(0, 5).map((ev: any, idx: number) => {
            const cName = ev.course?.fullname || ev.courseName || "";
            const due = ev.formattedtime || ev.timedue || ev.dueDate || "마감 예정";
            return (
              <CardRow
                key={idx}
                title={ev.name || ev.title || "과제"}
                supporting={
                  <>
                    {cName && `${cName} · `}
                    <span className="inline-flex items-center gap-1 font-semibold text-error">
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                      {due}
                    </span>
                  </>
                }
                onClick={() => handleAppNavigation(ev.url || "https://lms.inu.ac.kr")}
              />
            );
          })}
        </CardList>
      )}
    </ResultCard>
  );
};

// 5-1. INTIP 로그인 필요 (AUTH_REQUIRED)
const AuthRequiredCard: React.FC<CardProps> = ({ data, cardData, onRetry, lastUserQuery }) => {
  const isApp = isMobileAppEnvironment(cardData.clientContext);
  const isIframe = typeof window !== "undefined" && window.parent && window.parent !== window;

  const handleLoginClick = async () => {
    if (!isApp && !isIframe) {
      const token = await openIntipPopupSso();
      if (token && onRetry) {
        onRetry(lastUserQuery);
      }
      return;
    }
    handleAppNavigation(data.link?.route || "/login");
  };

  return (
    <ResultCard label="로그인 필요">
      <CardHeader icon={LogIn} title={data.title || "로그인이 필요한 서비스예요"} tone="neutral" />
      <CardBody className="pb-2 pt-1">
        <p className="text-body-md text-on-surface-variant">
          {cardData.message ||
            "맞춤 알림, 빈자리 감시 등 개인화 기능을 이용하려면 INTIP 계정 로그인이 필요합니다."}
        </p>
      </CardBody>
      <CardActions>
        <Button onClick={() => void handleLoginClick()}>{data.link?.label || "INTIP 로그인"}</Button>
      </CardActions>
    </ResultCard>
  );
};

const PORTAL_FEATURES: [string, string][] = [
  ["학적 정보", "취득 학점, 성적, 학적 상태"],
  ["이러닝", "과제 마감과 수강 강좌"],
  ["학산도서관", "내 좌석 확인과 연장"],
];

const FeatureList: React.FC = () => (
  <ul className="space-y-1.5 rounded-shape-md bg-surface-container px-3 py-3 text-body-md">
    {PORTAL_FEATURES.map(([name, desc]) => (
      <li key={name} className="flex gap-2">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span className="text-on-surface-variant">
          <span className="font-semibold text-on-surface">{name}</span> {desc}
        </span>
      </li>
    ))}
  </ul>
);

// 5. 포털 계정 연동 안내 (PORTAL_AUTH_REQUIRED / LMS_AUTH_REQUIRED)
const PortalAuthCard: React.FC<CardProps> = ({ cardData, onRetry, lastUserQuery }) => {
  const isApp = isMobileAppEnvironment(cardData.clientContext);
  const [isExtension, setIsExtension] = useState<boolean>(() => isExtensionAgentEnvironment());
  const isMobileBrowser = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const waitingAuthRef = useRef(false);

  useEffect(() => {
    const handlePortalAuthCompleted = (event: MessageEvent) => {
      if (!isTrustedMessage(event)) return;
      const data = typeof event.data === "string" ? (() => { try { return JSON.parse(event.data); } catch { return null; } })() : event.data;
      if (data?.type === "PORTAL_AUTH_COMPLETED" && data.linked && waitingAuthRef.current) {
        waitingAuthRef.current = false;
        onRetry?.(lastUserQuery);
      }
    };
    window.addEventListener("message", handlePortalAuthCompleted);
    return () => window.removeEventListener("message", handlePortalAuthCompleted);
  }, [lastUserQuery, onRetry]);

  useEffect(() => {
    if (isApp || isExtension) return;
    const handleReady = () => setIsExtension(true);
    window.addEventListener("inuCampusExtensionReady", handleReady);
    window.addEventListener("unidormExtensionReady", handleReady);
    return () => {
      window.removeEventListener("inuCampusExtensionReady", handleReady);
      window.removeEventListener("unidormExtensionReady", handleReady);
    };
  }, [isApp, isExtension]);

  const handleOpenExtensionAuth = async () => {
    const res = await cardWebBridge.sendAction("openPortalAuthModal", null, 180000);
    if (res.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
      window.dispatchEvent(new CustomEvent("inuExtensionContextInvalidated"));
      return;
    }
    if (res.success && onRetry) {
      onRetry(lastUserQuery);
    }
  };

  const handleOpenModalOrPage = () => {
    if (!isApp && isExtension) {
      void handleOpenExtensionAuth();
      return;
    }
    // 1) iframe 안(inu-portal-web)에서는 부모의 포털 연동 모달 하나만 연다.
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      waitingAuthRef.current = true;
      postToParent({ type: "OPEN_PORTAL_ACCOUNT_MODAL" });
      return;
    }
    // 2) 단독 모바일 앱 웹뷰
    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "navigateTo",
          payload: { path: "/mypage/portal", url: "/mypage/portal" },
        }),
      );
      return;
    }
    // 3) 일반 웹 폴백
    handleAppNavigation("/mypage/portal");
  };

  // 5-A. 모바일 앱·PC 확장 둘 다 없는 일반 PC 브라우저
  if (!isApp && !isExtension && !isMobileBrowser) {
    return (
      <ResultCard label="확장 프로그램 필요">
        <CardHeader icon={Puzzle} title="PC에서는 확장 프로그램이 필요해요" tone="neutral" />
        <CardBody className="space-y-3 pb-2 pt-1">
          <p className="text-body-md text-on-surface-variant">
            개인정보 보호를 위해 학생 계정 조회는 서버를 거치지 않고 내 브라우저의 INU 캠퍼스 확장 프로그램에서만
            실행돼요.
          </p>
          <FeatureList />
        </CardBody>
        <CardActions>
          <Button
            variant="text"
            onClick={() => {
              if (isExtensionAgentEnvironment()) {
                setIsExtension(true);
              } else if (onRetry) {
                onRetry(lastUserQuery);
              }
            }}
          >
            <RotateCcw />
            설치 후 다시 확인
          </Button>
          <LinkButton
            href="https://github.com/inu-appcenter/inu-campus-extension/releases/latest"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink />
            확장 프로그램 설치
          </LinkButton>
        </CardActions>
      </ResultCard>
    );
  }

  // 5-A'. 휴대폰 브라우저: 앱으로 안내
  if (!isApp && !isExtension) {
    return (
      <ResultCard label="앱에서 이용 가능">
        <CardHeader icon={Smartphone} title="INTIP 앱에서 이용할 수 있어요" tone="neutral" />
        <CardBody className="space-y-3 pb-2 pt-1">
          <p className="text-body-md text-on-surface-variant">
            개인정보 보호를 위해 학생 계정 조회는 앱이나 PC 확장 프로그램에서만 실행돼요. 앱에서는 이 휴대폰 안에서
            바로 처리해요.
          </p>
          <FeatureList />
        </CardBody>
        <CardActions>
          {onRetry && (
            <Button variant="text" onClick={() => onRetry(lastUserQuery)}>
              <RotateCcw />
              연동 후 다시 질문
            </Button>
          )}
          <Button onClick={() => openIntipAppOrStore("mypage/portal")}>
            <Smartphone />
            앱 열기
          </Button>
        </CardActions>
      </ResultCard>
    );
  }

  // 5-B / 5-C. PC 확장 또는 앱 (미연동)
  const storageNotice =
    !isApp && isExtension
      ? "입력한 정보는 이 브라우저의 세션에만 보관되고, 브라우저를 닫거나 60분 동안 쓰지 않으면 지워져요."
      : "입력한 정보는 이 기기의 보안 영역(KeyStore)에만 보관돼요.";

  return (
    <ResultCard label="포털 계정 연동 필요">
      <CardHeader icon={KeyRound} title="포털 계정을 한 번 연동해 주세요" tone="tertiary" />
      <CardBody className="space-y-3 pb-2 pt-1">
        <p className="text-body-md text-on-surface-variant">학적, 이러닝 과제, 도서관 정보를 보려면 처음 한 번 연동이 필요해요.</p>
        <CardNote>{storageNotice}</CardNote>
      </CardBody>
      <CardActions>
        {onRetry && (
          <Button variant="text" onClick={() => onRetry(lastUserQuery)}>
            <RotateCcw />
            연동 후 다시 질문
          </Button>
        )}
        <Button onClick={handleOpenModalOrPage}>
          <KeyRound />
          포털 계정 연동
        </Button>
      </CardActions>
    </ResultCard>
  );
};

// 5-2. 작업 도중 포털 로그인 단계 (PORTAL_AUTH_STEP)
// 에이전트가 기기에서 작업하다 포털 로그인이 필요해지면, 연동 창을 띄우기 전에 이유를 먼저 보여 주고
// 연동이 끝나면 같은 자리에 "연결됐어요"를 보여 준다. 이어서 하기는 useAgentStream이 자동으로 한다.
const PortalAuthStepCard: React.FC<CardProps> = ({ cardData }) => {
  const phase = cardData.phase === "linked" ? "linked" : "waiting";
  const isApp = isMobileAppEnvironment(cardData.clientContext);

  const reopen = async () => {
    if (!isApp && isExtensionAgentEnvironment()) {
      // 확장 창은 useAgentStream이 기다리고 있으므로 같은 창을 다시 앞으로 가져온다
      await cardWebBridge.sendAction("openPortalAuthModal", null, 180000);
      return;
    }
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      postToParent({ type: "OPEN_PORTAL_ACCOUNT_MODAL" });
    }
  };

  if (phase === "linked") {
    return (
      <ResultCard label="포털 계정 연결됨">
        <CardHeader icon={CheckCircle2} title="포털 계정이 연결됐어요" tone="primary" />
        <CardBody className="pb-3 pt-1">
          <p className="text-body-md text-on-surface-variant">하던 작업을 이어서 진행할게요.</p>
        </CardBody>
      </ResultCard>
    );
  }

  return (
    <ResultCard label="포털 로그인 필요">
      <CardHeader icon={KeyRound} title="포털 로그인이 필요한 작업이에요" tone="tertiary" />
      <CardBody className="space-y-3 pb-2 pt-1">
        <p className="text-body-md text-on-surface-variant">
          {cardData.siteName ? `${cardData.siteName}에 들어가려면 ` : ""}포털 계정 연동이 필요해서 연동 창을 띄울게요.
          학번과 비밀번호를 입력하면 하던 작업을 바로 이어서 할게요.
        </p>
        <CardNote>
          {!isApp && isExtensionAgentEnvironment()
            ? "입력한 정보는 이 브라우저의 세션에만 보관되고, 서버로 보내지 않아요."
            : "입력한 정보는 이 기기의 보안 영역에만 보관되고, 서버로 보내지 않아요."}
        </CardNote>
      </CardBody>
      <CardActions>
        <Button variant="text" onClick={() => void reopen()}>
          <KeyRound />
          연동 창 다시 열기
        </Button>
      </CardActions>
    </ResultCard>
  );
};

// 6. 학적 조회 일시 실패 (ACADEMIC_FETCH_FAILED)
const AcademicFetchFailedCard: React.FC<CardProps> = ({ cardData, onRetry, lastUserQuery }) => {
  const detail = cardData.message || "포털 또는 학교 ERP 응답을 확인하지 못했습니다.";
  const isApp = isMobileAppEnvironment(cardData.clientContext);
  const isExt = !isApp && isExtensionAgentEnvironment();

  const handleRelink = async () => {
    if (isExt) {
      const res = await cardWebBridge.sendAction("openPortalAuthModal", null, 180000);
      if (res.success && onRetry) onRetry(lastUserQuery);
      return;
    }
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      postToParent({ type: "OPEN_PORTAL_ACCOUNT_MODAL" });
      return;
    }
    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "navigateTo",
          payload: { path: "/mypage/portal", url: "/mypage/portal" },
        }),
      );
    }
  };

  return (
    <ResultCard label="학적 정보 조회 실패">
      <CardHeader icon={AlertCircle} title="포털에서 학적 정보를 가져오지 못했어요" tone="error" />
      <CardBody className="space-y-1 pb-2 pt-1">
        <p className="text-body-md text-on-surface-variant">
          포털 세션이 만료됐거나 학교 시스템 응답이 늦어지고 있어요. 다시 시도하거나 포털을 다시 연동해 주세요.
        </p>
        <p className="text-body-sm text-on-surface-variant">{detail}</p>
      </CardBody>
      <CardActions>
        {(isExt || isApp) && (
          <Button variant="text" onClick={() => void handleRelink()}>
            <KeyRound />
            포털 다시 연동
          </Button>
        )}
        {onRetry && (
          <Button onClick={() => onRetry(lastUserQuery)}>
            <RotateCcw />
            다시 시도
          </Button>
        )}
      </CardActions>
    </ResultCard>
  );
};

// 7. 서버 빈자리 감시 시작 (CAMPUS_WATCH_RESULT)
const CampusWatchCard: React.FC<CardProps> = ({ cardData }) => {
  const targetName = cardData.targetName || "힐링존";
  const remainingMinutes = cardData.remainingMinutes || cardData.job?.remainingMinutes || 90;

  return (
    <ResultCard label="빈자리 알림 시작">
      <CardHeader
        icon={Bell}
        title={`${targetName} 빈자리 알림을 켰어요`}
        badge={<Badge>감시 중</Badge>}
      />
      <CardBody className="space-y-3 pb-2 pt-1">
        <p className="text-body-md text-on-surface-variant">빈자리가 나면 바로 앱 알림을 보내 드릴게요.</p>
        <CardNote icon={Clock}>최대 {remainingMinutes}분 동안 확인하고, 시간이 지나면 자동으로 끝나요.</CardNote>
      </CardBody>
      <CardActions>
        <Button variant="tonal" onClick={() => handleAppNavigation("/mypage/notification/smart-watch")}>
          알림 목록 관리
        </Button>
      </CardActions>
    </ResultCard>
  );
};

// 8. 기기 안에서 빈자리 감시 등록 (LOCAL_WATCH_ACTION)
const LocalWatchCard: React.FC<CardProps> = ({ cardData }) => {
  const targetName = cardData.targetName || "좌석";
  const handleRegisterLocal = () => {
    const payload = {
      watchType: cardData.watchType || "SPECIFIC_SEAT_SNIPER",
      roomId: cardData.roomId,
      roomName: targetName,
      seatNo: cardData.seatNo,
      durationMinutes: cardData.durationMinutes || 90,
    };
    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: "registerLocalWatchJob", payload }));
    }
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      postToParent({ type: "REGISTER_LOCAL_WATCH_JOB", payload });
    }
  };

  return (
    <ResultCard label="빈자리 알림 등록">
      <CardHeader icon={Bell} title={`${targetName} 빈자리 알림`} />
      <CardBody className="pb-2 pt-1">
        <p className="text-body-md text-on-surface-variant">
          앱이 이 기기에서 {targetName}의 빈자리를 확인해요. 아래 버튼을 눌러 알림을 켜 주세요.
        </p>
      </CardBody>
      <CardActions>
        <Button onClick={handleRegisterLocal}>
          <Bell />
          알림 켜기
        </Button>
      </CardActions>
    </ResultCard>
  );
};

// 9. 모르는 카드
const FallbackCard: React.FC<CardProps> = ({ data, cardData }) => (
  <ResultCard>
    <CardHeader icon={AlertCircle} title={data.title || "안내"} tone="neutral" />
    {data.link ? (
      <FooterLink label={data.link.label || "바로가기"} route={data.link.route || ""} />
    ) : (
      <CardBody>
        <pre className="overflow-x-auto whitespace-pre-wrap break-all text-body-sm text-on-surface-variant">
          {JSON.stringify(cardData, null, 2)}
        </pre>
      </CardBody>
    )}
  </ResultCard>
);

const CARDS: Record<string, React.FC<CardProps>> = {
  LIBRARY_ROOMS: LibraryRoomsCard,
  LIBRARY_SEATS: LibraryRoomsCard,
  LIBRARY_SEAT_CONFIRM: LibrarySeatConfirmCard,
  LIBRARY_STUDY_ROOM_CONFIRM: StudyRoomConfirmCard,
  LIBRARY_STUDY_ROOMS: StudyRoomsCard,
  ACADEMIC_INFO: AcademicInfoCard,
  LMS_ASSIGNMENTS: LmsAssignmentsCard,
  AUTH_REQUIRED: AuthRequiredCard,
  PORTAL_AUTH_REQUIRED: PortalAuthCard,
  LMS_AUTH_REQUIRED: PortalAuthCard,
  PORTAL_AUTH_STEP: PortalAuthStepCard,
  ACADEMIC_FETCH_FAILED: AcademicFetchFailedCard,
  CAMPUS_WATCH_RESULT: CampusWatchCard,
  LOCAL_WATCH_ACTION: LocalWatchCard,
};

/** 서버가 type으로 고른 카드를 그린다. 각 카드는 별도 컴포넌트라 훅 순서가 섞이지 않는다. */
export const ComponentCard: React.FC<Props> = (props) => {
  const type = props.data.type?.toUpperCase() || "";
  const Card = CARDS[type] ?? FallbackCard;
  return <Card {...props} cardData={props.data.data || {}} />;
};
