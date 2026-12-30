"use client";

import Script from "next/script";
import { useState, type ReactNode } from "react";

export function EmbedGate({
  src,
  children,
  fallback,
}: {
  src: string;
  children: ReactNode;
  fallback: ReactNode;
}) {
  const [failed, setFailed] = useState<string>();
  return (
    <div className="lw-frame p-4">
      {failed === src ? (
        <div role="alert">{fallback}</div>
      ) : (
        <>
          {children}
          <Script
            src={src}
            strategy="lazyOnload"
            onError={() => setFailed(src)}
          />
        </>
      )}
    </div>
  );
}
