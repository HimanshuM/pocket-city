/* Full-face shell shared by the worn helmet and the parked bike batch.
   Rings run from the neck opening to the crown. The chin projects
   forward and the sides of the visor sweep back to the two pivots. */
function riderHelmet(B,white=0xebecea,accent=0xe75d2c){
  const trim=0x181f28;
  // height, half width, front and back depths
  const profile=[
    [1.525,.113,.158,.098],[1.542,.125,.184,.115],[1.56,.131,.198,.132],
    [1.614,.144,.203,.153],[1.628,.146,.195,.156],[1.638,.148,.196,.159],
    [1.685,.151,.193,.165],[1.706,.15,.188,.165],[1.724,.149,.181,.163],
    [1.742,.148,.17,.161],[1.754,.145,.161,.156],[1.798,.129,.133,.139],
    [1.835,.095,.091,.105],[1.855,.056,.05,.067],[1.863,0,0,0]
  ];
  const n=28,step=2*Math.PI/n;
  function vertex(i,j){
    const [y,w,f,r]=profile[i],a=j*step,s=Math.sin(a),c=Math.cos(a);
    const prev=profile[Math.max(0,i-1)],next=profile[Math.min(i+1,profile.length-1)];
    const dy=next[0]-prev[0],slope=(prev[1]-next[1])/dy;
    const k=1/Math.hypot(1,slope);
    const rim=i<5 ? .034*(1-c)*(1-i/5) : 0;
    return [s*w,y+rim+.008,c*(c>0?-f:-r)+.012,s*k,slope*k,-c*k,1];
  }
  // Index each colour separately so the parked batch can reuse vertices
  // around the rings without blending the edges of the visor and trim.
  const pieces=new Map();
  function piece(col){
    if(!pieces.has(col))pieces.set(col,{vertices:[],indices:[],lookup:new Map()});
    return pieces.get(col);
  }
  function corner(part,i,j){
    const key=i*n+(j+n)%n;
    if(!part.lookup.has(key)){
      part.lookup.set(key,part.vertices.length/7);
      part.vertices.push(...vertex(i,j));
    }
    return part.lookup.get(key);
  }
  const base=piece(trim);
  base.vertices.push(0,1.533,.012,0,-1,0,1);
  const visor=[trim,0x142537,0x21384d,0x49687d,0x1c3349,trim];
  for(let i=0;i<profile.length-1;i++)for(let j=-n/2;j<n/2;j++){
    const sector=Math.abs(j+.5);
    let col=i===0?trim:i===1?accent:white;
    if(i>=4&&i<=9&&sector<6)col=visor[i-4];
    else if(i===10&&sector<6)col=trim;
    else if(i>=3&&i<11&&sector>=7&&sector<8)col=accent;
    else if(i===2&&sector<1||i===11&&sector>=1&&sector<2)col=trim;
    const part=piece(col);
    const a=corner(part,i,j),b=corner(part,i+1,j);
    const c=corner(part,i+1,j+1),d=corner(part,i,j+1);
    if(!i)base.indices.push(0,a,d);
    if(i<profile.length-2)part.indices.push(a,b,c);
    part.indices.push(a,c,d);
  }
  for(const [col,p] of pieces)B._emit(p.vertices,p.indices,col);
  for(const s of [-1,1]){
    B.tube(s*.145,1.703,-.009,s*.154,1.703,-.009,.03,.028,trim,12,{top:true});
    B.tube(s*.154,1.703,-.009,s*.156,1.703,-.009,.014,.013,0x87929a,10,{top:true});
  }
}
export {riderHelmet};
