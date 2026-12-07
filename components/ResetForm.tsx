"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { forgetIdentity } from "@/lib/e2e";

type Field = "studentCode" | "infosysPassword" | "newPassword";

export default function ResetForm() {
  const [values, setValues] = useState({ studentCode: "", infosysPassword: "", newPassword: "" });
  const [show, setShow] = useState({ infosysPassword: false, newPassword: false });
  const [error, setError] = useState<{ message: string; field?: Field } | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    if (error?.field === k) setError(null);
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ message: data.error || "Алдаа гарлаа.", field: data.field });
        if (data.field) document.getElementById(data.field)?.focus();
        return;
      }
      forgetIdentity(); // the old chat key on this device no longer matches
      setDone(true);
    } catch {
      setError({ message: "Сүлжээний алдаа. Дахин оролдоно уу." });
    } finally {
      setLoading(false);
    }
  }

  if (done)
    return (
      <>
        <h1>Нууц үг шинэчлэгдлээ</h1>
        <div className="alert alert-info" role="status" style={{ margin: "16px 0" }}>
          <CheckCircle2 size={16} />
          <span>Шинэ нууц үгээрээ нэвтэрнэ үү. Хуучин чатын мессежүүд тань найз тань чатаа нээмэгц дахин харагдана.</span>
        </div>
        <Link href="/login" className="btn btn-primary btn-block">Нэвтрэх</Link>
      </>
    );

  const fieldErr = (f: Field) => (error?.field === f ? error.message : null);
  const formErr = error && !error.field ? error.message : null;
  const pw = (k: "infosysPassword" | "newPassword", label: string, help: string, autoComplete: string) => (
    <div className="field">
      <label className="label" htmlFor={k}>{label}</label>
      <div className="input-wrap">
        <input id={k} type={show[k] ? "text" : "password"} className="input" required value={values[k]} autoComplete={autoComplete}
          autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={set(k)} aria-invalid={!!fieldErr(k)} />
        <button type="button" className="icon-btn" onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
          aria-label={show[k] ? "Нууц үгийг нуух" : "Нууц үгийг харуулах"} aria-pressed={show[k]}>
          {show[k] ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {fieldErr(k) ? <span className="error-text" role="alert">{fieldErr(k)}</span> : <span className="help">{help}</span>}
    </div>
  );

  return (
    <>
      <h1>Нууц үг сэргээх</h1>
      <p className="sub">infosys-ээр өөрийгөө баталгаажуулаад UFE Hub-ийн шинэ нууц үг тохируулна.</p>

      <form onSubmit={onSubmit} noValidate>
        {formErr && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            <AlertCircle size={16} />
            {formErr}
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="studentCode">Оюутны код</label>
          <input id="studentCode" className="input" required value={values.studentCode} onChange={set("studentCode")}
            autoComplete="username" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            aria-invalid={!!fieldErr("studentCode")} placeholder="B26FA1315" />
          {fieldErr("studentCode") && <span className="error-text" role="alert">{fieldErr("studentCode")}</span>}
        </div>
        {pw("infosysPassword", "infosys-ийн нууц үг", "Зөвхөн таныг шалгахад нэг удаа ашиглана, хадгалахгүй.", "off")}
        {pw("newPassword", "UFE Hub-ийн шинэ нууц үг", "Хамгийн багадаа 8 тэмдэгт.", "new-password")}
        <button className="btn btn-primary btn-block" disabled={loading}>
          {loading && <span className="spinner" aria-hidden="true" />}
          Нууц үг шинэчлэх
        </button>
      </form>

      <p className="auth-switch">
        Санаж байна уу? <Link href="/login">Нэвтрэх</Link>
      </p>
    </>
  );
}
