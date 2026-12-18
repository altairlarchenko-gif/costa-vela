export interface Input {
 keys:Set<string>; pressed:Set<string>; dx:number; dy:number
 shoot:boolean;aim:boolean;moveX:number;moveY:number
}
export class Controller implements Input {
 keys=new Set<string>()
 pressed=new Set<string>()
 dx=0;dy=0;shoot=false;aim=false;moveX=0;moveY=0
 sensitivity=1;invert=false
 private last=new Set<string>()
 private lockedOut=false
 private shotPending=false
 private touchAim=false
 private touchFire=false
 private ax=0;private ay=0
 private padFire=false;private padAim=false
 private mouseFire=false;private mouseAim=false
 touch=matchMedia('(pointer:coarse)').matches
 constructor(public surface:HTMLElement,public active:()=>boolean,public action:(code:string)=>void) {
  window.addEventListener('keydown',ev=>{
   if((ev.target as HTMLElement)?.matches('input,textarea,select')||ev.altKey||ev.metaKey)return
   if(this.active()&&['Space','Tab','ControlLeft','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(ev.code))ev.preventDefault()
   if(!ev.repeat){
    if(this.active()&&/^(Key[WASD]|Digit[0-4])$/.test(ev.code))this.lock()
    this.down(ev.code)
   }
  })
  window.addEventListener('keyup',ev=>this.keys.delete(ev.code))
  window.addEventListener('blur',()=>this.clear())
  document.addEventListener('visibilitychange',()=>this.clear())
  surface.oncontextmenu=ev=>ev.preventDefault()
  surface.onpointerdown=ev=>{
   if(!this.active()||ev.pointerType==='touch')return
   // A gesture used to capture the cursor must never double as a shot.
   if(!document.pointerLockElement&&!this.lockedOut&&!this.touch){this.lock();return}
   if(ev.button===0)this.mouseFire=this.shotPending=true
   if(ev.button===2)this.mouseAim=true
  }
  window.addEventListener('pointerup',ev=>{if(ev.button===0)this.mouseFire=false;if(ev.button===2)this.mouseAim=false})
  surface.addEventListener('mousemove',ev=>{
   if(!this.active())return
   // Pointer Lock removes the screen edges. Free look also works without it.
   this.dx+=ev.movementX*this.sensitivity
   this.dy+=ev.movementY*this.sensitivity*(this.invert?-1:1)
  })
  document.addEventListener('pointerlockerror',()=>{this.lockedOut=true})
  this.setTouch()
 }
 down(code:string){
   if(!this.keys.has(code)){
    this.keys.add(code);this.pressed.add(code);this.action(code)
   }
 }
 lock(){
  if(this.touch||this.lockedOut||!this.active()||document.pointerLockElement)return
  if(!this.surface.requestPointerLock){this.lockedOut=true;return}
  try{this.surface.requestPointerLock()?.catch(()=>{this.lockedOut=true})}
  catch{this.lockedOut=true}
 }
 private setTouch(){
  const area=document.getElementById('touch')!
  const stick=area.querySelector<HTMLElement>('#stick')!
  let right=-1,left=-1,rx=0,ry=0
  const stickAt=(ev:PointerEvent)=>{
    const r=stick.getBoundingClientRect()
    const x=(ev.clientX-r.x-r.width*.5)/r.width*2,y=(ev.clientY-r.y-r.height*.5)/r.height*2,l=Math.max(1,Math.hypot(x,y))
    this.ax=x/l;this.ay=-y/l
    stick.firstElementChild!.setAttribute('style','transform:translate('+this.ax*86+'%,'+-this.ay*86+'%)')
  }
  area.onpointerdown=e=>{
   if(!this.active())return
   e.preventDefault()
   const target=(e.target as HTMLElement).closest<HTMLElement>('[data-key],#stick')??area
   target.setPointerCapture(e.pointerId)
   if(target===stick){left=e.pointerId;stickAt(e)}
   else if(target.dataset.key){
    const code=target.dataset.key
    if(code==='Fire')this.touchFire=true
    else if(code==='Aim')this.touchAim=true
    else this.down(code)
   }else {right=e.pointerId;rx=e.clientX;ry=e.clientY}
  }
  area.onpointermove=e=>{
   if(e.pointerId===left)stickAt(e)
   if(e.pointerId===right){
    this.dx+=(e.clientX-rx)*2.1*this.sensitivity;this.dy+=(e.clientY-ry)*2.1*this.sensitivity*(this.invert?-1:1)
    rx=e.clientX;ry=e.clientY
   }
  }
  area.onlostpointercapture=area.onpointercancel=area.onpointerup=(e:PointerEvent)=>{
    if(e.pointerId===left){left=-1;this.ax=this.ay=0;stick.firstElementChild?.removeAttribute('style')}
    if(e.pointerId===right)right=-1
    const code=(e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key
    if(code==='Fire')this.touchFire=false
    else if(code==='Aim')this.touchAim=false
    else if(code)this.keys.delete(code)
  }
 }
 poll(dt:number){
   this.moveX=this.ax;this.moveY=this.ay
   const pad=navigator.getGamepads?.()?.find(g=>g?.connected)
   const next=new Set<string>()
   this.padAim=this.padFire=false
   if(pad){
    const dead=(a:number)=>Math.abs(a)>.16?a:0
    const b=(i:number)=>pad.buttons[i]?.pressed
    const ax=(i:number)=>dead(pad.axes[i]||0)
    if(this.active()){
     this.moveX+=ax(0);this.moveY-=ax(1)
     this.dx+=ax(2)*1000*dt*this.sensitivity;this.dy+=ax(3)*750*dt*this.sensitivity*(this.invert?-1:1)
     this.padAim=b(6);this.padFire=b(7)
    }
    const control=this.active()?['Space','KeyE','KeyR','KeyF','ShiftLeft','NextWeapon','','','KeyM','Escape','ControlLeft','KeyC','KeyP','KeyH','KeyQ','KeyN']:['Enter','Escape','','','','','','','','Escape','','','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
    control.forEach((c,i)=>{if(c&&b(i)){next.add(c);if(!this.last.has(c))this.down(c)}})
   }
   for(const c of this.last)if(!next.has(c))this.keys.delete(c)
   this.last=next
   this.shoot=this.shotPending||this.touchFire||this.mouseFire||this.padFire;this.aim=this.touchAim||this.mouseAim||this.padAim
 }
 end(){this.shotPending=false;this.pressed.clear();this.dx=this.dy=0}
 clear(){
   this.keys.clear();this.end();this.mouseAim=this.mouseFire=this.touchFire=this.touchAim=this.aim=this.shoot=false
   this.moveX=this.moveY=this.ax=this.ay=0
 }
}
