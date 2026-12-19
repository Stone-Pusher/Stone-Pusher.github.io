(function(){
'use strict';

/* ============================================================
   CONSTANTS
   ============================================================ */
const W = 480, H = 270, SCALE = 3;
const HORIZON = 176;
const GROUND = 225;
const HALO = { cx: 240, cy: 116, r: 106 };
const CX = 240;

const T = {
  runEnd: 4.05,
  turnStart: 4.27,
  turnEnd: 4.55,
  jumpStart: 4.92,
  land: 6.40,
  spinStart: 6.62,
  spinDur: 0.48,
  seatStart: 6.86,
  seatFull: 7.30,
  holdEnd: 10.55,
  total: 11.25
};

const C = {
  out:'#05152d', outDeep:'#03101f',
  ice0:'#f4fdff', ice1:'#d9f4ff', ice2:'#b9e5fb', ice3:'#8cc6ea', ice4:'#63a7d8',
  cyan0:'#d9fdff', cyan1:'#9df3ff', cyan2:'#5bdcf5', cyan3:'#2bb6e0', cyan4:'#1685b8',
  navy0:'#061a40', navy1:'#0a285e', navy2:'#0e3680', navy3:'#1347a0', navy4:'#1b60c0', navy5:'#2d84db',
  glow:'#7fe9ff'
};

/* ============================================================
   MATH / COLOR HELPERS
   ============================================================ */
const clamp = (v,a=0,b=1)=> v<a?a:(v>b?b:v);
const lerp = (a,b,t)=> a+(b-a)*t;
const smooth = t=>{t=clamp(t); return t*t*(3-2*t);};
const easeInOut = t=>{t=clamp(t); return t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;};
const easeOut = t=>{t=clamp(t); return 1-Math.pow(1-t,3);};
const easeOutQuint = t=>{t=clamp(t); return 1-Math.pow(1-t,5);};
const easeIn = t=>{t=clamp(t); return t*t*t;};
const easeOutBack = (t,s=1.70158)=>{t=clamp(t); const c3=s+1; return 1+c3*Math.pow(t-1,3)+s*Math.pow(t-1,2);};
const mod = (a,n)=> ((a%n)+n)%n;

const BAYER4 = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
function bayer(x,y){ return (BAYER4[((y%4)+4)%4][((x%4)+4)%4]+0.5)/16 - 0.5; }
function rgb(c){ return 'rgb('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+')'; }
function rgba(c,a){ return 'rgba('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+','+a+')'; }
function mixc(a,b,t){ return [lerp(a[0],b[0],t), lerp(a[1],b[1],t), lerp(a[2],b[2],t)]; }
function rampCol(x,y,cols,y0,y1){
  x=Math.round(x); y=Math.round(y);
  const t = clamp((y-y0)/(y1-y0))*(cols.length-1);
  let i = Math.round(t + bayer(x,y)*1.15);
  i = i<0?0:(i>=cols.length?cols.length-1:i);
  return rgb(cols[i]);
}
function rng(seed){
  let s = seed>>>0;
  return function(){ s = (Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; };
}

/* ============================================================
   PIXEL RASTER HELPERS
   ============================================================ */
function makeCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function ctxOf(c){ const g=c.getContext('2d'); g.imageSmoothingEnabled=false; return g; }
function R(g,x,y,w,h,c){ g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h)); }
function P(g,x,y,c){ g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),1,1); }

function polyPix(g,pts,color){
  let minY=Infinity,maxY=-Infinity;
  for(const p of pts){ if(p[1]<minY)minY=p[1]; if(p[1]>maxY)maxY=p[1]; }
  const y0=Math.floor(minY), y1=Math.ceil(maxY);
  g.fillStyle=color;
  for(let y=y0;y<=y1;y++){
    const yc=y+0.5; const xs=[];
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      const xi=pts[i][0], yi=pts[i][1], xj=pts[j][0], yj=pts[j][1];
      if((yi<=yc&&yj>yc)||(yj<=yc&&yi>yc)) xs.push(xi+(yc-yi)/(yj-yi)*(xj-xi));
    }
    xs.sort((a,b)=>a-b);
    for(let k=0;k+1<xs.length;k+=2){
      const xa=Math.ceil(xs[k]-0.5), xb=Math.floor(xs[k+1]-0.5);
      if(xb>=xa) g.fillRect(xa,y,xb-xa+1,1);
    }
  }
}
function ellipsePix(g,cx,cy,rx,ry,color){
  g.fillStyle=color;
  const y0=Math.floor(cy-ry), y1=Math.ceil(cy+ry);
  for(let y=y0;y<=y1;y++){
    const dy=(y+0.5-cy)/ry; if(Math.abs(dy)>1) continue;
    const hw=rx*Math.sqrt(1-dy*dy);
    const xa=Math.ceil(cx-hw-0.5), xb=Math.floor(cx+hw-0.5);
    if(xb>=xa) g.fillRect(xa,y,xb-xa+1,1);
  }
}
function inPoly(pts,x,y){
  let inside=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const xi=pts[i][0], yi=pts[i][1], xj=pts[j][0], yj=pts[j][1];
    if((yi>y)!==(yj>y) && x < (xj-xi)*(y-yi)/(yj-yi)+xi) inside=!inside;
  }
  return inside;
}
function ellTest(cx,cy,rx,ry,rot){
  const co=Math.cos(rot||0), si=Math.sin(rot||0);
  return (x,y)=>{ const dx=x-cx, dy=y-cy; const u=dx*co+dy*si, v=-dx*si+dy*co; return (u*u)/(rx*rx)+(v*v)/(ry*ry)<=1; };
}

/* crisp rasterised mask: boundary pixels get outline, interior gets fill */
function paintWorld(g,x0,y0,w,h,test,fill,outline){
  x0=Math.round(x0); y0=Math.round(y0); w=Math.round(w); h=Math.round(h);
  const pad=2, mw=w+pad*2, mh=h+pad*2;
  const m=new Uint8Array(mw*mh);
  for(let j=0;j<mh;j++){
    for(let i=0;i<mw;i++){
      const X=x0-pad+i, Y=y0-pad+j;
      if(test(X+0.5,Y+0.5)) m[j*mw+i]=1;
    }
  }
  for(let j=0;j<mh;j++){
    for(let i=0;i<mw;i++){
      if(!m[j*mw+i]) continue;
      const X=x0-pad+i, Y=y0-pad+j;
      let edge=false;
      if(outline){
        if(!m[j*mw+i+1]||!m[j*mw+i-1]||(j+1<mh&&!m[(j+1)*mw+i])||(j>0&&!m[(j-1)*mw+i])) edge=true;
      }
      if(edge){ g.fillStyle=outline; g.fillRect(X,Y,1,1); }
      else{
        const c=fill?fill(X,Y):null;
        if(c){ g.fillStyle=c; g.fillRect(X,Y,1,1); }
      }
    }
  }
}

/* local-space mask inside a sprite canvas with origin (ox,oy) */
function paintShape(g,ox,oy,bx,by,bw,bh,test,fill,outline){
  paintWorld(g,ox+bx,oy+by,bw,bh,(x,y)=>test(x-ox,y-oy),(X,Y)=>fill?fill(X-ox,Y-oy):null,outline);
}

/* thick pixel line / path, square brush */
function strokePix(g,pts,color,width,step){
  g.fillStyle=color;
  const w=Math.round(width), off=Math.floor((w-1)/2);
  const st=step||0.4;
  for(let k=0;k+1<pts.length;k++){
    const [x0,y0]=pts[k], [x1,y1]=pts[k+1];
    const d=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
    const n=Math.max(1,Math.ceil(d/st));
    for(let i=0;i<=n;i++){
      const t=i/n;
      g.fillRect(Math.round(lerp(x0,x1,t))-off, Math.round(lerp(y0,y1,t))-off, w, w);
    }
  }
}
function strokePixW(g,pts,color,widths){
  g.fillStyle=color;
  for(let k=0;k+1<pts.length;k++){
    const [x0,y0]=pts[k], [x1,y1]=pts[k+1];
    const d=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
    const n=Math.max(1,Math.ceil(d/0.35));
    for(let i=0;i<=n;i++){
      const t=i/n, w=Math.max(1,Math.round(lerp(widths[k],widths[k+1],t))), off=Math.floor((w-1)/2);
      g.fillRect(Math.round(lerp(x0,x1,t))-off, Math.round(lerp(y0,y1,t))-off, w, w);
    }
  }
}

/* pixel four-point sparkle */
function starPix(g,cx,cy,r,color,core){
  cx=Math.round(cx); cy=Math.round(cy);
  g.fillStyle=color;
  g.fillRect(cx-r,cy,2*r+1,1);
  g.fillRect(cx,cy-r,1,2*r+1);
  if(r>=3){ g.fillRect(cx-1,cy-1,3,3); g.fillRect(cx-2,cy-2,5,1); g.fillRect(cx-2,cy+2,5,1); g.fillRect(cx-2,cy-1,1,3); g.fillRect(cx+2,cy-1,1,3); }
  if(core){ g.fillStyle=core; g.fillRect(cx-1,cy-1,2,2); if(r>=3) g.fillRect(cx,cy-1,1,3), g.fillRect(cx-1,cy,3,1); }
}

/* ============================================================
   LAYERS
   ============================================================ */
const skyLayer = makeCanvas(W,H);
const fgLayer = makeCanvas(W,H);
const glowLayer = makeCanvas(W,H);
const logical = makeCanvas(W,H);
const lg = ctxOf(logical);

/* ============================================================
   SKY / WATER / RING
   ============================================================ */
const SKY_PAL = [[2,4,12],[3,8,20],[4,12,30],[5,17,42],[7,23,56],[9,30,70],[11,38,85],[12,47,99],[13,57,112],[15,69,126],[18,84,142],[23,102,160],[32,124,177],[48,148,196],[80,179,214],[129,220,238],[194,247,255]];
const WATER_PAL = [[3,15,34],[4,22,48],[6,30,64],[8,40,82],[10,52,102],[13,66,122],[17,82,141],[24,101,160],[36,124,179],[56,150,198],[92,184,220],[145,224,242],[205,248,255]];

function nearestPal(pal,r,g,b){
  let best=0, bd=1e12;
  for(let i=0;i<pal.length;i++){
    const p=pal[i], dr=r-p[0], dg=g-p[1], db=b-p[2];
    const d=dr*dr*1.05+dg*dg*0.95+db*db*0.8;
    if(d<bd){bd=d;best=i;}
  }
  return pal[best];
}

function buildSkyField(){
  const g=ctxOf(skyLayer);
  const img=g.createImageData(W,H);
  const d=img.data;
  const cTop=[2,4,13], cMid=[4,15,38], cHor=[12,62,102];
  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      const i=(y*W+x)*4;
      const b=bayer(x,y);
      let r,gg,bb;
      if(y<HORIZON){
        const u=y/HORIZON;
        let base;
        if(u<0.56) base=mixc(cTop,cMid,Math.pow(u/0.56,1.25));
        else base=mixc(cMid,cHor,Math.pow((u-0.56)/0.44,1.7));
        r=base[0]; gg=base[1]; bb=base[2];
        const dx=x+0.5-HALO.cx, dy=y+0.5-HALO.cy, dist=Math.hypot(dx,dy);
        const around=Math.exp(-Math.pow((dist-HALO.r)/44,2));
        const inner=Math.exp(-Math.pow(dist/118,2));
        const hor=Math.exp(-Math.pow((y-HORIZON)/13,2));
        const glow=around*0.58+inner*0.20+hor*0.32;
        r += 18*glow + 12*inner*inner;
        gg += 132*glow + 8*inner*inner;
        bb += 160*glow + 10*inner*inner;
        const q=nearestPal(SKY_PAL, r+b*22, gg+b*22, bb+b*22);
        r=q[0]; gg=q[1]; bb=q[2];
        // luminous ring
        const core=Math.exp(-Math.pow((dist-HALO.r)/1.35,2));
        const ringGlow=Math.exp(-Math.pow((dist-HALO.r)/5.2,2));
        const ang=Math.atan2(dy,dx);
        const amp=0.86+0.14*Math.sin(ang*3.0+0.7)+0.05*Math.cos(ang*7.0);
        const a=clamp(core*0.92 + ringGlow*0.30*amp);
        r=lerp(r,168,a*amp); gg=lerp(gg,247,a); bb=lerp(bb,255,a);
      }else{
        const u=(y-HORIZON)/(H-HORIZON);
        const p=Math.pow(u,0.62);
        r=lerp(16,4,p); gg=lerp(78,22,p); bb=lerp(118,48,p);
        const wave=Math.sin(y*1.85+1.2*Math.sin(x*0.035+y*0.2))*3.0+Math.sin(x*0.05-y*0.6)*1.6;
        const spread=18+u*26;
        const refl=Math.exp(-Math.pow((x+0.5-HALO.cx)/spread,2))*(0.62-0.38*u)*(0.72+0.28*Math.sin(y*2.3+x*0.03));
        const hor=Math.exp(-Math.pow((y-HORIZON)/8,2))*0.28;
        r += 22*refl+22*hor+wave;
        gg += 120*refl+92*hor+wave*1.4;
        bb += 126*refl+96*hor+wave*1.1;
        const q=nearestPal(WATER_PAL, r+b*20, gg+b*20, bb+b*20);
        r=q[0]; gg=q[1]; bb=q[2];
        // broken ring reflection in the water
        const dy=y+0.5-HALO.cy;
        const rr=HALO.r;
        if(Math.abs(dy)<rr-1){
          const hx=Math.sqrt(rr*rr-dy*dy);
          for(const sgn of [1,-1]){
            let rx=HALO.cx+sgn*hx+Math.sin(y*0.95+sgn*1.3)*2.2+Math.sin(y*0.37)*1.2;
            const br=0.68+0.32*Math.sin(y*1.7+sgn);
            if(br<0.42) continue;
            const dxr=x+0.5-rx;
            const a=Math.exp(-(dxr*dxr)/2.0)*0.62*br*clamp(1-u*0.4);
            if(a>0.02){
              r=lerp(r,140,a); gg=lerp(gg,236,a); bb=lerp(bb,250,a);
            }
          }
        }
      }
      d[i]=r|0; d[i+1]=gg|0; d[i+2]=bb|0; d[i+3]=255;
    }
  }
  g.putImageData(img,0,0);

  // horizon mist
  for(let x=150;x<W;x++){
    const h=1+Math.round(1.4+1.4*Math.sin(x*0.07)+1.2*Math.sin(x*0.19+1));
    for(let k=0;k<h;k++){
      if(((x*7+k*13)%11)<4 || k===0) P(g,x,HORIZON-1-k+1,'rgba(120,215,238,'+(k===0?0.28:0.14)+')');
    }
  }
}

