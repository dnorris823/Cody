// Getting files to and from Cody's server for chat (issue 170).

import { IMAGE_MAX_BYTES, IMAGE_MAX_EDGE } from "../../shared/attachments.ts";
import type { ChatAttachment } from "../../shared/types.ts";
import { getDevUser } from "./api.ts";
import { connection } from "./connection.ts";

/** The canvas output for an image of this type. GIF and others become JPEG. */
function outputType(type: string): "image/png" | "image/jpeg" {
  return type === "image/png" ? "image/png" : "image/jpeg";
}

function renamed(name: string, type: string): string {
  const ext = type === "image/png" ? ".png" : ".jpg";
  return `${name.replace(/\.[^.]+$/, "") || "image"}${ext}`;
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/**
 * Shrink a photo or screenshot to the size the model uses, before upload.
 * A phone photo drops from several MB to a few hundred KB. A small image
 * goes as it is. GIFs go as they are, so an animation isn't flattened.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // The browser can't decode it. The server says what it accepts.
    return file;
  }
  const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const known = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  if (scale === 1 && known && file.size <= IMAGE_MAX_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let type = outputType(file.type);
  let blob = await toBlob(canvas, type);
  // A busy screenshot can stay large as a PNG. JPEG always fits.
  if (blob && blob.size > IMAGE_MAX_BYTES && type === "image/png") {
    type = "image/jpeg";
    blob = await toBlob(canvas, type);
  }
  if (!blob) return file;
  return new File([blob], renamed(file.name, type), { type });
}

/** Upload one file, reporting progress from 0 to 1. Resolves with the saved file. */
export function uploadFile(
  file: Blob,
  name: string,
  onProgress: (fraction: number) => void,
): { done: Promise<ChatAttachment>; cancel: () => void } {
  const xhr = new XMLHttpRequest();
  const done = new Promise<ChatAttachment>((resolve, reject) => {
    xhr.open("POST", `/api/chat/attachments?${new URLSearchParams({ name })}`);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    const devUser = getDevUser();
    if (devUser) xhr.setRequestHeader("x-cody-dev-user", devUser);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      let body: { error?: string } & Partial<ChatAttachment> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // Not JSON: something in between answered while Cody was down.
      }
      if (xhr.status === 201 && typeof body.id === "number") {
        connection.markOnline();
        resolve(body as ChatAttachment);
      } else if ([502, 503, 504].includes(xhr.status)) {
        connection.markOffline();
        reject(new Error("Cody isn't reachable right now."));
      } else {
        reject(new Error(body.error ?? `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => {
      connection.markOffline();
      reject(new Error("Cody isn't reachable right now."));
    };
    xhr.onabort = () => reject(new Error("Cancelled"));
    xhr.send(file);
  });
  return { done, cancel: () => xhr.abort() };
}

/** A sent file as a URL the page can show or save. Revoke it when done. */
export const fileUrl = (id: number): Promise<string> => pictureUrl(`/chat/attachments/${id}`);

/** A file of the API as a URL, loaded as the person who asks. Revoke it when done. */
export async function pictureUrl(path: string): Promise<string> {
  const headers: Record<string, string> = {};
  const devUser = getDevUser();
  if (devUser) headers["x-cody-dev-user"] = devUser;
  const res = await fetch(`/api${path}`, { headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Couldn't open the file (${res.status})`);
  }
  return URL.createObjectURL(await res.blob());
}

/** Save a sent file to the device. */
export async function saveFile(id: number, name: string): Promise<void> {
  const url = await fileUrl(id);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
