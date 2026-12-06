import Link from "next/link";

export function AuthCard(props: {
  title: string;
  action: (fd: FormData) => Promise<void>;
  error?: string;
  next?: string;
  withName?: boolean;
  submit: string;
  footer: { text: string; href: string; link: string };
}) {
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-6 text-2xl font-semibold">{props.title}</h1>
      {props.error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{props.error}</p>}
      <form action={props.action} className="card space-y-4">
        <input type="hidden" name="next" value={props.next ?? ""} />
        {props.withName && (
          <div>
            <label className="label" htmlFor="name">Full name</label>
            <input className="input" id="name" name="name" required autoComplete="name" />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" required minLength={8}
            autoComplete={props.withName ? "new-password" : "current-password"} />
        </div>
        <button className="btn-primary w-full">{props.submit}</button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-600">
        {props.footer.text}{" "}
        <Link className="text-brand-600 hover:underline"
          href={`${props.footer.href}${props.next ? `?next=${encodeURIComponent(props.next)}` : ""}`}>
          {props.footer.link}
        </Link>
      </p>
    </main>
  );
}
