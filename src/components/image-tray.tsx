import { Badge, Button } from "@calebnjw/index";
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCloseLine,
} from "@remixicon/react";
import Image from "next/image";
import { useCallback, useState } from "react";
import { imageUrl, type Photo } from "@/journal";
import type { StagedImage } from "./draft";

function ProfileThumbnail({ image, eager }: { image: Photo; eager: boolean }) {
  const [visible, setVisible] = useState(false);
  // Native lazy loading can fetch several screens of drawings in advance.
  const observe = useCallback((node: HTMLSpanElement | null) => {
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setVisible(true);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (!eager && !visible)
    return <span ref={observe} className="index-frame absolute inset-0" />;

  // Use Next's 1x and 2x candidates even on higher-density screens.
  return (
    <Image
      src={imageUrl(image)}
      alt=""
      width={192}
      height={144}
      loading={eager ? "eager" : "lazy"}
      className="index-frame size-full object-contain"
    />
  );
}

function Thumbnail({
  image,
  profile,
  eager,
}: {
  image: StagedImage;
  profile: boolean;
  eager: boolean;
}) {
  const { file } = image;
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
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Local File previews have no server URL.
      <img
        alt="Drawing preview"
        ref={attach}
        className="index-frame size-full object-contain"
      />
    );
  }
  if (profile) return <ProfileThumbnail image={image} eager={eager} />;
  return (
    <Image
      src={imageUrl(image)}
      alt="Drawing preview"
      fill
      sizes="(max-width: 639px) 46vw, 300px"
      className="index-frame object-contain"
    />
  );
}
type TrayProps = {
  images: StagedImage[];
  onChange: (images: StagedImage[]) => void;
};
export function ImageGrid({
  images,
  onChange,
  profile = false,
  eagerCover = false,
}: {
  images: StagedImage[];
  onChange?: TrayProps["onChange"];
  profile?: boolean;
  eagerCover?: boolean;
}) {
  function move(i: number, j: number) {
    const next = images.slice();
    next.splice(j, 0, ...next.splice(i, 1));
    onChange?.(next);
  }
  return (
    <div
      className={`grid grid-cols-2 gap-2 text-xs font-medium ${profile ? "" : "sm:grid-cols-3"}`}
    >
      {images.map((image, i) => (
        <div
          key={image.id}
          title={"Drawing " + (i + 1)}
          className={`relative min-w-0 ${profile ? "aspect-4/3" : ""}`}
        >
          <div className={profile ? "absolute inset-0" : "relative aspect-4/3"}>
            <Thumbnail
              image={image}
              profile={profile}
              eager={eagerCover && i === 0}
            />
            {onChange && (
              <>
                {i === 0 && (!profile || images.length > 1) && (
                  <Badge variant="inverse" className="absolute bottom-2 left-2">
                    Cover
                  </Badge>
                )}
                <Button
                  variant="remove"
                  className="absolute top-1.5 right-1.5 size-7"
                  aria-label={"Remove drawing " + (i + 1)}
                  onClick={() =>
                    onChange(images.filter((p) => p.id !== image.id))
                  }
                >
                  <RiCloseLine size={18} aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
          {onChange && (!profile || images.length > 1) && (
            <div
              className={`flex items-center gap-1 p-1.5 ${profile ? "absolute inset-x-0 bottom-0 justify-between" : ""}`}
            >
              {!profile && (
                <span className="index-mono flex-1 truncate">
                  {"Drawing " + (i + 1)}
                </span>
              )}
              {images.length > 1 &&
                [-1, 1].map((n) => (
                  <Button
                    key={n}
                    variant={profile ? "overlay" : "control"}
                    className={
                      profile ? "size-7 disabled:invisible" : "size-7 shrink-0"
                    }
                    aria-label={
                      "Move drawing " + (i + 1) + (n < 0 ? " left" : " right")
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
          )}
        </div>
      ))}
    </div>
  );
}

export function ImageSummary({
  count,
  onClear,
  profile = false,
}: {
  count: number;
  onClear: () => void;
  profile?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2 ${profile ? "index-helper" : ""}`}>
      {profile ? (
        <span>
          {count} {count === 1 ? "image" : "images"}
        </span>
      ) : (
        <>
          Uploaded images <Badge>{count}</Badge>
        </>
      )}
      <Button variant="text" className="ml-auto" onClick={onClear}>
        Clear all
      </Button>
    </div>
  );
}

export default function ImageTray({ images, onChange }: TrayProps) {
  return (
    <section
      className="flex w-full flex-col gap-1 text-xs font-medium"
      aria-label="Uploaded images"
    >
      <ImageSummary count={images.length} onClear={() => onChange([])} />
      <ImageGrid images={images} onChange={onChange} />
    </section>
  );
}
