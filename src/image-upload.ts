export const imageSizeLimit = 32 * 1024 * 1024;
export const imageSizeError = "Each image must be smaller than 32 MiB.";

export function imageUploadError(file: File) {
  if (file.size >= imageSizeLimit) return imageSizeError;
  if (!file.size || !file.type.startsWith("image/"))
    return "Choose a non-empty image file.";
}
