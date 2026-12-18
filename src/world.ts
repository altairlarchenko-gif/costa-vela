import * as T from 'three'
import {City} from './city'
import {cfg} from './ui'
import {$,html} from './dom'
import {audio} from './audio'
import {Grade} from './grade'
import {vehicleReflections} from './vehicles'

const noise=`
float hash12(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash12(i),hash12(i+vec2(1.,0.)),f.x),mix(hash12(i+vec2(0.,1.)),hash12(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 float n=noise(p)*.57;
 p=mat2(1.7,1.2,-1.2,1.7)*p;
 n+=.27*noise(p);
 p=mat2(1.9,1.3,-1.3,1.9)*p;
 return n+.16*noise(p);
}
uniform float t,night,setSun,wet,flash;
uniform vec3 sun,horizon;
varying vec3 vP;
vec3 atmosphere(vec3 d){
 float e=max(0.,d.y);
 float toward=clamp(dot(sun,d),0.,1.);
 vec3 top=mix(mix(vec3(.12,.43,.74),vec3(.17,.14,.43),setSun),vec3(.022,.033,.105),night);
 vec3 sky=mix(horizon,top,1.-exp(-e*3.45));
 sky=mix(sky,mix(vec3(.49,.56,.64),vec3(.09,.11,.16),night),wet*.75);
 sky+=vec3(1.,.48,.12)*(.35*pow(toward,5.)+.37*pow(toward,120.))*setSun*(1.-wet);
 return sky;
}
`
const skyFrag=noise+`
void main(){
 vec3 d=normalize(vP-cameraPosition);
 vec3 col=atmosphere(d);
 float sunDist=length(d-sun);
 float glint=pow(max(dot(sun,d),0.),8.);
 vec2 uv=d.xz/(max(d.y,0.)+.09);
 float cloud=fbm(uv*vec2(1.15,2.)+t*.009);
 float c=smoothstep(.46-.16*wet,.76,cloud)*smoothstep(.0,.26,d.y);
 vec3 cirrus=mix(vec3(.97,.98,.99),vec3(1.,.58,.54),setSun);
 cirrus=mix(cirrus,vec3(.23,.24,.38),night*.89+wet*.1);
 col=mix(col,cirrus,c*.85);
 col+=vec3(1.,.83,.64)*(.16*glint+.022/max(.01,sunDist)+(1.-smoothstep(.024,.027,sunDist)))*(1.-c)*(1.-wet*.84)*(1.-night);
 float stars=step(.998,hash12(floor(uv*120.)))*night*max(0.,d.y)*(1.-wet);
 gl_FragColor=vec4(col+stars*.7+flash,1.);
}`
const seaFrag=noise+`
void main(){
 vec3 view=normalize(vP-cameraPosition);
 vec2 p=vP.xz*.46;
 float f=fbm(p*vec2(1.,2.1)+vec2(t*.6,t*.12));
 float g=fbm(p.yx*vec2(2.4,1.7)-vec2(t*.1,t*.51));
 vec3 n=normalize(vec3(f-.5,1.2,g-.5));
 vec3 r=reflect(view,n);
 vec3 gloss=atmosphere(r)+vec3(1.,.76,.49)*(1.-wet)*pow(max(dot(r,sun),0.),360.)*2.5;
 vec3 base=mix(vec3(.015,.42,.48),vec3(.025,.066,.13),night);
 float range=length(cameraPosition-vP);
 vec3 col=mix(base*(.4+f),gloss,.15+.8*pow(1.-max(dot(-view,n),0.),3.));
 float foam=1.-smoothstep(.0,1.6,abs(vP.x-184.+sin(vP.z*.39+t*1.4)+g*1.6));
 col+=foam*smoothstep(.34,.74,f)*(.78-.57*night);
 col=mix(col,horizon,smoothstep(120.,850.,range));
 gl_FragColor=vec4(col+flash,1.);
}`
const vert=`varying vec3 vP;
void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`

