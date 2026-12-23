// Orthographic model sheets, no lens effects, cast shadows or perspective.
const {chromium}=require('playwright')
const launch=()=>chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||undefined,
  args:['--enable-unsafe-swiftshader','--disable-background-networking','--disable-extensions','--renderer-process-limit=2','--no-first-run']})
const base='http://127.0.0.1'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../../..')
const folder=path.join(root,'blender-workflow/caches/blue-guide/views')
fs.mkdirSync(folder,{recursive:true})
const scale=4,kind=process.argv[2]
assert.ok(kind==='one'||kind==='two')
;(async()=>{
  const browser=await launch()
  const errors=[]
  try{
    const p=await browser.newPage()
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1700))})
    const assets=['/node_modules/three/build/three.module.js','/node_modules/three/build/three.core.js',
      '/blender-workflow/caches/blue-guide/design.dat','/blender-workflow/caches/blue-guide/design.json']
    await p.route('**/*',r=>{
      const url=new URL(r.request().url())
      return url.origin===base && assets.includes(url.pathname)
        ? r.fulfill({path:path.join(root,url.pathname)}) : r.abort()
    })
    await p.route('**/qa/pattern',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0;background:white"></body>'}))
    await p.goto(base+'/qa/pattern')
    await p.evaluate(async()=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const src='/blender-workflow/caches/blue-guide/design.'
      const data=await (await fetch(src+'dat')).arrayBuffer(), meta=await(await fetch(src+'json')).json()
      const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false})
      r.setClearColor(0xffffff,1)
      const scene=new T.Scene()
      const v=`varying vec3 vNorm;
        varying vec3 tone;
        uniform float rim;
        void main(){
          vec4 camera=modelViewMatrix*vec4(position,1.);
          vNorm=normalize(normalMatrix*normal);
          tone=color;
          camera.xyz+=vNorm*rim;
          gl_Position=projectionMatrix*camera;
        }`
      const f=`varying vec3 vNorm;
        varying vec3 tone;
        uniform float rim;
        uniform float spec;
        void main(){
          vec3 n=normalize(vNorm);
          vec3 key=normalize(vec3(-.54,.77,.77));
          float k=dot(n,key);
          float glow=.68+.32*smoothstep(-.7,.82,k);
          float silk=pow(max(0.,dot(n,normalize(vec3(-.46,.91,.53)))),23.);
          float fresnel=pow(1.-clamp(n.z,0.,1.),3.);
          vec3 color=tone*mix(vec3(.61,.69,.863),vec3(1.041,1.026,1.02),glow);
          color+=spec*(.09*silk+.14*fresnel*max(.0,n.y)+.065*smoothstep(.8,1.,n.y));
          color=mix(color,color*vec3(.85,.89,.96),(1.-smoothstep(-.78,.23,k)));
          if(rim>.0)color=mix(tone*vec3(.25,.37,.59),vec3(.105,.239,.47),.29);
          gl_FragColor=vec4(color,1.);
        }`
      const mats=new Map()
      for(const [name,[group,finish,offset,count,idx]] of Object.entries(meta)){
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.BufferAttribute(new Float32Array(data,offset,count*3),3))
        g.setAttribute('color',new T.BufferAttribute(new Float32Array(data,offset+count*12,count*3),3))
        g.setIndex(new T.BufferAttribute(new Uint32Array(data,offset+24*count,idx),1))
        g.computeVertexNormals()
        const spec=({Marine:1.02,Silk:.89,Skin:.33,Eyes:.55,Frame:.61,Leather:.61,Glint:.86,Twill:.39})[finish]??.15
        const stroke=({Frame:.022,Skin:.084,Cotton:.101,Twill:.123,Silk:.073,Marine:.123,Leather:.111})[finish]
        for(const rim of stroke?[0,stroke]:[0]){
          const k=finish+'_'+rim
          if(!mats.has(k))mats.set(k,new T.ShaderMaterial({vertexShader:v,fragmentShader:f,
            uniforms:{rim:{value:rim},spec:{value:spec}},vertexColors:true,side:rim?T.BackSide:T.FrontSide}))
          const obj=new T.Mesh(g,mats.get(k));obj.name=name;obj.userData.group=group;scene.add(obj)
        }
      }
      window.draw=([angle,width,height,view,mid,exp='neutral'])=>{
        const w=view*width/height
        const off=angle===38?2.44:angle===-139?-2.44:0
        const cam=new T.OrthographicCamera(-w*.5+off,w*.5+off,view*.5,-view*.5,1,460)
        const rad=angle*Math.PI/180
        cam.position.set(220*Math.sin(rad),mid,220*Math.cos(rad))
        cam.lookAt(0,mid,0)
        scene.children.forEach(o=>o.visible=o.userData.group==='common'||exp===o.userData.group)
        r.setSize(width,height);r.render(scene,cam)
        return r.domElement.toDataURL('image/png').split(',')[1]
      }
    })
    const views=kind==='one'?[['01-front',0],['02-left',90],['03-back',180],['04-right',-90]]:
      [['05-three-quarter',38,540,109,45.95],['06-back-angle',-139,540,109,45.95],['07-portrait',0,426,75,58],['08-profile',90,426,75,58],
      ['09-neutral',0,375,64.5,62.5],['10-shut',0,375,64.5,62.5,'shut'],['11-happy',0,375,64.5,62.5,'happy'],['12-open',0,375,64.5,62.5,'open']]
    for(const [name,angle,height=540,view=101.25,mid=45.95,exp='neutral'] of views){
      const b64=await p.evaluate(o=>window.draw(o),[angle,396*scale,height*scale,view,mid,exp])
      fs.writeFileSync(path.join(folder,name+'.png'),Buffer.from(b64,'base64'))
      assert.deepEqual(errors,[])
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
