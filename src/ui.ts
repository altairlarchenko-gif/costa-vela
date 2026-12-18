import {$,pick,keep,icon} from './dom'
import {audio} from './audio'
import type {Controller} from './input'
export const cfg=pick('settings',{quality:-1,auto:true,perf:false,sensitivity:1,invert:false,volume:.72,music:.55,mute:false,touch:matchMedia('(pointer:coarse)').matches,weather:0,sky:0})
export const levels=['Potato · 540p','Low · 720p','Medium · 900p','High · 1080p','Ultra · 1440p','Cinematic · 4K']
export const weather=['Переменная','Ясно','Дождь','Гроза','Туман']
export const skies=['Смена дня и ночи','Рассвет','Полдень','Закат','Ночь']
export function applySettings(i:Controller){
 i.sensitivity=cfg.sensitivity;i.invert=cfg.invert;i.touch=cfg.touch
 audio.volume=cfg.mute?0:cfg.volume;audio.music=cfg.music
 keep('settings',cfg)
}
let back:()=>void=()=>close(),keys:((c:string)=>void)|undefined
export function layer(content:string,exit:()=>void,hotkeys?:(c:string)=>void){
 document.exitPointerLock?.()
 const l=$('layer')
 back=exit;keys=hotkeys;l.hidden=false;l.innerHTML=content;l.scrollTop=0
 l.onpointerdown=e=>{if(e.target===l)exit()}
}
export function close(){const l=$('layer');l.hidden=true;l.onpointerdown=null;l.innerHTML='';keys=undefined;back=close}
export function panel(title:string,s:string,exit:()=>void,sub='Costa Vela',hotkeys?:(c:string)=>void){
 layer(`<section class="panel"><button id="dismiss" aria-label="Закрыть">${icon('X')}</button><div class="tag">${sub}</div><h2>${title}</h2>${s}</section>`,exit,hotkeys)
 $('dismiss').onclick=exit
}
export function menuKey(code:string){
 if(code==='Escape'){back();return}
 if(keys){keys(code);return}
 const list=Array.from($('layer').querySelectorAll<HTMLButtonElement>('button:not([disabled]):not(#dismiss)'))
 if(!list.length)return
 const sel=list.findIndex(b=>b===document.activeElement)
 if(code==='ArrowUp'||code==='ArrowDown'){
  list[(sel<0?0:sel+(code==='ArrowUp'?-1:1)+list.length)%list.length].focus()
 }
 if(code==='Enter'&&sel<0)list[0].click()
}
export function settings(input:Controller,exit:()=>void){
 const opts=(items:string[],selected:number,offset=0)=>items.map((s,i)=>`<option value="${i+offset}" ${i+offset===selected?'selected':''}>${s}</option>`).join('')
 const row=(k:keyof typeof cfg,label:string,options?:string,max=1,start=0)=>`<label class="row">${label}${options?`<select data-set="${k}">${options}</select>`:typeof cfg[k]==='boolean'?`<input type="checkbox" data-set="${k}" ${cfg[k]?'checked':''}>`:`<input type="range" min="${start}" max="${max}" step=".05" data-set="${k}" value="${cfg[k]}">`}</label>`
 panel('Настройки',`<div class="tabs"><button class="on" id="general">Параметры</button><button id="ctrl">Управление</button></div>
 <section id="generalPanel">
 ${row('quality','Качество',opts(['Авто',...levels],cfg.quality,-1))}
 ${row('auto','Адаптивное разрешение')}
 ${row('perf','Счётчик FPS и памяти')}
 ${row('sky','Время суток',opts(skies,cfg.sky))}
 ${row('weather','Погода',opts(weather,cfg.weather))}
 ${row('volume','Общая громкость')}
 ${row('music','Музыка')}
 ${row('mute','Выключить звук')}
 </section>
 <section id="ctrlPanel" hidden>
 ${row('sensitivity','Чувствительность',undefined,2.5,.15)}
 ${row('invert','Инверсия по вертикали')}
 ${row('touch','Сенсорные кнопки')}
 <div class="bindings">${['WASD|Движение и вождение','Мышь|Обзор без нажатия кнопок','ЛКМ / ПКМ|Выстрел / прицел','F / E|Транспорт / действие','Shift / Ctrl|Бег / приседание, высота полёта','Пробел / Q|Прыжок, ручник / укрытие','C / R|Камера / перезарядка','Tab / 0–4|Оружие','G / H / Z / X|Клаксон, фары, поворотники','M / P / N|Карта, телефон, радио','Y / Enter|Игроки / чат','Esc|Пауза, назад','Геймпад|Стики, LT/RT, A/B/X/Y, RB, Start'].map(s=>s.split('|')).map(([k,v])=>`<div class="row"><strong>${k}</strong><span>${v}</span></div>`).join('')}</div>
 </section><button class="primary" id="apply">Готово</button>`,exit)
 $('apply').onclick=exit
 for(const id of ['general','ctrl'])$(id).onclick=()=>{for(const tab of ['general','ctrl']){$(tab+'Panel').hidden=tab!==id;$(tab).classList.toggle('on',tab===id)}}
 $('layer').querySelectorAll<HTMLInputElement>('[data-set]').forEach(el=>{
  el.oninput=()=>{Object.assign(cfg,{[el.dataset.set!]:el.type==='checkbox'?el.checked:+el.value});applySettings(input)}
 })
}
