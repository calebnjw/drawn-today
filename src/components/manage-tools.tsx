import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  RiArchiveLine,
  RiArrowDownSLine,
  RiDraggable,
  RiEditLine,
  RiInboxUnarchiveLine,
} from "@remixicon/react";
import { useOptimistic, useState, useTransition } from "react";
import type { Tool, ToolAction } from "@/journal";
import { useJournal } from "./journal-provider";
import { Button } from "./ui/button";
import { InputField } from "./ui/fields";

const iconButton =
  "size-10 shrink-0 enabled:hover:bg-light-surface-container-high dark:enabled:hover:bg-dark-surface-container-high disabled:opacity-40";

function ToolRow({
  tools,
  index,
  disabled,
  rename,
  toggleArchive,
}: {
  tools: Tool[];
  index: number;
  disabled: boolean;
  rename: () => void;
  toggleArchive: () => void;
}) {
  const { id, name, active } = tools[index];
  const {
    attributes,
    listeners,
    isDragging,
    setNodeRef,
    setActivatorNodeRef,
    transform,
  } = useDraggable({ id, data: { name, active }, disabled });
  const {
    active: dragged,
    isOver,
    setNodeRef: setDropRef,
  } = useDroppable({ id, data: { index, active } });
  const archiveLabel = (active ? "Archive " : "Unarchive ") + name;
  const ArchiveIcon = active ? RiArchiveLine : RiInboxUnarchiveLine;
  return (
    <li ref={setDropRef} className="relative">
      {isOver && !isDragging && (
        <span
          className={`absolute inset-x-0 z-20 h-0.5 bg-light-primary dark:bg-dark-primary ${tools.findIndex((item) => item.id === dragged?.id) < index ? "bottom-0" : "top-0"}`}
        />
      )}
      <div
        ref={setNodeRef}
        style={{
          transform: CSS.Translate.toString(
            transform && { ...transform, x: 0 },
          ),
        }}
        className={`flex min-h-12 items-center gap-1 py-1 ${isDragging ? "relative z-10 bg-light-surface-container-low shadow-md dark:bg-dark-surface-container-high" : ""}`}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={"Reorder " + name}
          title="Drag to reorder"
          className="mr-auto flex min-h-10 min-w-0 touch-none items-center gap-2 rounded-sm pr-2 text-left select-none enabled:cursor-grab enabled:active:cursor-grabbing"
        >
          <RiDraggable
            size={18}
            className="shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant"
            aria-hidden="true"
          />
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span className="wrap-anywhere">{name}</span>
            {!active && (
              <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Archived
              </span>
            )}
          </span>
        </button>
        <Button
          variant="icon"
          className={iconButton}
          disabled={disabled}
          aria-label={"Rename " + name}
          title={"Rename " + name}
          onClick={rename}
        >
          <RiEditLine size={18} aria-hidden="true" />
        </Button>
        <Button
          variant="icon"
          className={iconButton}
          disabled={disabled}
          aria-label={archiveLabel}
          title={archiveLabel}
          onClick={toggleArchive}
        >
          <ArchiveIcon size={18} aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

export default function ManageTools() {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="card gap-0" aria-labelledby="manage-tools">
      <h2 id="manage-tools" className="text-headline-md">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="manage-tools-panel"
          onClick={() => setExpanded((open) => !open)}
          className="group -my-2 flex w-full items-center justify-between gap-2 rounded-sm py-2 text-left hover:text-light-primary dark:hover:text-dark-primary"
        >
          Manage Tools
          <RiArrowDownSLine
            size={22}
            aria-hidden="true"
            className="transition-transform duration-280 ease-surface-enter group-aria-expanded:rotate-180 motion-reduce:transition-none"
          />
        </button>
      </h2>
      <p className="mt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        Drag to reorder. Renaming updates past entries. Archived tools stay on
        past entries and disappear from new check-ins.
      </p>
      <div
        id="manage-tools-panel"
        inert={!expanded}
        aria-hidden={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-280 ease-surface-enter motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="min-h-0 overflow-clip [overflow-clip-margin:4px]">
          <div className="pt-4">
            <ToolList />
          </div>
        </div>
      </div>
    </section>
  );
}

function ToolList() {
  const {
    data: { catalog },
    changeTool,
  } = useJournal();
  const [editing, setEditing] = useState("");
  const [busy, startTransition] = useTransition();
  const [ordered, showOrder] = useOptimistic(catalog);
  // Older archives and newly created tools can be interleaved in storage.
  const tools = ordered.toSorted((a, b) => Number(b.active) - Number(a.active));
  const [error, setError] = useState("");

  function change(id: string, operation: ToolAction, value?: string) {
    if (busy) return;
    setError("");
    startTransition(async () => {
      if (operation === "move" || operation === "retire") {
        const next = [...tools];
        const from = next.findIndex((tool) => tool.id === id);
        const to =
          operation === "retire"
            ? next.length - 1
            : next.findIndex((tool) => tool.id === value);
        if (from < 0 || to < 0) return;
        const [moved] = next.splice(from, 1);
        next.splice(
          to,
          0,
          operation === "retire" ? { ...moved, active: false } : moved,
        );
        showOrder(next);
      }
      try {
        await changeTool(id, operation, value);
        setEditing("");
      } catch (err) {
        setError((err as Error).message);
      }
    });
  }

  // Move one row at a time, including when long tool names wrap.
  const keyboardMove: KeyboardCoordinateGetter = (event, { context }) => {
    const { over, collisionRect, droppableRects } = context;
    if (!over || !collisionRect) return;
    const step = ["ArrowLeft", "ArrowUp"].includes(event.code)
      ? -1
      : ["ArrowRight", "ArrowDown"].includes(event.code)
        ? 1
        : 0;
    if (!step) return;
    event.preventDefault();
    const next = tools[over.data.current?.index + step];
    if (next?.active !== over.data.current?.active) return;
    const rect = next && droppableRects.get(next.id);
    if (rect)
      return {
        x: rect.left + (rect.width - collisionRect.width) / 2,
        y: rect.top + (rect.height - collisionRect.height) / 2,
      };
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardMove }),
  );

  return (
    <>
      <DndContext
        id="tool-order"
        sensors={sensors}
        collisionDetection={(args) => {
          const detect = args.pointerCoordinates
            ? pointerWithin
            : closestCenter;
          return detect({
            ...args,
            droppableContainers: args.droppableContainers.filter(
              (item) =>
                item.data.current?.active === args.active.data.current?.active,
            ),
          });
        }}
        accessibility={{
          announcements: {
            onDragStart: ({ active }) =>
              "Picked up " + active.data.current?.name,
            onDragOver: ({ over }) =>
              over
                ? "Position " +
                  (over.data.current?.index + 1) +
                  " of " +
                  tools.length
                : undefined,
            onDragEnd: ({ active, over }) =>
              over
                ? "Dropped " +
                  active.data.current?.name +
                  " at position " +
                  (over.data.current?.index + 1)
                : "Move cancelled",
            onDragCancel: () => "Move cancelled",
          },
        }}
        onDragEnd={({ active, over }) => {
          if (over && over.id !== active.id)
            change(String(active.id), "move", String(over.id));
        }}
      >
        <ul
          className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant"
          aria-busy={busy}
        >
          {tools.map((tool, index) => {
            const { id, name, active } = tool;
            return editing === id ? (
              <li key={id} className="py-1">
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const value = String(
                      new FormData(e.currentTarget).get("name"),
                    ).trim();
                    if (!value) return setError("Enter a tool name.");
                    change(id, "rename", value);
                  }}
                >
                  <InputField
                    name="name"
                    className="min-w-0"
                    aria-label={"Rename " + name}
                    autoFocus
                    required
                    maxLength={80}
                    defaultValue={name}
                  />
                  <Button type="submit" compact disabled={busy}>
                    Save
                  </Button>
                  <Button
                    variant="text"
                    className="p-2"
                    disabled={busy}
                    onClick={() => {
                      setEditing("");
                      setError("");
                    }}
                  >
                    Cancel
                  </Button>
                </form>
              </li>
            ) : (
              <ToolRow
                key={id}
                tools={tools}
                index={index}
                disabled={busy || !!editing}
                rename={() => {
                  setEditing(id);
                  setError("");
                }}
                toggleArchive={() => change(id, active ? "retire" : "restore")}
              />
            );
          })}
        </ul>
      </DndContext>
      {error && (
        <p className="mt-4" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