/* dynamic water streaks */
const waterStreaks = (function(){
  const r=rng(90210), arr=[];
  for(let i=0;i<110;i++){
    let y = HORIZON+3 + Math.floor(Math.pow(r(),1.25)*88);
    let len = 3 + Math.floor(r()*22 * (0.5+ (y-HORIZON)/80));
    let x = 60 + r()*(W-40);
    let kind = r();
    let col, spd, alpha;
    if(kind<0.34){ col='#76e3f4'; alpha=0.5+r()*0.35; }
    else if(kind<0.62){ col='#c9f8ff'; alpha=0.4+r()*0.35; }
    else if(kind<0.86){ col='#071f42'; alpha=0.45+r()*0.25; }
    else { col='#3fb6d4'; alpha=0.35+r()*0.25; }
    spd = (r()*2-1) * (0.8 + (y-HORIZON)*0.02);
    arr.push({x,y,len,col,alpha,spd,ph:r()*6.28,amp:1+r()*4});
  }
  return arr;
})();

function drawWaterAnim(g,t){
  g.save();
  g.beginPath(); g.rect(0,HORIZON+1,W,H-HORIZON-1); g.clip();
  for(const s of waterStreaks){
    let x=mod(s.x + s.spd*t + Math.sin(t*0.7+s.ph)*s.amp, W+60)-30;
    g.globalAlpha=s.alpha*(0.72+0.28*Math.sin(t*1.4+s.ph*2));
    g.fillStyle=s.col;
    const len=Math.max(2,Math.round(s.len+Math.sin(t*0.9+s.ph)*1.2));
    g.fillRect(Math.round(x), s.y, len, s.y>196?2:1);
  }
  g.restore();
}

/* stars */
const bakedStars = (function(){
  const r=rng(1337), a=[];
  for(let i=0;i<150;i++){
    const x=Math.floor(r()*W), y=Math.floor(Math.pow(r(),1.25)*(HORIZON-10));
    if(Math.hypot(x-HALO.cx,y-HALO.cy) < HALO.r-6 && r()<0.5) continue;
    const t=r();
    let col = t<0.55?'#dffbff': t<0.85?'#8fdcf7':'#4a9ed6';
    a.push({x,y,col,s:r()});
  }
  return a;
})();

function buildBakedStars(){
  const g=ctxOf(skyLayer);
  for(const s of bakedStars){
    P(g,s.x,s.y,s.col);
    if(s.s>0.86){ P(g,s.x-1,s.y,'#8fdcf7'); P(g,s.x+1,s.y,'#8fdcf7'); P(g,s.x,s.y-1,'#8fdcf7'); P(g,s.x,s.y+1,'#8fdcf7'); }
  }
  const big=[[64,36,2],[398,42,2],[432,98,2],[52,96,1],[300,24,1],[176,22,1],[352,118,1],[122,32,1],[408,150,1],[92,62,1]];
  for(const [x,y,r] of big){
    starPix(g,x,y,r+1,'rgba(120,220,250,0.30)','#eafeff');
    starPix(g,x,y,r,'#a8e9fb','#ffffff');
  }
}

/* dynamic twinkling stars */
const twinkles = (function(){
  const r=rng(4242), a=[];
  for(let i=0;i<30;i++){
    const x=Math.floor(12+r()*(W-24)), y=Math.floor(6+r()*(HORIZON-26));
    if(Math.abs(Math.hypot(x-HALO.cx,y-HALO.cy)-HALO.r)<9) continue;
    a.push({x,y,ph:r()*6.28,sp:0.7+r()*2.2,big:r()<0.35});
  }
  return a;
})();

function drawTwinkles(g,t){
  for(const s of twinkles){
    const v=0.5+0.5*Math.sin(t*s.sp+s.ph);
    if(v<0.3) continue;
    g.globalAlpha=clamp((v-0.3)/0.5);
    if(s.big && v>0.72){ starPix(g,s.x,s.y,v>0.9?2:1,'#c7f6ff','#ffffff'); }
    else { g.fillStyle=v>0.82?'#ffffff':'#9fe2f7'; g.fillRect(s.x,s.y,1,1); }
  }
  g.globalAlpha=1;
}

/* halo pulse overlay */
function buildGlowLayer(){
  const g=ctxOf(glowLayer);
  const img=g.createImageData(W,H), d=img.data;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const dist=Math.hypot(x+0.5-HALO.cx,y+0.5-HALO.cy);
    const a=Math.exp(-Math.pow((dist-HALO.r)/13,2))*0.55 + Math.exp(-Math.pow((dist-HALO.r)/32,2))*0.16;
    if(a<0.02) continue;
    const i=(y*W+x)*4;
    d[i]=95; d[i+1]=228; d[i+2]=255; d[i+3]=Math.min(255,a*255)|0;
  }
  g.putImageData(img,0,0);
}

/* ============================================================
   FOREGROUND: ICE CLIFFS, SNOW, ALTAR, RIGHT BANK
   ============================================================ */
function snowEdge(g,top,thick,cols,shadowCol){
  const n=top.length;
  const bot=[];
  for(let i=0;i<n;i++){
    const th = Array.isArray(thick)? thick[Math.min(i,thick.length-1)] : thick;
    bot.push([top[i][0]+(i>0&&i<n-1?1:0), top[i][1]+th]);
  }
  polyPix(g,top.concat(bot.slice().reverse()),cols[0]);
  // highlight band along the top
  const hi=top.map(p=>[p[0],p[1]+2]);
  polyPix(g,top.concat(hi.slice().reverse()),cols[1]);
  // top glint line
  strokePix(g,top,cols[2]||cols[1],1,0.5);
  if(shadowCol){
    polyPix(g,bot.concat(bot.map(p=>[p[0],p[1]+3]).reverse()),shadowCol);
  }
  return bot;
}

function buildForeground(){
  const g=ctxOf(fgLayer);

  /* ---- left ice cliffs (three overlapping ridges) ---- */
  // ridge 1 : farthest / highest
  const r1=[[0,103],[10,110],[22,107],[34,118],[48,122],[62,136],[77,143],[92,156],[110,166],[126,180],[142,193],[154,207],[165,220],[174,234],[181,248],[187,270]];
  polyPix(g,r1.concat([[0,270]]),'#0a2f5e');
  polyPix(g,[[0,120],[20,128],[44,144],[70,162],[104,186],[134,210],[160,236],[180,264],[184,270],[0,270]],'#082752');
  // lit faces on ridge 1
  polyPix(g,[[22,113],[34,123],[48,127],[60,140],[46,136],[32,128],[18,120]],'#0f4474');
  polyPix(g,[[77,148],[92,160],[110,171],[124,184],[112,184],[94,174],[80,164]],'#0d3c6b');
  polyPix(g,[[126,186],[142,199],[154,213],[166,226],[158,228],[144,212],[128,198]],'#0c3a68');
  polyPix(g,[[2,113],[9,116],[20,113],[13,120],[2,119]],'#176998');
  snowEdge(g,r1,[4,5,4,6,5,5,6,5,5,6,5,6,5,6,5,6],['#328cb6','#79d3ea','#cbf7ff']);

  // ridge 2 : middle shelf
  const r2=[[0,136],[12,142],[24,140],[38,151],[52,155],[68,169],[84,176],[100,191],[118,203],[134,218],[148,235],[158,251],[165,270]];
  polyPix(g,r2.concat([[0,270]]),'#0c4275');
  // carved faces
  polyPix(g,[[0,156],[24,162],[52,178],[82,194],[108,212],[132,232],[150,254],[158,270],[132,270],[112,242],[86,220],[56,198],[26,180],[0,170]],'#0e4a7e');
  polyPix(g,[[40,160],[68,175],[88,188],[106,204],[126,218],[142,236],[152,254],[142,256],[128,238],[110,222],[90,207],[70,193],[48,174]],'#105489');
  polyPix(g,[[100,204],[118,214],[134,228],[148,246],[156,262],[146,266],[134,248],[120,234],[104,218]],'#0d467a');
  polyPix(g,[[0,190],[26,198],[54,214],[80,230],[100,250],[110,270],[0,270]],'#082957');
  snowEdge(g,r2,[7,9,7,10,8,10,9,10,9,10,9,10,9],['#3b9fc7','#89e1f3','#d8fbff'],'#082650');
  // attached snow shelves / drifts on ridge 2
  polyPix(g,[[4,149],[16,153],[30,161],[42,170],[36,175],[22,167],[8,160],[1,154]],'#55bddc');
  polyPix(g,[[6,149],[17,152],[29,159],[35,165],[26,163],[13,157],[5,153]],'#a6ecf8');
  polyPix(g,[[56,175],[68,180],[82,190],[94,202],[88,206],[76,196],[62,186],[52,180]],'#3e9fc5');
  polyPix(g,[[58,175],[69,179],[81,188],[89,197],[80,193],[68,186],[58,180]],'#8ee2f3');
  polyPix(g,[[118,217],[130,227],[141,242],[135,247],[124,234],[113,224]],'#4db6d7');
  // cracks & ice glints
  strokePix(g,[[34,170],[46,184],[44,196],[56,208]],'#07244b',1,0.6);
  strokePix(g,[[88,206],[96,220],[94,232],[104,244]],'#07244b',1,0.6);
  strokePix(g,[[122,226],[128,238],[125,248]],'#2a7ca9',1,0.6);
  for(const [x,y,c] of [[20,153,'#e0fcff'],[74,186,'#cdf8ff'],[92,202,'#8fdcf0'],[130,234,'#9ce4f4'],[48,175,'#c2f4fd']]) P(g,x,y,c);

  // ridge 3 : nearest dark shelf
  const r3=[[0,173],[14,180],[26,177],[40,190],[54,196],[68,208],[80,214],[92,228],[102,239],[110,254],[116,270]];
  polyPix(g,r3.concat([[0,270]]),'#072750');
  polyPix(g,[[0,196],[22,202],[46,214],[66,230],[80,246],[70,250],[48,231],[24,217],[0,209]],'#0b3766');
  polyPix(g,[[62,224],[82,238],[98,258],[108,270],[86,270],[74,248]],'#061f43');
  polyPix(g,[[28,188],[40,196],[58,206],[76,218],[72,226],[54,214],[36,202],[22,192]],'#0e4a7e');
  polyPix(g,[[0,226],[20,232],[44,246],[64,260],[74,270],[0,270]],'#051a3b');
  snowEdge(g,r3,[8,10,9,10,9,10,9,10,9,10,9],['#2d8bb5','#7dd8ed','#d4faff'],'#051a3c');
  // snow cap lobes on ridge 3
  polyPix(g,[[2,187],[14,191],[26,188],[36,196],[28,200],[14,198],[2,195]],'#7fd9ee');
  polyPix(g,[[4,186],[15,189],[26,186],[32,191],[18,193],[5,190]],'#d2f9ff');
  polyPix(g,[[56,205],[68,211],[80,221],[84,230],[77,228],[67,219],[56,212]],'#6bcfeb');
  // deep glints
  for(const [x,y,c] of [[10,212,'#123f70'],[24,222,'#103a68'],[42,236,'#0d3260'],[60,250,'#0d3260'],[36,250,'#206a99'],[76,262,'#15507f']]) P(g,x,y,c);
  // tiny snow dust on dark rock
  for(const [x,y,c] of [[28,210,'#9ee7f6'],[52,226,'#4ea8cd'],[86,256,'#3c93be'],[12,242,'#3a90bb'],[102,266,'#5bb8d8']]) { P(g,x,y,c); if(x%2===0)P(g,x+1,y,c); }

/* ---- right low bank ---- */
  const bank=[[428,270],[438,250],[448,236],[457,223],[468,215],[477,212],[480,213],[480,270]];
  polyPix(g,bank,'#082852');
  snowEdge(g,[[446,239],[455,229],[465,219],[475,214],[480,214]],[7,8,7,7,6],['#3f9dc4','#79d6eb','#c1f5ff']);
  polyPix(g,[[448,252],[462,242],[474,247],[480,243],[480,270],[440,270]],'#0a315e');
  polyPix(g,[[457,223],[462,235],[452,248],[446,240]],'#0d4374');

  /* ---- foreground snow shelf ---- */
  const topY=[];
  for(let x=0;x<W;x++){
    topY[x]=Math.round(GROUND+1 + 0.9*Math.sin(x*0.055+0.4) + 0.7*Math.sin(x*0.17+2) + (x<112? 3*smooth(clamp((112-x)/34)) : 0));
  }
  // body gradient bands
  const bands=[[0,2,'#c3f1fd'],[2,4,'#8fdcf1'],[4,12,'#3597c0'],[12,24,'#14608f'],[24,38,'#0c4575'],[38,50,'#082f5a']];
  for(const [b0,b1,col] of bands){
    g.fillStyle=col;
    for(let x=0;x<W;x++){
      const ya=topY[x]+b0, yb=(x===W-1?topY[x]:topY[x])+b1;
      g.fillRect(x, ya, 1, b1-b0);
    }
  }
  // dither the band boundaries
  for(let x=0;x<W;x++){
    const yb=topY[x];
    for(let k=0;k<bands.length-1;k++){
      const yy=yb+bands[k][1], yy2=yb+bands[k+1][1];
      for(let d=-3;d<=3;d++){
        const v=Math.abs(d)/4;
        if(k%2===0){
          if((((x+d*2+1000)&3)===0)||(((x+d*3)&7)<2)) P(g,x,yy+d,bands[(d<0?k:k+1)][2]);
        }else{
          if((((x+500)&3)===0)||((x&7)===2)) P(g,x,yy+d,bands[(d<0?k:k+1)][2]);
        }
      }
    }
  }
  // top snow rim
  for(let x=0;x<W;x++){
    P(g,x,topY[x]-1,'#eafcff');
    P(g,x,topY[x],'#d9f8ff');
    if((x*13%17)<11) P(g,x,topY[x]+1,'#b8edfc');
  }
  // snow drifts / highlights
  for(const [ex,ey,erx,ery,col] of [[22,242,20,3,'#c0f0fc'],[68,258,26,4,'#0e4c7c'],[126,266,30,4,'#0b3c6b'],[362,240,16,3,'#9fe5f4'],[416,255,22,4,'#0d4777'],[330,266,34,5,'#0a3561']]){
    // clip manually to snow area by only drawing if below top
    const tmp=makeCanvas(W,H), tg=ctxOf(tmp);
    ellipsePix(tg,ex,ey,erx,ery,col);
    const id=tg.getImageData(0,0,W,H).data;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      if(id[(y*W+x)*4+3] && y>topY[Math.min(W-1,x)]+2){ P(g,x,y,col); }
    }
  }
  // ice glints on shelf
  for(const [x,y,c] of [[40,232,'#ffffff'],[58,234,'#aeeffb'],[150,231,'#d6f8ff'],[312,232,'#b6effb'],[372,254,'#1a6a98'],[392,233,'#e1fbff'],[430,247,'#92dcf0'],[24,247,'#8dd8ee']]){
    P(g,x,y,c); if((x%3)===0){P(g,x+1,y,c);}
  }

  /* ---- central altar ---- */
  // rock body
  const rock=[[183,224],[190,236],[202,249],[214,270],[266,270],[279,249],[291,234],[298,223],[289,216],[191,216]];
  polyPix(g,rock,'#08264c');
  // facets
  polyPix(g,[[185,228],[196,241],[214,270],[222,270],[203,242],[192,224]],'#0c3665');
  polyPix(g,[[298,225],[288,238],[277,253],[266,270],[258,270],[272,247],[284,232],[291,220]],'#0b3060');
  polyPix(g,[[204,244],[222,251],[230,270],[214,270],[210,254]],'#0a2c56');
  polyPix(g,[[262,241],[282,236],[276,251],[262,270],[248,270],[258,250]],'#061d3f');
  polyPix(g,[[230,252],[244,247],[250,256],[248,270],[230,270]],'#0d3a6b');
  // top plateau
  ellipsePix(g,240,224,58,8.2,'#061b3b');
  ellipsePix(g,240,223,57,7.4,'#2c8fbd');
  ellipsePix(g,240,222.4,55,6.5,'#7fd9ee');
  ellipsePix(g,238,221.4,48,4.9,'#c4f3fe');
  ellipsePix(g,230,220.5,32,2.7,'#e9fcff');
  // top snow scallops
  ellipsePix(g,192,224,8,3,'#d5f8ff');
  ellipsePix(g,292,224,8,3,'#9fe7f6');
  ellipsePix(g,264,226,10,2,'#8fdef0');
  ellipsePix(g,214,226,9,2,'#7bd3ea');
  // hanging snow lip
  for(const [x0,x1,yy,col] of [[196,286,228,'#9fe7f6'],[210,274,230,'#5cc1df'],[224,262,232,'#2c8fbd']]){
    for(let x=x0;x<=x1;x++){
      const sag=Math.round(Math.sin((x-x0)/(x1-x0)*Math.PI)*2.2);
      P(g,x,yy+sag,col);
      if(x%5!==0) P(g,x,yy+sag-1,col);
    }
  }
  // frozen drips / ice pillars on altar
  for(const [x,y,h,col] of [[193,229,6,'#8fe2f2'],[289,229,7,'#5cc1dd'],[206,234,4,'#3fa3c8'],[276,236,5,'#2f8bb8'],[238,235,5,'#4fb4d4']]){
    R(g,x,y,1,h,col); P(g,x,y+h,col==='#8fe2f2'?'#d9fbff':col);
  }
  // snow resting at rock foot
  ellipsePix(g,200,266,25,3,'#a9ebf8');
  ellipsePix(g,282,267,23,3,'#6ec9e3');
  ellipsePix(g,236,268,30,2,'#3f9dc2');
}

