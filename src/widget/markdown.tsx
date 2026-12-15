import type { ReactNode } from "react";

const TOKEN =
  /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|(https?:\/\/[^\s<]+)/g;

function inline(source: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = new RegExp(TOKEN.source, "g");
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = re.exec(source))) {
    if (match.index > last) nodes.push(source.slice(last, match.index));
    const key = `${keyPrefix}-${index++}`;
    if (match[1] && match[2]) {
      nodes.push(
        <a key={key} href={match[2]} target="_blank" rel="noopener noreferrer">
          {match[1]}
        </a>,
      );
    } else if (match[3]) {
      nodes.push(<strong key={key}>{match[3]}</strong>);
    } else if (match[4]) {
      nodes.push(<code key={key}>{match[4]}</code>);
    } else if (match[5]) {
      const href = match[5].replace(/[),.]+$/, "");
      nodes.push(
        <a key={key} href={href} target="_blank" rel="noopener noreferrer">
          {href}
        </a>,
      );
    }
    last = match.index + match[0].length;
  }

  if (last < source.length) nodes.push(source.slice(last));
  return nodes;
}

function withBreaks(source: string, keyPrefix: string): ReactNode[] {
  const lines = source.split("\n");
  const nodes: ReactNode[] = [];
  lines.forEach((line, index) => {
    if (index > 0) nodes.push(<br key={`${keyPrefix}-br-${index}`} />);
    nodes.push(...inline(line, `${keyPrefix}-${index}`));
  });
  return nodes;
}

export function RichText({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  if (blocks.length === 0 || (blocks.length === 1 && blocks[0] === "")) {
    return null;
  }

  return (
    <div className="vt-rich">
      {blocks.map((block, index) => {
        const lines = block.split("\n");
        const listItems = lines
          .map((line) => line.trim())
          .filter((line) => /^[-*]\s+/.test(line));
        const onlyList =
          listItems.length > 0 &&
          lines.every((line) => line.trim() === "" || /^[-*]\s+/.test(line.trim()));

        if (onlyList) {
          return (
            <ul key={index}>
              {listItems.map((line, item) => (
                <li key={item}>{inline(line.replace(/^[-*]\s+/, ""), `${index}-${item}`)}</li>
              ))}
            </ul>
          );
        }

        return <p key={index}>{withBreaks(block, String(index))}</p>;
      })}
    </div>
  );
}
