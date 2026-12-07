"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Eye, EyeOff, KeyRound, Smile, Trash2, UserRound } from "lucide-react";
import Avatar from "./Avatar";
import FramedAvatar from "./Frame";
import { resizeImage } from "@/lib/client";
import { rewrapIdentity } from "@/lib/e2e";
import { FRAME_GROUPS, FRAMES } from "@/lib/frames";

type Status = { kind: "ok" | "error"; message: string; field?: string } | null;

/** Pick the decorative frame around your avatar; saves on click and refreshes the top bar. */
function FramePicker({ user, initial, onSaved }: { user: { username: string; avatar: string }; initial: string; onSaved: () => void }) {
  const [frame, setFrame] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const current = FRAMES.find((f) => f.id === frame);

  async function choose(id: string) {
    if (id === frame || busy) return;
    const before = frame;
    setFrame(id); // show it at once; roll back if saving fails
    setBusy(true);
    const { ok, data } = await call("/api/settings/frame", "PATCH", { frame: id });
    setBusy(false);
    if (!ok) {
      setFrame(before);
      return setStatus({ kind: "error", message: data.error || "Хадгалж чадсангүй." });
    }
    setStatus(null);
    onSaved();
  }

  const Option = ({ id, label }: { id: string; label: string }) => (
    <button type="button" className="frame-option" aria-pressed={frame === id} disabled={busy} onClick={() => choose(id)}>
      <FramedAvatar user={user} frame={id} size={44} />
      {label}
    </button>
  );

  return (
    <section className="card" aria-labelledby="frame-h">
      <div className="card-head">
        <span className="doc-icon" aria-hidden="true"><Smile size={18} /></span>
        <div>
          <h2 id="frame-h">Профайлын хүрээ</h2>
          <p>Баруун дээд буланд байгаа зурагныхаа эргэн тойронд хүрээ сонгоорой.</p>
        </div>
      </div>
      <div className="frame-preview">
        <FramedAvatar user={user} frame={frame} size={72} />
        <div>
          <strong>{current?.label ?? "Хүрээгүй"}</strong>
          <small>{current ? FRAME_GROUPS.find((g) => g.id === current.group)?.label : "Энгийн дугуй зураг"}</small>
        </div>
      </div>
      <div className="frame-group">
        <div className="frame-grid"><Option id="" label="Хүрээгүй" /></div>
      </div>
      {FRAME_GROUPS.map((g) => (
        <div key={g.id} className="frame-group">
          <h3>{g.label}</h3>
          <div className="frame-grid">
            {FRAMES.filter((f) => f.group === g.id).map((f) => <Option key={f.id} id={f.id} label={f.label} />)}
          </div>
        </div>
      ))}
      {status && <div style={{ marginTop: 12 }}><StatusLine status={status} /></div>}
    </section>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (!status || status.field) return <span className="status" />;
  return (
    <span className={`status alert ${status.kind === "ok" ? "alert-success" : "alert-error"}`} role={status.kind === "ok" ? "status" : "alert"}
      style={{ padding: "6px 10px" }}>
      {status.kind === "ok" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
      {status.message}
    </span>
  );
}

function FieldError({ status, field }: { status: Status; field: string }) {
  if (status?.kind !== "error" || status.field !== field) return null;
  return <span className="error-text" role="alert">{status.message}</span>;
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input {...props} type={show ? "text" : "password"} className="input" />
      <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? "Нууц үгийг нуух" : "Нууц үгийг харуулах"}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export default function Settings({
  user,
  stats,
}: {
  user: { username: string; email: string; created_at: string; studentCode: string; phone: string; avatar: string; frame: string; role: string };
  stats: { conversations: number; messages: number };
}) {
  const router = useRouter();

  // ---- profile ----
  const [profile, setProfile] = useState({ username: user.username, email: user.email, currentPassword: "", studentCode: user.studentCode, phone: user.phone, avatar: user.avatar });
  const [base, setBase] = useState(user);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pStatus, setPStatus] = useState<Status>(null);
  const [pBusy, setPBusy] = useState(false);
  const emailChanged = profile.email.trim().toLowerCase() !== base.email.toLowerCase();
  const profileDirty = profile.username.trim() !== base.username || emailChanged || profile.studentCode.trim().toUpperCase() !== base.studentCode || profile.phone.trim() !== base.phone || profile.avatar !== base.avatar;

  async function pickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const avatar = await resizeImage(f, 200, 0.8);
      setProfile((p) => ({ ...p, avatar }));
    } catch {
      setPStatus({ kind: "error", message: "Зургийг уншиж чадсангүй." });
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setPBusy(true);
    setPStatus(null);
    const { ok, data } = await call("/api/settings/profile", "PATCH", profile);
    setPBusy(false);
    if (!ok) return setPStatus({ kind: "error", message: data.error || "Алдаа гарлаа.", field: data.field });
    setProfile({ username: data.username, email: data.email, currentPassword: "", studentCode: data.studentCode, phone: data.phone, avatar: data.avatar });
    setBase((b) => ({ ...b, username: data.username, email: data.email, studentCode: data.studentCode, phone: data.phone, avatar: data.avatar }));
    setPStatus({ kind: "ok", message: "Хадгалагдлаа." });
    router.refresh();
  }

  // ---- password ----
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [wStatus, setWStatus] = useState<Status>(null);
  const [wBusy, setWBusy] = useState(false);

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return setWStatus({ kind: "error", message: "Шинэ нууц үг таарахгүй байна.", field: "confirm" });
    setWBusy(true);
    setWStatus(null);
    const { ok, data } = await call("/api/settings/password", "POST", { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
    setWBusy(false);
    if (!ok) return setWStatus({ kind: "error", message: data.error || "Алдаа гарлаа.", field: data.field });
    await rewrapIdentity(pw.newPassword).catch(() => {}); // keep the chat keys readable with the new password
    setPw({ currentPassword: "", newPassword: "", confirm: "" });
    setWStatus({ kind: "ok", message: "Нууц үг солигдлоо. Бусад төхөөрөмжөөс гарсан." });
  }

  // ---- history ----
  const [counts, setCounts] = useState(stats);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [hBusy, setHBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirmOpen) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setConfirmOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function deleteHistory() {
    setHBusy(true);
    const { ok } = await call("/api/settings/history", "DELETE");
    setHBusy(false);
    setConfirmOpen(false);
    if (ok) {
      setCounts({ conversations: 0, messages: 0 });
      setToast("Түүх устгагдлаа.");
      router.refresh();
    } else setToast("Устгаж чадсангүй. Дахин оролдоно уу.");
  }

  // Browsers lack full mn-MN month names, so format manually: "2026 оны 12-р сарын 5".
  const d = new Date(user.created_at.replace(" ", "T") + "Z");
  const joined = `${d.getFullYear()} оны ${d.getMonth() + 1}-р сарын ${d.getDate()}`;

  return (
    <>
      {/* Profile */}
      <section className="card" aria-labelledby="profile-h">
        <div className="card-head">
          <span className="doc-icon" aria-hidden="true"><UserRound size={18} /></span>
          <div>
            <h2 id="profile-h">Хувийн мэдээлэл</h2>
            <p>Бүртгүүлсэн: {joined}</p>
          </div>
        </div>
        <form onSubmit={saveProfile} noValidate>
          <div className="avatar-edit">
            <Avatar user={{ username: profile.username, avatar: profile.avatar }} size={72} />
            <div>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickAvatar} />
              <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}><Camera size={16} /> Зураг солих</button>
              {profile.avatar && <button type="button" className="btn btn-ghost" onClick={() => setProfile((p) => ({ ...p, avatar: "" }))}>Хасах</button>}
              <span className="help" style={{ display: "block", marginTop: 6 }}>Нийтлэл, чат, найзын жагсаалтад харагдана.</span>
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="s-username">Хэрэглэгчийн нэр</label>
              <input id="s-username" className="input" autoComplete="nickname" value={profile.username}
                aria-invalid={pStatus?.field === "username"}
                onChange={(e) => setProfile((p) => ({ ...p, username: e.target.value }))} />
              <FieldError status={pStatus} field="username" />
            </div>
            <div className="field">
              <label className="label" htmlFor="s-email">Имэйл</label>
              <input id="s-email" className="input" type="email" autoComplete="email" value={profile.email}
                aria-invalid={pStatus?.field === "email"}
                onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} />
              <FieldError status={pStatus} field="email" />
            </div>
            <div className="field">
              <label className="label" htmlFor="s-code">Оюутны код</label>
              <input id="s-code" className="input" autoCapitalize="characters" placeholder="B26FA1315" value={profile.studentCode}
                aria-invalid={pStatus?.field === "studentCode"}
                onChange={(e) => setProfile((p) => ({ ...p, studentCode: e.target.value.toUpperCase() }))} />
              {pStatus?.field === "studentCode" ? <FieldError status={pStatus} field="studentCode" /> : <span className="help">Найзууд таныг энэ кодоор олж хүсэлт илгээнэ.</span>}
            </div>
            <div className="field">
              <label className="label" htmlFor="s-phone">Утасны дугаар</label>
              <input id="s-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="9911 2233" value={profile.phone}
                aria-invalid={pStatus?.field === "phone"}
                onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))} />
              <FieldError status={pStatus} field="phone" />
            </div>
          </div>
          {emailChanged && (
            <div className="field" style={{ marginTop: 16 }}>
              <label className="label" htmlFor="s-cur">Одоогийн нууц үг</label>
              <PasswordInput id="s-cur" autoComplete="current-password" value={profile.currentPassword}
                aria-invalid={pStatus?.field === "currentPassword"}
                onChange={(e) => setProfile((p) => ({ ...p, currentPassword: e.target.value }))} />
              <span className="help">Нэвтрэх имэйлээ солихын тулд нууц үгээ баталгаажуулна уу.</span>
              <FieldError status={pStatus} field="currentPassword" />
            </div>
          )}
          <div className="form-actions">
            <StatusLine status={pStatus} />
            <button className="btn btn-primary" disabled={pBusy || !profileDirty}>
              {pBusy && <span className="spinner" aria-hidden="true" />} Хадгалах
            </button>
          </div>
        </form>
      </section>

      <FramePicker user={{ username: profile.username, avatar: profile.avatar }} initial={user.frame} onSaved={() => router.refresh()} />

      {/* Password */}
      <section className="card" aria-labelledby="pw-h">
        <div className="card-head">
          <span className="doc-icon" aria-hidden="true"><KeyRound size={18} /></span>
          <div>
            <h2 id="pw-h">Нууц үг солих</h2>
            <p>Солисны дараа бусад төхөөрөмж дээрх нэвтрэлт автоматаар гарна.</p>
          </div>
        </div>
        <form onSubmit={savePassword} noValidate>
          <div className="field">
            <label className="label" htmlFor="pw-cur">Одоогийн нууц үг</label>
            <PasswordInput id="pw-cur" autoComplete="current-password" value={pw.currentPassword}
              aria-invalid={wStatus?.field === "currentPassword"}
              onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} />
            <FieldError status={wStatus} field="currentPassword" />
          </div>
          <div className="form-grid" style={{ marginTop: 16 }}>
            <div className="field">
              <label className="label" htmlFor="pw-new">Шинэ нууц үг</label>
              <PasswordInput id="pw-new" autoComplete="new-password" value={pw.newPassword}
                aria-invalid={wStatus?.field === "newPassword"}
                onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} />
              {wStatus?.field === "newPassword" ? <FieldError status={wStatus} field="newPassword" /> : <span className="help">Хамгийн багадаа 8 тэмдэгт.</span>}
            </div>
            <div className="field">
              <label className="label" htmlFor="pw-confirm">Шинэ нууц үг давтах</label>
              <PasswordInput id="pw-confirm" autoComplete="new-password" value={pw.confirm}
                aria-invalid={wStatus?.field === "confirm"}
                onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
              <FieldError status={wStatus} field="confirm" />
            </div>
          </div>
          <div className="form-actions">
            <StatusLine status={wStatus} />
            <button className="btn btn-primary" disabled={wBusy || !pw.currentPassword || !pw.newPassword || !pw.confirm}>
              {wBusy && <span className="spinner" aria-hidden="true" />} Нууц үг солих
            </button>
          </div>
        </form>
      </section>

      {/* History */}
      <section className="card card-danger" aria-labelledby="hist-h">
        <div className="card-head">
          <span className="doc-icon" aria-hidden="true"><Trash2 size={18} /></span>
          <div>
            <h2 id="hist-h">AI туслахын түүх</h2>
            <p>AI туслахтай хийсэн бүх яриаг бүрмөсөн устгана. Найзуудтайгаа бичсэн чатын түүхийг чат бүрийн дээд талын товчоор устгана.</p>
          </div>
        </div>
        <div className="stat-row">
          <div className="stat"><b>{counts.conversations}</b>яриа</div>
          <div className="stat"><b>{counts.messages}</b>мессеж</div>
        </div>
        <div className="form-actions" style={{ justifyContent: "flex-start", marginTop: 0 }}>
          <button className="btn btn-danger" onClick={() => setConfirmOpen(true)} disabled={counts.messages === 0 && counts.conversations === 0}>
            <Trash2 size={16} /> Түүхийг устгах
          </button>
        </div>
      </section>

      {confirmOpen && (
        <div className="dialog-scrim" onClick={() => setConfirmOpen(false)}>
          <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-h" aria-describedby="dlg-d" onClick={(e) => e.stopPropagation()}>
            <h2 id="dlg-h">AI туслахын түүхийг устгах уу?</h2>
            <p id="dlg-d">{counts.conversations} яриа, {counts.messages} мессеж бүрмөсөн устгагдана. Энэ үйлдлийг буцаах боломжгүй.</p>
            <div className="form-actions">
              <button ref={cancelRef} className="btn btn-secondary" onClick={() => setConfirmOpen(false)}>Болих</button>
              <button className="btn btn-danger-solid" onClick={deleteHistory} disabled={hBusy}>
                {hBusy && <span className="spinner" aria-hidden="true" />} Устгах
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} /> {toast}
        </div>
      )}
    </>
  );
}
