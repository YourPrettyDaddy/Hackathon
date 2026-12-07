import AuthLayout from "@/components/AuthLayout";
import AuthForm from "@/components/AuthForm";

export const metadata = { title: "Нэвтрэх" };

export default function LoginPage() {
  return (
    <AuthLayout>
      <AuthForm mode="login" />
    </AuthLayout>
  );
}
