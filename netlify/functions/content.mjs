import {getStore} from '@netlify/blobs';
import {timingSafeEqual} from 'node:crypto';
const initial={about:'RVKINO PRODUCTION — независимый кинопродакшен. Разрабатываем и производим игровые фильмы и аудиовизуальные проекты.',contacts:'',projects:[{name:'ТерапИИя',role:'Короткометражный фильм',description:'Научно-фантастический психологический триллер. Проект в постпродакшене.',image:'',link:''},{name:'Действуй',role:'Короткометражный фильм',description:'Спортивная короткометражная история.',image:'',link:'https://rvkino.ru/films/4/Goahead/'}],team:[],founders:[],partners:[]};
export default async (req)=>{
 const store=getStore({name:'rvkino-content',consistency:'strong'});
 const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(req.method==='GET'){try{return reply(await store.get('site',{type:'json'})||initial)}catch(e){console.error(e);return reply({error:'Хранилище недоступно'},500)}}
 if(req.method!=='PUT')return reply({error:'Method not allowed'},405);
 const secret=process.env.ADMIN_PASSWORD||''; const supplied=req.headers.get('x-admin-password')||'';
 const a=Buffer.from(secret),b=Buffer.from(supplied);
 if(!a.length||a.length!==b.length||!timingSafeEqual(a,b))return reply({error:'Неверный пароль'},401);
 try{const raw=await req.text();if(raw.length>1000000)return reply({error:'Слишком большой объём'},413);const d=JSON.parse(raw);if(typeof d.about!=='string'||typeof d.contacts!=='string'||!['projects','team','founders','partners'].every(k=>Array.isArray(d[k])&&d[k].every(x=>x&&typeof x.name==='string'&&['name','role','description','image','link'].every(f=>typeof x[f]==='string'))))return reply({error:'Некорректные данные'},400);await store.setJSON('site',d);return reply({ok:true});}catch(e){console.error(e);return reply({error:'Ошибка сохранения: проверьте журнал Netlify Functions'},500);}
};