/* ============================================================
   SEATED FRONT SPRITE
   ============================================================ */
const SEAT = { w:136, h:144, ox:68, oy:134, cv:null, tips:[] };

function buildSeatSprite(){
  const c=makeCanvas(SEAT.w,SEAT.h), g=ctxOf(c), ox=SEAT.ox, oy=SEAT.oy;
  const OUT=C.out;
  const P2=(test,b,fill,outline=OUT)=>paintShape(g,ox,oy,b[0],b[1],b[2],b[3],test,fill,outline);
  const S=(pts,color,w)=>strokePix(g,pts.map(p=>[ox+p[0],oy+p[1]]),color,w);
  const D=(x,y,col)=>P(g,ox+x,oy+y,col);

  /* ---------- antlers (behind head) ---------- */
  const antlerBase=[
    [[0,0],[0,-5],[2,-10],[5,-15],[9,-19],[14,-21],[19,-20]],
    [[2,-10],[-3,-12],[-6,-16],[-7,-21],[-6,-25]],
    [[5,-15],[3,-19],[3,-23],[5,-28]],
    [[9,-19],[11,-24],[15,-28],[17,-31]],
    [[14,-21],[19,-24],[24,-25],[28,-24]]
  ];
  SEAT.tips=[];
  const drawAntler=(flip)=>{
    const mx=flip?-1:1;
    const all=antlerBase.map(branch=>branch.map(p=>[p[0]*mx+8*mx,p[1]-89]));
    const mapped=all.map(branch=>branch.map(p=>[ox+p[0],oy+p[1]]));
    // halo (kept subtle and tight so the silhouette stays crisp)
    for(const b of mapped) strokePix(g,b,'rgba(70,200,242,0.10)',7,0.55);
    for(const b of mapped) strokePix(g,b,'#0a376b',4,0.45);
    for(const b of mapped) strokePix(g,b,'#41cdf0',2,0.45);
    for(const b of mapped) strokePix(g,b,'#d7fcff',1,0.45);
    // bright tips + twinkle anchors
    for(const b of all){
      const tip=b[b.length-1];
      R(g,ox+tip[0]-1, oy+tip[1]-1, 2,2,'#effeff');
      if(tip[1]<-100) SEAT.tips.push({x:tip[0], y:tip[1]});
    }
  };
  drawAntler(false); drawAntler(true);

  /* ---------- ears ---------- */
  for(const flip of [false,true]){
    const mx=flip?-1:1;
    const cx=22.5*mx, cy=-88.5, rot=-0.30*mx;
    P2(ellTest(cx,cy,10.8,5.5,rot),[-34,-97,68,20],
      (x,y)=>rampCol(x*mx, y, [[232,250,255],[206,239,253],[164,219,246],[116,185,230]], -95,-82));
    // inner ear
    const ie=ellTest(23.4*mx,-88.2,6.6,2.8,rot);
    P2(ie,[-34,-97,68,20],(x,y)=>rampCol(x*mx,y,[[132,205,241],[95,177,226],[68,151,211]],-93,-84),null);
    // inner tuft highlight
    S([[20*mx,-87.6],[24*mx,-88.7],[28*mx,-89.7]],'#a8e6fa',1);
    S([[21.5*mx,-89.2],[24*mx,-90.0]],'#e3fbff',1);
  }

  /* ---------- head ---------- */
  const headTest=(x,y)=>ellTest(0,-80,18.6,15.6,0)(x,y)||ellTest(0,-74.6,19.6,12.0,0)(x,y);
  P2(headTest,[-23,-99,46,40],(x,y)=>{
    const cols=[[172,218,247],[198,234,252],[224,246,255],[244,253,255],[249,254,255],[234,249,255],[211,238,252]];
    // a little side shading on the right cheek
    if(x>11 && y>-73) return rampCol(x,y,[[206,235,251],[182,222,247]],-72,-64);
    return rampCol(x,y,cols,-97,-62);
  });
  // soft top highlight
  const hl=ellTest(-5,-90.5,9,3.1,-0.18);
  P2(hl,[-18,-97,28,14],(x,y)=> y<-89?'#dcf6ff':null,null);
  // forehead star glow
  starPix(g,ox-0,oy-89,5,'rgba(92,220,255,0.55)','#c9fbff');
  starPix(g,ox,oy-89,3,'#aef3ff','#ffffff');
  D(0,-92,'#ffffff'); D(0,-86,'#ffffff'); D(-3,-89,'#e8feff'); D(3,-89,'#e8feff');

  // closed serene eyes
  const eye=[[-3,-1],[-2,0],[-1,1],[0,1],[1,1],[2,0],[3,-1]];
  for(const mx of [-1,1]){
    for(const [dx,dy] of eye){
      D(9*mx+dx*mx, -79+dy, '#081c38');
    }
    // tiny lash
    D(12*mx, -81, '#081c38'); D(13*mx, -81, '#0d2948');
  }
  // cheeks
  for(const mx of [-1,1]){
    D(13*mx,-72,'#ffd9e8'); D(14*mx,-72,'#ffd9e8'); D(13*mx,-71,'#ffe6f0');
  }
  // nose
  for(const [x,y,c] of [[-2,-78,'#0a1d3a'],[-1,-78,'#0a1d3a'],[0,-78,'#17335a'],[1,-78,'#0a1d3a'],[2,-78,'#0a1d3a'],[-1,-77,'#0a1d3a'],[0,-77,'#0a1d3a'],[1,-77,'#0a1d3a'],[-2,-77,'#5d86ab']]){
    D(x,y,c);
  }
  // mouth
  for(const [x,y,c] of [[0,-76,'#12305a'],[0,-75,'#12305a'],[-1,-74,'#12305a'],[-2,-74,'#12305a'],[-3,-73,'#12305a'],[-4,-74,'#12305a'],[1,-74,'#12305a'],[2,-74,'#12305a'],[3,-73,'#12305a'],[4,-74,'#12305a']]){
    D(x,y,c);
  }

  /* ---------- cloak base ---------- */
  const cloakPts=[[-17,-66],[17,-66],[27,-43],[35,-20],[39,-8],[-39,-8],[-35,-20],[-27,-43]];
  const cloakTest=(x,y)=> inPoly(cloakPts,x,y) || ((x*x)/(40.2*40.2)+((y+9.4)*(y+9.4))/(10.6*10.6)<=1);
  P2(cloakTest,[-44,-72,88,80],(x,y)=>{
    const cols=[[14,56,122],[13,50,114],[11,44,104],[10,38,94],[9,32,84],[7,27,72],[6,22,62],[5,18,52]];
    return rampCol(x+ (y<-20? (y+64)*-0.15 : 0), y, cols, -68, 2);
  });

  /* ---------- chest / inner robe ---------- */
  const chestPts=[[-10,-66],[10,-66],[13,-53],[15,-34],[15,-25],[-15,-25],[-15,-34],[-13,-53]];
  P2((x,y)=>inPoly(chestPts,x,y),[-17,-69,34,47],(x,y)=>rampCol(x,y,[[196,236,252],[224,247,255],[244,253,255],[215,241,252],[167,216,243]],-66,-25),'#061a3d');
  // chest fluff lines
  D(-4,-55,'#b9e4f8'); D(-4,-54,'#b9e4f8'); D(4,-52,'#c6ebfa'); D(0,-48,'#d3f1fc');

  /* ---------- lapels ---------- */
  const lapL=[[-16,-66],[-20,-58],[-26,-44],[-33,-27],[-37,-10],[-27,-5],[-18,-11],[-12,-29],[-8,-46],[-7,-63]];
  const lapR=lapL.map(p=>[-p[0],p[1]]);
  P2((x,y)=>inPoly(lapL,x,y),[-39,-69,33,68],(x,y)=>rampCol(x,y,[[17,66,140],[15,59,130],[13,52,120],[11,45,108],[9,37,96],[8,30,82],[6,24,68]],-66,-4));
  P2((x,y)=>inPoly(lapR,x,y),[6,-69,33,68],(x,y)=>rampCol(x,y,[[14,58,124],[13,52,116],[11,46,106],[10,40,96],[8,33,84],[7,27,72],[5,21,60]],-66,-4));
  // lapel rims (inside highlight)
  S([[-18,-58],[-24,-45],[-31,-27],[-35,-12]],'#2f84d8',1.7);
  S([[-20,-52],[-25,-43],[-29,-34]],'#6fd2fa',1.1);
  S([[18,-58],[24,-45],[31,-27],[35,-12]],'#2468b8',1.7);
  S([[20,-52],[25,-43],[29,-34]],'#49a7e4',1.1);
  // fold shadows
  S([[-12.5,-48],[-16,-36],[-22,-22],[-23,-12]],'#061c46',1.6);
  S([[12.5,-48],[16,-36],[22,-22],[23,-12]],'#061a42',1.6);
  // soft fabric sheen on lower cloak
  S([[-31,-18],[-34,-11],[-30,-7]],'#225fae',1.2);
  S([[31,-18],[34,-11],[30,-7]],'#1d53a0',1.2);

  /* ---------- lap + crossed legs ---------- */
  P2(ellTest(0,-19.4,24.6,8.2,0),[-28,-30,56,23],(x,y)=>rampCol(x,y,[[236,251,255],[208,239,252],[168,218,243],[126,188,230]],-26,-12));
  // far (right) leg
  S([[22,-21.5],[14,-19],[3,-15.6],[-5,-13.5]],OUT,10);
  S([[22,-21.5],[14,-19],[3,-15.6],[-5,-13.5]],'#b9e2f8',7.5);
  S([[20,-23.2],[13,-20.8],[4,-17.6]],'#dff5ff',1.6);
  // near (left) leg
  S([[-22,-22],[-14,-19.5],[-3,-16],[5,-13.8]],OUT,10);
  S([[-22,-22],[-14,-19.5],[-3,-16],[5,-13.8]],'#e8f9ff',7.5);
  S([[-20,-23.8],[-13,-21.4],[-4,-18]],'#ffffff',1.8);
  // crossing crease
  D(0,-18,'#78b0d6'); D(1,-17,'#9ecdea'); D(2,-16,'#78b0d6');
  // socks / hooves
  P2(ellTest(-4.2,-12.2,3.5,3.1,0),[-11,-17,13,11],(x,y)=> y<-12?'#f2fcff':'#c4e8fa');
  P2(ellTest(4.0,-12.2,3.5,3.1,0),[-8,-17,14,11],(x,y)=> y<-12?'#e9f9ff':'#b4def5');
  for(const dx of [-4,4]){ D(dx-1,-10,'#0b254a'); D(dx,-10,'#0b254a'); D(dx+1,-10,'#0b254a'); D(dx-1,-11,'#0b254a'); D(dx+1,-11,'#0b254a'); D(dx,-11,'#17365f'); }
  // knee creases
  D(-21,-18,'#a5d3ee'); D(-20,-17,'#a5d3ee'); D(21,-18,'#9dcbe8'); D(-14,-14,'#8ebfe0');

  /* ---------- sleeves ---------- */
  const slvL=[[-20,-53],[-26,-45],[-19,-37.5],[-7,-40]];
  const slvR=slvL.map(p=>[-p[0],p[1]]);
  S(slvR,OUT,12); S(slvR,'#0f357c',9.5);
  S(slvR.map(p=>[p[0]-0.5,p[1]-1.5]),'#286fc0',2.2);
  S(slvR.map(p=>[p[0]-0.5,p[1]-2.3]),'#58b2eb',1.1);
  S(slvL,OUT,12); S(slvL,'#13408b',9.5);
  S(slvL.map(p=>[p[0]+0.5,p[1]-1.5]),'#378ad4',2.2);
  S(slvL.map(p=>[p[0]+0.5,p[1]-2.3]),'#86d3f6',1.1);

  /* ---------- praying hands ---------- */
  P2(ellTest(-2.6,-40,2.9,7.0,0.02),[-8,-49,8,18],(x,y)=>rampCol(x,y,[[250,254,255],[244,253,255],[226,246,255],[201,233,250]],-46,-33));
  P2(ellTest(2.6,-40,2.9,7.0,-0.02),[0,-49,8,18],(x,y)=>rampCol(x,y,[[240,252,255],[222,245,255],[200,232,251],[171,214,243]],-46,-33));
  // fingers
  D(-3,-43,'#a7d3ec'); D(-3,-42,'#a7d3ec'); D(-3,-41,'#a7d3ec'); D(-3,-40,'#a7d3ec');
  D(3,-43,'#8fc3e4'); D(3,-42,'#8fc3e4'); D(3,-41,'#8fc3e4'); D(3,-40,'#8fc3e4');
  D(0,-46,'#0a2248'); D(0,-45,'#0a2248'); D(0,-44,'#12325c'); D(0,-38,'#12325c'); D(0,-35,'#0a2248');
  D(-1,-34,'#f7feff'); D(1,-34,'#e0f5ff');
  // cuffs
  D(-6,-34,'#061a3c'); D(6,-34,'#061a3c');
  // clasp star above the hands
  starPix(g,ox,oy-55,4,'rgba(104,224,255,0.5)','#c7faff');
  starPix(g,ox,oy-55,2,'#8eeeff','#ffffff');

  // bottom cloak rim glint
  for(const [x,y,c] of [[-36,-12,'#3e97e2'],[-35,-9,'#2b7bd0'],[-30,-5,'#4ba9ea'],[-24,-2,'#2b7bd0'],[-11,0,'#245fae'],[11,0,'#1f56a2'],[23,-2,'#3d92da'],[33,-5,'#245fae'],[37,-10,'#3e97e2']]){
    D(x,y,c);
  }

  /* ---------- starry mantle: top-most sparkles ---------- */
  const cloakStars=[
    [-34,-12,2,'g'],[-29,-7,2,'w'],[-23,-4,1,'c'],[-35,-19,1,'c'],[-31,-22,1,'w'],[-37,-15,1,'c'],[-27,-29,2,'g'],[-26,-20,1,'w'],[-38,-11,1,'c'],
    [34,-12,2,'g'],[29,-7,2,'w'],[23,-4,1,'c'],[35,-19,1,'c'],[31,-22,1,'w'],[37,-15,1,'c'],[27,-29,2,'g'],[26,-20,1,'w'],[38,-11,1,'c'],
    [-22,-47,1,'c'],[-18,-50,2,'w'],[-16,-43,1,'w'],[-25,-42,1,'c'],[-13,-48,1,'c'],[-22,-39,1,'w'],
    [22,-47,1,'c'],[18,-50,2,'w'],[16,-43,1,'w'],[25,-42,1,'c'],[13,-48,1,'c'],[22,-39,1,'w'],
    [-13,-59,1,'w'],[13,-60,1,'w'],[-9,-9,1,'c'],[9,-9,1,'c']
  ];
  for(const [x,y,s,k] of cloakStars){
    if(s>=2){
      if(k==='g'){ starPix(g,ox+x,oy+y,2,'rgba(98,222,255,0.35)','#b9f6ff'); }
      else starPix(g,ox+x,oy+y,1,'#9ceeff','#f4ffff');
    } else {
      D(x,y,k==='w'?'#f0feff':k==='c'?'#8fe5fb':'#6ecbf0');
    }
  }

  SEAT.cv=c;
}

