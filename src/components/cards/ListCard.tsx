import React from "react";
import { ListCardData } from "../../types/agent";
import { ListTodo } from "lucide-react";
import { handleAppNavigation } from "../../utils/navigation";
import { Badge, CardHeader, CardList, CardRow, ResultCard } from "./CardParts";

interface Props {
  data: ListCardData;
}

export const ListCard: React.FC<Props> = ({ data }) => (
  <ResultCard label={data.title}>
    <CardHeader icon={ListTodo} title={data.title} />
    <CardList>
      {data.items.map((item, idx) => (
        <CardRow
          key={idx}
          title={item.title}
          supporting={item.subtitle}
          trailing={item.tag ? <Badge tone="neutral">{item.tag}</Badge> : undefined}
          onClick={item.link ? () => handleAppNavigation(item.link) : undefined}
        />
      ))}
    </CardList>
    {data.footer_text && (
      <p className="border-t border-outline-variant/70 px-4 py-3 text-body-sm text-on-surface-variant">{data.footer_text}</p>
    )}
  </ResultCard>
);
