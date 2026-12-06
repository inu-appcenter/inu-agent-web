import React from "react";
import { StatusCardData } from "../../types/agent";
import { Clock } from "lucide-react";
import { Button } from "../m3/Button";
import { Badge, CardActions, CardBody, CardHeader, Meter, ResultCard } from "./CardParts";

interface Props {
  data: StatusCardData;
  onAction?: (actionId: string) => void;
}

export const StatusCard: React.FC<Props> = ({ data, onAction }) => {
  const hasBody = Boolean(data.time_remaining) || typeof data.progress_percent === "number";
  return (
    <ResultCard label={data.title}>
      <CardHeader icon={Clock} title={data.title} badge={<Badge>{data.status}</Badge>} />
      {hasBody && (
        <CardBody className="space-y-3 pt-2">
          {data.time_remaining && (
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-body-md text-on-surface-variant">남은 시간</span>
              <span className="text-title-lg tabular-nums text-on-surface">{data.time_remaining}</span>
            </div>
          )}
          {typeof data.progress_percent === "number" && (
            <Meter percent={data.progress_percent} tone="primary" label="진행률" />
          )}
        </CardBody>
      )}
      {data.primary_action_label && (
        <CardActions className="pt-0">
          <Button onClick={() => data.action_id && onAction?.(data.action_id)}>{data.primary_action_label}</Button>
        </CardActions>
      )}
    </ResultCard>
  );
};
