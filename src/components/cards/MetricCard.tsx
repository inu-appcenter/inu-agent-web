import React from "react";
import { MetricCardData } from "../../types/agent";
import { ExternalLink, Gauge } from "lucide-react";
import { LinkButton } from "../m3/Button";
import { cn } from "../m3/cn";
import { Badge, CardActions, CardBody, CardHeader, ResultCard, type Tone } from "./CardParts";

interface Props {
  data: MetricCardData;
}

const toneOf = (theme?: string): Tone =>
  theme === "warning" ? "tertiary" : theme === "danger" ? "error" : theme === "success" || theme === "primary" ? "primary" : "neutral";

export const MetricCard: React.FC<Props> = ({ data }) => (
  <ResultCard label={data.title}>
    <CardHeader
      icon={Gauge}
      title={data.title}
      badge={data.badge ? <Badge tone={toneOf(data.badge.theme)}>{data.badge.text}</Badge> : undefined}
    />

    <CardBody className="pt-2">
      {data.main_metric && (
        <div className="pb-3">
          <div className="text-body-md text-on-surface-variant">{data.main_metric.label}</div>
          <div
            className={cn(
              "tabular-nums text-primary [word-break:keep-all]",
              data.main_metric.value.length > 10 ? "text-title-lg" : "text-display-sm",
            )}
          >
            {data.main_metric.value}
          </div>
        </div>
      )}

      {data.sub_details && data.sub_details.length > 0 && (
        <dl className="grid grid-cols-1 gap-2 medium:grid-cols-2">
          {data.sub_details.map((item, idx) => {
            const wide = data.sub_details!.length === 1 || (item.value && item.value.length > 25);
            return (
              <div key={idx} className={cn("rounded-shape-md bg-surface-container px-3 py-2.5", wide && "medium:col-span-2")}>
                <dt className="text-body-sm text-on-surface-variant">{item.label}</dt>
                <dd className="mt-0.5 text-body-md text-on-surface [word-break:keep-all]">{item.value}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </CardBody>

    {data.action_link && (
      <CardActions className="pt-0">
        <LinkButton variant="text" href={data.action_link.url} target="_blank" rel="noopener noreferrer">
          {data.action_link.label}
          <ExternalLink />
        </LinkButton>
      </CardActions>
    )}
  </ResultCard>
);
