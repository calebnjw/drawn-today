import { appendFileSync } from "node:fs";

// Local Next.js has no Vercel CDN. Record purge requests made through the SDK.
globalThis[Symbol.for("@vercel/request-context")] = {
  get: () => ({
    purge: {
      async dangerouslyDeleteBySrcImage(paths, options) {
        appendFileSync(
          process.env.TEST_PURGE_LOG,
          JSON.stringify({ paths, options }) + "\n",
        );
      },
    },
  }),
};
