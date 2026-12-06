import { login } from "@/app/actions/auth";
import { AuthCard } from "@/components/auth-card";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  return (
    <AuthCard title="Log in" action={login} error={sp.error as string} next={sp.next as string}
      submit="Log in" footer={{ text: "New here?", href: "/signup", link: "Create an account" }} />
  );
}
