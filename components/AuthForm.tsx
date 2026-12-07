"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { unlockIdentity } from "@/lib/e2e";

type Mode = "login" | "register";

export default function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [values, setValues] = useState({ username: "", studentCode: "", email: "", password: "", role: "student" });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const isRegister = mode === "register";
  const isTeacher = values.role === "teacher";

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    if (error?.field === k) setError(null);
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(isRegister ? values : { email: values.email, password: values.password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ message: data.error || "Алдаа гарлаа.", field: data.field });
        if (data.field) document.getElementById(data.field)?.focus();
        return;
      }
      // While we still hold the password: create or unlock the chat encryption keys.
      // A failure here must not block sign-in — the messenger offers to unlock again.
      await unlockIdentity(values.password).catch(() => {});
      router.replace("/feed");
      router.refresh();
    } catch {
      setError({ message: "Сүлжээний алдаа. Дахин оролдоно уу." });
    } finally {
      setLoading(false);
    }
  }

  const fieldErr = (f: string) => (error?.field === f ? error.message : null);
  const formErr = error && !error.field ? error.message : null;

  return (
    <>
      <h1>{isRegister ? "Бүртгүүлэх" : "Тавтай морил"}</h1>
      <p className="sub">{isRegister ? "Оюутны кодоороо бүртгүүлээд ангийнхантайгаа холбогдоорой." : "Үргэлжлүүлэхийн тулд нэвтэрнэ үү."}</p>

      <form onSubmit={onSubmit} noValidate>
        {formErr && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            <AlertCircle size={16} />
            {formErr}
          </div>
        )}

        {isRegister && (
          <>
            <div className="segmented" role="radiogroup" aria-label="Бүртгэлийн төрөл">
              {[["student", "Оюутан"], ["teacher", "Багш"]].map(([v, label]) => (
                <label key={v} data-checked={values.role === v}>
                  <input type="radio" name="role" value={v} checked={values.role === v} onChange={set("role")} />
                  {label}
                </label>
              ))}
            </div>
            <div className="field" style={{ marginTop: 16 }}>
              <label className="label" htmlFor="username">Нэр</label>
              <input id="username" className="input" autoComplete="name" required value={values.username}
                onChange={set("username")} aria-invalid={!!fieldErr("username")} placeholder="Жишээ: А.Тэмүүлэн" />
              {fieldErr("username") && <span className="error-text" role="alert">{fieldErr("username")}</span>}
            </div>
            <div className="field">
              <label className="label" htmlFor="studentCode">Оюутны код{isTeacher && " (заавал биш)"}</label>
              <input id="studentCode" className="input" autoCapitalize="characters" autoComplete="off" value={values.studentCode}
                onChange={set("studentCode")} aria-invalid={!!fieldErr("studentCode")} placeholder="B26FA1315" />
              {fieldErr("studentCode")
                ? <span className="error-text" role="alert">{fieldErr("studentCode")}</span>
                : !isTeacher && <span className="help">Найзууд, багш нар таныг энэ кодоор олно.</span>}
            </div>
          </>
        )}

        <div className="field">
          <label className="label" htmlFor="email">{isRegister ? "Имэйл" : "Имэйл эсвэл оюутны код"}</label>
          <input id="email" type={isRegister ? "email" : "text"} inputMode={isRegister ? "email" : "text"} className="input" autoComplete="username" required value={values.email}
            onChange={set("email")} aria-invalid={!!fieldErr("email")} placeholder={isRegister ? "name@example.com" : "name@example.com эсвэл B26FA1315"} />
          {fieldErr("email") && <span className="error-text" role="alert">{fieldErr("email")}</span>}
        </div>

        <div className="field">
          <label className="label" htmlFor="password">Нууц үг</label>
          <div className="input-wrap">
            <input id="password" type={showPw ? "text" : "password"} className="input" required value={values.password}
              autoComplete={isRegister ? "new-password" : "current-password"} onChange={set("password")}
              aria-invalid={!!fieldErr("password")} />
            <button type="button" className="icon-btn" onClick={() => setShowPw((s) => !s)}
              aria-label={showPw ? "Нууц үгийг нуух" : "Нууц үгийг харуулах"}>
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {!isRegister && !fieldErr("password") && <Link href="/reset" className="help forgot-link">Нууц үгээ мартсан уу?</Link>}
          {isRegister && !fieldErr("password") && <span className="help">Хамгийн багадаа 8 тэмдэгт. Чатын шифрлэлтийн түлхүүр энэ нууц үгээр хамгаалагдана.</span>}
          {fieldErr("password") && <span className="error-text" role="alert">{fieldErr("password")}</span>}
        </div>

        <button className="btn btn-primary btn-block" disabled={loading}>
          {loading && <span className="spinner" aria-hidden="true" />}
          {isRegister ? "Бүртгэл үүсгэх" : "Нэвтрэх"}
        </button>
      </form>

      <p className="auth-switch">
        {isRegister ? (
          <>Бүртгэлтэй юу? <Link href="/login">Нэвтрэх</Link></>
        ) : (
          <>Бүртгэлгүй юу? <Link href="/register">Бүртгүүлэх</Link></>
        )}
      </p>
    </>
  );
}
