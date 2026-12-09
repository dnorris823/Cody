// Files attached to a chat message (issue 170). Both sides read these limits.

/** The largest file one upload may carry. */
export const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;
/** The most files one message may carry. */
export const ATTACHMENTS_PER_MESSAGE = 10;
/** Days before a file's contents are deleted. The message keeps its name. */
export const ATTACHMENT_KEEP_DAYS = 30;
/** The longest edge of an image the model uses. Larger images are shrunk before upload. */
export const IMAGE_MAX_EDGE = 1568;
/** The API refuses an image over 5 MB. */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const ATTACHMENT_TYPES = [
  ...IMAGE_TYPES,
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  DOCX_TYPE,
] as const;

export type AttachmentType = (typeof ATTACHMENT_TYPES)[number];

/** What the file picker offers. The server checks each file's bytes anyway. */
export const ATTACHMENT_ACCEPT = [
  "image/*",
  "application/pdf",
  ".pdf",
  "text/plain",
  ".txt",
  "text/markdown",
  ".md",
  "text/csv",
  ".csv",
  DOCX_TYPE,
  ".docx",
].join(",");

export function isImageType(type: string): boolean {
  return (IMAGE_TYPES as readonly string[]).includes(type);
}

/** "2.4 MB", "830 KB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
