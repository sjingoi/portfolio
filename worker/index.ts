// Comments on photos. The site itself is static (dist/); this Worker only runs for
// /photography/* and /api/* (see run_worker_first in wrangler.jsonc).
//
//   GET  /photography/:id/ → the prebuilt photo page, with comments from D1 injected into [data-comments]
//   POST /api/comments     → plain HTML form post; saves the comment, then redirects back (303)
//
// No client-side JS: everything works with forms and server-rendered HTML.

const NAME_MAX = 50;
const BODY_MAX = 2000;
// Per-IP limits, each over a rolling window: a short one against bursts, a daily cap.
const BURST_LIMIT = 10;
const BURST_WINDOW_MINUTES = 10;
const DAILY_LIMIT = 100;
const DAILY_WINDOW_MINUTES = 24 * 60;

// Photo ids come from photos.yaml.
const PHOTO_ID = /^[A-Za-z0-9_-]+$/;
const PHOTO_PAGE = /^\/photography\/([A-Za-z0-9_-]+)\/?$/;

// Messages shown above the form after a post, keyed by the ?comment= value of the redirect.
const STATUS: Record<string, string> = {
  posted: 'Thanks, your comment is up.',
  invalid: `Please give a name (up to ${NAME_MAX} characters) and a comment (up to ${BODY_MAX}).`,
  slow: 'You’re commenting too fast. Please wait a few minutes and try again.',
  daily: 'You’ve reached the daily comment limit. Please try again tomorrow.',
  error: 'Something went wrong saving your comment. Please try again.',
};

interface Comment {
  name: string;
  body: string;
  created_at: string;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/comments') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
      return postComment(request, env);
    }

    const match = url.pathname.match(PHOTO_PAGE);
    if (match && (request.method === 'GET' || request.method === 'HEAD')) return renderPhoto(request, env, match[1]);

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function renderPhoto(request: Request, env: Env, photoId: string): Promise<Response> {
  // Drop conditional headers so we never answer 304 for a page whose comments may have changed.
  const headers = new Headers(request.headers);
  headers.delete('if-none-match');
  headers.delete('if-modified-since');
  const page = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers }));
  if (page.status !== 200 || !page.headers.get('content-type')?.includes('text/html')) return page;

  let comments: Comment[] | null = null;
  try {
    const { results } = await env.DB.prepare(
      'SELECT name, body, created_at FROM comments WHERE photo_id = ? ORDER BY created_at, id',
    )
      .bind(photoId)
      .all<Comment>();
    comments = results;
  } catch (err) {
    console.error('loading comments failed', err);
  }

  const status = STATUS[new URL(request.url).searchParams.get('comment') ?? ''];
  const rewritten = new HTMLRewriter()
    .on('[data-comments]', {
      element(el) {
        el.setInnerContent(renderComments(comments), { html: true });
      },
    })
    .on('[data-comment-count]', {
      element(el) {
        if (comments?.length) el.setInnerContent(` (${comments.length})`);
      },
    })
    .on('[data-comment-status]', {
      element(el) {
        if (status) {
          el.setInnerContent(status);
          el.removeAttribute('hidden');
        }
      },
    })
    .transform(page);

  const out = new Headers(rewritten.headers);
  out.delete('etag');
  out.set('cache-control', 'no-store');
  return new Response(rewritten.body, { status: rewritten.status, headers: out });
}

function renderComments(comments: Comment[] | null): string {
  if (comments === null) return '<p class="muted">Comments couldn’t be loaded.</p>';
  if (comments.length === 0) return '<p class="muted">No comments yet.</p>';
  const items = comments.map((c) => {
    const iso = `${c.created_at.replace(' ', 'T')}Z`;
    return (
      `<li><p class="comment-meta"><strong>${escapeHtml(c.name)}</strong> ` +
      `<time class="muted" datetime="${iso}">${c.created_at.slice(0, 10)}</time></p>` +
      `<p class="comment-body">${escapeHtml(c.body)}</p></li>`
    );
  });
  return `<ol class="comment-list">${items.join('')}</ol>`;
}

async function postComment(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  // Reject cross-site form posts (browsers always send Origin on POST).
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return new Response('Forbidden', { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response('Expected a form submission', { status: 400 });
  }

  // Only accept comments for photos that have a page.
  const photoId = String(form.get('photo') ?? '');
  if (!PHOTO_ID.test(photoId)) return new Response('Unknown photo', { status: 400 });
  const pageUrl = new URL(`/photography/${photoId}/`, url);
  const pageCheck = await env.ASSETS.fetch(pageUrl);
  if (pageCheck.status !== 200) return new Response('Unknown photo', { status: 400 });

  const back = (status: string) => {
    pageUrl.search = `?comment=${status}`;
    pageUrl.hash = 'comments';
    return Response.redirect(pageUrl.toString(), 303);
  };

  // Honeypot: the "website" field is hidden from people, so only bots fill it in.
  // Pretend it worked so they don't adapt.
  if (String(form.get('website') ?? '') !== '') return back('posted');

  const name = String(form.get('name') ?? '').replace(/\s+/g, ' ').trim();
  const body = String(form.get('body') ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!name || !body || name.length > NAME_MAX || body.length > BODY_MAX) return back('invalid');

  try {
    const ipHash = await sha256(request.headers.get('cf-connecting-ip') ?? 'unknown');
    // One query for both windows (the daily one includes the burst one).
    const recent = await env.DB.prepare(
      `SELECT COUNT(*) AS daily, COUNT(CASE WHEN created_at > datetime('now', ?2) THEN 1 END) AS burst
       FROM comments WHERE ip_hash = ?1 AND created_at > datetime('now', ?3)`,
    )
      .bind(ipHash, `-${BURST_WINDOW_MINUTES} minutes`, `-${DAILY_WINDOW_MINUTES} minutes`)
      .first<{ daily: number; burst: number }>();
    if ((recent?.daily ?? 0) >= DAILY_LIMIT) return back('daily');
    if ((recent?.burst ?? 0) >= BURST_LIMIT) return back('slow');

    await env.DB.prepare('INSERT INTO comments (photo_id, name, body, ip_hash) VALUES (?, ?, ?, ?)')
      .bind(photoId, name, body, ipHash)
      .run();
  } catch (err) {
    console.error('saving comment failed', err);
    return back('error');
  }
  return back('posted');
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function sha256(s: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
