/* Instanced counterparts of the six street rigs. All body parts share a
   material. The face and clothing map comes from tools/assets/crowd.py. */
import * as THREE from 'three';
import atlas from '../art/crowd.png?inline';

let cloth;
function streetMaterial(base){
  const mat=base.clone(),sheet=new THREE.TextureLoader().load(atlas);
  sheet.flipY=false;
  mat.customProgramCacheKey=()=>base.customProgramCacheKey()+'-street';
  mat.onBeforeCompile=(shader,renderer)=>{
    // Night lights and moving clouds are installed after crowd creation.
    base.onBeforeCompile(shader,renderer);
    shader.uniforms.citizens={value:sheet};
    const vary='varying vec4 trim; varying vec3 panel;\n';
    shader.vertexShader=vary+'attribute vec4 wardrobe;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      trim=vec4(wardrobe.rgb,mod(wardrobe.w,32.));
      float side=wardrobe.w>=64.?0.:(wardrobe.w>=32.?1.:-1.);
      panel=vec3(uv,position.y);
      float cut=mod(wardrobe.w,8.);
      bool fitted=cut==1.||cut==3.||cut==5.;
      if(uv.y==0.){
        float waist=1.-smoothstep(.04,.36,abs(position.y-1.12));
        transformed.xz*=fitted?1.-.18*waist:1.+.06*waist;
        if(fitted)transformed.x*=1.+.07*(1.-smoothstep(.83,1.04,position.y));
      }else if(uv.y==1.){
        // The bob is wider around the ears, the curls higher at the crown.
        float cap=smoothstep(1.57,1.7,position.y);
        if(cut==5.)transformed.x*=1.+.27*cap;
        if(cut==0.)transformed.xz*=1.+.16*cap;
        if(cut==0.||cut==5.)transformed.y+=.02*smoothstep(1.7,1.83,position.y);
        if(abs(position.z)<.022&&abs(position.y-1.664)<.005)transformed.x*=1.13;
        if(position.z<-.12&&abs(position.x)<.01)
          transformed.z-=.018*(1.-smoothstep(.005,.036,abs(position.y-1.665)));
      }else if(uv.y==2.){
        if(fitted)transformed.xz*=.88;
        transformed.x+=side*.043*smoothstep(.0,.29,-position.y);
      }else if(uv.y==7.){
        transformed.x+=side*(.043-.018*smoothstep(.02,.28,-position.y));
      }else if(uv.y==8.){
        transformed.x+=side*(.025-.052*smoothstep(.32,.45,-position.y));
      }
    `);
    shader.fragmentShader=vary+'uniform sampler2D citizens;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float cut=floor(mod(trim.w+.01,8.));
      float pattern=floor((trim.w+.01)/8.);
      float part=floor(panel.y+.5),h=panel.z;
      vec3 dye=diffuseColor.rgb*.9;
      if(part<=2.){
        float level=part==2.?h+1.47:h;
        float ink=0.;
        if(pattern>2.5)ink=1.-smoothstep(.007,.016,abs(fract(level*10.)-.5)*.1);
        else if(pattern>1.5)ink=1.-smoothstep(.033,.042,abs(level-1.31));
        else if(pattern>.5)ink=1.-smoothstep(.005,.013,abs(level-1.32));
        vec3 stripe=mix(vec3(.94,.89,.8),vec3(.23,.32,.4),step(.72,dye.g));
        dye=mix(dye,stripe,.74*ink*smoothstep(1.07,1.1,level)*(1.-smoothstep(1.4,1.43,level)));
        if(part<2.){
          float row=part==0.?144.*(h-.72)/.82:144.+96.*(h-1.54)/.32;
          vec2 tile=vec2(mod(cut,4.)*128.,floor(cut/4.)*256.);
          vec3 weights=texture2D(citizens,(tile+vec2(4.+panel.x*120.,8.+row))/512.).rgb*2.;
          if(part==0.){
            vec3 shirt=dye*(weights.r+weights.g)+.94*trim.rgb*weights.b;
            dye=mix(.92*trim.rgb,shirt,smoothstep(.785,.86,h));
          }
          else{
            vec3 face=trim.rgb*weights.r+dye*weights.g*1.1+weights.b;
            dye=mix(dye,face,smoothstep(1.55,1.58,h));
          }
        }else if(cut!=0.&&cut!=2.){
          dye=mix(.9*trim.rgb,dye,smoothstep(-.19,-.181,h));
        }
      }else if(part==3.&&cut==3.){
        dye=mix(.9*trim.rgb,dye,smoothstep(-.16,-.153,h));
      }else if(part==4.&&cut==3.){
        dye=mix(vec3(.76,.77,.8),dye,smoothstep(-.221,-.215,h));
      }else if(part==5.){
        vec3 upper=cut==3.||cut==4.?vec3(.37,.34,.29):vec3(.15,.15,.17);
        if(cut==0.)upper=vec3(.48,.26,.17);
        dye=mix(vec3(.17,.16,.16),upper,smoothstep(-.405,-.399,h));
        dye*=.87+.13*smoothstep(-.38,-.34,h);
      }
      diffuseColor.rgb=dye;
    `);
  };
  return mat;
}

