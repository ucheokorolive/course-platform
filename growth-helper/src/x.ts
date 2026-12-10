// Minimal X API v2 client (app-only bearer token). Read-only: it never posts for you.
const API = "https://api.x.com/2";

export interface XPost {
  id: string;
  text: string;
  authorId: string;
  createdAt: string;
  impressions: number;
  likes: number;
  reposts: number;
  replies: number;
  bookmarks: number;
  quotes: number;
  mediaTypes: string[];
  url: string;
}

export interface XUser {
  id: string;
  username: string;
  followers: number;
}

function token(): string {
  const t = process.env.X_BEARER_TOKEN;
  if (!t) throw new Error("X_BEARER_TOKEN is not set. Add it to growth-helper/.env (see .env.example).");
  return t;
}

async function get(path: string, params: Record<string, string>): Promise<any> {
  const url = `${API}${path}?${new URLSearchParams(params)}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token()}` } });
    if (res.status === 429 && attempt < 3) {
      const reset = Number(res.headers.get("x-rate-limit-reset")) * 1000;
      const wait = Math.min(Math.max(reset - Date.now(), 5_000), 15 * 60_000);
      console.warn(`  X rate limit hit, waiting ${Math.round(wait / 1000)}s...`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new Error(`X API ${res.status} on ${path}: ${await res.text()}`);
    return res.json();
  }
}

const TWEET_FIELDS = "public_metrics,created_at,author_id,note_tweet,attachments";

function toPosts(body: any, usernames: Map<string, string>): XPost[] {
  const media = new Map<string, string>(
    (body.includes?.media ?? []).map((m: any) => [m.media_key, m.type]),
  );
  return (body.data ?? []).map((t: any) => {
    const m = t.public_metrics ?? {};
    const user = usernames.get(t.author_id) ?? "i";
    return {
      id: t.id,
      text: t.note_tweet?.text ?? t.text,
      authorId: t.author_id,
      createdAt: t.created_at,
      impressions: m.impression_count ?? 0,
      likes: m.like_count ?? 0,
      reposts: m.retweet_count ?? 0,
      replies: m.reply_count ?? 0,
      bookmarks: m.bookmark_count ?? 0,
      quotes: m.quote_count ?? 0,
      mediaTypes: (t.attachments?.media_keys ?? []).map((k: string) => media.get(k) ?? "media"),
      url: `https://x.com/${user}/status/${t.id}`,
    };
  });
}

/** Posts from the last 7 days matching a search query (X recent search covers 7 days). */
export async function searchRecent(
  query: string,
  maxPages = 5,
): Promise<{ posts: XPost[]; users: Map<string, XUser> }> {
  const posts: XPost[] = [];
  const users = new Map<string, XUser>();
  let next: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const body = await get("/tweets/search/recent", {
      query,
      max_results: "100",
      sort_order: "relevancy",
      "tweet.fields": TWEET_FIELDS,
      expansions: "author_id,attachments.media_keys",
      "media.fields": "type",
      "user.fields": "username,public_metrics",
      ...(next ? { next_token: next } : {}),
    });
    for (const u of body.includes?.users ?? []) {
      users.set(u.id, { id: u.id, username: u.username, followers: u.public_metrics?.followers_count ?? 0 });
    }
    const names = new Map([...users.values()].map((u) => [u.id, u.username]));
    posts.push(...toPosts(body, names));
    next = body.meta?.next_token;
    if (!next) break;
  }
  return { posts, users };
}

export async function userByHandle(handle: string): Promise<XUser> {
  const body = await get(`/users/by/username/${encodeURIComponent(handle)}`, {
    "user.fields": "public_metrics",
  });
  if (!body.data) throw new Error(`X user @${handle} not found`);
  return { id: body.data.id, username: body.data.username, followers: body.data.public_metrics?.followers_count ?? 0 };
}

/** A creator's recent original posts (no reposts, no replies): the basis for their usual views. */
export async function userPosts(user: Pick<XUser, "id" | "username">, max = 100): Promise<XPost[]> {
  const body = await get(`/users/${user.id}/tweets`, {
    max_results: String(Math.min(Math.max(max, 5), 100)),
    exclude: "retweets,replies",
    "tweet.fields": TWEET_FIELDS,
    expansions: "attachments.media_keys",
    "media.fields": "type",
  });
  return toPosts(body, new Map([[user.id, user.username]]));
}
