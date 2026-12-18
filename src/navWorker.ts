// Road graph in metres. Project the two positions onto actual street segments
// before looking for a path. This also handles a trip within a single block.
export {}
type Pt = {x:number,z:number}
type Node = Pt & { links:Node[], g:number, parent?:Node }
const nodes=new Map<string,Node>()
const edges:{a:Node,b:Node}[]=[]
const length=(a:Pt,b:Pt)=>Math.abs(a.x-b.x)+Math.abs(a.z-b.z)
function node(x:number,z:number) {
  const key=x+','+z
  let n=nodes.get(key)
  if(!n){n={x,z,links:[],g:Infinity};nodes.set(key,n)}
  return n
}
function segment(a:Node,b:Node){
  a.links.push(b)
  b.links.push(a)
  edges.push({a,b})
}
function grid(w:number,e:number,n:number,s:number){
  for(let x=w;x<=e;x+=120)for(let z=n;z<=s;z+=120){
    const a=node(x,z)
    if(x<e)segment(a,node(x+120,z))
    if(z<s)segment(a,node(x,z+120))
  }
}
grid(-2400,120,-2400,2400)
grid(480,720,-600,-360)
segment(node(120,-480),node(480,-480))
function snap(p:Pt){
  let best={index:0,dist:Infinity,x:0,z:0}
  for(let i=0;i<edges.length;i++){
    const {a,b}=edges[i]
    const x=Math.min(b.x,Math.max(a.x,p.x)),z=Math.min(b.z,Math.max(a.z,p.z))
    const dist=(x-p.x)**2+(z-p.z)**2
    if(dist<best.dist)best={index:i,dist,x,z}
  }
  return best
}
function route(from:Pt,to:Pt):Pt[]{
  if(length(from,to)<24)return []
  const src=snap(from),dest=snap(to)
  const start={x:src.x,z:src.z},end={x:dest.x,z:dest.z}
  if(src.index===dest.index)return [start,end]
  const a=edges[src.index],b=edges[dest.index]
  for(const n of nodes.values()){n.g=Infinity;n.parent=undefined}
  const todo=new Set<Node>([a.a,a.b])
  for(const n of todo)n.g=length(n,start)
  let finish:Node|undefined
  while(todo.size){
    let best=Infinity,cur=a.a
    for(const n of todo){
      const f=n.g+length(n,end)
      if(f<best){best=f;cur=n}
    }
    todo.delete(cur)
    if(cur===b.a||cur===b.b){finish=cur;break}
    for(const n of cur.links){
      const prev=cur.parent
      const turn=prev && prev.x!==n.x && prev.z!==n.z ? 8:0
      const g=cur.g+length(cur,n)+turn
      if(g<n.g){
        n.parent=cur
        n.g=g
        todo.add(n)
      }
    }
  }
  const path=[end]
  for(let n=finish;n;n=n.parent)path.push({x:n.x,z:n.z})
  path.push(start)
  return path.reverse()
}
self.onmessage=({data}:{data:{from:Pt,to:Pt,id:number}})=>{
  self.postMessage({id:data.id,path:route(data.from,data.to)})
}
