// Two layers keep the landscape static while the lights, reflections and sky move.
const sky = document.querySelector('#sky');
const lights = document.querySelector('#lights');
const paint = sky.getContext('2d');
const motion = lights.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const stars = [], waves = [], spans = [];
let width, height, horizon, centre, scale, seed, frame, previous = 0;
let paused = localStorage.getItem('cb-still') === 'true';
let offset = 0, target = 0;

function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function gradient(brush, colours) {
  colours.forEach(([stop, colour]) => brush.addColorStop(stop, colour));
  return brush;
}
function halo(ctx, x, y, radius, colour) {
  ctx.fillStyle = gradient(ctx.createRadialGradient(x,y,0,x,y,radius), [[0,colour],[1,'transparent']]);
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
}
function line(ctx, points, colour, weight) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = weight;
  ctx.beginPath();
  points.forEach(([x,y]) => ctx.lineTo(x,y));
  ctx.stroke();
}
function polygon(points, colour) {
  paint.beginPath();
  points.forEach(([x,y]) => paint.lineTo(x,y));
  paint.fillStyle = colour;
  paint.fill();
}
function skyline() {
  const x0 = 0;
  for (let layer=0; layer<3; layer++) {
    const path = [[x0,horizon]];
    let noise = 0;
    for (let x=x0; x<=width+4; x+=3) {
      noise = noise*.95 + (rand()-.5)*4;
      const ridge = 22*Math.sin(15*x/width+layer) + 9*Math.sin(46*x/width + layer);
      path.push([x, horizon - (70-21*layer + ridge + noise)*scale]);
    }
    polygon([...path, [width,horizon]], ['#6655b2','#433c94','#2c3076'][layer]);
  }
  for (let layer=0; layer<2; layer++) {
    for (let x=x0; x<width;) {
      const w=(6+rand()*16)*scale;
      const cluster = .3 + .9*Math.pow(Math.cos((x-centre)/width*13+1.9), 4);
      const h=(9+rand()**2*73*cluster)*(layer ? .72 : 1)*scale;
      const top=horizon-h;
      paint.fillStyle=layer?'#161f52':'#34367e';
      paint.fillRect(x,top,w,h+1);
      if (rand()>.6) paint.fillRect(x+w*.22,top-h*.12,w*.55,h*.13);
      if (rand()>.84) {
        paint.fillRect(x+w*.5,top-14,1,15);
        paint.fillStyle='#ffa8d1';
        paint.fillRect(x+w*.5,top-14,1.4,1.4);
      }
      for(let y=top+4; y<horizon-1; y+=4) {
        for(let col=x+2; col<x+w-2; col+=3) {
          if(rand()<.68) continue;
          paint.fillStyle=rand()<.4?'#ffd6c799':'#94bfff88';
          paint.fillRect(col,y,1.3,.9);
        }
      }
      x+=w+rand()*3;
    }
  }
}

