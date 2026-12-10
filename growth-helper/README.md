# Growth Helper

A small command-line bot that reads X and tells you which post **formats** are taking off in your niche this week. It learns your taste from your decisions, and after one of your posts does well, it suggests your next 3.

It never writes your posts. It gives you formats, structure and reasons. The writing is yours.

## Setup (once)

```bash
cd growth-helper
npm install
cp .env.example .env              # add X_BEARER_TOKEN (and ANTHROPIC_API_KEY, or run `ant auth login`)
cp config.example.json config.json
```

Edit `config.json`:

| Field | What it's for |
|---|---|
| `handle` | Your X handle, used by `next` to read your own posts |
| `niche`, `searchQueries` | What counts as your niche. These are [X search queries](https://docs.x.com/x-api/posts/search/integrate/build-a-query), last 7 days |
| `minMultiple` | Only keep posts with at least this many times the creator's usual views. Default **10** |
| `myIdeas`, `myVoice`, `samplePosts` | What you want to talk about and how you sound |
| `wellPerformingMultiple` | How far above your own usual views a post must go to count as a win. Default 2 |

"Usual views" means the median impressions of the creator's last ~100 original posts, leaving out the post being judged.

## Weekly loop

```bash
npm run scan     # find this week's 10x+ outliers, group them into formats, suggest how the best 2 fit your ideas
npm run review   # pick / adjust / skip each suggestion, and say why (required: this is how it learns)
#                → write the post yourself
npm run next     # after a post does well: what worked, plus your next 3 post ideas
npm run next -- https://x.com/you/status/123   # or point it at a specific post
npm run prefs    # see what it has learned from you
```

Each of your decisions and its reason goes to `data/decisions.jsonl` and is fed into every later scan and `next` run. Picks steer it toward similar formats, adjustments become standing preferences, and skips stop it suggesting the same thing for the same reason.

## Notes

- **X API cost:** search plus one timeline read per creator checked. Creator baselines are cached for 7 days. Lower `maxAuthorsToBaseline` to spend less. It only reads from X and never posts.
- **Claude:** uses `claude-opus-5-5` with server-side refusal fallback enabled.
- `config.json`, `.env` and `data/` are gitignored.
