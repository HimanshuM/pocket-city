// Run against npm run dev. Freeze simulation between frames, keeping the real render passes.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
const [label='after',filter='.*']=process.argv.slice(2);
const dir='screenshots/fidelity/'+label;
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:960,height:540}});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());if(['error','warning'].includes(m.type())&&!/GPU stall|font|ERR_BLOCKED/.test(m.text()))console.log(m.text().slice(0,600));});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    localStorage.setItem('pocketCity.settings',JSON.stringify({preset:'medium'}));
    Date.now=()=>1800000000000;
    let s=125;
    Math.random=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(f!==window.loop||!window.pocketCity?.ready)f(t);});
  });
  const url=new URL(process.env.GAME_URL||'http://localhost:8000');
  url.searchParams.set('world',process.env.WORLD||'new');
  url.searchParams.set('visuals',process.env.VISUALS||(label==='before'?'original':'all'));
  await page.goto(url.href);
  await page.waitForFunction(()=>window.pocketCity?.ready&&window.loop,null,{timeout:150000});
  const report=await page.evaluate(async()=>{
    const ready=performance.now();
    await window.visualAssets?.ready;
    if(window.visualAssets?.failures.length)throw Error(visualAssets.failures.join(', '));
    const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
    setRain(false);setFog(false);
    renderer.info.autoReset=false;
    return {world:pocketCity.world,ready,assets:performance.now(),gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),views:{}};
  });
  console.log(report);
  const closeups=process.env.CLOSEUPS?['grove','palm','shop']:[];
  if(process.env.BIKES)closeups.push('showcase');
  if(process.env.INTERIORS)closeups.push('cafe','books','bakery');
  if(process.env.OUTDOORS)closeups.push('arrival','circle',...(process.env.HIKE?[]:['trail']));
  if(process.env.HIKE)closeups.push('trailhead','footpath','bend','crossing','ridge','verge','trail');
  if(process.env.LIGHT)closeups.push('sunset','twilight','afterdark');
  if(process.env.OCEAN)closeups.push('strait','beach','surf','headland','offshore');
  if(process.env.COAST)closeups.push('bluff','shingle','cave','dunes','strand','tideline');
  if(process.env.MARINA)closeups.push('marina','gatehouse','walkway','berths','speedboat','cockpit','dinghy','jetski','pier','moorings');
  if(process.env.RESORT)closeups.push('parasols','lifeguard','bar','sundown','court','sunbeds','towels','sandcastle','seafront','azure');
  if(process.env.ACCESS)closeups.push('approachway','crosswalk','crescent','covegate','baygate','lagoonwalk','covewalk');
  if(process.env.HOMES)closeups.push('gardens','patio','lane','sidewall','border','palmrow','hillside','porch','evening');
  if(process.env.SERVICE)closeups.push('deliveries','bread','workshop','flowers','shutter','flatdeck','pitches','quay','closing');
  if(process.env.CONTACT)closeups.push('kerbStep','passing','slopeStep');
  if(process.env.PAVEMENT)closeups.push('walkwayEast','kerbstone','zebra','flowerpot','shopwalk','duskWalk');
  if(process.env.PEOPLE)closeups.push('locals','friends','promenade','neighbours','distance');
  if(process.env.BEACON)closeups.push('point','approach','keeper','entrance','spiral','lantern','gallery','sweep','bank');
  if(process.env.RUINS)closeups.push('ruins','gate','well','keep','crypt','grotto','passage');
  if(process.env.PEAK)closeups.push('landing','descent','crest','cairn');
  for(const name of ['harbour','islands','market','portrait','player','crowd','car','front','lamp','jungle','summit','farm','crops',...closeups].filter(n=>new RegExp(filter).test(n))){
    const {png,...view}=await page.evaluate(({name,samples,ocean,settlePlants})=>{
      const e=RD_EDGES.find(e=>e.name==='Market Street'),q=edgeAt(e,58);
      let x=q.x+q.nx*5,z=q.z+q.nz*5,eye=[-3,2.5,6],target=[-6,1,-15],fov=57;
      if(name==='harbour'){x=13960;z=-1760;eye=[-92,103,86];target=[32,0,-36];}
      if(name==='islands'){x=13950;z=-1900;eye=[90,260,120];target=[140,0,-780];}
      if(name==='summit'){x=MOUNT.px;z=MOUNT.pz;eye=[0,9,0];target=[-440,-185,760];fov=47;}
      if(name==='strait'){x=14500;z=-3050;eye=[-55,117,98];target=[-287,-35,-432];fov=53;}
      if(name==='beach'){x=14250;z=-900;eye=[17,12,33];target=[-68,-6,-6];fov=60;}
      if(name==='surf'){x=14250;z=-900;eye=[-5,2,-3];target=[-16,.3,8];fov=63;}
      if(name==='headland'){x=14900;z=-2990;eye=[165,58,-220];target=[-189,4,125];fov=48;}
      if(name==='bluff'||name==='shingle'||name==='cave'){
        const u=name==='cave'?-185:name==='bluff'?60:110;
        const v=footV(u);
        [x,z]=caW(u,v+4);
        const offset=(a,b,h)=>{const [p,q]=caW(u+a,v+b);return [p-x,h,q-z];};
        if(name==='bluff'){eye=offset(-27,67,11);target=offset(20,-4,13);fov=50;}
        if(name==='shingle'){eye=offset(0,4,1.75);target=offset(-21,1,4);fov=68;}
        if(name==='cave'){eye=offset(2,16,2.2);target=offset(0,0,2);fov=58;}
      }
      if(name==='dunes'){x=14250;z=-920;eye=[5,1.55,-5];target=[-12,1,5];fov=62;}
      if(name==='strand'){x=14250;z=-908;eye=[2,1.7,3];target=[-25,1.3,-6];fov=65;}
      if(name==='tideline'){x=14250;z=-910;eye=[-7,1,1];target=[-10,.05,-1];fov=59;}
      if(name==='offshore'){x=MOUNT.px;z=MOUNT.pz;eye=[0,4,0];target=[-855,-80,326];fov=17;}
      if(name==='sunset'||name==='twilight'){
        x=MOUNT.px;z=MOUNT.pz;eye=[0,3,0];target=[-620,-116,365];fov=56;
      }
      if(name==='jungle'){x=MOUNT.x-MOUNT.fx*250;z=MOUNT.z-MOUNT.fz*250;eye=[0,1.7,0];target=[-5,3,8];fov=72;}
      if(['landing','descent','crest','cairn'].includes(name)){
        const T=trailPlan(),B=T.bridge,n=T.pts.length;
        const i={landing:B.j+2,descent:B.i+3,crest:n-9,cairn:n-4}[name];
        const j=i+(name==='crest'?5:name==='cairn'?3:-5),[a,b]=T.pts[j];
        [x,z]=T.pts[i];
        eye=[0,1.64,0];target=[a-x,T.y[j]-T.y[i]+.48,b-z];fov=68;
      }
      if(name==='shop'){
        const distance=b=>Math.hypot(b.x-q.x,b.z-q.z);
        const b=TW_BLD.filter(b=>b.shop&&b.road===e.name).sort((a,b)=>distance(a)-distance(b))[0];
        x=b.x+b.s*(b.d/2+1);z=b.z+b.c*(b.d/2+1);
        eye=[b.c*3+b.s*5,1.65,-b.s*3+b.c*5];target=[-b.s,2,-b.c];fov=53;
      }
      if(name==='arrival'){
        x=V2_START.x;z=V2_START.z;eye=[.5,2.35,3.55];target=[.5,1.1,-8];fov=62;
      }
      if(name==='circle'){
        const n=Object.values(RD_NODES).find(n=>n.kind==='rb');
        x=n.x;z=n.z;eye=[-21,2.4,7];target=[0,3.6,0];fov=57;
      }
      if(name==='trail'){
        x=MOUNT.x-MOUNT.fx*211;z=MOUNT.z-MOUNT.fz*211;
        eye=[0,1.65,0];target=[5,2.5,8];fov=69;
      }
      if(['trailhead','footpath','bend','crossing','ridge','verge'].includes(name)){
        const T=trailPlan(),n=T.pts.length;
        const i={trailhead:0,footpath:Math.floor(n*.22),bend:Math.floor(n*.55),
          crossing:T.bridge?.i-2,ridge:n-26,verge:Math.floor(n*.38)}[name];
        const j=i+4,[a,b]=T.pts[j];
        [x,z]=T.pts[i];
        const low=name==='verge';
        eye=[0,low?.78:1.62,0];target=[a-x,T.y[j]-T.y[i]+(low?-1.28:.06),b-z];fov=68;
        if(name==='trailhead'){
          x-=T.pad.nx*3;z-=T.pad.nz*3;
          target=[a-x,1,b-z];
        }
      }
      if(['cafe','books','bakery'].includes(name)){
        const b=TW_BLD.filter(b=>b.shop?.[0]===name.toUpperCase()).sort((a,b)=>b.w-a.w)[0];
        const {id,uc,vc,dx}=shopPlan(b);
        const local=(u,h,v)=>[u*b.c+v*b.s,h,-u*b.s+v*b.c];
        x=b.x;z=b.z;
        eye=local(name==='books'?dx*.6:uc+(dx>0?1:-1)*1.26,1.58,
          name==='bakery'?vc+3.2:Math.min(id-.55,vc+6.45));
        target=local(uc,1.32,vc-.4);fov=name==='bakery'?64:59;
      }
      if(name==='palm'||name==='grove'){
        x=MOUNT.x-MOUNT.fx*250;z=MOUNT.z-MOUNT.fz*250;
        camera.position.set(x,groundY(x,z)+1.7,z);
        updateForest(0);
        while(!FO.done)updateForest(.05);
        const palm=name==='palm',A=palm?FO.T:FO.U,k=palm?4:7;
        let at=-1,best=Infinity;
        for(let i=0;i<A.length;i+=7){
          if(A[i+5]!==k||A[i+6]>(palm?.72:.45))continue;
          const dist=Math.hypot(x-A[i],z-A[i+2]);
          if(dist>=best)continue;
          // Avoid looking through a second crown or a close shrub.
          const {T,U}=FO;
          let clear=true;
          for(let j=0;j<T.length;j+=7){
            if((palm&&i===j)||T[j+6]>.72)continue;
            if(Math.hypot(T[j]-A[i],T[j+2]-A[i+2])<(palm?8:2.8)){clear=false;break;}
          }
          if(!palm&&clear)for(let j=0;j<U.length;j+=7){
            if(i!==j&&U[j+6]<.45&&Math.hypot(U[j]-A[i]-.45,U[j+2]-A[i+2]+.8)<2.45){clear=false;break;}
          }
          if(clear){best=dist;at=i;}
        }
        if(at<0)throw Error('Missing forest subject');
        x=A[at];z=A[at+2];
        const scale=A[at+3];
        eye=palm?[5,12.6*scale,-6]:[.9,1.05,-1.6];
        target=[0,(palm?11.4:.55)*scale,0];fov=palm?55:52;
      }
      if(name==='farm'||name==='crops'){
        if(!NWW.ready)throw Error('Farm needs world=new');
        outer:for(x=-8000;x<30000;x+=150)for(z=-27000;z<0;z+=150)
          if([[0,0],[200,0],[-200,0],[0,200],[0,-200]].every(([a,b])=>nwCover(x+a,z+b)==='farm')&&['wheat','barley'].includes(nwField(x,z).crop)&&nwField(x,z).edge>16&&Math.abs(nwH(x,z)-nwH(x-20,z-40))<3)break outer;
        eye=name==='farm'?[64,65,79]:[0,1.3,0];target=[-25,0,-45];
      }
      if(name==='portrait'){eye=[0.36,1.63,-1.06];target=[0,1.53,0];fov=36;}
      if(name==='player'){eye=[-1.8,1.28,-2.6];target=[0,.94,0];fov=38;}
      if(name==='car'){[x,z]=V2_START.car;eye=[3.7,1.42,-4.7];target=[0,.65,0];fov=38;}
      if(name==='showcase'){
        x=q.x+q.nx*2.65;z=q.z+q.nz*2.65;
        eye=[-5.45*q.nx,1.39,-5.45*q.nz];target=[0,.68,0];fov=37;
      }
      if(name==='front'){eye=[-7,2,5];target=[4,4,-3];}
      if(name==='lamp'){const l=edgeAt(e,60);x=l.x-l.nx*4.05;z=l.z-l.nz*4.05;eye=[4,4,-4];target=[0,4.5,0];}
      if(name==='crowd'){eye=[-3,1.3,-2];target=[0,1.05,0];fov=38;}
      const streetCast={
        locals:[3,4,5],friends:[8,7,6],promenade:[15,17,10],
        neighbours:[18,23,19],distance:[4,7,3,2,0,5,11,12,16]
      }[name];
      if(streetCast){
        const A=edgeAt(e,51);
        x=A.x-A.nx*5.12;z=A.z-A.nz*5.12;
        const far=name==='distance',close=name==='friends'||name==='neighbours';
        eye=[A.nx*(far?12:3.8),close?1.58:1.31,A.nz*(far?12:3.8)];
        target=[0,close?1.42:.98,0];fov=far?28:close?24:34;
      }
      // Fixed positions in castle metres, including the actual floor below the keep.
      const castle={
        ruins:[-39,-54,23,2,2,3,53],
        gate:[5,-40,1.65,0,-24,4.1,61],
        well:[-8,16,1.6,1,8,2,66],
        keep:[1,3,1.65,-4,-7,1.6,72],
        crypt:[-7.6,11,1.55,0,11.5,1.3,72],
        grotto:[-184.8,CA_UG.vM+1.7,1.45,-185,CA_UG.vM-6,1.4,74],
        passage:[-12,11,1.5,-24,11,.2,65]
      }[name];
      let floor;
      if(castle){
        const [u,v,h,tu,tv,th,angle]=castle;
        [x,z]=caW(u,v);
        const [tx,tz]=caW(tu,tv);
        floor=['crypt','grotto','passage'].includes(name)?ugAt(u,v).y:CAH;
        eye=[0,h,0];target=[tx-x,th,tz-z];fov=angle;
      }
      const beacon={
        point:[57,46,11,-4,0,5,43],
        approach:[-32,6,2,-6,0,8,55],
        keeper:[-6,-3,1.7,-14,2,1.9,54],
        entrance:[-9,2,1.65,-3,0,1.85,60],
        spiral:[-2.6,0,1.95,.3,-1,2.3,72],
        lantern:[-1.8,.56,21.52,0,0,21.33,68],
        gallery:[-10,-8,21.8,0,0,21.3,39],
        sweep:[-38,-25,12,0,0,16,42],
        bank:[24,-26,2,0,0,7,58]
      }[name];
      if(beacon){
        const [u,v,h,tu,tv,th,angle]=beacon;
        x=LIGHT.x;z=LIGHT.z;
        camera.position.set(x,35,z);updateLight(0);
        floor=LIGHT.y0;
        eye=[u,h,v];target=[tu,th,tv];fov=angle;
      }
      // Offsets from the pontoon's west edge, except at the beach gate.
      const dock={
        marina:[-37,36,22,3,1,0,52],
        gatehouse:[7,1.8,1.63,-2,0,1.7,49],
        walkway:[27,-.65,1.55,-1,0,1.1,61],
        berths:[-1.4,-6,1.68,-4.5,-14,.42,58],
        speedboat:[-10.6,-18.2,1.5,-4.4,-14,.21,44],
        cockpit:[-.45,-16.6,2.2,-4.7,-14,.32,54],
        dinghy:[-5,-6.4,1.47,-3.5,-10.4,-.09,53],
        jetski:[-.85,34.1,1.05,1.5,31,-.1,45],
        pier:[9,9,.47,6,0,.42,49],
        moorings:[-15,21,3,-1,11,.9,54]
      }[name];
      if(dock){
        if(!MARINA.built)buildMarina();
        const [u,v,h,tu,tv,th,angle]=dock;
        x=name==='gatehouse'?MARINA.x0:MARINA.XW;z=MARINA.zc;floor=MARINA.MY;
        eye=[u,h,v];target=[tu,th,tv];fov=angle;
      }
      const resort={
        parasols:['town','loungers',3,-16,-9,5,5,0,1,49],
        lifeguard:['town','tower',0,3,-6,1.6,0,0,2.38,52],
        bar:['town','bar',0,-3,-6.5,1.6,0,-.7,1.84,50],
        sundown:['cove','bar',0,3.5,-6,1.62,0,-1,1.8,51],
        court:['town','court',0,8,-6,1.8,-1,.4,1.5,56],
        sunbeds:['cove','loungers',1,-2.2,-3.4,1.36,.27,0,1.18,48],
        towels:['az-lagoon','towels',2,2.7,-3.4,1.48,.45,0,1.05,48],
        sandcastle:['town','castle',0,1.48,-1.83,.79,0,0,.37,43],
        seafront:['cove','hotel',0,10,-26,10,0,6,10,51],
        azure:['az-bay','loungers',2,14,-13,5,-5,9,1.6,50]
      }[name];
      if(resort){
        beachLayout();
        const [site,type,index,u,v,h,tu,tv,th,angle]=resort;
        const it=type==='hotel'?HOTEL:BEACH.items.filter(i=>i.beach.id===site&&i.t===type)[index];
        if(it===HOTEL){[x,z]=htW(0,-16);floor=HOTEL.HY;}
        else{x=it.x;z=it.z;floor=v2H(x,z);}
        const c=Math.cos(it.h),s=Math.sin(it.h),offset=(a,b,height)=>[a*c+b*s,height,-a*s+b*c];
        eye=offset(u,v,h);target=offset(tu,tv,th);fov=angle;
      }
      const access={
        approachway:['town',13745,-1953,1.7,13687,-1954,1.2,58],
        crosswalk:['town',13681,-1831,1.64,13730,-1826,1.1,59],
        crescent:['town',13721,-1878,44,13692,-1889,0,62],
        covegate:['hotel',-26,-30,1.7,-17,-72,1.4,58],
        baygate:['bay',-34,-72,1.65,-30,-113,1.28,58],
        lagoonwalk:['lagoon',-35,-118,1.75,-43,-90,1.4,55],
        covewalk:['cove',19,-60,1.62,18,-87,1.2,58]
      }[name];
      if(access){
        const [site,a,b,h,tu,tv,th,angle]=access;
        const at=site==='town'?((u,v)=>[u,v]):site==='hotel'?htW:azW.bind(null,AZ_SITES.find(s=>s.id===site));
        [x,z]=at(a,b);
        const [tx,tz]=at(tu,tv);
        floor=v2Drawn(x,z);eye=[0,h,0];target=[tx-x,v2Drawn(tx,tz)+th-floor,tz-z];fov=angle;
      }
      // Camera and aim along Market Street, across it, and above the pavement.
      const zebra=TW_ZEB.find(c=>c.E===e);
      let bootHeading;
      if(name==='kerbStep'||name==='slopeStep'){
        let nx,nz;
        if(name==='kerbStep'){
          const a=edgeAt(e,56);
          nx=a.nx;nz=a.nz;
          x=a.x+nx*(RD_HW+.018);z=a.z+nz*(RD_HW+.018);
        }else{
          const T=trailPlan();
          let steep=0;
          // Stand between timber water bars, away from the trail's bends.
          for(let i=20;i<T.pts.length-20;i++){
            const [u,v]=T.pts[i],[r,s]=T.pts[i+1];
            const a=u+(r-u)*.25,b=v+(s-v)*.25;
            const gx=groundY(a+.22,b)-groundY(a-.22,b);
            const gz=groundY(a,b+.22)-groundY(a,b-.22);
            const g=Math.hypot(gx,gz);
            if(g>steep&&g<.15){x=a;z=b;nx=gx/g;nz=gz/g;steep=g;}
          }
        }
        bootHeading=Math.atan2(-nz,nx);
        eye=[nz*1.24-.38*nx,.37,-nx*1.24-.38*nz];target=[0,.14,0];fov=27;
        if(name==='kerbStep'){target[1]=.045;fov=34;}
      }
      if(name==='passing'){
        const a=edgeAt(e,51);
        x=a.x-a.nx*5.12;z=a.z-a.nz*5.12;
        eye=[a.nz*3.75+a.nx*1.28,1.42,-a.nx*3.75+a.nz*1.28];target=[0,1,0];fov=35;
      }
      const marketView={
        walkwayEast:[54,5.16,1.58,66,4.32,1.24,68],
        kerbstone:[56,2.85,.62,58,4.1,.23,66],
        zebra:[zebra?.s-3.2,5.6,1.64,zebra?.s+.65,2.7,.2,61],
        flowerpot:[50,-1.7,1.35,46,-4.26,.78,53],
        shopwalk:[66,-5.1,1.62,51,-4.9,1.03,65],
        duskWalk:[47,1,1.7,62,4.8,1.53,58]
      }[name];
      if(marketView){
        const [a,u,h,b,v,th,angle]=marketView,A=edgeAt(e,a),B=edgeAt(e,b);
        x=A.x+A.nx*u;z=A.z+A.nz*u;floor=A.y+RD_Y+PV_H;
        eye=[0,h,0];target=[B.x+B.nx*v-x,B.y-A.y+th,B.z+B.nz*v-z];fov=angle;
      }
      // Offsets along the house and out from its rear wall, in metres.
      const service={
        deliveries:[218,-10,14,3.6,5,1,2.7,58],
        bread:[218,1.5,6.1,1.68,0,0,1.85,62],
        workshop:[385,5,9.5,1.68,-1,0,1.8,55],
        flowers:[9,-3,7,1.72,1,0,1.7,61],
        shutter:[328,1,5,1.54,0,0,1.7,63],
        flatdeck:[323,7,4,20.5,0,-4.8,14.65,60],
        pitches:[219,15,10,19,-6,-7,8.5,53],
        quay:[264,14,16,6,-9,1,2,58],
        closing:[275,-4,9,1.75,1,0,2,54]
      }[name];
      const home=service||{
        gardens:[91,-14,24,10,7,2,1.4,56],
        patio:[91,-1,11.5,1.72,-.5,0,2.55,59],
        lane:[235,8,-14,1.7,6,4,1.9,62],
        sidewall:[181,-12,-1,1.75,-5,-5,3.2,69],
        border:[425,-7,9,1.7,3,3,1.25,57],
        palmrow:[324,0,12,5,-10,2,2.4,63],
        hillside:[214,-6,14,2,3,1,2.85,60],
        porch:[262,-2,6,1.65,-1,0,1.85,64],
        evening:[75,8,13,2,-3,1,3,59]
      }[name];
      if(home){
        const [i,a,b,h,u,v,th,angle]=home,B=TW_BLD[i];
        if(!!B.shop!==!!service)throw Error('Unexpected building at '+i);
        const at=(p,q)=>[B.x+p*B.c-(q+B.d/2)*B.s,B.z-p*B.s-(q+B.d/2)*B.c];
        [x,z]=at(a,b);
        const [tx,tz]=at(u,v);
        floor=v2Drawn(x,z);eye=[0,h,0];target=[tx-x,B.y0+th-floor,tz-z];fov=angle;
      }
      pocketCity.goTo(x,z);
      const F=focus();
      for(let i=0;i<450;i++){updateStreaming(F);updateNwTown(F);if(NEW_WORLD)updateNwCity(F);if(streamReady(F)&&(!v2Keep(F)||V2_KEEP.tiles.every(([a,b])=>chunks.has(a+","+b)))&&i>=45)break;}
      const y=player.y=floor??groundY(x,z);
      player.h=0;player.man.g.position.set(x,y,z);player.man.g.rotation.set(0,0,0);
      standPose(player.man);
      player.man.g.visible=['market','portrait','player','arrival'].includes(name);
      if(bootHeading!==undefined){
        player.man.g.visible=true;player.man.g.rotation.y=bootHeading;
        player.man.striding=true;
      }
      camera.position.set(x+eye[0],y+eye[1],z+eye[2]);camera.lookAt(x+target[0],y+target[1],z+target[2]);
      camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
      const time={showcase:.56,duskWalk:.743,closing:.765,evening:.76,sundown:.756,moorings:.776,pier:.704,sweep:.78,gallery:.735,sunset:.712,twilight:.763,afterdark:.89}[name]??.41;
      setDayT(time);updateSky(0,F);updateWeather(0);updateClouds(0);
      if(resort||access){
        const now=performance.now;
        performance.now=()=>1500;
        try{updateHotel(0);for(let i=0;i<3;i++)updateBeach(.016);}finally{performance.now=now;}
      }
      if(dock){
        BOATS.forEach((b,i)=>b.t=.6+i*.78);
        updateBoats(0);
      }
      if(beacon){
        const now=performance.now;
        performance.now=()=>1500;
        try{updateLight(0);}finally{performance.now=now;}
      }
      if(castle||['headland','bluff','shingle','cave'].includes(name))updateCastle(0);
      if(name==='showcase'){
        // Stage three parked bikes at the kerb only for this capture.
        for(const [type,col,offset] of [['scooter',0x349583,-1.81],['motorbike',0x1965ad,0],['cruiser',0x872729,1.81]]){
          const bike=makeCar(col,type);
          placeCar(bike,x+q.nz*offset,z-q.nx*offset,Math.atan2(q.nx,q.nz)+.68);
          bike.src='free';freeCars.push(bike);
        }
      }
      updateCayTraffic(.016,F);updateTownFolk(.016);updateWheels(.016,F);
      if(['cafe','books','bakery'].includes(name)){
        updateShopFolk(1,camera.position.x,camera.position.z);
        updateUpstairs();
      }
      if(bootHeading!==undefined)drawCrowd(TF.crowd,[]);
      if(name==='slopeStep'){
        player.man.g.visible=false;
        const man=makePed(SHIRTS[2],PANTS[1],SKINS[2],HAIRS[0],6);
        man.g.position.set(x,y,z);man.g.rotation.y=bootHeading;standPose(man);
        drawCrowd(makeCrowd(1),[{man}]);
      }
      if(name==='passing'){
        const a=edgeAt(e,51);
        const cast=[-1,1].map((s,i)=>{
          const man=makePed(SHIRTS[i],PANTS[i],SKINS[i],HAIRS[i],i?3:6);
          const h=Math.atan2(-a.nz*s,a.nx*s);
          man.g.rotation.y=h;
          return {man,h,pose:'walk',v:1.25};
        });
        for(let j=0;j<=24;j++){
          for(const p of cast){
            p.x=x+(24-j)*.05*Math.sin(p.h);p.z=z+(24-j)*.05*Math.cos(p.h);
            p.y=groundY(p.x,p.z);
            p.man.g.position.set(p.x,p.y,p.z);
            animPerson(p.man,p.v,.04);
          }
          window.spaceWalkers?.(cast,.04);
        }
        drawCrowd(TF.crowd,cast);
      }
      if(name==='crowd'){
        const cast=[0xb35127,0x2e858f,0x836496].map((c,i)=>{
          const man=makePed(c,0x303c52,[0xcb8754,0x935933,0xe8b996][i],0x292025);
          const a=x+(i-1)*.33,b=z+(1-i)*.87;
          man.g.position.set(a,groundY(a,b),b);man.g.rotation.y=.86;standPose(man);return {man};
        });
        drawCrowd(TF.crowd,cast);
      }
      if(streetCast){
        const cast=streetCast.map((key,i)=>{
          const man=makePed(SHIRTS[key%SHIRTS.length],PANTS[key%PANTS.length],SKINS[key%SKINS.length],HAIRS[key%HAIRS.length],key);
          const a=edgeAt(e,51+(i-(streetCast.length-1)/2)*.92);
          const X=a.x-a.nx*5.12,Z=a.z-a.nz*5.12;
          man.g.position.set(X,groundY(X,Z),Z);
          man.g.rotation.y=Math.atan2(-a.nx,-a.nz)+(i%3-1)*.18;
          standPose(man);
          if(name==='promenade'){man.phase=1.7*i;animPerson(man,1.36,.12);}
          return {man};
        });
        drawCrowd(TF.crowd,cast);
      }
      for(let i=0;i<300;i++){
        updateGrass();
        if(_grNear.every(ch=>ch.gr?.a))break;
      }
      updateForest(0);
      if(['slopeStep','jungle','summit','trail','trailhead','footpath','bend','crossing','ridge','verge'].includes(name))while(!FO.done)updateForest(.05);
      for(let i=0;i<45;i++){updateFarTerrain(F);if(NEW_WORLD){updateNwFar(F);if(name==="farm"||name==="crops")updateNwPlants(.01);}}
      const key=Math.floor(x/CH)+','+Math.floor(z/CH)+',';
      for(let i=0;i<2500&&!terFarKey.startsWith(key);i++)updateFarTerrain(F);
      if(ocean){
        for(let i=0;i<2500;i++){
          updateNwFar(F);
          if(!NWF.queue.length&&!NWF.dirty.some(Boolean))break;
        }
        if(NWF.queue.length||NWF.dirty.some(Boolean))throw Error('Incomplete distant coastline');
      }
      if(settlePlants&&name==='farm'){
        // Forestry has a real-time work budget. Wait for the last instance
        // upload so a slow machine cannot change which hedges are present.
        const pending=()=>!NWP.idle||NWP.job||NWP.dirty||NWP.fjob;
        for(let i=0;i<4000&&pending();i++)updateNwPlants(.01);
        if(pending())throw Error('Incomplete farm vegetation');
      }
      updateShore(0,F);updateNightLights();updateWater(0,F);
      sky.position.copy(camera.position);stars.position.copy(camera.position);
      ground.position.set(Math.round(x/CH)*CH,0,Math.round(z/CH)*CH);
      const gl=renderer.getContext(),px=new Uint8Array(4),times=[];
      for(let i=0;i<=samples;i++){
        renderer.info.reset();const t=performance.now();
        renderFrame();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
        if(i)times.push(performance.now()-t);
      }
      // Measure soles against the actual path. The staged walker faces
      // diagonally downhill so a lost half-turn in the cloned rig is visible.
      let soleGap;
      if(name==='slopeStep'){
        let min=Infinity,max=-Infinity;
        scene.traverseVisible(o=>{
          if(o.material?.name!=='shoes'||player.man.visual.root.getObjectById(o.id))return;
          const bones=o.skeleton.bones,point=camera.position.clone();
          const pos=o.geometry.attributes.position;
          for(let i=0;i<pos.count;i++){
            if(pos.getY(i)>.015)continue;
            const left=pos.getX(i)<0;
            const ankle=bones.find(b=>b.name===(left?'ankleL':'ankleR'));
            point.fromBufferAttribute(pos,i);
            point.x+=left?.1:-.1;point.y-=.079;
            point.applyMatrix4(ankle.matrixWorld);
            const gap=point.y-groundY(point.x,point.z,y);
            min=Math.min(min,gap);max=Math.max(max,gap);
          }
        });
        soleGap=[min,max];
        if(!Number.isFinite(min))throw Error('Missing hiker');
      }
      const {calls,triangles}=renderer.info.render;
      const buffers=new Set();
      scene.traverseVisible(o=>{
        const geo=o.geometry;
        if(!geo)return;
        for(const a of [geo.index,...Object.values(geo.attributes),o.instanceMatrix,o.instanceColor])
          if(a?.array)buffers.add(a.array.buffer);
      });
      const visibleMeshBytes=[...buffers].reduce((total,b)=>total+b.byteLength,0);
      return {time,soleGap,eye:camera.position.toArray(),rotation:camera.quaternion.toArray(),fov,calls,triangles,...renderer.info.memory,visibleMeshBytes,times,png:canvas.toDataURL()};
    },{name,samples:Number(process.env.SAMPLES||3),ocean:!!process.env.OCEAN,settlePlants:!!process.env.SETTLE_PLANTS});
    console.log(name,view.calls,view.triangles,view.times.slice(0,3),view.eye);
    report.views[name]=view;
    writeFileSync(dir+'/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
    writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
  }
  if(errors.length)throw Error(errors.join(', '));
} finally {await browser.close();}