function bridge() {
  const deck = x => horizon - (26 + 86 * ((x-centre)/width+.14))*scale;
  const towers = [
    [centre-width*.255, 8], [centre-width*.153, 49],
    [centre-width*.052, 105], [centre+width*.154, 224], [centre+width*.51, 395]
  ].map(([x,h])=>({x,base:deck(x),h:h*scale}));
  for (let i=1;i<towers.length;i++) {
    const a=towers[i-1], b=towers[i];
    spans.push([a.x,a.base,b.x,b.base]);
    for(const side of [-1,1]) {
      const cable=[];
      const count= Math.max(12, Math.floor((b.x-a.x)/(7+i*1.3)));
      for(let k=0; k<=count; k++) {
        const t=k/count, u=1-t, depth=(a.h*u+b.h*t)/224;
        const x=a.x*u+b.x*t+side*depth*12;
        const base=deck(x)+side*depth*4;
        const y=base-(Math.sqrt(a.h)*u-Math.sqrt(b.h)*t)**2*.85-15*depth;
        cable.push([x,y]);
        line(paint,[[x,y],[x,base]],side<0?'#6566d7bb':'#c7b3ffbb',Math.max(.5,depth));
        if (side>0) {
          paint.fillStyle='#fff5e5';
          paint.fillRect(x-.8,y-.8,1.7*depth+.4,1.7*depth+.4);
        }
      }
      line(paint,cable,side<0?'#827fff':'#e1cdff',side<0?1:1.55);
    }
  }
  for(const {x,base,h} of towers.slice(1,-1)) {
    const d=h/224;
    const y=base-h;
    const bottom=horizon+18*d;
    paint.fillStyle='#111c46';
    paint.fillRect(x-23*d,bottom-9*d,46*d,10*d);
    for (const side of [-1,1]) {
      const tx=x+side*12*d;
      const foot=x+side*16*d;
      polygon([[tx-4*d,y],[tx+4*d,y],[foot+6*d,bottom],[foot-6*d,bottom]],'#171846');
      line(paint,[[tx-4*d,y],[foot-6*d,bottom]],'#bbadff',1.7*d);
      line(paint,[[tx+3*d,y],[foot+4*d,bottom]],'#5658bc',2*d);
      paint.fillStyle='#e9dbff';
      paint.fillRect(tx-4*d,y,8*d,2*d);
      halo(paint,tx,y-2,9,'#ff83bf');
      paint.fillStyle='#fff7e9';
      paint.fillRect(tx-1,y-3,2,2);
    }
    for (const ratio of [.07,.26,.53,.8,1.04]) {
      const w=(12+ratio*4)*d;
      const crossY=y+h*ratio;
      paint.fillStyle='#242355';
      paint.fillRect(x-w,crossY,w*2,6*d);
      paint.fillStyle='#9a90f7';
      paint.fillRect(x-w,crossY,w*2,1.25*d);
    }
  }
  for (const [x1,y1,x2,y2] of spans) {
    const d=Math.max(.2,(x1-centre)/width*2.5+.84);
    line(paint,[[x1,y1+5*d],[x2,y2+5*d]],'#111637',11*d);
    line(paint,[[x1,y1+8*d],[x2,y2+8*d]],'#7469da',2*d);
    paint.shadowColor='#f791f8';
    paint.shadowBlur=8;
    line(paint,[[x1,y1],[x2,y2]],'#ffb9dd',2*d);
    paint.shadowBlur=0;
    for (let x=x1;x<x2;x+=13*d) {
      const y=deck(x);
      line(paint,[[x,y],[x,y-6*d]],'#777cdb',.8);
      paint.fillStyle='#fff0c7';
      paint.fillRect(x-1,y-7*d,1.9,1.9);
    }
  }
}

