import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

// The admin area is gated on the session in this layout, so it renders per request.
export const instant = false;

const NAV = [
  ["/admin", "Overview"],
  ["/admin/courses", "Courses"],
  ["/admin/products", "Products & pricing"],
  ["/admin/coupons", "Coupons"],
  ["/admin/students", "Students"],
  ["/admin/sales", "Sales"],
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:grid-cols-[200px_1fr]">
      <nav className="space-y-1 text-sm">
        <div className="mb-3 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Admin</div>
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-white hover:shadow-sm">
            {label}
          </Link>
        ))}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