/* ============================================================
   SIDE-VIEW RIG (run / skid / turn / crouch / jump / land / spin)
   ============================================================ */
const SIDE_BUF = { cv: makeCanvas(184,144), ox: 92, oy: 76 };
SIDE_BUF.g = ctxOf(SIDE_BUF.cv);
const CYCLE = 38.5;
const SIDE_K = 1.12;
const HIPS = { hn:[-12.2,3.5], hf:[-10.2,3.3], fn:[9.4,3.5], ff:[11.2,3.3] };

function keyScalar(s, keys){
  if(s<=keys[0][0]) return keys[0][1];
  for(let i=0;i+1<keys.length;i++){
    if(s<=keys[i+1][0]){
      const t=smooth((s-keys[i][0])/(keys[i+1][0]-keys[i][0]));
      return lerp(keys[i][1],keys[i+1][1],t);
    }
  }
  return keys[keys.length-1][1];
}
function keyFoot(s, keys){
  if(s<=keys[0][0]) return {x:keys[0][1], y:keys[0][2]};
  for(let i=0;i+1<keys.length;i++){
    if(s<=keys[i+1][0]){
      const t=smooth((s-keys[i][0])/(keys[i+1][0]-keys[i][0]));
      return {x:lerp(keys[i][1],keys[i+1][1],t), y:lerp(keys[i][2],keys[i+1][2],t)};
    }
  }
  const k=keys[keys.length-1]; return {x:k[1],y:k[2]};
}
function solveLeg(hip, foot, bendSign, L1=7.4, L2=10.4){
  let dx=foot.x-hip[0], dy=foot.y-hip[1];
  let d=Math.hypot(dx,dy);
  const max=L1+L2-0.16;
  if(d>max){ dx*=max/d; dy*=max/d; d=max; }
  if(d<1.5){ d=1.5; }
  const a=(L1*L1-L2*L2+d*d)/(2*d);
  const h=Math.sqrt(Math.max(0,L1*L1-a*a));
  const ux=dx/d, uy=dy/d, nx=-uy, ny=ux;
  return { knee:{x:hip[0]+ux*a+nx*h*bendSign, y:hip[1]+uy*a+ny*h*bendSign}, foot:{x:hip[0]+dx, y:hip[1]+dy} };
}

function fillWorldPoly(g, pts, fill, outline){
  const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
  const x0=Math.floor(Math.min(...xs))-2, y0=Math.floor(Math.min(...ys))-2;
  const x1=Math.ceil(Math.max(...xs))+2, y1=Math.ceil(Math.max(...ys))+2;
  paintWorld(g,x0,y0,x1-x0,y1-y0,(X,Y)=>inPoly(pts,X,Y),()=>fill,outline);
}

