import { signup } from "@/app/actions/auth";
import { AuthCard } from "@/components/auth-card";

export const metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  return (
    <AuthCard title="Create your account" action={signup} withName error={sp.error as string}
      next={sp.next as string} submit="Create account"
      footer={{ text: "Already have an account?", href: "/login", link: "Log in" }} />
  );
}
