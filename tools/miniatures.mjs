// CHROME=/path/to/chrome node tools/miniatures.mjs <source-directory>
// Input: one 6x4 transparent PNG per faction-kind. Output: the seven 8-beat
// clips used by the board, combat close-ups, ceremonies and parade ground.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

async function pack({src, name}) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const {width:w, height:h} = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;

  // Isolate each continuous silhouette before cropping. A spear or cape
  // can legitimately extend into a neighbour's nominal cell.
  const seen = new Uint8Array(w*h);
  const parts = Array.from({length:24}, () => []);
  const deltas = [-1,1,-w,w,-w-1,-w+1,w-1,w+1];
  for (let start=0; start<w*h; start++) {
    if (seen[start] || pixels[4*start+3]<34) continue;
    const queue = [start];
    seen[start] = 1;
    let xSum=0, ySum=0;
    for (let k=0; k<queue.length; k++) {
      const i=queue[k], x=i%w;
      xSum+=x;
      ySum+=Math.floor(i/w);
      for (const d of deltas) {
        const j=i+d;
        if (j<0 || j>=w*h || seen[j] || Math.abs(j%w-x)>1 || pixels[4*j+3]<34) continue;
        seen[j]=1;
        queue.push(j);
      }
    }
    if (queue.length<32) continue;
    const cell=Math.floor(xSum/queue.length*6/w)+6*Math.floor(ySum/queue.length*4/h);
    parts[cell].push(queue);
  }
  const frames = parts.map((pieces, index) => {
    const main=pieces.sort((a,b)=>b.length-a.length)[0];
    if (!main || main.length<4500) throw Error(name+' missing pose '+index);
    let left=w, right=0, top=h, bottom=0;
    for (const i of main) {
      const x=i%w, y=Math.floor(i/w);
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
    }
    const frame=document.createElement('canvas');
    frame.width=right-left+1;
    frame.height=bottom-top+1;
    if (frame.width>310 || frame.height>310) throw Error(name+' merged pose '+index);
    const g=frame.getContext('2d');
    const data=g.createImageData(frame.width, frame.height);
    for (const piece of pieces) for (const i of piece) {
      const x=i%w-left, y=Math.floor(i/w)-top;
      if (x<0 || x>=frame.width || y<0 || y>=frame.height) continue;
      data.data.set(pixels.subarray(i*4,i*4+4),4*(y*frame.width+x));
    }
    g.putImageData(data,0,0);
    return frame;
  });

  const atlas=document.createElement('canvas');
  atlas.width=1024;
  atlas.height=896;
  const out=atlas.getContext('2d');
  out.imageSmoothingQuality='high';
  const knight=name.endsWith('knight');
  const clips=[
    [0,0,0,0,1,1,1,0],
    [2,3,4,5,5,6,7,7],
    [1,8,8,9,10,11,11,1],
    [12,13,13,14,14,14,14,14],
    [13,14,15,15,16,16,17,17],
    [20,1,21,21,22,22,22,23],
    [18,18,19,19,20,20,19,19],
  ];
  clips.flat().forEach((index,i)=>{
    const frame=frames[index];
    const scale=Math.min(124/frame.width,121/frame.height,knight ? .535 : .52);
    const dw=frame.width*scale, dh=frame.height*scale;
    out.drawImage(frame,(i%8)*128+64-dw/2,Math.floor(i/8)*128+124-dh,dw,dh);
  });
  return atlas.toDataURL('image/webp',.92).split(',')[1];
}

const dir=process.argv[2];
const browser=await chromium.launch({executablePath:process.env.CHROME});
try {
  const page=await browser.newPage();
  for (const file of readdirSync(dir).filter(f=>f.endsWith('.png'))) {
    const name=file.slice(0,-4);
    const src='data:image/png;base64,'+readFileSync(join(dir,file),'base64');
    const data=await page.evaluate(pack,{src,name});
    writeFileSync('public/assets/units/living/'+name+'.webp',Buffer.from(data,'base64'));
    console.log(name,data.length);
  }
} finally {
  await browser.close();
}
