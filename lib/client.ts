// Small browser helpers shared by the client components.

/** JSON fetch. Throws an Error carrying the server's message on failure. */
export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) window.location.href = "/login";
  if (!res.ok) throw new Error(data.error || "Алдаа гарлаа. Дахин оролдоно уу.");
  return data as T;
}

/** Downscale a picked image to a JPEG data URL so it can be stored inline. */
export function resizeImage(file: File, max: number, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Зургийг уншиж чадсангүй."));
    };
    img.src = url;
  });
}

export const sqlDate = (s: string) => new Date(s.replace(" ", "T") + "Z");

/** "Дөнгөж сая", "5 мин", "3 цаг", "12-р сарын 5". */
export function timeAgo(sql: string) {
  const d = sqlDate(sql);
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "Дөнгөж сая";
  if (mins < 60) return `${mins} мин`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)} цаг`;
  return `${d.getMonth() + 1}-р сарын ${d.getDate()}`;
}
export function clock(sql: string) {
  const d = sqlDate(sql);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export const WEEKDAYS = ["Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба", "Ням"];
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export type PublicUser = { id: number; username: string; student_code: string | null; avatar: string; role: "student" | "teacher" };
