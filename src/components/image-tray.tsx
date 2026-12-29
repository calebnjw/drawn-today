import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCloseLine,
} from "@remixicon/react";
import Image from "next/image";
import { useCallback } from "react";
import { imageUrl } from "@/journal";
import type { StagedImage } from "./draft";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

function Thumbnail({ image }: { image: StagedImage }) {
  const { file, name } = image;
  // A stable ref keeps the preview alive through reorders and releases it when hidden.
  const attach = useCallback(
    (node: HTMLImageElement | null) => {
      if (!node || !file) return;
      const url = URL.createObjectURL(file);
      node.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  if (file) {
    // eslint-disable-next-line @next/next/no-img-element -- Local File previews have no server URL.
    return <img alt={name} ref={attach} className="size-full object-cover" />;
  }
  return (
    <Image
      src={imageUrl(image)}
      alt={name}
      fill
      sizes="(max-width: 639px) 46vw, 300px"
      className="object-cover"
    />
  );
}
type TrayProps = {
  images: StagedImage[];
  onChange: (images: StagedImage[]) => void;
};
export default function ImageTray({ images, onChange }: TrayProps) {
  function move(i: number, j: number) {
    const next = images.slice();
    next.splice(j, 0, ...next.splice(i, 1));
    onChange(next);
  }
  return (
    <section
      className="flex w-full flex-col gap-1 text-xs font-medium"
      aria-label="Uploaded images"
    >
      <div className="flex items-center gap-2">
        Uploaded images <Badge>{images.length}</Badge>
        <Button variant="text" className="ml-auto" onClick={() => onChange([])}>
          Clear all
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {images.map((image, i) => (
          <div
            key={image.id}
            className="overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-low"
          >
            <div className="relative aspect-4/3 bg-light-surface-container-low dark:bg-dark-surface-container-lowest">
              <Thumbnail image={image} />
              {i === 0 && <Badge variant="cover">Cover</Badge>}
              <Button
                variant="remove"
                className="absolute top-1.5 right-1.5 size-7"
                aria-label={"Remove " + image.name}
                onClick={() =>
                  onChange(images.filter((p) => p.id !== image.id))
                }
              >
                <RiCloseLine size={16} aria-hidden="true" />
              </Button>
            </div>
            <div className="flex items-center gap-1 p-1.5">
              <span title={image.name} className="flex-1 truncate">
                {image.name}
              </span>
              {images.length > 1 &&
                [-1, 1].map((n) => (
                  <Button
                    key={n}
                    className="size-7 shrink-0 rounded-sm"
                    aria-label={
                      "Move " + image.name + (n < 0 ? " left" : " right")
                    }
                    disabled={!images[i + n]}
                    onClick={() => move(i, i + n)}
                  >
                    {n < 0 ? (
                      <RiArrowLeftSLine size={18} aria-hidden="true" />
                    ) : (
                      <RiArrowRightSLine size={18} aria-hidden="true" />
                    )}
                  </Button>
                ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