function drawSideRig(g, PS, px, py){
  const tilt=PS.tilt||0, dir=PS.dir||1, co=Math.cos(tilt), si=Math.sin(tilt);
  const K=SIDE_K;
  const tf=(lx,ly)=>[px + (lx*co - ly*si)*K*dir, py + (lx*si + ly*co)*K];
  const inv=(wx,wy)=>{ const dx=(wx-px)*dir/K, dy=(wy-py)/K; return [dx*co+dy*si, -dx*si+dy*co]; };
  const OUTL=C.out;
  const hb=PS.headBob||[0,0];

  function paintLocal(g, b, test, fill, outline){
    const cs=[[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]].map(p=>tf(p[0],p[1]));
    const xs=cs.map(p=>p[0]), ys=cs.map(p=>p[1]);
    const x0=Math.floor(Math.min(...xs))-3, y0=Math.floor(Math.min(...ys))-3;
    const x1=Math.ceil(Math.max(...xs))+3, y1=Math.ceil(Math.max(...ys))+3;
    paintWorld(g,x0,y0,x1-x0,y1-y0,
      (X,Y)=>{ const p=inv(X+0.5,Y+0.5); return test(p[0],p[1]); },
      (X,Y)=>{ const p=inv(X+0.5,Y+0.5); return fill?fill(p[0],p[1],X,Y):null; },
      outline);
  }

  /* ---------- cape ---------- */
  function capeGeom(layer){
    const cp=PS.cape, n=6, upper=[], lower=[], centers=[], normals=[], halves=[];
    const reach=cp.trail*(layer?1.07:1);
    for(let i=0;i<=n;i++){
      const u=i/n;
      const wave=Math.sin(cp.phase - u*4.6 + (layer?0.85:0));
      const cx=-10.5 - reach*u - (layer?2.2*u:0);
      const cy=-5.0 + cp.lift*(0.25+0.75*u) + wave*cp.amp*(0.10+0.90*u) + 1.6*u + (layer?1.5*u:0);
      centers.push([cx,cy]);
    }
    for(let i=0;i<=n;i++){
      const a=centers[Math.max(0,i-1)], b=centers[Math.min(n,i+1)];
      let tx=b[0]-a[0], ty=b[1]-a[1]; const l=Math.hypot(tx,ty)||1; tx/=l; ty/=l;
      const nx=-ty, ny=tx; normals.push([nx,ny]);
      const u=i/n;
      const hw=layer ? (3.9-3.0*u) : (5.2-3.85*u);
      halves.push(hw);
      upper.push([centers[i][0]+nx*hw, centers[i][1]+ny*hw]);
      lower.push([centers[i][0]-nx*hw, centers[i][1]-ny*hw]);
    }
    return {upper,lower,centers,normals,halves};
  }
  // under layer
  {
    const cg=capeGeom(1);
    fillWorldPoly(g, cg.upper.concat(cg.lower.slice().reverse()).map(p=>tf(p[0],p[1])), '#071c46', '#03101f');
  }
  // main cape
  const cg=capeGeom(0);
  fillWorldPoly(g, cg.upper.concat(cg.lower.slice().reverse()).map(p=>tf(p[0],p[1])), '#0d3280', OUTL);
  // highlight stripe near the upper edge
  {
    const hp=[];
    for(let i=1;i<=5;i++){
      const u=i/6;
      hp.push(tf(cg.centers[i][0]+cg.normals[i][0]*cg.halves[i]*0.42, cg.centers[i][1]+cg.normals[i][1]*cg.halves[i]*0.42));
    }
    strokePix(g,hp,'#2468c4',1.7,0.5);
    strokePix(g,hp.slice(0,3),'#6ac8f2',1,0.5);
    // lower rim shade
    const lp=[];
    for(let i=2;i<=5;i++){
      const u=i/6;
      lp.push(tf(cg.centers[i][0]-cg.normals[i][0]*cg.halves[i]*0.72, cg.centers[i][1]-cg.normals[i][1]*cg.halves[i]*0.72));
    }
    strokePix(g,lp,'#09245c',1,0.5);
  }
  // cape stars
  for(const u of [0.36,0.55,0.72,0.84]){
    const c=cg.centers[Math.round(u*6)];
    const p=tf(c[0]+ (u>0.6?1:-1), c[1]+0.5);
    P(g, Math.round(p[0]), Math.round(p[1]), u>0.7?'#bff5ff':'#e9feff');
    if(u===0.55){ P(g,Math.round(p[0])+1,Math.round(p[1]),'#74d8f4'); P(g,Math.round(p[0]),Math.round(p[1])+1,'#74d8f4'); }
  }

  /* ---------- far legs ---------- */
  function drawSideLeg(hip, foot, bend, far){
    const sol=solveLeg(hip, foot, bend);
    const Hp=tf(hip[0],hip[1]), Kp=tf(sol.knee.x,sol.knee.y), Fp=tf(sol.foot.x,sol.foot.y);
    // thigh & shank
    strokePix(g,[Hp,Kp],OUTL, far?5:5, 0.42);
    strokePix(g,[Kp,Fp],OUTL, far?4:4, 0.42);
    strokePix(g,[Hp,Kp], far?'#6d9bcd':'#c9ebfc', far?3:3, 0.42);
    strokePix(g,[Kp,Fp], far?'#5a87bd':'#a6d6f2', far?2:2, 0.42);
    if(!far){
      // top light along the thigh
      const a=tf(hip[0]*0.72+sol.knee.x*0.28+0.3, hip[1]*0.72+sol.knee.y*0.28-1.0);
      const b=tf(hip[0]*0.28+sol.knee.x*0.72+0.3, hip[1]*0.28+sol.knee.y*0.72-1.0);
      strokePix(g,[a,b],'#eefbff',1,0.5);
      // knee tuft
      const kp=Math.round(Kp[0]), kq=Math.round(Kp[1]);
      R(g,kp-1,kq-1,2,2,'#e6f8ff');
      R(g,kp-1,kq,1,1,'#7fb4da');
    } else {
      const kp=Math.round(Kp[0]), kq=Math.round(Kp[1]);
      R(g,kp-1,kq-1,2,2,'#8eb6dc');
    }
    // slender shank highlight
    const mid=tf((sol.knee.x+sol.foot.x)/2+0.3, (sol.knee.y+sol.foot.y)/2);
    const low=tf(sol.knee.x*0.25+sol.foot.x*0.75+0.3, sol.knee.y*0.25+sol.foot.y*0.75);
    strokePix(g,[mid,low],far?'#7ea9d4':'#dff6ff',1,0.5);
    // hoof
    const fx=Math.round(Fp[0]), fy=Math.round(Fp[1]);
    R(g,fx-2,fy-1,4,3,OUTL);
    R(g,fx-2,fy-1,4,1,far?'#25436b':'#3b5f90');
    R(g,fx-1,fy+1,2,1,far?'#3d6088':'#5a82b0');
  }
  drawSideLeg(HIPS.hf, PS.feet.hf, 1, true);
  drawSideLeg(HIPS.ff, PS.feet.ff, -1, true);

  /* ---------- tail ---------- */
  {
    const tailBob=Math.sin((PS.cape.phase||0)*1.0)*0.9;
    const tx=-17.2, ty=-4.2+tailBob*0.6;
    paintLocal(g,[tx-5.5,ty-5.5,tx+4.5,ty+4.5],(x,y)=>((x-tx)*(x-tx))/(4.0*4.0)+((y-ty)*(y-ty))/(3.1*3.1)<=1,
      (x,y)=> y<ty-0.5?'#f0fcff': y<ty+1.2?'#cdecfc':'#8fc5e9', OUTL);
  }

  /* ---------- neck (tucked under body at the shoulder) ---------- */
  {
    const n0=tf(6.2,-1.0), n1=tf(14.2+hb[0]*0.72,-8.6+hb[1]*0.72);
    strokePix(g,[n0,n1],OUTL,9,0.42);
    strokePix(g,[n0,n1],'#c2e8fb',7,0.42);
    strokePix(g,[tf(7.0,-2.6),tf(13.2+hb[0]*0.62,-9.4+hb[1]*0.62)],'#e9f9ff',2,0.45);
  }

  /* ---------- body ---------- */
  paintLocal(g,[-19,-11,15,11],(x,y)=>((x+1.4)*(x+1.4))/(15.7*15.7)+(y*y)/(8.9*8.9)<=1,
    (x,y)=>rampCol(x,y,[[226,247,255],[201,236,253],[172,219,245],[140,197,236],[106,168,217]],-9.5,9.5), OUTL);
  // belly / chest fluff
  paintLocal(g,[-8,-2,15,9],(x,y)=>((x-3.2)*(x-3.2))/(10.4*10.4)+((y-3.2)*(y-3.2))/(4.4*4.4)<=1,
    (x,y)=>rampCol(x,y,[[250,254,255],[240,252,255],[217,243,253],[190,228,248]],0,7.5), null);
  // back cloak patch
  paintLocal(g,[-17,-10,9,0],(x,y)=>inPoly([[-16.8,-3.6],[-12.4,-7.1],[-5.2,-8.2],[2.4,-8.1],[6.2,-6.0],[1.2,-4.4],[-6,-4.0],[-12.2,-2.8]],x,y),
    (x,y)=> y<-6.4?'#134091':'#0d3280', null);
  {
    const a=tf(-12.4,-7.1), b=tf(-4.8,-8.1), c=tf(2.0,-7.9);
    strokePix(g,[a,b,c],'#327fd6',1.4,0.5);
    const s1=tf(-8,-5.6), s2=tf(-1.5,-6.0), s3=tf(2.8,-5.2);
    starPix(g,Math.round(s1[0]),Math.round(s1[1]),1,'#9eeeff','#ffffff');
    P(g,Math.round(s2[0]),Math.round(s2[1]),'#e9feff');
    P(g,Math.round(s3[0]),Math.round(s3[1]),'#7cd9f5');
  }
  // top highlight on rump
  {
    const a=tf(-13.5,-4.5), b=tf(-9,-7.0), c=tf(-3,-8.0);
    strokePix(g,[a,b,c],'#f2fcff',1.2,0.5);
  }

  /* ---------- near legs ---------- */
  drawSideLeg(HIPS.hn, PS.feet.hn, 1, false);
  drawSideLeg(HIPS.fn, PS.feet.fn, -1, false);

  /* ---------- antlers ---------- */
  const antlerBranches=[
    [[0,0],[-1,-5],[-2,-10],[-1,-15],[2,-19]],
    [[-1,-5],[3,-8],[5,-12]],
    [[-2,-10],[-6,-13],[-8,-17],[-7,-20]],
    [[-1,-15],[-5,-18],[-6,-21]]
  ];
  function drawSideAntler(bx,by,sc,far){
    const base=tf(bx+hb[0],by+hb[1]);
    const co2=Math.cos(tilt), si2=Math.sin(tilt);
    const m=(lx,ly)=>{ const rr=[lx*sc,ly*sc]; return [base[0]+(rr[0]*co2-rr[1]*si2)*K*dir, base[1]+(rr[0]*si2+rr[1]*co2)*K]; };
    const br=antlerBranches.map(b=>b.map(p=>m(p[0],p[1])));
    if(!far){
      for(const b of br) strokePix(g,b,'rgba(70,198,240,0.08)',6,0.55);
    }
    for(const b of br) strokePix(g,b,far?'#0a3768':'#0a3a6e',3,0.42);
    for(const b of br) strokePix(g,b,far?'#2ba7d5':'#45d0f2',2,0.42);
    for(const b of br) strokePix(g,b,far?'#a4ebfc':'#e0fdff',1,0.42);
    // bright tips
    for(const b of br){
      const tip=b[b.length-1];
      R(g,Math.round(tip[0])-1,Math.round(tip[1])-1,2,2,far?'#c4f2fd':'#f2feff');
    }
  }

  /* ---------- ears ---------- */
  function drawEar(far){
    const ea=PS.ear===undefined?0.7:PS.ear;
    const ang=lerp(-2.08,-2.82,ea);
    const bsx=(far?15.2:16.2)+hb[0], bsy=(far?-16.8:-17.2)+hb[1];
    const len=5.9;
    const cx=bsx+Math.cos(ang)*len, cy=bsy+Math.sin(ang)*len;
    paintLocal(g,[cx-8,cy-8,cx+8,cy+8],ellTest(cx,cy,6.3,2.7,ang),
      (x,y)=>rampCol(x,y, far?[[150,205,238],[118,180,224],[86,149,205]]:[[238,251,255],[210,240,254],[168,220,246],[120,186,231]], cy-4,cy+4), OUTL);
    // inner ear
    const ix=bsx+Math.cos(ang)*(len+0.6), iy=bsy+Math.sin(ang)*(len+0.6);
    paintLocal(g,[ix-6,iy-6,ix+6,iy+6],ellTest(ix,iy,3.6,1.3,ang),
      (x,y)=> far?'#5a9dd3':'#63b3e2', null);
    if(!far){
      const a=tf(ix-2.2*Math.cos(ang)+0.6, iy-2.2*Math.sin(ang)+0.6);
      const b=tf(ix+2.2*Math.cos(ang)+0.6, iy+2.2*Math.sin(ang)+0.6);
      strokePix(g,[a,b],'#9fe2f8',1,0.5);
    }
  }
  drawSideAntler(22.0,-18.2,0.86,true);
  drawEar(true);
  drawSideAntler(18.2,-18.6,1.0,false);

  /* ---------- head ---------- */
  {
    const hx=20.0+hb[0], hy=-12.2+hb[1];
    const headTest=(x,y)=> ellTest(hx,hy,8.0,6.8,0)(x,y) || ellTest(hx+6.6,hy+1.8,4.4,3.4,0)(x,y);
    paintLocal(g,[hx-11,hy-9,hx+13,hy+9],headTest,
      (x,y)=>{
        if(x>hx+2.8){
          return rampCol(x,y,[[255,255,255],[246,254,255],[229,247,255],[205,235,251]],hy-1.6,hy+5.4);
        }
        return rampCol(x,y,[[176,222,248],[204,237,253],[230,249,255],[247,254,255],[233,249,255],[203,234,251]],hy-7,hy+7);
      }, OUTL);
    // soft top highlight
    const a=tf(hx-4.8,hy-4.4), b=tf(hx+0.8,hy-5.1);
    strokePix(g,[a,b],'#f6feff',1.2,0.5);
    // nostril & mouth corner
    for(const [x,y,c] of [[29.6,-10.8,'#0a1d3a'],[30.6,-10.8,'#0a1d3a'],[30.0,-10.4,'#0a1d3a'],[29.4,-10.8,'#456a90']]){
      const q=tf(x+hb[0],y+hb[1]); P(g,Math.round(q[0]),Math.round(q[1]),c);
    }
    const m1=tf(27.4+hb[0],-8.0+hb[1]), m2=tf(28.6+hb[0],-8.2+hb[1]);
    P(g,Math.round(m1[0]),Math.round(m1[1]),'#183a63'); P(g,Math.round(m2[0]),Math.round(m2[1]),'#183a63');
  }
  const DH=(lx,ly,c)=>{ const q=tf(lx+hb[0],ly+hb[1]); P(g,Math.round(q[0]),Math.round(q[1]),c); };
  // cheek blush
  DH(18.0,-8.6,'#ffd7e8'); DH(19.0,-8.6,'#ffd7e8'); DH(18.0,-7.6,'#ffe6f0');
  // eye
  if(PS.eyeOpen){
    const cs=tf(21.4+hb[0],-12.8+hb[1]);
    const rx0=6.0, ry0=6.0;
    paintWorld(g,Math.round(cs[0]-rx0),Math.round(cs[1]-ry0),rx0*2,ry0*2,(X,Y)=>ellTest(cs[0],cs[1],1.8,2.2,0)(X,Y),()=>'#071b36',null);
    DH(20.8,-13.8,'#ffffff'); DH(22.0,-12.2,'#7fd8f4');
  } else {
    for(const [dx,dy] of [[-1.6,-1.2],[-0.5,-0.2],[0.6,-0.2],[1.7,-1.2]]) DH(21.4+dx,-12.9+dy,'#071b36');
    DH(23.3,-14.2,'#071b36');
  }
  // near ear (over head edge)
  drawEar(false);

  // ear / antler fine glints
  if(!PS.eyeOpen){
    const hp=tf(21.4+hb[0],-17.2+hb[1]);
    P(g,Math.round(hp[0]),Math.round(hp[1]),'rgba(255,255,255,0.7)');
  }
}

/* ---------- pose builders ---------- */
function runFoot(baseX, stride, lift, a, bobUp){
  const c=Math.cos(a), s=Math.sin(a);
  const l=Math.pow(Math.max(0,-s),0.85);
  return {x:baseX + stride*c - 1.8*l, y:19 + bobUp - lift*l};
}
function runPoseAt(x, phase, extra){
  const bobUp=3.7*Math.cos(2*phase+0.55)+0.8;
  const cy=GROUND-19-bobUp;
  const P={
    x, cy, dir:1, tilt:0.085*Math.sin(phase+0.35),
    bobUp,
    feet:{
      hn:runFoot(-12.2, 11.8, 13.4, phase+0.0, bobUp),
      hf:runFoot(-10.2, 11.2, 12.4, phase+0.55, bobUp),
      ff:runFoot(11.2, 11.2, 15.0, phase+2.55, bobUp),
      fn:runFoot(9.4, 11.6, 15.8, phase+3.15, bobUp)
    },
    cape:{trail:31.5+2.2*Math.cos(phase+0.3), amp:6.6, lift:0.7-2.6*Math.sin(2*phase+0.3), phase:phase},
    ear:0.70+0.32*Math.sin(2*phase+0.4),
    headBob:[1.5*Math.sin(phase+0.9), 1.5*Math.cos(2*phase+0.2)-0.8],
    eyeOpen:false
  };
  if(extra) Object.assign(P,extra);
  return P;
}
function runX(t){
  const u=clamp(t/T.runEnd);
  return lerp(-54, 414, u);
}
function runPhaseAtX(x){ return (x+54)/CYCLE*Math.PI*2; }
const PHASE_END = runPhaseAtX(414);

