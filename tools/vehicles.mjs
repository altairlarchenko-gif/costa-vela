// Rebuild all runtime GLBs with Node 24. The meshoptimizer encoder is
// included via @types/three. No external model data required.
import fs from 'node:fs'
import path from 'node:path'
import meshoptimizer from 'meshoptimizer'
import {createVehicle,VEHICLES} from '../src/vehicles.ts'
const M=meshoptimizer.MeshoptEncoder
await M.ready
const dir=path.join(import.meta.dirname,'../public/assets/vehicles')
fs.mkdirSync(dir,{recursive:true})
const align=n=>(n+3)&~3
const u32=x=>{const b=Buffer.alloc(4);b.writeUInt32LE(x);return b}
function make(id){
  const model=createVehicle(id)
  const ext='EXT_meshopt_compression'
  const json={
    asset:{version:'2.0',generator:'Costa Vela Motorworks'},
    extensionsUsed:[ext],extensionsRequired:[ext],scene:0,
    scenes:[{name:VEHICLES[id].name,nodes:[],extras:{seat:model.seat.toArray()}}],
    nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[]
  }
  const blobs=[]
  let size=0,sourceSize=0
  function attr(data,stride,mode,type,minMax={},bits=0){
    const count=data.length/stride
    const src=bits?M.encodeFilterExp(data,count,stride*4,bits,'SharedComponent'):new Uint8Array(data.buffer)
    const byteStride=stride*data.BYTES_PER_ELEMENT
    const packed=M.encodeGltfBuffer(src,count,byteStride,mode)
    const view={
      buffer:1,byteOffset:sourceSize,byteLength:src.byteLength,
      target:mode==='TRIANGLES'?34963:34962,
      extensions:{[ext]:{
        mode,filter:bits?'EXPONENTIAL':'NONE',buffer:0,count,byteStride,
        byteOffset:size,byteLength:packed.byteLength
      }}
    }
    if(mode==='ATTRIBUTES')view.byteStride=byteStride
    const idx=json.bufferViews.push(view)-1
    blobs.push(Buffer.from(packed),Buffer.alloc(align(packed.byteLength)-packed.byteLength))
    size+=align(packed.byteLength)
    sourceSize+=align(src.byteLength)
    return json.accessors.push({bufferView:idx,componentType:data instanceof Uint16Array?5123:data instanceof Uint8Array?5121:5126,count,type,...minMax})-1
  }
  model.root.traverse(obj=>{
    if(!obj.isMesh)return
    const g=obj.geometry,m=obj.material,v=g.attributes
    g.computeBoundingBox()
    const attributes={
      POSITION:attr(v.position.array,3,'ATTRIBUTES','VEC3',{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()},18),
      NORMAL:attr(v.normal.array,3,'ATTRIBUTES','VEC3',{},13)
    }
    if(v.color) {
      const color=new Uint8Array(v.color.count*4)
      for(let i=0;i<v.color.count;i++){
        for(let j=0;j<3;j++)color[i*4+j]=Math.round(255*v.color.array[i*3+j])
        color[i*4+3]=255
      }
      attributes.COLOR_0=attr(color,4,'ATTRIBUTES','VEC4',{normalized:true})
    }
    const indices=attr(g.index.array,1,'TRIANGLES','SCALAR')
    const material=json.materials.push({
      name:obj.name.split('_')[1],doubleSided:true,alphaMode:m.transparent?'BLEND':'OPAQUE',
      pbrMetallicRoughness:{baseColorFactor:[...m.color.toArray().map(x=>Math.min(1,x)),m.opacity],metallicFactor:m.metalness??0,roughnessFactor:m.roughness??.3}
    })-1
    const mesh=json.meshes.push({name:obj.name,primitives:[{attributes,indices,material}]})-1
    json.scenes[0].nodes.push(json.nodes.push({mesh,name:obj.name,translation:obj.parent.position.toArray()})-1)
  })
  json.buffers=[{byteLength:size},{byteLength:sourceSize,extensions:{[ext]:{fallback:true}}}]
  const bytes=Buffer.from(JSON.stringify(json))
  const meta=Buffer.concat([bytes,Buffer.alloc(align(bytes.length)-bytes.length,32)])
  const out=Buffer.concat([Buffer.from('glTF'),u32(2),u32(28+meta.byteLength+size),u32(meta.byteLength),Buffer.from('JSON'),meta,u32(size),Buffer.from('BIN\0'),...blobs])
  fs.writeFileSync(path.join(dir,String(id).padStart(2,'0')+'.glb'),out)
  model.dispose()
}
for(let i=0;i<VEHICLES.length;i++)make(i)
