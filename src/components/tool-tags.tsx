import { Chip } from "@calebnjw/index";

export function ToolTags({
  tools,
  center = false,
}: {
  tools: string[];
  center?: boolean;
}) {
  if (!tools.length) return null;
  return (
    <div
      className={`flex flex-wrap gap-2${center ? " w-full justify-center" : ""}`}
    >
      {tools.map((tool) => (
        <Chip variant="tag" key={tool}>
          {tool}
        </Chip>
      ))}
    </div>
  );
}
