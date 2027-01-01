export const imageSizeLimit = 32 * 1024 * 1024;
export const imageSizeError = "Each image must be smaller than 32 MiB.";
export const submissionLimit = 64 * 1024 * 1024;
export const submissionError = "Choose up to 64 MiB of images in total.";
export const maxNewImages = 32;
export const countError = `Add up to ${maxNewImages} new images at a time.`;

export const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export function imageUploadError(file: File) {
  if (file.size >= imageSizeLimit) return imageSizeError;
  if (!file.size) return "Choose a non-empty image file.";
  if (!imageTypes.includes(file.type))
    return "Choose a JPEG, PNG or WebP image.";
}

export function selectionError(files: File[]) {
  if (files.length > maxNewImages) return countError;
  let total = 0;
  for (const file of files) {
    const message = imageUploadError(file);
    if (message) return message;
    total += file.size;
  }
  if (total > submissionLimit) return submissionError;
}
