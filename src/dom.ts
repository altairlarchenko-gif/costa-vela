import {createElement,Play,Map,Globe,Settings,ChevronRight,Maximize,Minimize,Volume2,VolumeX,SkipForward,Pause,CarFront,Heart,Shield,Star,MapPin,Navigation,Smartphone,Crosshair,Radio,BriefcaseBusiness,Shirt,Wallet,Users,Timer,House,Flag,ShoppingBag,KeyRound,Banknote,ChevronLeft,X,Plus,Minus,Sun,CloudRain,Check,Locate,Menu,MousePointer2,Radar,Backpack,Music2,Target,Phone} from 'lucide'
const icons={Play,Map,Globe,Settings,ChevronRight,Maximize,Minimize,Volume2,VolumeX,SkipForward,Pause,CarFront,Heart,Shield,Star,MapPin,Navigation,Smartphone,Crosshair,Radio,BriefcaseBusiness,Shirt,Wallet,Users,Timer,House,Flag,ShoppingBag,KeyRound,Banknote,ChevronLeft,X,Plus,Minus,Sun,CloudRain,Check,Locate,Menu,MousePointer2,Radar,Backpack,Music2,Target,Phone}
export type Icon=keyof typeof icons
export function icon(id:Icon,size=21,fill=false){
 const el=createElement(icons[id])
 el.setAttribute('width',size+'')
 el.setAttribute('height',size+'')
 el.setAttribute('stroke-width','1.85')
 if(fill)el.setAttribute('fill','currentColor')
 return el.outerHTML
}
export const $=(id:string)=>document.getElementById(id)!
export const html=(id:string,s:string)=>{if($(id).dataset.last!==s){$(id).innerHTML=s;$(id).dataset.last=s}}
export const dollars=(n:number)=>'$'+Math.round(n).toLocaleString('en-US')
export const safe=(s:string)=>s.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
export const clock=(n:number)=>[Math.floor(n)%24,Math.floor(n*60)%60].map(a=>String(a).padStart(2,'0')).join(':')
let toastTimer=0
export function notify(s:string){
 clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false
 toastTimer=window.setTimeout(()=>$('toast').hidden=true,3400)
}
export function pick<T>(key:string,fallback:T):T{
 try{return {...fallback,...JSON.parse(localStorage.getItem('cv2_'+key)||'{}')}}catch{return fallback}
}
export function keep(key:string,obj:unknown){try{localStorage.setItem('cv2_'+key,JSON.stringify(obj))}catch{}}

