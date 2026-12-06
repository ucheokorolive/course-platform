import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { deleteComment, postComment } from "@/app/actions/learn";

function timeAgo(d: Date) {
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export async function Discussion({ lessonId, user }: { lessonId: string; user: CurrentUser | null }) {
  const comments = await db.comment.findMany({
    where: { lessonId, parentId: null },
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true, role: true } },
      replies: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true, role: true } } } },
    },
  });
  const post = postComment.bind(null, lessonId);

  const Item = ({ c, isReply }: { c: (typeof comments)[number] | (typeof comments)[number]["replies"][number]; isReply?: boolean }) => (
    <div className="flex gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
        {c.user.name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-medium">{c.user.name}</span>
          {c.user.role === "ADMIN" && <span className="badge bg-brand-100 text-brand-700">Instructor</span>}
          <span className="text-xs text-slate-400">{timeAgo(c.createdAt)}</span>
        </div>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{c.body}</p>
        {user && (
          <div className="mt-1 flex gap-3 text-xs">
            {!isReply && (
              <details className="group">
                <summary className="cursor-pointer list-none text-slate-500 hover:text-slate-800">Reply</summary>
                <form action={post} className="mt-2 flex gap-2">
                  <input type="hidden" name="parentId" value={c.id} />
                  <input name="body" className="input" placeholder="Write a reply…" required />
                  <button className="btn-primary btn-sm">Reply</button>
                </form>
              </details>
            )}
            {(user.id === c.userId || user.role === "ADMIN") && (
              <form action={deleteComment.bind(null, c.id)}>
                <button className="text-slate-400 hover:text-red-600 cursor-pointer">Delete</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <section id="discussion" className="card">
      <h2 className="mb-4 font-semibold">Discussion ({comments.reduce((n, c) => n + 1 + c.replies.length, 0)})</h2>
      {user ? (
        <form action={post} className="mb-6 space-y-2">
          <textarea name="body" rows={3} className="input" placeholder="Ask a question or share what you learned…" required />
          <button className="btn-primary">Post</button>
        </form>
      ) : (
        <p className="mb-6 text-sm text-slate-500">Log in to join the discussion.</p>
      )}
      <div className="space-y-5">
        {comments.map((c) => (
          <div key={c.id} className="space-y-3">
            <Item c={c} />
            {c.replies.length > 0 && (
              <div className="ml-11 space-y-3 border-l-2 border-slate-100 pl-4">
                {c.replies.map((r) => <Item key={r.id} c={r} isReply />)}
              </div>
            )}
          </div>
        ))}
        {comments.length === 0 && <p className="text-sm text-slate-500">No comments yet. Start the conversation!</p>}
      </div>
    </section>
  );
}
