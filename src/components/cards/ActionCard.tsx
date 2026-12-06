import React from "react";
import { ActionCardData } from "../../types/agent";
import { ShieldCheck } from "lucide-react";
import { Button } from "../m3/Button";
import { CardActions, CardBody, CardHeader, ResultCard } from "./CardParts";

interface Props {
  data: ActionCardData;
  onConfirm?: (payload: Record<string, any>) => void;
  onCancel?: () => void;
}

/** 실행 전에 한 번 더 확인받는 카드 */
export const ActionCard: React.FC<Props> = ({ data, onConfirm, onCancel }) => (
  <ResultCard label={data.title}>
    <CardHeader icon={ShieldCheck} title={data.title} tone="tertiary" />
    <CardBody className="pb-2">
      <p className="text-body-md text-on-surface-variant">{data.description}</p>
    </CardBody>
    <CardActions>
      {data.cancel_label && (
        <Button variant="text" onClick={onCancel}>
          {data.cancel_label}
        </Button>
      )}
      <Button onClick={() => onConfirm?.(data.action_payload)}>{data.confirm_label}</Button>
    </CardActions>
  </ResultCard>
);
