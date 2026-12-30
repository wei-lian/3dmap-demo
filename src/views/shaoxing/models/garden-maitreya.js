// Shaoxing Cultural Heritage Bureau, 2024-05-07. Dimensions are local metres.
// https://sxwg.sx.gov.cn/art/2024/5/7/art_1651026_59015937.html
// Throne 1.91, seated body 13.74, head 4.87, hairline to chin 3.05,
// mouth 1.28 wide and knees 10.61 apart. Profiles inferred from the photograph.
export function maitreya({layer,local,face,tri,rod,carving,stone}) {
  const pi=Math.PI, tau=2*pi, {sin,cos,abs,sqrt}=Math
  const gold=0xe99c33, light=0xf0aa39, shade=0xaf5b14, saffron=0xd77e1d
  const ink=0x41251e, coral=0x9b371e
  const sides=[-1,1]
  function shell(rows,segments,point,color) {
    const rings=rows.map(row=>Array.from({length:segments},(_,i)=>point(row,i*tau/segments)))
    for(let i=0;i<segments;i++) {
      const j=(i+1)%segments
      for(let k=1;k<rows.length;k++) {
        const a=rings[k-1],b=rings[k]
        face(a[i],a[j],b[j],b[i],color)
      }
      if(i>0 && j) {
        const end=rings.at(-1),start=rings[0]
        tri(end[0],end[i],end[j],color)
        tri(start[0],start[j],start[i],color)
      }
    }
  }
  const curve=(n,fn,r,c)=>{
    for(let i=0;i<n;i++)rod(fn(i/n),fn((i+1)/n),r,c,r,6)
  }
  function lathe(rows,color,n=40){
    shell(rows,n,([y,w,d,z=0],a)=>[w*sin(a),y,z+d*cos(a)],color)
  }
  layer('贴金 · 莲座与跏趺',()=>{
    lathe([[0,5.7,3.72],[.19,5.7,3.72],[.35,5.26,3.48],[.48,5.26,3.48],
      [.65,4.96,3.25],[1,4.96,3.25],[1.13,5.22,3.58],[1.77,5.55,3.82],[1.91,5.49,3.81]],shade,64)
    for(let i=0;i<30;i++) {
      const a=tau*i/30
      local(5.25*sin(a),0,3.61*cos(a),-a,()=>{
        carving(0,1.46,.03,.58,.412,.39,gold)
        carving(0,1.47,.15,.42,.39,.334,light)
        carving(0,.76,-.24,.12,.12,.13,gold)
      })
    }
    lathe([[1.91,4.78,3.53],[2.13,5.05,3.6],[2.52,5.305,3.63],
      [2.84,5.305,3.58],[3.18,5.22,3.45],[3.45,4.89,3.3],
      [3.66,4.26,3.1],[3.94,3.11,2.46]],saffron,64)
    for (const s of sides) {
      for(let j=0;j<4;j++) curve(15,t=>[s*(.31+4.44*t),2.16+.18*j+.71*t*t,3.61*sqrt(1-((.31+4.44*t)/5.23)**2)],.055,gold)
      carving(s*1.46,3.49,2.52,1.76,.51,.69,gold)
    }
  })
  layer('贴金 · 衣纹',()=>{
    lathe([[3,3.4,2],[5,3.18,2.06],[7,2.82,1.92],[8.7,3.1,1.91],[9.63,3.13,1.78],
      [10.03,2.74,1.58],[10.29,1.62,1.38],[10.51,1.17,1.06],[11.42,1.1,.97]],gold)
    for(let j=0;j<3;j++) carving(0,10.54+j*.16,0,1.16,.114,1.1,light)
    for(let j=0;j<8;j++) curve(25,t=>{
      const a=(t-.5)*pi
      return [(1.17+j*.109)*sin(a),8.09-(1.29+j*.29)*cos(a)**.48,1.76+(.49+j*.037)*cos(a)]
    },.098,j%2?light:saffron)
    for(const s of sides) {
      // Layered silk folds follow a continuous sleeve from shoulder to lap.
      const rows=[
        [3.42,2.2,1.19,1.08,2.07],[3.92,2.56,1.28,1.23,1.95],[4.48,3.29,1.27,1.27,1.46],
        [5.03,3.62,1.11,1.32,1.11],[5.82,3.33,1.08,1.26,.77],[6.7,3.02,1.02,1.14,.52],
        [7.3,2.87,1.08,1.12,.42],[8.55,2.59,1.17,1.44,.2],[9.54,2.24,1.18,1.31,.11],
        [9.93,2.07,1.01,1.14,.11],[10.21,1.72,.55,.75,.11],[10.28,1.57,.21,.36,.11]]
      shell(rows,52,([y,x,w,d,z],a)=>{
        const drape=.085*sin(12*a+1.31*y)+.034*sin(17*a+1.21*y)
        return [x*s+(w+drape)*sin(a),y,z+(d+drape)*cos(a)]
      },gold)
      for(let j=0;j<6;j++)curve(22,t=>[
        s*(1.18+j*.21+(.02+j*.09)*sin(pi*t)),
        10.24-5.85*t-.13*j,1.02+.71*sin(t*pi*.83)+1.1*t*t-.042*j],.089,j%2?light:saffron)
      for(let j=0;j<6;j++) curve(16,t=>[
        s*(1.38+t*2.77),3.59+j*.52+.65*sin(t*pi)-.13*t,
        3.56-.91*t-.235*j-.66*t*t],.119,j%2?gold:light)
      // The palms overlap, thumbs touching at the axis of the body.
      carving(s*1.43,4.24,3.02,.62,.59,.63,light)
      carving(.44*s,4.15+.13*s,3.18,1.07,.25,.53,light)
      for(let i=0;i<4;i++) carving(.24*s,3.92+i*.117+.124*s,3.52+i*.027,.77,.115,.15,light)
      curve(9,t=>[s*(1.24-1.2*t),4.32+.31*sin(pi*t*.68),3.47+.18*t],.132,light)
    }
    carving(0,7.62,2.29,.29,.29,.17,light)
    for(let i=0;i<12;i++) carving(.39*cos(i*pi/6),7.62+.33*sin(i*pi/6),2.23,.105,.121,.086,light)
  })
  layer('贴金 · 弥勒面容',()=>{
    const chin=1.91+13.74-4.87
    // Squared jaw, wide forehead, shallow eye sockets and raised cheekbones.
    const rows=[[0,.72,1.19],[.17,1.13,1.41],[.46,1.39,1.5],[.92,1.51,1.54],
      [1.31,1.54,1.48],[1.73,1.57,1.5],[2.02,1.58,1.42],[2.3,1.58,1.5],
      [2.83,1.54,1.43],[3.05,1.51,1.42],[3.25,1.31,1.26],[3.5,.64,.7]]
    const square=x=>Math.sign(x)*abs(x)**.69
    shell(rows,64,([y,w,d],a)=>[w*square(sin(a)),chin+y,.31+d*square(cos(a))],light)
    for(const s of sides){
      carving(1.57*s,12.31,.25,.28,.99,.32,gold)
      carving(1.56*s,11.53,.28,.27,.47,.31,light)
      carving(1.72*s,12.5,.47,.138,.55,.116,shade)
      curve(12,t=>[s*(1.68+.14*sin(pi*t)),11.68+1.53*t,.49+.15*t],.079,light)
      const eye=t=>[s*(.27+.91*t),12.86+.08*t-.08*sin(pi*t),1.763-.265*t*t*t]
      curve(19,eye,.044,ink)
      curve(19,t=>{const [x,y,z]=eye(t);return [x,y+.094+.041*sin(t*pi),z-.015]},.073,gold)
      curve(19,t=>{const [x,y,z]=eye(t);return [1.11*x,y+.21+.28*sin(t*pi*.96),z-.062*t]},.072,0x61371f)
      carving(.207*s,12.29,1.929,.215,.127,.174,light)
      carving(.189*s,12.22,2.051,.093,.046,.058,shade)
    }
    lathe([[12.22,.065,.121,1.92],[12.29,.269,.23,1.93],[12.39,.251,.26,1.91],
      [12.67,.161,.2,1.8],[13.14,.135,.165,1.71],[13.36,.172,.132,1.67]],light,20)
    for(const j of [-1,0,1])curve(22,t=>{
      const u=2*t-1
      return [.64*u,11.77+.083*u*u+j*.076*(1-u*u)+.021*cos(3*pi*u),1.86+.083*(1-u*u)]
    },j===0?.031:.056,j===0?ink:coral)
    carving(0,13.42,1.86,.077,.077,.081,0xffe0a1)
  })
  layer('石雕 · 螺发肉髻',()=>{
    const blue=0x272850
    lathe([[13.83,1.64,1.62,.21],[14.13,1.61,1.56,.21],[14.58,1.22,1.29,.21],
      [14.84,.61,.81,.21],[15.37,.38,.44,.21],[15.65,.094,.11,.21]],blue)
    for(let row=0;row<8;row++){
      const n=36-row*3, w=1.61-.019*row*row
      for(let j=0;j<n;j++){
        const t=tau*(j+.5*(row%2))/n
        stone(w*sin(t),13.96+.19*row,.21+w*cos(t),.195,.208,.196,j%2?0x404a84:0x323665)
      }
    }
  })
}
