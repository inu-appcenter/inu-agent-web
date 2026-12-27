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
export const BrowserSessionCard: React.FC<{ session: BrowserSessionInfo; active: boolean }> = ({ session, active }) => {
  const { supported, state } = useAgentViewer(session.taskId);
  const url = state?.url || session.lastUrl;
  const site = siteNameFromUrl(url);
  const userInControl = state?.controller === "user";
  const explicitlyClosed = Boolean(state?.closed);
  const closed = explicitlyClosed || (!active && !userInControl);
  const step = userInControl
    ? "직접 조작하고 있어요. 다 하면 태스크 계속을 눌러주세요."
    : state?.step || session.lastStep;
  const subtitle = explicitlyClosed ? "작업 화면이 닫혔어요" : !active && !userInControl ? "화면 확인을 마쳤어요" : step;

  return (
    <ResultCard label="작업 화면" className="mt-4">
      <CardHeader
        icon={MonitorSmartphone}
        title={`${site} 화면`}
        subtitle={subtitle}
        badge={
          !closed && (
            <Badge tone={userInControl ? "tertiary" : "primary"}>{userInControl ? "직접 조작 중" : "에이전트 조작 중"}</Badge>
          )
        }
      />
      {supported && !closed ? (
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
