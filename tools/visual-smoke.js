// Compare the logical world and controls with and without optional GLBs.
// A Playwright route serves only the local build, including a simulated 404.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
const context=await browser.newContext({viewport:{width:480,height:270}});
async function run(visuals,missing=false){
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.slice(1);
    if(url.hostname!=='game.test'||!/^([\w-]+\.(html|js)|models\/\w+\.glb)$/.test(path))return route.abort();
    if(missing&&path.endsWith('.glb'))return route.fulfill({status:404});
    return route.fulfill({body:readFileSync('dist/'+path),contentType:path.endsWith('glb')?'model/gltf-binary':path.endsWith('js')?'application/javascript':'text/html'});
  });
  await page.addInitScript(missing=>{
    localStorage.clear();
    let seed=125;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    localStorage.setItem('pocketCity.settings','{"preset":"low"}');
    Date.now=()=>1800000000000;
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>missing?0:raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  },missing);
  await page.goto('http://game.test/index.html?world=old&visuals='+visuals);
  await page.waitForFunction(missing=>window.visualAssets&&(missing||pocketCity.ready),missing,{timeout:90000,polling:50});
  const result=await page.evaluate(async missing=>{
    await visualAssets.ready;
    const p=player,m=p.man,c=p.myCar;
    if(missing)return [!!m.visual,visualAssets.failures,m.head.layers.mask];
    if(visualAssets.failures.length)throw Error('Unexpected asset failure');
    const trace=[],input={x:0,y:1,run:false,jump:false};
    for(let i=0;i<90;i++){
      input.run=i>35;input.jump=i===12;input.x=i>45?.4:0;
      rigRest(m);walk(1/60,input);posePlayer(m,false);
      trace.push([p.x,p.y,p.z,p.h,p.vy]);
    }
    if(Math.max(...trace.map(t=>t[4]))<=0||p.vy!==0)throw Error('Jump or landing');
    const advance=()=>{
      for(let i=0;i<250&&p.board;i++){boardStep(.04);posePlayer(m,false,p.board?null:p.car,null,null,false,p.board);}
      if(p.board)throw Error('Boarding timed out');
    };
    pocketCity.goTo(c.obj.position.x-1.6,c.obj.position.z);
    if(!canBoard(c))throw Error('No driving seat');
    boardIn(c);advance();
    if(p.car!==c||canDriveView()!==!!m.visual)throw Error('Entry or driver view availability');
    boardOut();advance();
    if(p.car||m.g.parent!==scene||canDriveView())throw Error('Exit');
    setDayT(.41);saveGame();
    const save=loadGame();
    if(!save||save.v!==1)throw Error('Load');
    const lots=TW_BLD.map(b=>[b.x,b.z,b.w,b.d,b.door,b.shop?.[0]]);
    if(homeArt||serviceArt){
      // Each upright quad must end outside the window and its shutters.
      // Splitting a bay must also preserve the full original wall area.
      let walls=0;
      for(const b of TW_BLD){
        if(b.shop?!serviceArt:!homeArt)continue;
        const wall=new GB();
        townWalls(wall,b);
        let perimeter=0;
        for(let i=0;i<wall.p.length;i+=12){
          if(wall.n[i+1])continue;
          const span=Math.hypot(wall.p[i+3]-wall.p[i],wall.p[i+5]-wall.p[i+2]);
          const end=(wall.uv[i/3*2+2]*16)%4;
          if(!(span>0)||!(end<.61||end>3.39))throw Error('Cut window on '+b.road);
          perimeter+=span;
        }
        if(Math.abs(perimeter-2*(b.w+b.d))>1e-6)throw Error('Incomplete wall on '+b.road);
        walls++;
      }
      if(!walls)throw Error('Expected Harbour Town walls');
    }
    const solids=Array.from(chunks.values(),ch=>[ch.key,ch.boxes.map(box=>({...box}))]);
    for(const type of Object.keys(CAR_TYPES)){
      for(const geo of carGeo(type,0x334455))
        if(!geo.attributes.position.array.every(Number.isFinite))throw Error('Invalid '+type);
    }
    const cameraStart=[camera.position.x,camera.position.y,camera.position.z];
    // Start the rally before loop() advances a player or picks a landing
    // point from Math.random, which the model loaders also use for IDs.
    beachLayout();
    // A short last span at Lagoon used to space its posts by dividing by zero.
    const posts=[];
    azFence({b:(...args)=>posts.push(args),sol:()=>{}},{style:'tropic'},0,0,0,.7);
    if(posts.length!==5||!posts.flat().every(Number.isFinite))throw Error('Invalid short fence');
    const beach={
      layout:BEACH.items.map(i=>[i.beach.id,i.t,i.x,i.z,i.h,i.col,i.col2,i.para]),
      people:BEACH.ppl.map(q=>[q.beach.id,q.kind,q.x,q.z,q.h,q.th,q.back]),
      boxes:[],seats:[],rally:[]
    };
    for(const key of BEACH.tiles.keys()){
      const [a,b]=key.split(',').map(Number);
      const k={ox:(a+.5)*CH,oz:(b+.5)*CH,P:new GB(),G:new GB(),boxes:[]};
      beachDraw(k,a,b,(u,v)=>v2H(k.ox+u,k.oz+v));
      const limit=finishFittings(k.P);
      if(resortArt&&BEACH.tiles.get(key).some(i=>i.t==='bar')&&!(limit>0&&limit<k.P.i.length))
        throw Error('Missing distant bar or near fittings in '+key);
      for(const g of [k.P,k.G]){
        const n=g.p.length/3;
        if(g.n.length!==3*n||g.c.length!==3*n||g.uv.length!==2*n||
           ![g.p,g.n,g.c,g.uv].every(arr=>arr.every(Number.isFinite))||
           !g.i.every(i=>i>=0&&i<n))throw Error('Invalid beach geometry in '+key);
      }
      beach.boxes.push(...k.boxes);
      beach.seats.push(...(k.seats||[]));
    }
    if(!beach.seats.length||!beach.boxes.length)throw Error('Missing beach furniture');
    beach.pools=AZ_SITES.filter(site=>site.kind==='resort').map(site=>{
      const k={P:new GB(),boxes:[],seats:[]},kit=azKit(k,site,rng(site.seed));
      azParasol(kit,0,0,0x117c78);
      for(const dir of [-1,1])azLounger(kit,dir,0,dir);
      if(!k.P.p.every(Number.isFinite)||k.seats.length!==2)throw Error('Invalid pool seating');
      return [site.id,k.boxes,k.seats];
    });
    if(!HOTEL.built)hotelBuild();
    beach.hotel={boxes:HOTEL.static,seats:HOTEL.S.seats};
    const court=BEACH.items.find(i=>i.t==='court');
    camera.position.set(court.x,3,court.z);
    const random=Math.random;
    Math.random=rng(912);
    try{
      for(let i=0;i<90;i++){
        updateBeach(1/30);
        if(i%10===0)beach.rally.push([court.ball.to,...court.pl.map(q=>[q.x,q.z,q.h,q.jump])]);
      }
    }finally{Math.random=random;camera.position.set(...cameraStart);}
    if(!BEACH.ball?.visible||!beach.rally.some(([to])=>to!==2))throw Error('Inactive volleyball court');
    for(let i=0;i<2;i++)loop(performance.now()+i*16);
    // Exercise every shop, including narrow counters and cellar stairwells.
    // Compare the actual generated collision and seating records for each.
    const rooms=shops().map(B=>{
      const I=new GB(),GL=new GB(),P=new GB(),G=new GB();
      const out=shopDraw({hlamps:[]},B,P,G,I,GL);
      if(detailed('street'))shopDisplay(I,B,SH_DOOR);
      if(detailed('buildings'))shopFacade(P,G,B,SH_DOOR);
      for(const g of [I,GL,P,G]){
        if(g.p.length!==g.c.length||g.p.length!==g.n.length||g.p.length/3*2!==g.uv.length||
           !g.p.every(Number.isFinite)||!g.uv.every(Number.isFinite)||!g.c.every(Number.isFinite))
          throw Error('Invalid geometry in '+B.shop[0]);
      }
      return [B.shop[0],out,B.tables,B.ppl];
    });
    if(!rooms.length)throw Error('No shops tested');
    // Turn in place on Lone Peak. The renderer may trim ground cover behind
    // the camera, but tree placement and collisions must stay identical.
    const x=MOUNT.x-MOUNT.fx*250,z=MOUNT.z-MOUNT.fz*250;
    camera.position.set(x,groundY(x,z)+1.7,z);
    camera.fov=72;camera.updateProjectionMatrix();
    foMeshes();
    while(!FO.done)foBuild(performance.now()+100);
    const forest=[];
    for(const level of [0,1,2]){
      FO.lvl=level;
      const boxes=forestBoxes(x,z).slice();
      for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
        camera.lookAt(x+Math.sin(angle),camera.position.y,z+Math.cos(angle));
        foFill(x,z);
        if(!FO.nT||!FO.nF||(level===0&&FO.nU))throw Error('Invalid forest visibility');
        forest.push([FO.nT,FO.nF,boxes]);
        if(!detailed('vegetation')||!level)continue;
        const [fx,fz,cos]=foView(),visible=new Set();
        for(const {m} of FO_KINDS.slice(FO_NT)){
          const t=m.instanceMatrix.array;
          for(let i=0;i<m.count;i++)visible.add((t[16*i+12]+FO_OX)+','+(t[16*i+14]+FO_OZ));
        }
        const S=foShow(level),U=FO.U;
        for(let i=0;i<U.length;i+=7){
          const dx=U[i]-x,dz=U[i+2]-z,d=Math.hypot(dx,dz);
          if(d>S.ur||dx*fx+dz*fz<cos*d)continue;
          const extra=U[i+6]>S.u;
          if(extra&&(U[i+5]===8||U[i+6]>.91))continue;
          if(d>=(extra?21:S.ur)*(.6+.4*foHash(U[i+2],U[i])))continue;
          if(!visible.has(U[i]+','+U[i+2]))throw Error('Missing visible undergrowth');
        }
      }
    }
    // Directly build the island tiles too. The ordinary test starts away from
    // the island, so the initially streamed chunks don't exercise these props.
    const island=[],tested=new Set(),plants=detailed('vegetation')?gardenMaterial():null;
    let batches=0;
    const shore=[{x:14250,z:-920},...[110,60,-185].map(u=>{
      const [x,z]=caW(u,footV(u)+3);
      return {x,z};
    })];
    const approaches=[[13742,-1953],[13719,-1827],[13679,-1880],htW(-26,-29),htW(-17,-70)];
    for(const s of AZ_SITES.filter(s=>s.kind==='resort')){
      for(const gate of Object.values(s.nav.N).filter(n=>/^gap[ew]$/.test(n.id)))
        approaches.push(azW(s,gate.u,gate.v-5),azW(s,gate.u,gate.v-26));
    }
    const places=[...shore,...approaches.map(([x,z])=>({x,z})),V2_START,RD_NODES.w,
      {x:14545,z:-2710},...TW_BLD];
    for(const point of places){
      const cx=Math.floor(point.x/CH),cz=Math.floor(point.z/CH),key=cx+','+cz;
      if(tested.has(key))continue;
      tested.add(key);
      const loaded=chunks.has(key);
      if(!loaded)v2Chunk(cx,cz);
      const ch=chunks.get(key);
      if(shore.includes(point)&&coastArt){
        const build=()=>{
          const k={ox:(cx+.5)*CH,oz:(cz+.5)*CH,T:new GB(),V:new GB()};
          dressCoast(k);
          return k;
        };
        const a=build(),b=build();
        for(const key of ['T','V']){
          const g=a[key];
          finishFittings(g);finishFittings(b[key]);
          for(const attr of ['p','n','c','uv','i']){
            if(g[attr].length!==b[key][attr].length||!g[attr].every((v,i)=>Number.isFinite(v)&&v===b[key][attr][i]))
              throw Error('Invalid or unstable shoreline '+attr);
          }
          if(!g.i.every(i=>Number.isInteger(i)&&i>=0&&i<g.p.length/3))throw Error('Invalid coast index');
          for(let i=0;i<g.p.length;i+=3){
            const [u,v]=caL(a.ox+g.p[i],a.oz+g.p[i+2]);
            if(Math.abs(u+185)<3&&Math.abs(v-CA_UG.vM)<8&&g.p[i+1]<CA_UG.yb+3)
              throw Error('Scenery in cave entrance');
          }
        }
        if(point===shore[0]&&(!a.T.i.length||!a.V.i.length))throw Error('Empty south beach');
      }
      for(const mesh of ch.meshes){
        if(mesh.material!==plants)continue;
        if(mesh.customDepthMaterial?.map!==plants.map)throw Error('Missing foliage mask');
        for(const attr of Object.values(mesh.geometry.attributes))
          if(!attr.array.every(Number.isFinite))throw Error('Bad plant data in '+key);
        batches++;
      }
      island.push([key,ch.boxes.map(box=>({...box})),ch.parked.map(car=>car.obj.position.toArray()),ch.hlamps,ch.seats,[...ch.v2f]]);
      if(!loaded)unloadChunk(ch);
    }
    if(plants&&batches<3)throw Error('Missing outdoor batches');
    // Walk up to the last waypoint before the solid summit marker and
    // back down. Load every tile on the route and compare the actual walk,
    // including ground heights, bridge boxes, rope rails and seats.
    const path=trailPlan(),route=[],tiles=[];
    for(const key of path.tiles.keys()){
      if(!chunks.has(key))v2Chunk(...key.split(',').map(Number));
      const ch=chunks.get(key);
      for(const mesh of ch.meshes){
        for(const attr of Object.values(mesh.geometry.attributes))
          if(!attr.array.every(Number.isFinite))throw Error('Invalid trail mesh at '+key);
      }
      tiles.push([key,ch.boxes.map(box=>({...box})),ch.seats]);
    }
    // Sample the built triangles, independently of the height functions used
    // by the art pass. Check the middle and both sides of every plank.
    if(terrainArt){
      const B=path.bridge,n=Math.ceil(B.L/.265);
      function highest(mesh,x,z){
        const pos=mesh.geometry.attributes.position.array,idx=mesh.geometry.index.array;
        let top=-Infinity;
        for(let j=0;j<idx.length;j+=3){
          const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
          const dx=x-pos[a],dz=z-pos[a+2];
          const ux=pos[b]-pos[a],uz=pos[b+2]-pos[a+2],vx=pos[c]-pos[a],vz=pos[c+2]-pos[a+2];
          const det=ux*vz-uz*vx;
          if(Math.abs(det)<1e-8)continue;
          const u=(dx*vz-dz*vx)/det,v=(dz*ux-dx*uz)/det;
          if(u>=0&&v>=0&&u+v<=1)
            top=Math.max(top,pos[a+1]*(1-u-v)+u*pos[b+1]+v*pos[c+1]);
        }
        return top;
      }
      for(let j=0;j<n;j++)for(const e of [-.7,0,.7]){
        const u=(j+.5)*B.L/n,x=B.ax+B.ux*u-B.uz*e,z=B.az+B.uz*u+B.ux*e;
        const ch=chunks.get(Math.floor(x/CH)+','+Math.floor(z/CH));
        const at=mat=>highest(ch.meshes.find(m=>m.material===mat),x-ch.grp.position.x,z-ch.grp.position.z);
        const floor=at(terMat),deck=at(propMat);
        if(!Number.isFinite(floor+deck)||deck<=floor)
          throw Error('Covered or missing plank '+[j,e,floor,deck]);
        if(!e&&Math.abs(deck-groundY(x,z))>.12)throw Error('Bridge step misses walking height '+j);
      }
    }
    if(pocketCity.goTo(...path.pts[0])!=='ok')throw Error('Cannot start hike');
    cam.yaw=0;p.ws=p.sl=0;
    for(const dir of [1,-1]){
      let frames=0;
      for(let i=dir===1?1:path.pts.length-3;i>=0&&i<path.pts.length-1;i+=dir){
        const [x,z]=path.pts[i];
        for(let step=0;;step++){
          const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
          if(d<.16)break;
          if(step>=80)throw Error('Hiker stopped at '+i+' in direction '+dir);
          p.wt=performance.now();
          walk(1/30,{x:dx/d,y:-dz/d,run:false,jump:false});
          frames++;
        }
        route.push([dir,i,p.x,p.y,p.z,frames]);
      }
    }
    // Exercise the secret route in a disposable game. Compare every wall,
    // lamp, passage height and interaction with the unmodified layout.
    if(pocketCity.ruins()!=='ok')throw Error('Cannot reach gate');
    updateCastle(0);
    if(!CA.built)throw Error('Missing castle');
    for(const mesh of CA.grp.children){
      const geo=mesh.geometry;
      for(const attr of Object.values(geo.attributes))
        if(!attr.array.every(Number.isFinite)||attr.count!==geo.attributes.position.count)
          throw Error('Invalid castle geometry');
      if(!geo.index.array.every(i=>i<geo.attributes.position.count))throw Error('Castle index outside mesh');
    }
    const [tx,tz]=caW(-5.5,-4);
    const closed=castleFloor(tx,tz,CAH);
    CA_FIND.trap.use();
    const opened=castleFloor(tx,tz,CAH);
    if(!caGot('trap')||opened>=closed||Math.abs(CA.slab.position.x+5.5)<1.5)throw Error('Sealed staircase');
    const pathHeights=[];
    for(const seg of CA_UG.filter(s=>s.k==='seg')){
      for(let j=0;j<=100;j++){
        const t=j/100,[x,z]=caW(seg.a[0]*(1-t)+seg.b[0]*t,seg.a[1]*(1-t)+seg.b[1]*t);
        const y=seg.ya*(1-t)+seg.yb*t,h=castleFloor(x,z,y),ceiling=castleCeil(x,z,y);
        if(h===null||ceiling===null||ceiling-h<2)throw Error('Blocked tunnel');
        pathHeights.push([h,ceiling]);
      }
    }
    CA_FIND.chest.use();
    if(caGot('chest'))throw Error('Chest opened without the key');
    CA_FIND.key.use();
    CA_FIND.chest.use();
    if(!caGot('key')||!caGot('chest')||CA.lid.rotation.x===0)throw Error('Chest failed to open');
    const castle={walls:CA.S.boxes,lamps:CA.lampsAll,closed,opened,pathHeights,
      items:CA_THINGS.map(f=>[f.id,f.x,f.y,f.z,f.off?.()]),state:localStorage.getItem(CA_KEY)};
    if(pocketCity.lighthouse()!=='ok')throw Error('Cannot reach lighthouse');
    camera.position.set(p.x,p.y+1.6,p.z);
    updateLight(0);
    if(!LIGHT.built||!lightKeeper()||!LIGHT.seats.length)throw Error('Missing lighthouse or keeper');
    for(const mesh of LIGHT.meshes){
      const geo=mesh.geometry;
      for(const attr of Object.values(geo.attributes))
        if(!attr.array.every(Number.isFinite)||attr.count!==geo.attributes.position.count)
          throw Error('Invalid lighthouse geometry');
      if(!geo.index.array.every(i=>i<geo.attributes.position.count))throw Error('Invalid lighthouse index');
    }
    const climb=[];
    for(let j=0;j<=400;j++){
      const h=LIGHT.Ys+(LIGHT.Yw-LIGHT.Ys)*j/400,a=A0+(h-LIGHT.Ys)*Math.PI*2/PITCH;
      const u=LIGHT.x+1.42*Math.cos(a),v=LIGHT.z+1.42*Math.sin(a);
      const floor=lightFloor(u,v,h),ceil=lightCeil(u,v,h);
      if(floor===null||Math.abs(floor-h)>.56)
        throw Error('Blocked staircase at '+j);
      // A camera probe can meet the gallery lip just before the stair
      // opening. Compare that response with the original as well.
      climb.push([floor,ceil,lightIn(u,v,h),lightCamBlock(u,h+1.6,v)]);
    }
    const sign=THINGS.find(t=>t.id==='lighthouse');
    const lighthouse={climb,keeper:lightKeeper(),boxes:LIGHT.boxes,lamps:LIGHT.lamps,path:LIGHT.path,
      seats:LIGHT.seats,sign:[sign.x,sign.y,sign.z,sign.r]};
    if(pocketCity.marina()!=='ok')throw Error('Cannot reach marina');
    camera.position.set(p.x,p.y+2,p.z);
    updateBoats(0);
    if(!MARINA.built||BOATS.length!==6)throw Error('Missing marina');
    // Start each hull at the same phase, including its initial pitch and roll.
    BOATS.forEach(b=>b.t=1);
    updateBoats(0);
    const voyages=[];
    for(const boat of BOATS){
      const {x,z,kind}=boat,side=Math.sign(z-MARINA.zc);
      const distance={speed:12.4,row:11.6,jet:29.6}[kind];
      pocketCity.goTo(x,MARINA.zc+side*distance);
      if(nearBoat()!==boat)throw Error('Cannot board '+kind);
      boatEnter(boat);
      boatExit();
      if(p.boat||Math.abs(p.y-MARINA.MY)>.02)throw Error('Missed pontoon from '+kind);
      const trip=[[kind,x,z,p.x,p.z,p.y]];
      boatEnter(boat);
      for(let i=0;i<180;i++){
        boatStep(1/30,{x:i>135?.22:0,y:1});
        if(i%15===0)trip.push([boat.x,boat.z,boat.h,boat.v,boat.pitch,boat.roll,boat.row]);
      }
      if(boat.x>x-6||boat.aground)throw Error('Blocked departure '+kind);
      if(boat.v>1.6){
        boatExit();
        if(!p.boat)throw Error('Exited at speed');
      }
      boat.v=0;
      boatExit();
      if(p.boat)throw Error('Failed to disembark');
      voyages.push(trip);
    }
    const marina={voyages,boxes:MARINA.boxes,decks:MARINA.raised,seats:MARINA.seats,lamps:MARINA.lamps};
    // Exercise actual keyboard and settings controls after the world comparisons.
    if(m.visual){
      pocketCity.goTo(c.obj.position.x-1.6,c.obj.position.z);
      setCam(1);
      boardIn(c);advance();
      $('go').click();setMuted(true);setCam(2);
      const key=code=>{for(const kind of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(kind,{code}));};
      if(ticketsOpen())key('Escape');
      if(!playing()||!canDriveView())throw Error('Cannot start driving test');
      key('KeyV');
      if(cameraChoice()!==3)throw Error('V did not select Driver');
      const prefs=JSON.parse(localStorage.getItem(SETTINGS_KEY));
      if(prefs.cam!==1||prefs.carCam!==2||!prefs.driverView)throw Error('Independent camera preferences');
      const frame=()=>{
        updateCamera(.05,focus(),performance.now());updateAudio(.05,input);updateInstruments(.05);
      };
      frame();
      if(!cam.driverOn||!instruments.mesh.visible)throw Error('V did not enable driver view');
      updateDriverMirrors();
      if(driverMirrors)throw Error('Mirrors allocated with reflections off');
      key('KeyO');
      const button=name=>[...$('setRows').querySelectorAll('button')].find(b=>b.textContent===name);
      if(!button('Driver')?.classList.contains('on'))throw Error('Camera selection');
      button('Close').click();frame();
      if(cam.driverOn||instruments.mesh.visible)throw Error('Settings did not disable driver view');
      button('Driver').click();key('KeyO');
      c.ign=0;c.eng=null;
      for(let i=0;i<20;i++){drive(.016,{x:0,y:1,jump:false});frame();}
      if(!cam.driverOn||!motor.gear||motor.rpm<=0||!Number.isFinite(camera.position.y))throw Error('Muted driving');
      boardOut();frame();advance();
      if(cam.driverOn||cam.fpOn||instruments.mesh.visible||cameraChoice()!==1)throw Error('Walking camera lost');
      key('KeyV');boardIn(c);advance();frame();
      if(!cam.driverOn||cam.driver!==c||!instruments.mesh.visible)throw Error('Driver view lost');
      key('KeyV');key('KeyV');frame();
      boardOut();frame();advance();
      if(cameraChoice()!==2||cam.driverOn)throw Error('Foot distance overwritten');
      boardIn(c);advance();frame();
      if(cameraChoice()!==1||cam.driverOn)throw Error('Chase distance overwritten');
      boardOut();frame();advance();
    }
    return {loaded:!!m.visual,data:{trace,lots,solids,save,cameraStart,rooms,forest,island,route,tiles,castle,lighthouse,marina,beach}};
  },missing);
  await page.close();
  return result;
}
try{
  const original=await run('original'),enhanced=await run('all');
  assert.equal(original.loaded,false);
  assert.equal(enhanced.loaded,true);
  assert.deepEqual(enhanced.data,original.data);
  console.log('Matched',original.data.beach.layout.length,'beach props,',original.data.beach.people.length,'people, seats, collisions and volleyball.');
  console.log('Matched',original.data.marina.voyages.length,'boats, boarding, disembarking, motion and dock layout.');
  console.log('Matched',original.data.lighthouse.climb.length,'lighthouse stair samples, walls, keeper, seats, sign and lamps.');
  console.log('Matched',original.data.castle.walls.length,'castle boxes,',original.data.castle.pathHeights.length,'passage samples, slab, key and chest.');
  console.log('Matched',original.data.route.length,'trail waypoints across both directions and',original.data.tiles.length,'trail tiles.');
  assert.deepEqual(await run('player',true),[false,['traveller'],1]);
  const [hasPlayer,missing,headMask]=await run('npc',true);
  assert.deepEqual([hasPlayer,missing.sort(),headMask],[false,['elder','neighbour','resident','runner','visitor','walker'],1]);
  assert.deepEqual(errors,[]);
  console.log('Matched movement, jump, car entry/exit, save, camera start,',original.data.lots.length,'lots,',original.data.rooms.length,'shop layouts,',original.data.solids.length,'chunks,',original.data.island.length,'island tiles and',original.data.forest.length,'forest views. 404 fallback OK.');
}finally{await browser.close();}
