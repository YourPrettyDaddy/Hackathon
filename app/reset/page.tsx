import AuthLayout from "@/components/AuthLayout";
import ResetForm from "@/components/ResetForm";

export const metadata = { title: "Нууц үг сэргээх" };

export default function ResetPage() {
  return (
    <AuthLayout>
      <ResetForm />
    </AuthLayout>
  );
}
