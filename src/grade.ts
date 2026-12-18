/// <reference types="@webgpu/types" />

// The base WebGL canvas stays mounted and visible. This optional second pass
// never swaps or clears it, even during adapter loss or shader compilation.
const shader = /* wgsl */ `
struct Varying {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}
@vertex fn screen(@builtin(vertex_index) id: u32) -> Varying {
  var vertex = array<vec2f,3>(vec2f(-1.,-1.), vec2f(3.,-1.), vec2f(-1.,3.));
  let xy = vertex[id];
  return Varying(vec4f(xy,0.,1.), xy * vec2f(.5,-.5) + vec2f(.5));
}
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var filterSampler: sampler;
@group(0) @binding(2) var<uniform> params: vec4f;

fn glow(uv: vec2f) -> vec3f {
  let rgb = textureSample(image,filterSampler,uv).rgb;
  let peak = max(rgb.r,max(rgb.g,rgb.b));
  return rgb * smoothstep(.76,.99,peak);
}
@fragment fn film(in: Varying) -> @location(0) vec4f {
  let uv = in.uv;
  let night = params.x;
  let rain = params.y;
  let time = params.z;
  let dim = vec2f(textureDimensions(image));
  let texel = (2. + rain * .7) * (dim.y / 1080.) / dim;
  let original = textureSample(image,filterSampler,uv).rgb;
  let luma = dot(original,vec3f(.2126,.7152,.0722));
  var halo = glow(uv + texel * vec2f(-1.,.72)) + glow(uv + texel * vec2f(1.,-.72))
           + glow(uv + texel * vec2f(-.72,-1.)) + glow(uv + texel * vec2f(.72,1.))
           + glow(uv + texel * vec2f(2.6,0.)) + glow(uv - texel * vec2f(2.6,0.));
  halo *= (.015 + night * .018 + rain * .007);
  let vignette = smoothstep(.05,.52,dot(uv - .5,uv - .5));
  let highlight = vec3f(.026,.007,-.018) * (1. - night) * (1. - .8*rain);
  let shadow = vec3f(-.012,.005,.018) * (1. + rain * .46);
  var rgb = mix(vec3f(luma),original,1.047 - .07*rain);
  rgb += smoothstep(.0,.24,luma) * mix(shadow,highlight,smoothstep(.12,.86,luma));
  rgb += halo * (1. - rgb*.71);
  rgb = (rgb - .43) * 1.038 + .432;
  rgb *= 1. - vignette * (.152 + .03*night);
  let grain = fract(52.982 * fract(dot(in.position.xy,vec2f(.06711,.00584)) + floor(time*24.)*.013));
  rgb += (grain - .5) * .007;
  // Transparent pixels reveal the base frame if an external copy is blank.
  let coverage = smoothstep(.001,.026,luma);
  return vec4f(clamp(rgb,vec3f(0.),vec3f(1.))*coverage,coverage);
}
`

export class Grade {
  private overlay = document.createElement('canvas')
  private device?: GPUDevice
  private context?: GPUCanvasContext
  private pipeline?: GPURenderPipeline
  private params?: GPUBuffer
  private data = new Float32Array(4)
  private source?: GPUTexture
  private group?: GPUBindGroup
  private starting=false
  private disabled=false
  private pending=false
  private verified=false
  private active=false
  constructor(private input:HTMLCanvasElement){
    this.overlay.setAttribute('aria-hidden','true')
    this.overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none'
    input.addEventListener('webglcontextlost',()=>this.hide())
  }
  private hide(){
    this.active=false
    this.overlay.style.display='none'
  }
  private fallback=()=>{
    if(this.disabled)return
    this.disabled=true
    this.hide()
    this.overlay.remove()
    this.context?.unconfigure()
    this.source?.destroy()
    this.params?.destroy()
    this.device?.destroy()
  }
  private async start(){
    this.starting=true
    const gpu=navigator.gpu
    if(!gpu)return this.fallback()
    const adapter=await gpu.requestAdapter({powerPreference:'high-performance'})
    if(!adapter)return this.fallback()
    const device=this.device=await adapter.requestDevice()
    device.lost.then(this.fallback)
    device.addEventListener('uncapturederror',this.fallback)
    const context=this.overlay.getContext('webgpu')
    if(!context)return this.fallback()
    const format=gpu.getPreferredCanvasFormat()
    const module=device.createShaderModule({code:shader,label:'Costa Vela · color'})
    const pipeline=await device.createRenderPipelineAsync({
      layout:'auto',vertex:{module,entryPoint:'screen'},
      fragment:{module,entryPoint:'film',targets:[{format}]}
    })
    if(this.disabled)return
    context.configure({device,format,alphaMode:'premultiplied'})
    this.params=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    this.context=context
    this.pipeline=pipeline
    const parent=this.input.parentElement||document.getElementById('scene')
    if(!parent)return this.fallback()
    parent.appendChild(this.overlay)
  }
  private resize(w:number,h:number){
    const gpu=this.device!
    this.overlay.width=w
    this.overlay.height=h
    this.source?.destroy()
    this.source=gpu.createTexture({
      size:[w,h,1],format:'rgba8unorm',
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT
    })
    this.group=gpu.createBindGroup({layout:this.pipeline!.getBindGroupLayout(0),entries:[
      {binding:0,resource:this.source.createView()},
      {binding:1,resource:gpu.createSampler({minFilter:'linear',magFilter:'linear'})},
      {binding:2,resource:{buffer:this.params!}}
    ]})
  }
  draw(active:boolean,night:number,rain:number,time:number){
    if(this.disabled)return
    if(!active){if(this.active)this.hide();return}
    this.active=true
    if(!this.starting){void this.start().catch(this.fallback);return}
    const device=this.device
    const {width:w,height:h}=this.input
    if(!device||!this.pipeline||!this.context||!this.params||!w||!h)return
    if(w>device.limits.maxTextureDimension2D||h>device.limits.maxTextureDimension2D)return this.hide()
    try{
      const verify=!this.verified&&!this.pending
      if(verify)device.pushErrorScope('validation')
      if(!this.source||this.overlay.width!==w||this.overlay.height!==h)this.resize(w,h)
      this.data[0]=night
      this.data[1]=rain
      this.data[2]=time
      device.queue.writeBuffer(this.params,0,this.data)
      device.queue.copyExternalImageToTexture({source:this.input},{texture:this.source!},[w,h])
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginRenderPass({colorAttachments:[{
        view:this.context.getCurrentTexture().createView(),
        clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'
      }]})
      pass.setPipeline(this.pipeline)
      pass.setBindGroup(0,this.group!)
      pass.draw(3)
      pass.end()
      device.queue.submit([encoder.finish()])
      if(verify){
        this.pending=true
        Promise.all([device.popErrorScope(),device.queue.onSubmittedWorkDone()]).then(([err])=>{
          if(err)return this.fallback()
          this.verified=true
        }).catch(this.fallback)
      }
      if(this.verified&&this.overlay.style.display==='none')this.overlay.style.display='block'
    }catch{this.fallback()}
  }
  dispose(){this.fallback()}
}
