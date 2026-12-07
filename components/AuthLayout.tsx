import { CalendarDays, FileCheck2, MessagesSquare } from "lucide-react";

export function Brand() {
  return (
    <span className="brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-mark brand-mark-img" src="/brand/ufeed-mark.png" alt="" aria-hidden="true" />
      Ufeed
    </span>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside" aria-hidden="true">
        <Brand />
        <div style={{ position: "relative", zIndex: 1 }}>
          <h2>Оюутны амьдрал — нэг дор.</h2>
          <p>
            Ангийнхантайгаа мэдээ хуваалцаж, шифрлэгдсэн чатаар ярилцаж, хуваарь шалгалтаа нэг календарьт цуглуулж, бие даалтаа стандартын дагуу бичээрэй.
          </p>
          <ul className="auth-points">
            <li><MessagesSquare size={18} />Оюутны кодоор найз нэмж, бүлгийн чат үүсгэх</li>
            <li><CalendarDays size={18} />AI туслах хуваарь, шалгалтыг тань календарьт оруулна</li>
            <li><FileCheck2 size={18} />ЭША форматын баримтыг вэб дээр бичээд Word-оор татах</li>
          </ul>
        </div>
        <small style={{ color: "#9fb2ec", position: "relative", zIndex: 1 }}>Санхүү, эдийн засгийн их сургуулийн оюутан, багш нарт</small>
      </aside>
      <main className="auth-main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