// Coordinates are relative to the original hip, shoulder, knee and elbow
// pivots. The UV seam runs down the back, away from the eyes and shirt print.
function streetCrowd(n,base,part,loft){
  cloth??=streetMaterial(base);
  function batch(count,draw){
    const mesh=part(B=>{
      draw((id,sides,rings)=>{
        const first=B.uv.length;
        loft(B,rings,0xffffff,sides,0,0,2,null,.93,1,Math.PI/2);
        for(let i=first;i<B.uv.length;i+=2){
          B.uv[i]=((i-first)/2%(sides+1))/sides;
          B.uv[i+1]=id;
          // Light the hip and the upper thigh as one continuous surface.
          // A steep closing ring would cast a dark V across the trousers.
          const k=i/2*3;
          if((id===0&&B.p[k+1]<.87)||(id===3&&B.p[k+1]>-.1)){
            const length=Math.hypot(B.n[k],B.n[k+2]);
            if(length>0){
              B.n[k]/=length;
              B.n[k+1]=0;
              B.n[k+2]/=length;
            }
          }
        }
      });
    },count);
    mesh.material=cloth;
    mesh.geometry.setAttribute('wardrobe',new THREE.InstancedBufferAttribute(new Float32Array(count*4),4));
    return mesh;
  }
  return {
    torso:batch(n,ring=>ring(0,10,[
      [.745,.112,.096],[.792,.177,.121],[.86,.194,.13],[.95,.173,.133,-.012],
      [1.09,.155,.13,-.016],[1.22,.161,.137,-.021],[1.34,.181,.141,-.018],
      [1.435,.221,.12],[1.488,.213,.092],[1.521,.123,.079],[1.54,.084,.069]])),
    head:batch(n,ring=>ring(1,12,[
      [1.525,.062,.064],[1.575,.061,.071,-.005],[1.595,.061,.096,-.03],
      [1.632,.077,.105,-.022],[1.664,.087,.112,-.018],[1.722,.09,.114,-.016],
      [1.775,.087,.103,-.014],[1.809,.065,.078,-.014],[1.829,.026,.035,-.015]])),
    // Only the loose ponytail needs a separate piece. All hairlines are
    // on the head itself, so they cannot detach when someone looks around.
    hair:batch(n,ring=>ring(6,7,[
      [1.435,.015,.016,.132],[1.55,.035,.034,.133],[1.68,.041,.043,.119],[1.74,.025,.024,.079]])),
    arm:batch(2*n,ring=>ring(2,7,[
      [-.3,.044,.048],[-.178,.058,.062],[-.06,.062,.068],
      [.003,.058,.062],[.033,.028,.036]])),
    leg:batch(2*n,ring=>ring(3,7,[
      [-.42,.064,.07],[-.29,.076,.086,-.006],[-.15,.092,.102,-.007],
      [-.046,.098,.119],[.022,.088,.102]])),
    shin:batch(2*n,ring=>{
      ring(4,7,[[-.355,.052,.057],[-.31,.05,.054],[-.16,.061,.074,.012],
        [0,.064,.07],[.043,.046,.05]]);
      ring(5,7,[[-.42,.055,.13,-.065],[-.397,.059,.143,-.065],
        [-.36,.061,.13,-.061],[-.316,.052,.072,-.01]]);
    }),
    fore:batch(2*n,ring=>ring(7,6,[
      [-.28,.031,.034],[-.21,.034,.039],[-.082,.046,.051],[0,.044,.047],[.032,.03,.033]])),
    hand:batch(2*n,ring=>ring(8,5,[
      [-.438,.014,.027,-.01],[-.399,.026,.044],[-.342,.031,.052],[-.275,.028,.032]]))
  };
}

// One extra colour per slot. On the head it colours the hair, on the
// torso the waistband and on the limbs the exposed skin below short hems.
function dressBatch(C,i,look,pants,skin,hair){
  // Low three bits select the cut, then two bits for the shirt pattern.
  // The right arm adds 32. Accessory holders keep their original reach.
  const code=look?look.variant+8*look.pattern:64;
  const set=(mesh,slot,c,value=code)=>mesh.geometry.attributes.wardrobe.setXYZW(slot,c.r,c.g,c.b,value);
  set(C.torso,i,pants);
  set(C.head,i,hair);
  for(let j=2*i;j<2*i+2;j++){
    const sleeve=code+(j%2)*32;
    set(C.arm,j,skin,sleeve);
    set(C.fore,j,skin,sleeve);
    set(C.hand,j,skin,sleeve);
    set(C.leg,j,skin);
    set(C.shin,j,skin);
  }
}
export {streetCrowd,dressBatch};
