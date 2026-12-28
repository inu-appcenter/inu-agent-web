import React from "react";
import { ExternalLink, Eye, MonitorSmartphone, Undo2 } from "lucide-react";
import type { BrowserSessionInfo } from "../../types/agent";
import {
  handBackAgentBrowser,
  showAgentBrowser,
  siteNameFromUrl,
  useAgentViewer,
} from "../../utils/agentViewer";
import { Button, LinkButton } from "../m3/Button";
import { Badge, CardActions, CardBody, CardHeader, ResultCard } from "../cards/CardParts";

/**
 * 작업 화면 카드: 에이전트가 학생 단말기의 학교 사이트 화면을 쓰는 동안 보여 준다.
 * - 작업 화면 보기: 단말기의 실제 화면을 연다(제어권 전환은 뷰어 화면 안에서만 제공한다).
 * - 직접 조작 중일 때만 채팅 카드에서도 태스크 계속(돌려주기) 버튼을 함께 제공한다.
 */
export interface BrowserSessionCardProps {
  session: BrowserSessionInfo;
  /** @deprecated working / canOpenViewer 사용 권장 */
  active?: boolean;
  /** 에이전트가 현재 브라우저 작업을 스트리밍 실행 중인지 여부 */
  working?: boolean;
  /** 마지막 메시지 등 단말기 작업 화면 열기가 가능한지 여부 */
  canOpenViewer?: boolean;
  /** 승인 카드 응답 대기 중인지 여부 */
  awaitingConfirmation?: boolean;
}

export const BrowserSessionCard: React.FC<BrowserSessionCardProps> = ({
  session,
  active,
  working,
  canOpenViewer,
  awaitingConfirmation = false,
}) => {
  const { supported, state } = useAgentViewer(session.taskId);
  const url = state?.url || session.lastUrl;
  const site = siteNameFromUrl(url);
  const userInControl = state?.controller === "user";
  const explicitlyClosed = Boolean(state?.closed);
  const isWorking = working ?? Boolean(active);
  const allowViewer = (canOpenViewer ?? Boolean(active)) || isWorking || userInControl;

  const badge = explicitlyClosed
    ? null
    : userInControl
      ? { tone: "tertiary" as const, text: "직접 조작 중" }
      : isWorking
        ? { tone: "primary" as const, text: "에이전트 조작 중" }
        : awaitingConfirmation
          ? { tone: "tertiary" as const, text: "승인 대기" }
          : null;

  const subtitle = explicitlyClosed
    ? "작업 화면이 닫혔어요"
    : userInControl
      ? "직접 조작하고 있어요. 다 하면 태스크 계속을 눌러주세요."
      : isWorking
        ? state?.step || session.lastStep
        : awaitingConfirmation
          ? "화면 내용을 확인하고 승인 여부를 선택해 주세요"
          : "화면 확인을 마쳤어요";

  return (
    <ResultCard label="작업 화면" className="mt-4">
      <CardHeader
        icon={MonitorSmartphone}
        title={`${site} 화면`}
        subtitle={subtitle}
        badge={badge && <Badge tone={badge.tone}>{badge.text}</Badge>}
      />
      {supported && !explicitlyClosed && allowViewer ? (
        <CardActions>
          <Button variant={userInControl ? "text" : "tonal"} onClick={() => showAgentBrowser(session.taskId)}>
            <Eye />
            작업 화면 보기
          </Button>
          {userInControl && (
            <Button onClick={() => handBackAgentBrowser(session.taskId)}>
              <Undo2 />
              태스크 계속
            </Button>
          )}
        </CardActions>
      ) : (
        url && (
          <CardBody className="pb-4 pt-1">
            <LinkButton variant="text" href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              원본 페이지 열기
            </LinkButton>
          </CardBody>
        )
      )}
    </ResultCard>
  );
};
