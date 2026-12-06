import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";

export async function UserNav() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <nav className="flex items-center gap-3 text-sm">
        <Link href="/login" className="text-slate-600 hover:text-slate-900">Log in</Link>
        <Link href="/signup" className="btn-primary btn-sm">Sign up</Link>
      </nav>
    );
  }
  return (
    <nav className="flex items-center gap-4 text-sm">
      <Link href="/dashboard" className="text-slate-600 hover:text-slate-900">My learning</Link>
      {user.role === "ADMIN" && (
        <Link href="/admin" className="text-slate-600 hover:text-slate-900">Admin</Link>
      )}
      <Link href="/account" className="text-slate-600 hover:text-slate-900">Account</Link>
      <form action={logout}>
        <button className="text-slate-500 hover:text-slate-900 cursor-pointer">Log out</button>
      </form>
    </nav>
  );
}