function reflections(){
 const tex=document.createElement('canvas');tex.width=1024;tex.height=512
 const c=tex.getContext('2d')!
 const sky=c.createLinearGradient(0,0,0,512)
 ;['#3d659b','#6ea5d7','#ffd1ad','#d38570','#656573','#222831'].forEach((col,i)=>sky.addColorStop([0,.32,.482,.499,.55,1][i],col))
 c.fillStyle=sky;c.fillRect(0,0,1024,512)
 for(let x=0;x<1024;){
  const w=5+Math.random()*30,h=Math.random()**2*80+8
  c.fillStyle=['#293946','#484c5c','#404553','#273348'][x%4]
  c.fillRect(x,260-h,w,h)
  for(let j=0;j<h/5;j++){
   c.fillStyle=Math.random()<.16?'#ffc482':'#6791af';c.fillRect(x+2,258-j*5,w*.7,2)
  }
  x+=Math.round(w+Math.random()*7)
 }
 c.fillStyle='#fff6db';c.fillRect(284,145,58,90);c.fillRect(710,185,20,54)
 const env=new T.CanvasTexture(tex)
 env.mapping=T.EquirectangularReflectionMapping
 env.colorSpace=T.SRGBColorSpace
 return env
}
export class World{
 scene=new T.Scene()
 camera=new T.PerspectiveCamera(62,innerWidth/innerHeight,.06,1450)
 renderer:T.WebGLRenderer
 grade:Grade
 city:City
 time=0;hour=17.7;wet=0;night=0;rain=0;quality=2;fps=0
 private fog=new T.Fog(0xffba99,50,420)
 private hemi=new T.HemisphereLight(0xffecd9,0x9b8396,1.44)
 private sun=new T.DirectionalLight(0xffda98,2.4)
 private un={t:{value:0},night:{value:0},wet:{value:0},setSun:{value:1},flash:{value:0},sun:{value:new T.Vector3()},horizon:{value:new T.Color()}}
 private sky:T.Mesh
 private storm=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xb4deff,transparent:true,opacity:.3,depthWrite:false}))
 private nextFlash=0
 private base=2
 private fixed=-2
 private scale=1
 private sw=false
 private acc=0;private frames=0;private good=0;private lastShadow=-1
 constructor(){
  const renderer=this.renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance',alpha:false})
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.07
  renderer.shadowMap.type=T.PCFSoftShadowMap
  $('scene').replaceChildren(renderer.domElement)
  this.grade=new Grade(renderer.domElement)
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=String(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'')
  this.sw=/swiftshader|llvmpipe|software/i.test(gpu)
  this.base=this.sw?0:/RTX|RX 7|Apple M[234]/i.test(gpu)?4:/NVIDIA|AMD|Apple M/i.test(gpu)?3:navigator.hardwareConcurrency<=4||matchMedia('(pointer:coarse)').matches?1:2
  this.scene.fog=this.fog
  const shadow=this.sun.shadow
  shadow.bias=-.00022;shadow.normalBias=.044
  Object.assign(shadow.camera,{left:-40,right:40,bottom:-40,top:40,near:.2,far:260})
  shadow.camera.updateProjectionMatrix()
  const env=reflections()
  if(this.sw)vehicleReflections(env)
  else this.scene.environment=env
  this.scene.add(this.hemi,this.sun,this.sun.target)
  this.sky=new T.Mesh(new T.SphereGeometry(1050,36,24),new T.ShaderMaterial({uniforms:this.un,vertexShader:vert,fragmentShader:skyFrag,side:T.BackSide,depthWrite:false}))
  this.sky.renderOrder=2
  const ocean=new T.Mesh(new T.PlaneGeometry(9200,9200),new T.ShaderMaterial({uniforms:this.un,vertexShader:vert,fragmentShader:seaFrag}))
  ocean.rotation.x=-Math.PI*.5;ocean.position.y=-.3;ocean.renderOrder=1
  this.scene.add(ocean,this.sky)
  this.storm.geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(2600*6),3))
  this.storm.frustumCulled=false;this.storm.visible=false;this.scene.add(this.storm)
  this.city=new City(this.scene,this.sw?undefined:renderer)
  addEventListener('resize',()=>this.resize())
  this.options()
 }
 private options(){
  if(this.fixed!==cfg.quality||(!cfg.auto&&this.scale!==1)){
   this.fixed=cfg.quality;this.quality=cfg.quality<0?this.base:cfg.quality
   this.scale=this.sw&&cfg.auto&&this.fixed<0?.78:1;this.resize()
  }
 }
 private resize(){
  const q=this.quality
  const h=[540,720,900,1080,1440,2160][q]
  const ratio=Math.min(this.fixed>=0?5:Math.max(devicePixelRatio,1),h/innerHeight,h*16/9/innerWidth)*this.scale
  this.renderer.setSize(Math.max(1,Math.round(innerWidth*ratio)),Math.max(1,Math.round(innerHeight*ratio)),false)
  this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix()
  const size=[0,512,1024,1536,2048,3072][q]
  const s=this.sun.shadow
  if(s.mapSize.x!==size){
   s.map?.dispose();s.map=null;s.mapSize.set(size||1,size||1)
  }
  this.renderer.shadowMap.enabled=this.sun.castShadow=q>=1
  this.renderer.shadowMap.autoUpdate=false
  this.renderer.shadowMap.needsUpdate=true
 }
 monitor(delta:number){
  this.acc+=delta;this.frames++
  if(this.acc<1.6)return
  this.fps=Math.round(this.frames/this.acc);this.acc=this.frames=0
  if(cfg.auto){
   if(this.fps<30){
    this.good=0
    if(this.quality>0){this.quality--;this.scale=.93}
    else this.scale=Math.max(.61,this.scale-.12)
    this.resize()
   }else if(this.fps>52&&++this.good>4){
    this.good=0
    if(this.scale<1)this.scale=Math.min(1,this.scale+.12)
    else if(this.quality<(this.fixed<0?this.base:this.fixed))this.quality++
    this.resize()
   }
  }
  const m=(performance as any).memory?.usedJSHeapSize
  html('perf',this.fps+' FPS · '+this.renderer.domElement.height+'p'+(m?' · '+Math.round(m/1048576)+' МБ JS':''))
 }
 step(dt:number,p:T.Vector3){
  this.options()
  $('perf').hidden=!cfg.perf
  this.time+=dt
  const un=this.un,t=un.t.value=this.time
  if(!cfg.sky)this.hour=(this.hour+dt/68)%24
  else this.hour=[0,6.35,12.5,17.7,23][cfg.sky]
  const angle=(this.hour-6)*Math.PI/12
  const h=Math.sin(angle)
  const dusk=1-T.MathUtils.smoothstep(h,.04,.67)
  const night=this.night=un.night.value=1-T.MathUtils.smoothstep(h,-.27,.08)
  const w=cfg.weather||[1,2,1,4,1,3][Math.floor(t/130)%6]
  const rain=this.rain=T.MathUtils.damp(this.rain,w===2?.73:w===3?1:0,1.5,dt)
  this.wet=T.MathUtils.damp(this.wet,Math.max(.12,rain),rain>.3?.9:.08,dt)
  un.wet.value=w===4?.73:rain;un.setSun.value=dusk
  if(w===3&&t>this.nextFlash){
   this.nextFlash=t+4+Math.random()*9;un.flash.value=.55;audio.fx('thunder')
  }
  un.flash.value*=Math.exp(-dt*12)
  const vec=un.sun.value.set(-Math.cos(angle)*.54,Math.max(-.1,h*.91+.12),-.81).normalize()
  this.fog.color.setHex(0xcfe5eb).lerp(new T.Color(0xffad8d),dusk).lerp(new T.Color(0x23335b),night)
  this.fog.color.lerp(new T.Color(night>.6?0x27334b:0x919dad),un.wet.value)
  un.horizon.value.copy(this.fog.color).convertLinearToSRGB()
  this.fog.far=(w===4?117:[289,353,433,540,610,740][this.quality])*(1-.35*rain)
  this.fog.near=this.fog.far*.098
  const light=this.sun
  light.position.copy(p).addScaledVector(vec,145)
  light.position.y=Math.max(p.y+36,light.position.y)
  light.target.position.copy(p)
  light.color.setHex(0xfff4dc).lerp(new T.Color(0xffaa68),dusk).lerp(new T.Color(0x6e9aff),night)
  light.intensity=(3.1-night*2.45)*(1-un.wet.value*.75)+un.flash.value*3
  this.hemi.color.setHex(0xdbedff).lerp(new T.Color(0xffe6ea),dusk).lerp(new T.Color(0x869ad4),night)
  this.hemi.intensity=1.63-night*.83+un.flash.value*3
  this.scene.environmentIntensity=(this.quality===0?.42:.66)*(1-.67*night)
  this.sky.position.copy(this.camera.position)
  this.city.update(p.x,p.z,t,this.quality,this.wet,night,this.camera)
  this.storm.visible=rain>.1
  if(this.storm.visible){
   const a=this.storm.geometry.getAttribute('position')
   const n=Math.floor((750+350*this.quality)*rain)
   this.storm.geometry.setDrawRange(0,n*2)
   for(let k=0;k<n*2;k+=2){
    const x=32*((k*.33771+t*.088)%1-.5),y=20*((k*.51291+10000-t*1.38)%1)-6,z=32*((k*.87543)%1-.5)
    a.setXYZ(k,x,y,z);a.setXYZ(k+1,x-.044,y+.53,z)
   }
   a.needsUpdate=true;this.storm.position.copy(this.camera.position)
  }
  if(t-this.lastShadow>[2,.12,.064,.03,0,0][this.quality]){
   this.renderer.shadowMap.needsUpdate=true;this.lastShadow=t
  }
  this.renderer.render(this.scene,this.camera)
  this.grade.draw(this.quality>=3,night,rain,t)
 }
}
