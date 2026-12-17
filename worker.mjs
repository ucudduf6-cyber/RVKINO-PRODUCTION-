const initial = {
  about: 'RVKINO PRODUCTION — независимый кинопродакшен. Разрабатываем и производим игровые фильмы и аудиовизуальные проекты.',
  mission: 'Развивать независимое кино и поддерживать авторские идеи.',
  contacts: '',
  projects: [
    {
      name: 'ТерапИИя',
      role: 'Короткометражный фильм',
      description: 'Научно-фантастический психологический триллер.',
      image: '',
      link: '',
      status: 'Постпродакшен'
    },
    {
      name: 'Действуй',
      role: 'Короткометражный фильм',
      description: 'Спортивная короткометражная история.',
      image: '',
      link: 'https://rvkino.ru/films/4/Goahead/'
    }
  ],
  team: [],
  founders: [],
  partners: []
};

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {'Cache-Control': 'no-store'}
  });

const cookieFlags =
  '; Path=/; HttpOnly; Secure; SameSite=Strict';

function session(req) {
  return (req.headers.get('Cookie') || '')
    .match(/(?:^|;\s*)rvkino_session=([^;]+)/)?.[1] || '';
}

async function authorized(req, env) {
  const token = session(req);
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const row = await env.DB.prepare(
    'SELECT expires FROM sessions WHERE token=?'
  ).bind(token).first();
  return !!row && row.expires > Date.now();
}

async function equal(a, b) {
  const enc = new TextEncoder();
  const x = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(a)));
  const y = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(b)));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function login(error = '') {
  return new Response(`<!doctype html>
<html lang="ru">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>RVKINO / ADMIN</title>
<style>
body{background:#101010;color:white;font:16px system-ui;display:grid;place-items:center;min-height:90vh;margin:0}
form{width:min(340px,85vw)}
img{width:180px;display:block;margin:0 auto 30px}
input,button{box-sizing:border-box;width:100%;padding:15px;margin:12px 0;font:inherit}
input{background:#222;color:white;border:1px solid #555}
button{background:white;color:black;border:0}
</style>
<form method="post">
<img src="/logo.png" alt="RVKINO">
<h2>Вход в редактор</h2>
<input name="password" type="password" placeholder="Пароль" required autocomplete="current-password">
<button>Войти</button>
<p>${error}</p>
</form>
</html>`, {
    status: error ? 401 : 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Frame-Options': 'DENY'
    }
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    try {
      if (!['GET', 'HEAD'].includes(req.method)) {
        if (req.headers.get('Origin') !== url.origin) {
          return json({error: 'Forbidden'}, 403);
        }
      }

      if (path === '/api/content' ||
          path === '/.netlify/functions/content') {

        if (req.method === 'GET') {
          const row = await env.DB.prepare(
            "SELECT data FROM site_content WHERE id='site'"
          ).first();
          return json(row ? JSON.parse(row.data) : initial);
        }

        if (req.method === 'PUT') {
          if (!await authorized(req, env))
            return json({error: 'Войдите повторно'}, 401);

          const raw = await req.text();
          if (new TextEncoder().encode(raw).length > 1000000)
            return json({error: 'Слишком большой объём'}, 413);

          const data = JSON.parse(raw);
          if (typeof data.about !== 'string' ||
              typeof data.contacts !== 'string' ||
              !['projects','team','founders','partners']
                .every(k => Array.isArray(data[k]) &&
                  data[k].every(x => x &&
                    ['name','role','description','image','link']
                      .every(f => typeof x[f] === 'string'))))
            return json({error: 'Некорректные данные'}, 400);

          await env.DB.prepare(
            'INSERT OR REPLACE INTO site_content(id,data) VALUES (?,?)'
          ).bind('site', raw).run();

          return json({ok: true});
        }

        return json({error: 'Method not allowed'}, 405);
      }

      if (path === '/api/media' ||
          path === '/.netlify/functions/media') {

        if (req.method === 'GET') {
          const id = url.searchParams.get('id');
          if (!id || !/^[-a-f0-9]+\.jpg$/.test(id))
            return json({error: 'Not found'}, 404);

          const row = await env.DB.prepare(
            'SELECT data FROM media WHERE id=?'
          ).bind(id).first();

          if (!row) return json({error: 'Not found'}, 404);

          return new Response(new Uint8Array(row.data), {
            headers: {
              'Content-Type': 'image/jpeg',
              'Cache-Control': 'public,max-age=31536000,immutable',
              'X-Content-Type-Options': 'nosniff'
            }
          });
        }

        if (req.method === 'POST') {
          if (!await authorized(req, env))
            return json({error: 'Войдите повторно'}, 401);

          const bytes = new Uint8Array(await req.arrayBuffer());

          if (bytes.length > 1500000 ||
              bytes[0] !== 255 ||
              bytes[1] !== 216 ||
              bytes[2] !== 255)
            return json({error: 'Требуется JPEG до 1,5 МБ'}, 400);

          const id = crypto.randomUUID() + '.jpg';

          await env.DB.prepare(
            'INSERT INTO media(id,data) VALUES (?,?)'
          ).bind(id, bytes.buffer).run();

          return json({url: '/api/media?id=' + id});
        }

        return json({error: 'Method not allowed'}, 405);
      }

      if (path === '/admin' ||
          path === '/admin/' ||
          path === '/admin/index.html') {

        if (req.method === 'POST') {
          const form = await req.formData();

          if (form.get('action') === 'logout') {
            await env.DB.prepare(
              'DELETE FROM sessions WHERE token=?'
            ).bind(session(req)).run();

            return new Response(null, {
              status: 303,
              headers: {
                Location: '/admin',
                'Set-Cookie': 'rvkino_session=' +
                  cookieFlags + '; Max-Age=0'
              }
            });
          }

          if (!env.ADMIN_PASSWORD ||
              !await equal(String(form.get('password') || ''),
                env.ADMIN_PASSWORD))
            return login('Неверный пароль');

          const token = Array.from(
            crypto.getRandomValues(new Uint8Array(32)),
            x => x.toString(16).padStart(2, '0')
          ).join('');

          await env.DB.prepare(
            'DELETE FROM sessions WHERE expires<?'
          ).bind(Date.now()).run();

          await env.DB.prepare(
            'INSERT INTO sessions(token,expires) VALUES (?,?)'
          ).bind(token, Date.now() + 28800000).run();

          return new Response(null, {
            status: 303,
            headers: {
              Location: '/admin',
              'Set-Cookie': 'rvkino_session=' + token +
                cookieFlags + '; Max-Age=28800'
            }
          });
        }

        if (req.method !== 'GET')
          return json({error: 'Method not allowed'}, 405);

        if (!await authorized(req, env)) return login();

        const asset = await env.ASSETS.fetch(
          new Request(new URL('/admin/', url.origin))
        );

        const headers = new Headers(asset.headers);
        headers.set('Cache-Control', 'no-store');
        headers.set('X-Robots-Tag', 'noindex, nofollow');
        headers.set('X-Frame-Options', 'DENY');

        return new Response(asset.body, {
          status: asset.status,
          headers
        });
      }

      if (path.startsWith('/admin/'))
        return new Response('Not found', {status: 404});

      return env.ASSETS.fetch(req);

    } catch (error) {
      console.error(error);
      return json({error: 'Ошибка сервера'}, 500);
    }
  }
};
