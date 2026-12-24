import React from "react";
import { ExternalLink, Eye, Hand, MonitorSmartphone, Undo2 } from "lucide-react";
import type { BrowserSessionInfo } from "../../types/agent";
import {
  handBackAgentBrowser,
  showAgentBrowser,
  siteNameFromUrl,
  takeOverAgentBrowser,
  useAgentViewer,
} from "../../utils/agentViewer";
import { Button, LinkButton } from "../m3/Button";
import { Badge, CardActions, CardBody, CardHeader, ResultCard } from "../cards/CardParts";

/**
 * 작업 화면 카드: 에이전트가 학생 단말기의 학교 사이트 화면을 쓰는 동안 보여 준다.
 * - 실시간 보기: 단말기의 실제 화면을 연다(화면은 단말기 안에만 있다).
 * - 직접 할게요 / 에이전트에게 돌려주기: 넘겨받았다가 돌려주면 에이전트가 바뀐 화면에서 이어 간다.
 * 단말기가 화면 보기를 지원하지 않으면(웹만, 구버전) 원본 페이지 링크만 둔다.
 */
export const BrowserSessionCard: React.FC<{ session: BrowserSessionInfo; active: boolean }> = ({ session, active }) => {
  const { supported, state } = useAgentViewer(session.taskId);
  const url = state?.url || session.lastUrl;
  const site = siteNameFromUrl(url);
  const userInControl = state?.controller === "user";
  const explicitlyClosed = Boolean(state?.closed);
  const closed = explicitlyClosed || (!active && !userInControl);
  const step = userInControl
    ? "직접 조작하고 있어요. 다 하면 에이전트에게 돌려주세요."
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
          <Button variant="text" onClick={() => showAgentBrowser(session.taskId)}>
            <Eye />
            실시간 보기
          </Button>
          {userInControl ? (
            <Button onClick={() => handBackAgentBrowser(session.taskId)}>
              <Undo2 />
              에이전트에게 돌려주기
            </Button>
          ) : (
            <Button variant="tonal" onClick={() => takeOverAgentBrowser(session.taskId)}>
              <Hand />
              직접 할게요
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