function draw() {
  width=sky.clientWidth;
  height=sky.clientHeight;
  const ratio=Math.min(2,devicePixelRatio);
  for(const canvas of [sky,lights]) {
    canvas.width=width*ratio;
    canvas.height=height*ratio;
    canvas.getContext('2d').scale(ratio,ratio);
  }
  seed=728;
  stars.length=waves.length=spans.length=0;
  const narrow=width<700;
  horizon=height*.70;
  centre=width*(narrow ? .68 : .65);
  scale=Math.min(height/552,width/950);
  paint.fillStyle=gradient(paint.createLinearGradient(0,0,0,horizon),[
    [0,'#0a102e'],[.28,'#212462'],[.58,'#4f49b0'],[.81,'#9d73ed'],[1,'#f69fca']
  ]);
  paint.fillRect(0,0,width,height);
  const moonX=centre+width*.018, moonY=horizon-182*scale, radius=46*scale;
  halo(paint,moonX,moonY+65,300*scale,'#ff9ecdac');
  halo(paint,moonX,moonY,110*scale,'#ffe5f4ae');
  paint.fillStyle=gradient(paint.createLinearGradient(0,moonY-radius,0,moonY+radius),[[0,'#fff8ff'],[1,'#f6b9f1']]);
  paint.beginPath();
  paint.arc(moonX,moonY,radius,0,Math.PI*2);
  paint.fill();
  for(let i=0;i<200;i++) {
    const x=rand()*width,y=rand()*horizon*.8;
    if(Math.hypot(x-moonX,y-moonY)>radius+4) stars.push([x,y,rand(),rand()*6]);
  }
  for(let i=0;i<38;i++) {
    const x=rand()*width, y=horizon-(66+rand()*114)*scale, w=rand()*186*scale;
    polygon([[x-w,y+6],[x-w*.28,y-1],[x-w*.2,y-4],[x+w*.3,y-5],[x+w,y-8],[x+.2*w,y+1]],'#ffbfed32');
  }
  skyline();
  paint.fillStyle=gradient(paint.createLinearGradient(0,horizon,0,height),[
    [0,'#4644a2'],[.35,'#222557'],[1,'#090c20']
  ]);
  paint.fillRect(0,horizon,width,height-horizon);
  for(let i=0;i<1500;i++) {
    const x=rand()*width, t=rand()**2;
    const y=horizon+2+t*height*.29;
    const glow=Math.abs(x-moonX)<radius*(.7+t*2)*rand();
    const colour=glow?'#efb9ff':'#8992ff';
    const length=rand()*22*(.3+t);
    paint.globalAlpha=(1-t)*rand()*(glow ? .85 : .35);
    paint.fillStyle=colour;
    paint.fillRect(x,y,length,1.2);
    if(i%9===0) waves.push([x,y,length,colour,rand()*6]);
  }
  paint.globalAlpha=1;
  bridge();
  paint.fillStyle=gradient(paint.createLinearGradient(0,0,width,0),[
    [0,'#090d24'],[.27,'#0d1130ef'],[.46,'#11133996'],[.65,'#1919470a'],[1,'#1412331f']
  ]);
  paint.fillRect(0,0,width,height);
  render(0);
}

function render(time) {
  motion.clearRect(0,0,width,height);
  motion.fillStyle='#fff';
  for(const [x,y,size,phase] of stars) {
    const px=x+offset*size;
    motion.globalAlpha=(.55+.28*Math.sin(time*.0016+phase))*size;
    motion.fillRect(px,y,1.7*size,1.7*size);
    if(size>.94) {
      motion.fillRect(px-2.5,y+.5,6,.55);
      motion.fillRect(px+.5,y-2.5,.55,6);
    }
  }
  for(const [x,y,length,colour,phase] of waves) {
    motion.fillStyle=colour;
    motion.globalAlpha=(.2+.2*Math.sin(phase+time*.002))*x/width;
    motion.fillRect(x+Math.sin(phase+time*.001)*6,y,length,1);
  }
  for(const [x1,y1,x2,y2] of spans) {
    for(let i=0;i<5;i++) {
      const t=(time*.000035+i*.213)%1;
      const x=x1+(x2-x1)*t, y=y1+(y2-y1)*t;
      motion.globalAlpha=.95;
      halo(motion,x,y-2,7,'#ffd6b7');
      motion.fillStyle='white';
      motion.fillRect(x,y-2.5,3,1.4);
    }
  }
  motion.globalAlpha=1;
}
function animate(time) {
  if(time-previous>40) {
    offset+=(target-offset)*.08;
    render(time);
    previous=time;
  }
  frame=requestAnimationFrame(animate);
}
function sync() {
  cancelAnimationFrame(frame);
  document.documentElement.classList.toggle('still', paused);
  if (!paused && !reduced.matches && !document.hidden && window.scrollY<height) frame=requestAnimationFrame(animate);
}
export function toggleMotion() {
  paused=!paused;
  localStorage.setItem('cb-still', String(paused));
  sync();
}
window.addEventListener('pointermove', e=> { target=(e.clientX/width-.5)*17; });
window.addEventListener('resize', draw);
window.addEventListener('pageshow', draw);
sky.addEventListener('contextrestored',draw);
lights.addEventListener('contextrestored',draw);
window.addEventListener('scroll', sync, {passive:true});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden) draw();
  sync();
});
reduced.addEventListener('change',sync);
requestAnimationFrame(draw);
sync();