function skidPose(t){
  const u=clamp((t-T.runEnd)/(T.turnStart-T.runEnd));
  const s=smooth(clamp(u*1.25,0,1));
  const base=runPoseAt(414, PHASE_END);
  const bobUp=base.bobUp;
  const tilt=lerp(base.tilt, -0.12, s);
  const cy=GROUND-19-bobUp;
  const x=414+6*easeOut(u);
  const blend=smooth(clamp(u/0.55));
  const fy=19+bobUp;
  const brake={hn:{x:-18.2,y:fy},hf:{x:-16.2,y:fy},fn:{x:15.5,y:fy},ff:{x:17.0,y:fy}};
  const feet={};
  for(const k of ['hn','hf','fn','ff']){
    feet[k]={x:lerp(base.feet[k].x, brake[k].x, blend), y:lerp(base.feet[k].y, brake[k].y, blend)};
  }
  return {
    x, cy, dir:1, tilt, bobUp, feet,
    cape:{trail:lerp(base.cape.trail,26.5,s), amp:lerp(3.8,4.7,s), lift:lerp(base.cape.lift,2.9,s), phase:PHASE_END+u*5.2},
    ear:lerp(base.ear,0.38,s),
    headBob:[lerp(base.headBob[0],0.8,s), lerp(base.headBob[1],-0.8,s)],
    eyeOpen:false
  };
}
function turnPose(t){
  const u=clamp((t-T.turnStart)/(T.turnEnd-T.turnStart));
  const e=smooth(u);
  const ux=0.7*Math.sin(u*Math.PI*2)*Math.sin(u*Math.PI);
  const bobUp=lerp(-4.0,-1.5,e);
  return {
    x:420, cy:GROUND-19-bobUp, dir:1, tilt:lerp(-0.12,0.0,e), bobUp,
    feet:{ hn:{x:lerp(-18.2,-13.8,e), y:lerp(15,17.5,e)+ux}, hf:{x:lerp(-16.2,-11.8,e), y:lerp(15,17.5,e)-ux}, fn:{x:lerp(15.5,12.8,e), y:lerp(15,17.5,e)-ux}, ff:{x:lerp(17.0,14.6,e), y:lerp(15,17.5,e)+ux} },
    cape:{trail:lerp(26.5,29.5,e), amp:lerp(4.7,3.8,e), lift:lerp(2.9,1.6,e), phase:PHASE_END+5.2+u*9.5},
    ear:lerp(0.38,0.42,e),
    headBob:[0.8*(1-e), -0.8*(1-e)+0.5*Math.sin(u*Math.PI)],
    eyeOpen:true
  };
}
function crouchPose(t){
  const u=clamp((t-T.turnEnd)/(T.jumpStart-T.turnEnd));
  // sink down, hold, then begin to spring up in the last 14%
  const down=clamp(u/0.72);
  const spring=clamp((u-0.86)/0.14);
  const e=smooth(down);
  const sp=smooth(spring);
  const bobUp=lerp(-1.5,-7.0,e)+5.8*sp;
  const fy=19+bobUp;
  const tilt=lerp(0,0.10,e)-0.22*sp;
  return {
    x:420-1.8*e+1.8*sp, cy:GROUND-19-bobUp, dir:-1, tilt, bobUp,
    feet:{ hn:{x:lerp(-13.8,-15.6,e), y:fy}, hf:{x:lerp(-11.8,-13.8,e), y:fy}, fn:{x:lerp(12.8,15.6,e), y:fy}, ff:{x:lerp(14.6,16.6,e), y:fy} },
    cape:{trail:lerp(29.5,31.0,e), amp:lerp(3.8,3.1,e), lift:lerp(1.6,3.8,e)-1.8*sp, phase:PHASE_END+14.7+u*9.0},
    ear:lerp(0.42,0.28,e),
    headBob:[0.4*e, 1.2*e*(1-sp)],
    eyeOpen:true
  };
}
const JUMP_FEET = {
  hn:[[0,-21,19],[0.16,-22,15.2],[0.42,-5,8.6],[0.62,0,10.2],[0.82,-9,14.2],[1,-13,19.3]],
  hf:[[0,-19,18.5],[0.16,-20,14.6],[0.42,-2,8.0],[0.62,2,9.8],[0.82,-6,13.6],[1,-11.2,19.3]],
  fn:[[0,17,17.6],[0.16,20,14.2],[0.42,6,9.2],[0.62,3,10.8],[0.82,11,16.2],[1,15,19.4]],
  ff:[[0,18.6,17.2],[0.16,21,13.8],[0.42,9,8.8],[0.62,6,10.2],[0.82,13,15.8],[1,16.2,19.4]]
};
const JUMP_H=118;
const tApex = T.jumpStart + (T.land - T.jumpStart)*0.5;
function jumpPos(u){
  u=clamp(u);
  return { x:lerp(420,240,easeInOut(u)), yG:GROUND-4*JUMP_H*u*(1-u) };
}
function jumpPose(t){
  const s=clamp((t-T.jumpStart)/(T.land-T.jumpStart));
  const dur=T.land-T.jumpStart;
  const jp=jumpPos(s);
  const x=jp.x;
  const yG=jp.yG;
  const vy=-(4*JUMP_H*(1-2*s))/dur;
  const tilt=keyScalar(s,[[0,-0.26],[0.14,-0.22],[0.30,-0.06],[0.5,0.02],[0.72,0.20],[0.9,0.15],[1,0.07]]);
  const cy=yG-19;
  const feet={ hn:keyFoot(s,JUMP_FEET.hn), hf:keyFoot(s,JUMP_FEET.hf), fn:keyFoot(s,JUMP_FEET.fn), ff:keyFoot(s,JUMP_FEET.ff) };
  const ear=keyScalar(s,[[0,0.24],[0.22,0.10],[0.5,0.48],[0.86,0.34],[1,0.25]]);
  return {
    x, cy, dir:-1, tilt, bobUp:0,
    feet, ear,
    cape:{trail:36+2.2*Math.sin(s*Math.PI*2), amp:6.4+1.2*Math.sin(s*6.0), lift:clamp(-vy*0.042,-7.2,6.8), phase:PHASE_END+23.7+s*34},
    headBob:[1.1*Math.sin(s*Math.PI), -0.9*Math.sin(s*Math.PI)],
    eyeOpen:true
  };
}
function landPoseAt(u, capeExtra=0, bobExtra=0, xShift=0){
  u=clamp(u);
  const down=5.2*smooth(clamp(u/0.22))*(1-0.25*smooth(clamp((u-0.5)/0.5)));
  const bobUp=-down+bobExtra;
  const fy=19-down;
  return {
    x:240+xShift, cy:GROUND-19+down-bobExtra, dir:-1, tilt:lerp(0.08,-0.02,easeOut(u)), bobUp,
    feet:{ hn:{x:lerp(-13,-13.8,u), y:fy}, hf:{x:lerp(-11.2,-11.8,u), y:fy}, fn:{x:lerp(15,15.5,u), y:fy}, ff:{x:lerp(16.2,16.6,u), y:fy} },
    cape:{trail:lerp(32,22,easeOut(u)), amp:lerp(4.2,2.1,easeOut(u)), lift:lerp(-5.5,2.0,easeOut(u)), phase:PHASE_END+49.7+u*10.5+capeExtra},
    ear:lerp(0.25,0.5,easeOut(u)),
    headBob:[0.5*Math.sin(clamp(u)*Math.PI), 0.8*Math.exp(-u*5)],
    eyeOpen:false
  };
}
function landPose(t){ return landPoseAt((t-T.land)/(T.spinStart-T.land)); }

/* render side deer to a buffer and blit, squashed horizontally (sx) */
function blitRig(g, P, sx, cx, cy){
  const bg=SIDE_BUF.g;
  bg.clearRect(0,0,SIDE_BUF.cv.width,SIDE_BUF.cv.height);
  drawSideRig(bg, P, SIDE_BUF.ox, SIDE_BUF.oy);
  g.save();
  g.imageSmoothingEnabled=false;
  g.translate(Math.round(cx), Math.round(cy));
  g.scale(sx,1);
  g.drawImage(SIDE_BUF.cv, -SIDE_BUF.ox, -SIDE_BUF.oy);
  g.restore();
}

/* soft radial glow sprite */
const softGlow = (function(){
  const S=96, c=makeCanvas(S,S), g=ctxOf(c), img=g.createImageData(S,S), d=img.data;
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    const r=Math.hypot(x+0.5-S/2,y+0.5-S/2)/(S/2);
    let a=clamp(1-r); a=a*a*(0.35+0.65*a);
    const i=(y*S+x)*4;
    d[i]=182; d[i+1]=244; d[i+2]=255; d[i+3]=clamp(a)*255;
  }
  g.putImageData(img,0,0);
  return c;
})();
function drawGlow(g,cx,cy,rx,ry,alpha){
  if(alpha<=0.01) return;
  g.save();
  g.globalCompositeOperation='lighter';
  g.globalAlpha=clamp(alpha);
  g.imageSmoothingEnabled=false;
  g.drawImage(softGlow, Math.round(cx-rx), Math.round(cy-ry), Math.round(rx*2), Math.round(ry*2));
  g.restore();
}

/* ============================================================
   PARTICLE SIMULATION (deterministic, rewinds cleanly for seeking)
   ============================================================ */
const SNOW_COLS=['#eafcff','#b9eefb','#86d8f0','#5cbbde'];
const SPARK_COLS=['#ffffff','#c9faff','#7fe9ff','#4bd3f2'];

const sim = { t:0, parts:[], prints:[], lastSnow:0, lastPrint:0, lastTrail:0, lastMote:0, lastSwirl:0, printSide:0 };
let prand = rng(20261220);

function resetSim(){
  sim.t=0; sim.parts.length=0; sim.prints.length=0;
  sim.lastSnow=0; sim.lastPrint=0; sim.lastTrail=0; sim.lastMote=0; sim.lastSwirl=0; sim.printSide=0;
  prand = rng(20261220);
}
function addP(o){
  if(sim.parts.length>760) return;
  o.age=0; if(o.max===undefined) o.max=o.life;
  sim.parts.push(o);
}
function rigPoint(P,lx,ly){
  const co=Math.cos(P.tilt||0), si=Math.sin(P.tilt||0), dir=P.dir||1;
  return [P.x + (lx*co - ly*si)*dir, P.cy + (lx*si + ly*co)];
}
function addSnow(x,y,vx,vy,life,size,z,g,drag,col){
  addP({type:'snow',x,y,vx,vy,g:g===undefined?95:g,drag:drag===undefined?1.1:drag,life,size:size||1,col:col||SNOW_COLS[(prand()*SNOW_COLS.length)|0],z:z===undefined?1:z});
}
function addSpark(x,y,vx,vy,life,size,z,g,drag,col){
  addP({type:'spark',x,y,vx,vy,g:g===undefined?-8:g,drag:drag===undefined?1.0:drag,life,size:size||1,ph:prand()*6.28,col:col||SPARK_COLS[(prand()*SPARK_COLS.length)|0],z:z===undefined?1:z});
}
function addRing(x,y,maxR,ry,life,z){
  addP({type:'ring',x,y:y,size:maxR,ry:ry||0.3,life,age:0,z:z===undefined?1:z,vx:0,vy:0,g:0,drag:0});
}

function updateParticles(dt){
  const ps=sim.parts;
  for(let i=ps.length-1;i>=0;i--){
    const p=ps[i];
    p.age+=dt; p.life-=dt;
    if(p.life<=0){ ps.splice(i,1); continue; }
    if(p.type==='ring') continue;
    p.vy += (p.g||0)*dt;
    let dx=p.vx*dt;
    if(p.sway) dx += Math.sin(p.age*p.sw + p.ph)*p.sway*dt;
    p.x += dx; p.y += p.vy*dt;
    const dr=Math.exp(-(p.drag||0)*dt); p.vx*=dr; p.vy*=dr;
  }
  const pr=sim.prints;
  for(let i=pr.length-1;i>=0;i--){
    pr[i].age+=dt;
    if(pr[i].age>pr[i].maxLife) pr.splice(i,1);
  }
}

