// Run with Playwright installed and node tools/miniatures.mjs. Set CHROME for a custom browser. Chromium bakes the articulated figures
// at 3x resolution so no drawing code or rig data ships in the game bundle.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const {chromium}=createRequire(import.meta.url)("playwright");

function paint(kind,night) {
  const atlas=document.createElement('canvas');
  atlas.width=1024; atlas.height=896;
  const out=atlas.getContext('2d');
  const cell=document.createElement('canvas');
  cell.width=cell.height=576;
  const g=cell.getContext('2d',{willReadFrequently:true});
  const knight=kind==='knight', rook=kind==='rook', queen=kind==='queen',
    king=kind==='king', bishop=kind==='bishop', pawn=kind==='pawn', mage=queen||bishop;
  const ink=night?'#100e24':'#321425', edge=night?'#c8bfff':'#fff3bb',
    trim=night?'#9385bd':'#edb049', deep=night?'#382461':'#8d3724',
    gem=night?'#66fcfa':'#fff89e', cloth=night?'#8532bc':'#c82036',
    silk=night?'#d372ff':'#ff6650', shade=night?'#251442':'#600f2b';
  const gradient=(x,w,...colors)=>{
    const v=g.createLinearGradient(x,0,x+w,0);
    colors.forEach((c,i)=>v.addColorStop(i/(colors.length-1),c));
    return v;
  };
  const metal=(x,w)=>gradient(x,w,...(night?
    ['#28223f','#8d88bd','#3e4164','#161829','#7972a6']:
    ['#65322a','#e4a852','#fff2ba','#b5662a','#65202a']));
  const fabric=(x,w)=>gradient(x,w,shade,cloth,silk,cloth,shade);
  const group=(x,y,r,draw)=>{
    g.save();g.translate(x,y);g.rotate(r*Math.PI/180);draw();g.restore();
  };
  const shape=(fill,stroke,width=1.65)=>{
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
  };
  const path=(d,f,s=ink,w)=>{
    const p=new Path2D(d);
    if(f){g.fillStyle=f;g.fill(p)}
    if(s){g.lineWidth=w??1.65;g.strokeStyle=s;g.stroke(p)}
  };
  const oval=(x,y,a,b,f,s=ink,w)=>{
    g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);shape(f,s,w);
  };
  const line=(x,y,X,Y,c,w=1.5)=>{
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);shape(null,c,w);
  };
  const jewel=(x,y,r=3)=>group(x,y,0,()=>{
    path('M0 -'+r+'L'+r+' 0 0 '+r+' '+(-r)+' 0Z',gem,trim,1);
    line(-r*.4,0,0,-r*.6,'white',1);
  });
  const plate=(x,y,X,Y,r,far=false)=>{
    line(x,y,X,Y,ink,r+3);
    line(x,y,X,Y,far?deep:trim,r);
    line(x,y+1,X,Y+1,far?shade:deep,r*.55);
    line(x,y-2,X,Y-2,far?trim:edge,1.4);
  };
  const {sin,cos,PI,max,min}=Math;
  for(let i=0;i<56;i++){
    g.resetTransform();g.clearRect(0,0,576,576);g.scale(3,3);g.translate(32,32);
    g.lineJoin=g.lineCap='round';
    const row=i>>3,k=i%8,t=k*PI/4;
    // watch, march, strike, hit, fall, triumph. All times are local to the action.
    const limping=row===6,walk=row===1||limping,attack=row===2,hit=row===3,dead=row===4,win=row===5;
    const phase=limping?t-.46*sin(t):walk?t:0, swing=sin(phase), stride=cos(phase);
    const thrust=attack?[0,-.18,-.36,-.23,.52,1,.82,.32][k]:0;
    const brace=attack?[0,.52,1,1,.55,0,0,0][k]:0;
    const cheer=win?[.12,.5,.88,1,.88,.68,1,.9][k]:0;
    const hurt=limping?.21+.18*max(0,-sin(t)):hit?[.42,1,.8,.56,.38,.25,.17,.09][k]:dead?[.6,1,.68,.56,.48,.35,.27,.2][k]:0;
    const fall=dead?[0,.05,.22,.42,.65,.88,1,1][k]:0;
    const wave=sin(t+.5), air=walk?1:0;
    const bob=walk?2.7*Math.abs(swing):1.35*wave;
    const rear=knight?(brace*.6+cheer*.95+hurt*.46):0;
    const foot=118;
    const steel=night?'#70739b':'#ffdc84';
    // Four independent hoof tracks with an aerial phase and flexing hocks.
    function horse() {
      const coat=night?'#2c2546':'#ecd5a8', low=night?'#19152f':'#956553';
      const mane=night?'#a45adb':'#813831';
      const pitch=-rear*29+thrust*7+(walk?5*wave:0);
      const drop=fall*18;
      group(61,86+drop-rear*9,pitch,()=>{
        const leg=(front,far)=>{
          const a=front?19:-19,lead=front?1:-1;
          const p=phase+(far?.95:0)+(front?0:2.55);
          const flex=walk?max(0,sin(p)):0;
          const dx=walk?(limping?11:18)*cos(p):lead*(far?-4:5)+(front?rear*12:0);
          const y=29-12*flex-(front?rear*22:0)-fall*24;
          const x=a+dx+fall*lead*8;
          const knee=a+dx*.55+lead*(5+flex*7)+fall*lead*6;
          const h=y*.49-(front?3:0);
          const color=far?low:coat;
          line(a,1,knee,h,ink,11);line(a,1,knee,h,color,8);
          line(knee,h,x,y,ink,7);line(knee,h,x,y,color,4);
          oval(knee,h,3.8,4,metal(knee-4,8));
          path('M'+(x-3)+' '+(y-2)+'l6 -1 4 6 -11 0Z',ink,trim,1);
        };
        leg(false,true);leg(true,true);
        group(-24,-5,8*wave-air*15,()=>{
          path('M0 0Q-18 -7 -24 8L-34 20Q-19 21 -8 10L-18 20Q-3 16 3 4Z',mane);
          path('M-1 1Q-16 0 -25 15',null,silk,1.4);
        });
        oval(-3,0,30,14,gradient(-32,60,low,coat,low,coat));
        leg(false,false);leg(true,false);
        path('M-30 -9Q-14 -19 15 -11L17 9L-9 19L-29 11Z',fabric(-30,49),trim,2);
        path('M-26 -6L-9 12L9 -6L3 8L-9 16L-26 9Z',shade,trim,1);
        jewel(-19,1,4);
        group(18,-5,4*wave+thrust*16+fall*35,()=>{
          path('M-9 3Q-8 -22 10 -30L19 -29L23 -36L25 -25Q34 -20 37 -5L32 0L23 -7L16 -8Q12 13 3 16Z',gradient(-8,45,low,coat,coat,low));
          path('M15 -29Q0 -37 -14 -16L-7 -19L-17 -6L-8 -9L-13 0L-3 -4Q1 -19 15 -29Z',mane);
          path('M11 -28L24 -27L31 -18L19 -17L17 -9L8 -13Z',metal(9,20),trim);
          oval(24,-16,2.3,1.6,night?gem:ink,null);
          line(25,-6,34,-12,trim,2.2);
          path('M28 -6Q7 8 -20 -15',null,ink,2);
          for(let n=0;n<3;n++)line(4-n*3,-16+n*5,14-n*2,-10+n*6,trim,2);
        });
      });
    }
    if(knight) horse();
    const crouch=(limping?4*max(0,-sin(t)):0)+fall*(knight?37:31)+hurt*7+brace*3;
    const hipY=(knight?73:84)+crouch-bob-rear*7;
    const hipX=(knight?54:60)+thrust*4-hurt*3;
    const lean=thrust*(knight?20:17)-brace*13-hurt*16-cheer*6-fall*68+(knight&&walk?9+5*wave:0);
    function boot(far){
      const side=far?-1:1;
      const step=walk?side*stride*(limping?10:16):side*(11+thrust*6);
      const x=hipX+step*(1-fall)+fall*(far?28:45);
      const y=foot-(walk?max(0,side*swing)*10:0)-fall*(far?6:1);
      const knee=hipX+step*.52+7+fall*13;
      const ky=(hipY+y)*.5-4-fall*(far?8:0);
      plate(hipX,hipY,knee,ky,10,far);
      plate(knee,ky,x,y-5,9,far);
      oval(knee,ky,6,5,far?deep:metal(knee-6,12));
      group(x,y-4,walk?-side*swing*14:0,()=>{
        path('M-5 -3L4 -4L7 -1L12 2L11 5L-6 5Z',far?shade:metal(-6,18));
        line(-5,5,11,5,ink,2);
      });
    }
    if(!knight){boot(true);boot(false)}
    group(hipX,hipY,lean,()=>{
      if(knight)g.scale(.85,.85);
      const length=(knight?16:31)*(1-fall)-fall*15;
      const trail=-29-10*air-8*thrust+wave*5;
      path('M-7 -34Q-26 -26 '+trail+' '+length+'L-18 '+(length-4)+'L-24 '+(length+3)+'L4 '+length+'L9 -26Z',fabric(trail,42),ink,2);
      path('M-9 -29Q-19 -10 '+(trail+6)+' '+(length-3)+'L-13 '+(length-7),null,trim,1.7);
      if(mage||king) {
        path('M-10 -7L10 -7L22 '+length+'Q1 '+(length+6)+' -21 '+length+'Z',queen?fabric(-21,43):metal(-21,43));
        path('M-4 -7L5 -6L12 '+length+'L-9 '+length+'Z',night?shade:bishop?'#ffebcf':cloth,trim);
        jewel(0,length-6,4);
      }
      const shoulder=rook?19:14;
      const handY=-13-cheer*28+hurt*7+(limping?6:0);
      plate(7,-27,19,handY,9,true);
      path('M-14 -32Q0 -38 15 -31L13 -15L9 -7L17 6L-16 6L-10 -8Z',metal(-15,30),ink,2);
      path('M-11 -28L0 -19L11 -28L6 -12L0 -9L-8 -14Z',cloth,trim);
      jewel(0,-19,3);
      line(-10,-6,11,-6,ink,6);line(-11,-7,11,-7,trim,2);
      if(knight) {
        plate(0,0,13,7,10);
        plate(13,7,8,20,8);
        line(6,21,16,21,trim,5);
      }
      // Crown, visor and plume follow the head independently of the torso.
      group(1,-43,cheer*-14+hurt*23+fall*18+wave*2,()=>{
        if(queen||king){
          if(queen) {
            group(-6,-6,wave*9-15*air,()=>{
              path('M2 0Q-27 8 -21 25L-34 37Q-19 40 -8 21L-10 33L2 17Z',night?'#c4bdff':'#862729');
              path('M0 2Q-20 10 -17 22L-25 32',null,night?'#fff1ff':'#ff9b47',2);
            });
          }
          path('M10 -8Q-9 -22 -19 -3L-26 6L-21 5L-26 14L-12 11L4 6Z',night?'#d2cefb':'#51212a');
          oval(2,-1,12,14,night?'#514765':'#f5b17f');
          path('M-10 -8Q-5 -18 12 -9L3 -5L-3 0L-6 11L-13 7Z',night?'#eee2ff':'#552329');
          if(king)path('M-6 3L4 7L14 4L10 15L5 20L0 14L-6 17Z',night?'#16142d':'#f7e4bc');
          line(5,-1,10,-2,night?gem:ink,2.4);
          if(king && night){
            path('M-8 0L12 -4L11 10L4 15L-6 10Z',metal(-8,19));
            line(3,1,11,-1,gem,2);
            for(let n=0;n<4;n++)line(n*3-2,6,n*3-2,11,ink,1.4);
          }
          if(queen) {oval(-5,6,2,4,gem,trim);line(7,6,11,5,cloth,1.8)}
          path('M-13 -6L-17 -20L-8 -14L-3 -24L4 -14L13 -21L12 -7Z',metal(-16,30),trim);
          jewel(-1,-12,4);
        }else{
          if(!bishop && !rook)group(-1,-12,7*wave-8*air,()=>{
            path('M4 2Q0 -18 -15 -10L-29 1L-20 -1L-25 8Q-12 6 -10 0L-6 5Z',fabric(-25,28));
            path('M0 -5Q-10 -10 -20 -1',null,silk,1.6);
          });
          oval(1,0,13,14,metal(-12,26));
          path('M-5 -3L15 -5L14 2L4 5L-7 1Z',ink);
          line(6,0,12,-1,gem,2);
          path('M-4 2L15 0L12 11L3 15L-5 9Z',metal(-4,19));
          for(let j=0;j<3;j++) line(j*4,5,j*4,9,ink,1);
          if(bishop){
            path('M-13 -5L-11 -17L1 -28L12 -17L14 -6Z',night?shade:'#fff4cf',trim,2);
            line(1,-23,1,-6,cloth,4);jewel(1,-13,3);
          }
          if(rook)path('M-13 -6L-15 -20L-9 -20L-9 -15L-4 -15L-4 -21L3 -21L3 -15L7 -15L7 -20L13 -20L14 -7Z',metal(-14,28),trim);
        }
        if(night && queen){
          path('M-15 -8L-21 -29L-10 -16L-4 -31L2 -14L16 -26L11 -7Z',metal(-20,35),trim);
          jewel(-4,-14,4);
        }
        if(night && rook){
          path('M-13 -8L-18 -25L-9 -16L-1 -25L7 -16L14 -23L12 -7Z',metal(-18,32),trim);
        }
        if(night)path('M-9 0Q-24 -7 -20 -22L-15 -13L-5 -9Z',metal(-22,16),trim);
      });
      oval(-9,-28,shoulder*.79,9,metal(-21,23),trim,1.6);
      if(king||queen){
        path('M-23 -31Q-6 -21 12 -29L13 -22Q-4 -13 -21 -23Z',night?'#bbb1db':'#ffefcb');
        for(let j=0;j<5;j++)oval(-17+j*6,-25+3*sin(j*.83),1,1.65,ink,null);
      }
      if(limping || hit && k>=3){
        line(-15,-32,-8,-23,'#fff8db',4);line(-11,-33,-4,-25,'#e8d9ba',3);
        oval(-9,-28,2,2,'#b01f35',null);
      }
      if(night && (rook||knight)){
        path('M-24 -27L-30 -41L-18 -34L-13 -44L-7 -31Z',metal(-30,24),trim);
      }
      if(rook||pawn)group(-14,-10-hurt*10,-8+brace*21,()=>{
        const h=rook?26:18;
        path('M-13 -15L10 -18L14 7L2 '+h+'L-12 10Z',metal(-14,28),ink,2);
        path('M-10 -12L7 -14L10 6L2 '+(h-5)+'L-9 8Z',shade,trim);
        jewel(0,0,6);
      });
      const handX=14+thrust*7-brace*8+swing*3;
      const hy=handY-brace*11+thrust*(mage?-5:-7);
      plate(9,-26,handX,hy,8);
      const angle=(knight?39:12)+thrust*(knight?26:mage?50:61)-brace*40+cheer*(knight?-10:20)+hurt*36+wave*4;
      group(handX,hy,angle,()=>{
        const reach=1-.18*cheer-.24*max(0,thrust)-.11*brace;
        g.scale(1,reach);
        if(rook && night) {
          line(0,10,0,-30,ink,8);line(0,10,0,-30,trim,3);
          path('M-5 -23L-14 -30L-7 -31L-4 -40L0 -46L6 -36L14 -32L9 -25L5 -22Z',metal(-14,28),trim);
          jewel(1,-31,5);
        } else if(rook) {
          path('M-6 6L-7 -21L-14 -23L-13 -40L13 -40L14 -23L6 -21L5 6Z',metal(-14,28));
          line(-12,-34,12,-34,trim,3);
          jewel(0,-29,4);
        } else if(mage){
          line(0,23,0,-38,ink,6);line(0,23,0,-38,trim,3);
          path('M0 -32L-10 -46L-5 -51L0 -40L7 -51L9 -44Z',metal(-10,21));
          oval(0,-47,5+max(0,thrust)*2,6,night?'#b652ff':'#ff933b',edge,1.5);
          jewel(0,-47);
        } else if(king){
          path('M-3 7L-5 -33L0 -46L6 -33L3 7Z',metal(-6,12),edge);
          line(-10,-5,10,-5,trim,4);
        } else {
          line(0,16,0,-36,ink,5);line(0,16,0,-36,trim,2.2);
          path('M-6 -33L0 -51L6 -33L0 -36Z',metal(-6,12),edge,1);
          if(night && pawn) {
            path('M-1 -33L-11 -44L-6 -30L0 -28L9 -34L9 -48L3 -36Z',metal(-10,20),trim,1);
          }
          if(knight)path('M-2 -32L-20 -20L-9 -21L-11 -15L-1 -23Z',cloth,trim,1);
        }
        oval(0,1,5,5,metal(-5,10));
      });
    });
    if (win && k>=2) {
      for (let j=0;j<4;j++){
        const a=(k*2+j*5)%9,b=18+j*28;
        const y=32+9*(j%2)-a*2;
        line(b-2,y,b+2,y,edge,1);
        line(b,y-3,b,y+3,gem,1.5);
      }
    }
    out.imageSmoothingQuality='high';
    // Fit extreme silhouettes without clipping a lance tip or dragging hooves underground.
    const data=g.getImageData(0,0,576,576).data;
    let l=576,r=0,top=576,bottom=0;
    for(let a=3;a<data.length;a+=4)if(data[a]>8){
      const x=(a>>2)%576,y=Math.floor((a>>2)/576);
      l=min(x,l);r=max(x,r);top=min(top,y);bottom=max(bottom,y);
    }
    if(l===0||r===575||top===0||bottom===575) console.warn(kind,i,'rig outside overscan');
    const w=(r-l+1)/3,h=(bottom-top+1)/3;
    const scale=min(1,123/w,(walk&&knight?117:122)/h);
    const x=max(2,min(125-w*scale,64+(l/3-96)*scale));
    const y=124-h*scale-(walk && knight ? max(0,4*wave) : 0);
    out.drawImage(cell,l,top,r-l+1,bottom-top+1,k*128+x,row*128+y,w*scale,h*scale);
  }
  return atlas.toDataURL('image/webp',.93).split(',')[1];
}

const browser=await chromium.launch({executablePath:process.env.CHROME});
try {
  const page=await browser.newPage();
  page.on('console',msg=>console.log(msg.text()));
  for(const faction of ['victoria','obsidian']) for(const kind of ['pawn','rook','king','bishop','queen','knight']){
    const encoded=await page.evaluate('('+paint.toString()+')("'+kind+'",'+(faction==='obsidian')+')');
    writeFileSync('public/assets/units/living/'+faction+'-'+kind+'.webp',Buffer.from(encoded,'base64'));
  }
} finally {await browser.close()}
