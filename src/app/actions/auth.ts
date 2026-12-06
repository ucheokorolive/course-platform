"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";

// Only allow same-site relative redirects after login.
const safeNext = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/dashboard";
};

const back = (page: string, error: string, next: string) =>
  redirect(`/${page}?error=${encodeURIComponent(error)}&next=${encodeURIComponent(next)}`);

const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function signup(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back("signup", parsed.error.issues[0].message, next);
  const { name, email, password } = parsed.data!;

  if (await db.user.findUnique({ where: { email } })) back("signup", "An account with that email already exists", next);

  // The very first account becomes the admin (you, the course creator).
  const isFirst = (await db.user.count()) === 0;
  const user = await db.user.create({
    data: { name, email, passwordHash: await hashPassword(password), role: isFirst ? "ADMIN" : "STUDENT" },
  });
  await createSession(user.id);
  redirect(isFirst ? "/admin" : next);
}

export async function login(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) back("login", "Wrong email or password", next);
  await createSession(user!.id);
  redirect(next);
}

export async function logout() {
  await destroySession();
  redirect("/");
}