function stepSim(dt){
  if(dt<=0) return;
  const t0=sim.t, t1=t0+dt;
  const r=prand;
  const crossed = tm => (t0 < tm && t1 >= tm);

  /* ----- continuous emitters ----- */
  if(t1 < T.runEnd){
    const x=runX(t1);
    sim.lastSnow+=dt;
    if(sim.lastSnow>0.045){
      sim.lastSnow=0;
      addSnow(x-17-r()*14, GROUND-r()*3, -50-r()*48, -16-r()*58, 0.62+r()*0.55, 1+(r()<0.55?1:0), 1, 62, 0.42, SNOW_COLS[(r()*3)|0]);
      if(r()<0.45) addSnow(x-20-r()*12, GROUND-r()*2, -38-r()*34, -10-r()*30, 0.5+r()*0.4, 1, 1, 55, 0.5, SNOW_COLS[2]);
    }
    sim.lastPrint+=dt;
    if(sim.lastPrint>0.128){
      sim.lastPrint=0;
      const px=Math.round(x-7 + (sim.printSide?4:-4) + (r()*4-2));
      if(px<171 || px>311){
        const py=GROUND+1+(sim.printSide?1:0);
        sim.prints.push({x:px,y:py,age:0,maxLife:2.7});
        sim.printSide^=1;
      }
    }
    sim.lastTrail+=dt;
    if(sim.lastTrail>0.052){
      sim.lastTrail=0;
      const P=runPoseAt(x, runPhaseAtX(x));
      const q=rigPoint(P,-31-8*r(), -3+(r()*12-7));
      addSpark(q[0]+2, q[1], -12-r()*20, -7-r()*14, 0.46+r()*0.5, r()<0.36?2:1, 0, -5, 1.5, SPARK_COLS[(r()*3)|0]);
    }
  }
  if(t1>=T.runEnd && t1<T.turnStart){
    sim.lastSnow+=dt;
    if(sim.lastSnow>0.021){
      sim.lastSnow=0;
      addSnow(414+r()*9, GROUND-r()*2, 16+r()*58, -14-r()*48, 0.26+r()*0.30, 1+(r()<0.42?1:0), 1, 135, 1.1, SNOW_COLS[(r()*2)|0]);
      if(r()<0.35) addSpark(420+r()*6, GROUND-6-r()*10, 18+r()*40, -20-r()*35, 0.3+r()*0.3, 1+(r()<0.25?1:0), 1, 30, 1.0, SPARK_COLS[(r()*3)|0]);
    }
  }
  if(t1>=T.turnStart && t1<T.turnEnd){
    sim.lastSwirl+=dt;
    if(sim.lastSwirl>0.024){
      sim.lastSwirl=0;
      const ang=r()*6.283, rad=20+r()*22, spin=(r()<0.5?1:-1);
      addSpark(420+Math.cos(ang)*rad, GROUND-23+Math.sin(ang)*rad*0.72, -Math.sin(ang)*spin*62, Math.cos(ang)*spin*46, 0.28+r()*0.3, r()<0.35?2:1, 1, -3, 1.8, SPARK_COLS[(r()*4)|0]);
    }
  }
  if(t1>=T.turnEnd && t1<T.jumpStart){
    sim.lastSwirl+=dt;
    if(sim.lastSwirl>0.030){
      sim.lastSwirl=0;
      const sx=420+(r()*2-1)*26, sy=GROUND-r()*14;
      addSpark(sx, sy, (420-sx)*0.9, -16-r()*26, 0.32+r()*0.32, r()<0.36?2:1, 1, -8, 1.2, SPARK_COLS[(r()*4)|0]);
    }
  }
  if(t1>=T.jumpStart && t1<T.land){
    sim.lastTrail+=dt;
    if(sim.lastTrail>0.020){
      sim.lastTrail=0;
      const P=jumpPose(t1);
      const q=rigPoint(P,-28-10*r(), -4+(r()*16-8));
      addSpark(q[0], q[1], -P.dir*(14+r()*16)+(r()*2-1)*10, 8-r()*26, 0.48+r()*0.65, r()<0.46?2:1, 0, -3, 1.3, SPARK_COLS[(r()*4)|0]);
      const q2=rigPoint(P,-22-6*r(), -9+(r()*10-5));
      addSpark(q2[0], q2[1], (r()*2-1)*26, 10+r()*24, 0.4+r()*0.5, r()<0.3?2:1, 1, 18, 1.0, SPARK_COLS[(r()*3)|0]);
    }
  }
  if(t1>=T.land && t1<T.land+0.45){
    // a little continuing dust
    if(r()<dt/0.045*0.35){
      const sx=240+(r()*2-1)*22;
      addSnow(sx, GROUND-1-r()*3, (sx-240)*1.8+(r()*2-1)*12, -8-r()*22, 0.35+r()*0.3, 1, 1, 120, 1.2);
    }
  }
  if(t1>T.seatFull-0.10 && t1<T.holdEnd){
    sim.lastMote+=dt;
    if(sim.lastMote>0.088){
      sim.lastMote=0;
      const mx=152+r()*176, my=GROUND-1-r()*12;
      addP({type:'mote',x:mx,y:my,vx:(r()*2-1)*3,vy:-9-r()*17,g:-2,drag:0.05,life:2.1+r()*1.5,size:r()<0.26?2:1,col:r()<0.5?'#b9f6ff':'#7fe6fb',z:r()<0.42?0:1,sway:4+r()*6,sw:1.2+r()*1.8,ph:r()*6.28});
    }
  }

  /* ----- burst events ----- */
  if(crossed(T.runEnd)){
    for(let i=0;i<12;i++){
      addSnow(415+r()*8, GROUND-r()*2, 26+r()*62, -14-r()*42, 0.3+r()*0.32, 1+(r()<0.45?1:0), 1, 140, 1.1, SNOW_COLS[(r()*2)|0]);
    }
    for(let i=0;i<5;i++) addSpark(420+r()*5, GROUND-8-r()*8, 20+r()*30, -22-r()*32, 0.35+r()*0.3, 2, 1, 25, 1.0);
  }
  if(crossed(T.turnStart)){
    for(let i=0;i<8;i++){
      const ang=i*0.785+0.3;
      addSpark(420+Math.cos(ang)*16, GROUND-23+Math.sin(ang)*11, -Math.sin(ang)*55, Math.cos(ang)*38, 0.3+r()*0.25, r()<0.4?2:1, 1, -2, 1.8, SPARK_COLS[i%4]);
    }
  }
  if(crossed(T.jumpStart)){
    for(let i=0;i<30;i++){
      addSnow(420+(r()*2-1)*11, GROUND-r()*2, 8+r()*76, -26-r()*92, 0.36+r()*0.46, 1+(r()<0.45?1:0), 1, 155, 1.15, SNOW_COLS[(r()*2)|0]);
    }
    for(let i=0;i<18;i++){
      const ang=-Math.PI*(0.12+0.76*r());
      const sp=34+r()*74;
      addSpark(420+(r()*2-1)*14, GROUND-4-r()*7, Math.cos(ang)*sp*0.8+12, Math.sin(ang)*sp, 0.44+r()*0.5, 1+(r()<0.5?1:0), 1, 32, 1.2, SPARK_COLS[(r()*4)|0]);
    }
    addRing(421,GROUND+2,38,0.28,0.42,1);
    addRing(421,GROUND+2,20,0.30,0.34,1);
  }
  if(crossed(tApex)){
    const ap=jumpPos(0.5), ax=ap.x, ay=ap.yG-19;
    for(let i=0;i<26;i++){
      const ang=i*0.2417+r()*0.2, sp=26+r()*72;
      addSpark(ax+Math.cos(ang)*5, ay+Math.sin(ang)*5, Math.cos(ang)*sp, Math.sin(ang)*sp*0.9, 0.42+r()*0.55, r()<0.5?2:1, 1, -3, 1.4, SPARK_COLS[(r()*4)|0]);
    }
    addRing(ax,ay,44,1.0,0.52,1);
    addRing(ax,ay,26,1.0,0.38,0);
    addRing(ax,ay,14,1.0,0.30,1);
  }
  if(crossed(T.land)){
    for(let i=0;i<46;i++){
      const sx=(r()*2-1)*18;
      addSnow(240+sx, GROUND-1-r()*3, sx*4.6+(r()*2-1)*30, -12-r()*82, 0.5+r()*0.62, 1+(r()<0.5?1:0)+(r()<0.18?1:0), 1, 175, 1.0, SNOW_COLS[(r()*3)|0]);
    }
    for(let i=0;i<30;i++){
      const sx=(r()*2-1)*20;
      addSpark(240+sx, GROUND-4-r()*8, sx*3.1+(r()*2-1)*34, -30-r()*98, 0.54+r()*0.85, r()<0.55?2:1, 1, 32, 1.0, SPARK_COLS[(r()*4)|0]);
    }
    addRing(240,GROUND+2,66,0.30,0.60,1);
    addRing(240,GROUND+2,38,0.34,0.42,1);
    addRing(240,GROUND+2,100,0.22,0.82,0);
  }
  if(crossed(T.spinStart)){
    for(let i=0;i<16;i++){
      const ang=i*0.3927+r()*0.3;
      const rad=14+r()*14;
      addSpark(240+Math.cos(ang)*rad, GROUND-28+Math.sin(ang)*rad*0.7, -Math.sin(ang)*68, Math.cos(ang)*48-8, 0.34+r()*0.4, r()<0.45?2:1, 1, -2, 1.5, SPARK_COLS[i%4]);
    }
  }
  if(crossed(T.seatStart)){
    for(let i=0;i<30;i++){
      const ang=r()*6.283, sp=20+r()*82;
      addSpark(240+Math.cos(ang)*8, GROUND-44+Math.sin(ang)*8, Math.cos(ang)*sp, Math.sin(ang)*sp*0.85-12, 0.55+r()*0.75, r()<0.55?2:1, 1, -8, 0.9, SPARK_COLS[(r()*4)|0]);
    }
    for(let i=0;i<10;i++){
      const sx=(r()*2-1)*20;
      addSnow(240+sx, GROUND-1, sx*3.2+(r()*2-1)*20, -24-r()*60, 0.42+r()*0.35, 1+(r()<0.35?1:0), 1, 140, 1.1);
    }
    addRing(240,GROUND+2,68,0.30,0.6,1);
    addRing(240,GROUND+2,40,0.34,0.42,1);
  }
  if(crossed(T.holdEnd)){
    for(let i=0;i<8;i++){
      addSpark(200+r()*80, GROUND-30-r()*80, (r()*2-1)*7, -14-r()*14, 1.2+r()*0.8, r()<0.4?2:1, 1, -4, 0.4, SPARK_COLS[(r()*4)|0]);
    }
  }

  updateParticles(dt);
  sim.t=t1;
}

/* ============================================================
   FRAME DRAWING
   ============================================================ */
function drawPrints(g){
  for(const p of sim.prints){
    const a=clamp((p.maxLife-p.age)/0.75);
    if(a<=0.02) continue;
    g.globalAlpha=a*0.85;
    g.fillStyle='#07284f';
    g.fillRect(p.x,p.y,3,1); g.fillRect(p.x+1,p.y+1,2,1);
    g.globalAlpha=a*0.5;
    g.fillStyle='#e3fbff';
    g.fillRect(p.x,p.y+2,2,1);
  }
  g.globalAlpha=1;
}

function drawParts(g,z){
  for(const p of sim.parts){
    if((p.z===undefined?1:p.z)!==z) continue;
    if(p.type==='ring'){
      const u=clamp(p.age/p.max);
      const rr=p.size*(1-Math.pow(1-u,2.3));
      const a=Math.pow(1-u,1.5)*0.85;
      if(a<=0.015 || rr<1.2) continue;
      g.fillStyle='rgba(176,243,255,'+a.toFixed(3)+')';
      const N=44, ry=p.ry;
      for(let i=0;i<N;i++){
        const ang=i/N*6.28318;
        const px=Math.round(p.x+Math.cos(ang)*rr), py=Math.round(p.y+Math.sin(ang)*rr*ry);
        g.fillRect(px,py,1,1);
        if(u<0.55) g.fillRect(Math.round(p.x+Math.cos(ang+0.07)*rr),Math.round(p.y+Math.sin(ang+0.07)*rr*ry),1,1);
      }
      continue;
    }
    const fadeIn=clamp(p.age/0.05);
    const fadeOut=clamp(p.life/(p.max*0.5));
    const a=fadeIn*fadeOut;
    if(a<=0.02) continue;
    g.globalAlpha=a;
    const px=Math.round(p.x), py=Math.round(p.y);
    if(p.type==='spark'){
      const tw=0.65+0.35*Math.sin(p.age*20+p.ph);
      if(p.size>=2){
        starPix(g,px,py,1,p.col,'#f4ffff');
        if(tw>0.86){ g.fillStyle=p.col; g.fillRect(px-2,py,1,1); g.fillRect(px+2,py,1,1); g.fillRect(px,py-2,1,1); g.fillRect(px,py+2,1,1); }
      } else {
        g.fillStyle=p.col; g.fillRect(px,py,1,1);
      }
    } else if(p.type==='mote'){
      const tw=0.45+0.55*Math.sin(p.age*3.4+p.ph);
      if(p.size>=2){
        starPix(g,px,py,1,p.col,'#ffffff');
        if(tw>0.8){ g.fillStyle=p.col; g.fillRect(px,py-2,1,1); g.fillRect(px,py+2,1,1); }
      } else {
        g.fillStyle=p.col; g.fillRect(px,py,1,1);
        if(tw>0.75){ g.fillRect(px,py-1,1,1); }
      }
    } else {
      g.fillStyle=p.col;
      const s=p.size;
      g.fillRect(px,py,s,Math.max(1,s-(p.age>p.max*0.5?1:0)));
      if(s>=2){ g.fillStyle='rgba(255,255,255,0.55)'; g.fillRect(px,py,1,1); }
    }
  }
  g.globalAlpha=1;
}

