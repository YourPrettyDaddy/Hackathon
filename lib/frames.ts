// Decorative frames a user can put around their avatar. Shared by the server (validation)
// and the browser (picker, drawing). The artwork itself lives in components/Frame.tsx.

export const FRAME_GROUPS = [
  { id: "other", label: "Бусад" },
] as const;

export const FRAMES = [
  { id: "cat", label: "Муур", group: "other" },
  { id: "bear", label: "Баавгай", group: "other" },
  { id: "bunny", label: "Туулай", group: "other" },
  { id: "fox", label: "Үнэг", group: "other" },
  { id: "panda", label: "Панда", group: "other" },
  { id: "frog", label: "Мэлхий", group: "other" },
  { id: "crown", label: "Титэм", group: "other" },
  { id: "rainbow", label: "Солонго", group: "other" },
  { id: "flame", label: "Гал", group: "other" },
  { id: "cloud", label: "Үүл", group: "other" },
  { id: "robot", label: "Робот", group: "other" },
  { id: "party", label: "Баяр", group: "other" },
] as const;

export type FrameId = (typeof FRAMES)[number]["id"];
export const isFrame = (v: unknown): v is FrameId => FRAMES.some((f) => f.id === v);
