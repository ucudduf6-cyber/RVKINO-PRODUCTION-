import {createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
const secret=()=>process.env.ADMIN_PASSWORD||'';
export function equal(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length>0&&x.length===y.length&&timingSafeEqual(x,y)}
export function checkPassword(p){return equal(secret(),p)}
const sign=v=>createHmac('sha256',secret()).update(v).digest('hex');
export function token(){const v=(Date.now()+8*3600000)+'.'+randomBytes(24).toString('hex');return v+'.'+sign(v)}
export function authorized(req){if(!secret())return false;const t=(req.headers.get('cookie')||'').match(/(?:^|;\s*)rvkino_session=([^;]+)/)?.[1]||'';const [exp,nonce,sig,...rest]=t.split('.');return !rest.length&&/^\d+$/.test(exp||'')&&Number(exp)>Date.now()&&/^[a-f0-9]{48}$/.test(nonce||'')&&equal(sign(exp+'.'+nonce),sig||'')}