function deerShadow(g,t){
  let x=240, rx=20, ry=3.6, a=0.34;
  if(t<T.runEnd){ x=runX(t); rx=21; }
  else if(t<T.turnEnd){ x=420; rx=20; }
  else if(t<T.jumpStart){ x=crouchPose(t).x; rx=21; a=0.37; }
  else if(t<T.land){
    const s=clamp((t-T.jumpStart)/(T.land-T.jumpStart));
    const h=4*JUMP_H*s*(1-s);
    x=lerp(420,240,easeInOut(s));
    const k=clamp(h/95,0,1);
    rx=lerp(21,9,k); ry=lerp(4.0,1.8,k); a=lerp(0.34,0.11,k);
  }
  else if(t<T.spinStart){ x=240; rx=20; a=0.36; }
  else if(t<T.seatStart){ const u=(t-T.spinStart)/(T.spinDur*0.5); x=240; rx=lerp(20,25,u); a=lerp(0.36,0.22,u); }
  else { return; }
  ellipsePix(g, x, GROUND+2.2, rx, ry, 'rgba(4,17,40,'+a.toFixed(3)+')');
  ellipsePix(g, x-1, GROUND+2.2, rx*0.62, ry*0.62, 'rgba(3,12,30,'+(a*0.7).toFixed(3)+')');
}

function drawSwirl(g,cx,cy,t,amount){
  if(amount<=0.02) return;
  for(let i=0;i<11;i++){
    const ang=i*0.571+ (i%2?1:-1)*t*5.2 + i*0.4;
    const rx=17+i*1.9;
    const x=cx+Math.cos(ang)*rx;
    const y=cy+Math.sin(ang)*rx*0.72+4;
    const a=amount*(0.45+0.55*Math.sin(t*13+i*1.7));
    if(a<0.12) continue;
    g.globalAlpha=clamp(a);
    if(i%3===0) starPix(g,Math.round(x),Math.round(y),1,'#8eeaff','#ffffff');
    else { g.fillStyle=i%2?'#a9f3ff':'#63dcf6'; g.fillRect(Math.round(x),Math.round(y),1+(i%4===1?1:0),1); }
  }
  g.globalAlpha=1;
}

function drawJumpWake(g,t){
  const t0=T.jumpStart, t1=T.land;
  if(t<t0 || t>T.land+1.4) return;
  const sNow=clamp((t-t0)/(t1-t0));
  const after=t>t1 ? Math.exp(-(t-t1)*2.1) : 1;
  if(after<0.02) return;
  const N=40;
  for(let pass=0;pass<2;pass++){
    for(let i=0;i<N;i++){
      const u=(i+0.5)/N;
      if(u>sNow) continue;
      const age=(sNow-u)*(t1-t0) + (t>t1 ? t-t1 : 0);
      const a=clamp(1-age/1.15)*after;
      if(a<=0.03) continue;
      const p=jumpPos(u);
      const cy=p.yG-19;
      const wob=Math.sin(u*30 - t*3.2 + pass*2.1)*3.4*Math.min(1,u*5);
      const side=pass? 1:-1;
      const x=Math.round(p.x + side*(2.2+wob*0.35));
      const y=Math.round(cy + 4 + side*wob + (pass?3:0));
      const tw=0.55+0.45*Math.sin(t*10+u*47+pass*1.7);
      g.globalAlpha=clamp(a*(0.3+0.7*tw));
      const col = pass? '#e8feff' : (i%4===0?'#ffffff':'#6fe4fb');
      if(i%7===4) starPix(g,x,y,1,col,'#ffffff');
      else { g.fillStyle=col; g.fillRect(x,y,1+(i%9===0&&pass===0?1:0),1); }
    }
  }
  g.globalAlpha=1;
}

function drawSeat(g,t){
  const p=clamp((t-T.seatStart)/(T.seatFull-T.seatStart));
  const breathe = (t>T.seatFull && Math.sin((t-T.seatFull)*1.9+0.9)>0.25) ? -1 : 0;
  let sc=1;
  if(p<1){
    sc=lerp(0.62,1,easeOutBack(p,1.55));
    const aSeat=smooth(clamp(p*3.4));
    const dw=Math.round(SEAT.w*sc), dh=Math.round(SEAT.h*sc);
    const dx=Math.round(CX - SEAT.ox*sc), dy=Math.round(GROUND - SEAT.oy*sc);
    g.save();
    g.globalAlpha=aSeat;
    g.imageSmoothingEnabled=false;
    g.drawImage(SEAT.cv, dx, dy, dw, dh);
    g.restore();
  } else {
    g.drawImage(SEAT.cv, Math.round(CX-SEAT.ox), Math.round(GROUND-SEAT.oy)+breathe);
  }
  // twinkling antler tips
  if(p>0.55){
    const vis=smooth(clamp((p-0.55)/0.45));
    for(let i=0;i<SEAT.tips.length;i++){
      const tip=SEAT.tips[i];
      const wx=CX+tip.x*sc, wy=GROUND+breathe+tip.y*sc;
      const v=Math.sin(t*2.25 + i*1.73 + (tip.x>0?0.8:0));
      if(v>0.52){
        g.globalAlpha=vis*clamp((v-0.52)/0.3);
        starPix(g,Math.round(wx),Math.round(wy),v>0.86?2:1,'rgba(130,232,255,0.85)','#ffffff');
      }
      g.globalAlpha=1;
    }
  }
}

function drawDeer(g,t){
  if(t<T.runEnd){
    const x=runX(t);
    const P=runPoseAt(x, runPhaseAtX(x));
    drawSideRig(g,P,P.x,P.cy);
  } else if(t<T.turnStart){
    const P=skidPose(t);
    drawSideRig(g,P,P.x,P.cy);
  } else if(t<T.turnEnd){
    const u=clamp((t-T.turnStart)/(T.turnEnd-T.turnStart));
    const P=turnPose(t);
    const theta=easeInOut(u)*Math.PI;
    const sx=Math.cos(theta);
    drawSwirl(g,P.x,P.cy-2,t,0.35+0.55*Math.sin(Math.PI*u));
    blitRig(g,P,sx,P.x,P.cy);
  } else if(t<T.jumpStart){
    const P=crouchPose(t);
    drawSideRig(g,P,P.x,P.cy);
  } else if(t<T.land){
    const P=jumpPose(t);
    const s=clamp((t-T.jumpStart)/(T.land-T.jumpStart));
    if(s>0.30 && s<0.60){
      const u=(s-0.30)/0.30;
      const theta=easeInOut(u)*Math.PI*2;
      drawSwirl(g,P.x,P.cy-2,t,0.42+0.55*Math.sin(Math.PI*u));
      blitRig(g,P,Math.cos(theta),P.x,P.cy);
    } else {
      drawSideRig(g,P,P.x,P.cy);
    }
  } else if(t<T.spinStart){
    const P=landPose(t);
    drawSideRig(g,P,P.x,P.cy);
  } else if(t<T.seatStart){
    const u=clamp((t-T.spinStart)/(T.spinDur*0.5));
    const P=landPoseAt(1, u*5.0, 0.7*Math.sin(u*Math.PI), 0);
    const theta=easeInOut(u)*Math.PI*0.5;
    const sx=-Math.cos(theta);
    drawSwirl(g,240,P.cy-2,t,0.55+0.65*u);
    blitRig(g,P,sx,240,P.cy);
  } else {
    drawSeat(g,t);
  }
}

function drawAmbient(g,t){
  if(t<T.seatFull-0.15) return;
  const k=smooth(clamp((t-(T.seatFull-0.15))/0.9));
  // slow orbiting fireflies around the halo / seated deer
  for(let i=0;i<10;i++){
    const dir=i%2?1:-1;
    const ang=i*0.628 + t*0.30*dir + 0.5;
    const rx=96+ (i%3)*18;
    const x=240+Math.cos(ang)*rx;
    const y=150+Math.sin(ang)*rx*0.56 + Math.sin(t*0.9+i)*3;
    const tw=0.5+0.5*Math.sin(t*2.0+i*1.9);
    if(tw<0.35) continue;
    g.globalAlpha=k*clamp((tw-0.35)/0.4)*0.95;
    if(i%3===0) starPix(g,Math.round(x),Math.round(y),1,'#8ceaff','#ffffff');
    else { g.fillStyle='#a6f0ff'; g.fillRect(Math.round(x),Math.round(y),1,1); if(tw>0.8) g.fillRect(Math.round(x),Math.round(y)-1,1,1); }
  }
  g.globalAlpha=1;
}

function drawFx(g,t){
  // landing soft puff
  let age=t-T.land;
  if(age>=0 && age<0.4){ drawGlow(g,240,GROUND,34,15,Math.exp(-age*10)*0.55); }
  // takeoff soft burst
  age=t-T.jumpStart;
  if(age>=0 && age<0.35){ drawGlow(g,421,GROUND-2,34,18,Math.exp(-age*11)*0.55); }
  // airborne aura + apex flash
  const jdur=T.land-T.jumpStart;
  if(t>=T.jumpStart && t<=T.land){
    const s=(t-T.jumpStart)/jdur;
    const jp=jumpPos(s);
    const k=Math.sin(Math.PI*s);
    drawGlow(g,jp.x,jp.yG-19,42+k*14,42+k*14,0.08+0.13*k);
  }
  const ap=t-tApex;
  if(ap>=-0.12 && ap<0.42){
    const fa=Math.exp(-Math.pow(ap/0.105,2));
    const jp=jumpPos(0.5);
    drawGlow(g,jp.x,jp.yG-19,46,46,fa*0.36);
    drawGlow(g,jp.x,jp.yG-19,98,98,fa*0.20);
  }
  // transformation flash at the seated reveal
  age=t-T.seatStart;
  if(age>=0 && age<1.0){
    const a=Math.exp(-age*4.4);
    drawGlow(g,240,GROUND-46,92,102,a*0.88);
    drawGlow(g,240,GROUND-46,42,52,a*0.95);
  }
}

function drawFrame(){
  const g=lg, t=sim.t;
  g.save();
  g.setTransform(1,0,0,1,0,0);
  g.globalAlpha=1; g.globalCompositeOperation='source-over';
  g.imageSmoothingEnabled=false;
  g.clearRect(0,0,W,H);

  g.drawImage(skyLayer,0,0);
  drawWaterAnim(g,t);
  drawTwinkles(g,t);

  // halo pulse
  let pulse=0.20+0.085*Math.sin(t*1.12+0.5);
  if(t>=T.seatStart) pulse += 0.52*Math.exp(-(t-T.seatStart)*1.95);
  pulse += 0.22*Math.exp(-Math.pow((t-(T.spinStart+0.22))/0.14,2));
  pulse += 0.10*Math.exp(-Math.pow((t-(T.jumpStart+0.2))/0.28,2));
  pulse += 0.16*Math.exp(-Math.pow((t-tApex)/0.16,2));
  g.save();
  g.globalCompositeOperation='lighter';
  g.globalAlpha=clamp(pulse,0,0.86);
  g.drawImage(glowLayer,0,0);
  g.restore();

  g.drawImage(fgLayer,0,0);
  drawPrints(g);
  drawAmbient(g,t);

  deerShadow(g,t);
  drawParts(g,0);
  drawJumpWake(g,t);
  drawDeer(g,t);
  drawParts(g,1);
  drawFx(g,t);

  // fade-in and loop fade-out
  const fadeIn=1-smooth(clamp(t/0.75));
  const fadeOut=smooth(clamp((t-T.holdEnd)/(T.total-T.holdEnd)));
  const fade=Math.max(fadeIn,fadeOut);
  if(fade>0.002){
    g.globalAlpha=clamp(fade);
    g.fillStyle='#02040d';
    g.fillRect(0,0,W,H);
    g.globalAlpha=1;
  }
  g.restore();
}
/* ============================================================
   INTRO RUNTIME — 逐光小鹿（博客开场动画）
   ============================================================ */
const view = document.getElementById('introCanvas');
if (view) {
  const vctx = ctxOf(view);
  const STOP_AT = T.holdEnd;
  const state = { playing: false, lastTs: 0 };
  const hooks = { time: null, done: null };

  function presentIntro() {
    vctx.imageSmoothingEnabled = false;
    vctx.globalAlpha = 1;
    vctx.globalCompositeOperation = 'source-over';
    vctx.clearRect(0, 0, 1440, 810);
    vctx.drawImage(logical, 0, 0, 1440, 810);
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!state.playing) return;
    if (!state.lastTs) { state.lastTs = ts; return; }
    let dt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    while (dt > 1e-6 && sim.t < STOP_AT && state.playing) {
      const step = Math.min(dt, 1 / 60);
      stepSim(step);
      dt -= step;
    }
    if (sim.t > STOP_AT) sim.t = STOP_AT;
    drawFrame();
    presentIntro();
    if (hooks.time) hooks.time(sim.t);
    if (sim.t >= STOP_AT - 1e-4) {
      state.playing = false;
      if (hooks.done) hooks.done();
    }
  }

  function start() {
    resetSim();
    state.playing = true;
    state.lastTs = 0;
    drawFrame();
    presentIntro();
    if (hooks.time) hooks.time(0);
  }

  window.DeerIntro = {
    T: T,
    STOP_AT: STOP_AT,
    start,
    stop() { state.playing = false; },
    onTime(fn) { hooks.time = fn; },
    onDone(fn) { hooks.done = fn; },
    skip() {
      state.playing = false;
      if (hooks.time) hooks.time(STOP_AT);
      if (hooks.done) hooks.done();
    }
  };

  buildSkyField();
  buildBakedStars();
  buildGlowLayer();
  buildForeground();
  buildSeatSprite();
  resetSim();
  drawFrame();
  presentIntro();
  requestAnimationFrame(frame);
}
})();
