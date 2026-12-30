import { Chip } from "@calebnjw/index";

export function ToolTags({ tools }: { tools: string[] }) {
  if (!tools.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {tools.map((tool) => (
        <Chip variant="tag" key={tool}>
          {tool}
        </Chip>
      ))}
    </div>
  );
}
