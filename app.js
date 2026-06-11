(() => {
  'use strict';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const clamp = (v,min,max) => Math.max(min, Math.min(max, v));
  const lerp = (a,b,t) => a + (b-a)*t;
  const field = $('#examField');
  const targetEl = $('#target');
  const state = { target:{x:0,y:0}, current:{x:0,y:0}, tracking:true, smooth:true, showTorsion:true, eyes:{right:{h:0,v:0,t:0,lid:0,pupil:1}, left:{h:0,v:0,t:0,lid:0,pupil:1}} };
  const ids = ['r3','r4','r6','l3','l4','l6'];
  const controls = Object.fromEntries([...ids,'rLift','lLift','mouseTracking','smoothMotion','showTorsion'].map(id => [id, $('#'+id)]));
  const pct = id => Number(controls[id].value)/100;

  function nerve(side){ const p = side === 'right' ? 'r' : 'l'; return { cn3:pct(p+'3'), cn4:pct(p+'4'), cn6:pct(p+'6'), lift:controls[p+'Lift'].checked }; }

  function command(){ return { h: state.current.x * 38, v: -state.current.y * 29 }; }

  function compute(side, cmd){
    const n = nerve(side), isR = side === 'right';
    const rightGaze = cmd.h < 0, leftGaze = cmd.h > 0;
    const adducting = isR ? leftGaze : rightGaze;
    const abducting = isR ? rightGaze : leftGaze;
    const hPower = adducting ? (1-n.cn3) : abducting ? (1-n.cn6) : 1;
    let h = cmd.h * hPower;
    const adduction = adducting ? Math.abs(cmd.h)/38 : 0;
    const abduction = abducting ? Math.abs(cmd.h)/38 : 0;
    const rectusField = 0.55 + 0.42*abduction;
    const obliqueField = 0.48 + 0.48*adduction;
    const sr = 1-n.cn3, ir = 1-n.cn3, io = 1-n.cn3, so = 1-n.cn4;
    const upCap = 0.62*sr*rectusField + 0.38*io*obliqueField;
    const downCap = 0.58*ir*rectusField + 0.42*so*obliqueField;
    let v = cmd.v >= 0 ? cmd.v*upCap : cmd.v*downCap;

    // Resting deviations: CN III down/out, CN VI esotropia, CN IV hypertropia/extorsion.
    h += n.cn3 * (isR ? -18 : 18);
    h += n.cn6 * (isR ? 15 : -15);
    v += n.cn4 * 7 - n.cn3 * 8;
    let t = n.cn4 * (isR ? 12 : -12) + n.cn3 * (isR ? 4 : -4) + clamp(-cmd.v/29,-1,1)*n.cn4*(isR ? 4 : -4);
    let lid = n.lift ? 0 : n.cn3;
    let pupil = 1 + n.cn3*0.85;
    return { h:clamp(h,-42,42), v:clamp(v,-32,32), t, lid, pupil };
  }

  function setUpperLid(path, base, droop){
    // droop 0=open, 1=near-complete ptosis. This changes the actual SVG path, so the lid visibly covers the eye.
    const yTop = 253 + droop*15;
    const yBottom = 279 + droop*39;
    if(base === 'right') path.setAttribute('d', `M229 ${yTop} C254 ${244+droop*22} 296 ${244+droop*22} 320 ${yTop} L320 ${yBottom} C296 ${266+droop*31} 252 ${266+droop*31} 229 ${yBottom}Z`);
    else path.setAttribute('d', `M400 ${yTop} C425 ${244+droop*22} 468 ${244+droop*22} 492 ${yTop} L492 ${yBottom} C468 ${266+droop*31} 425 ${266+droop*31} 400 ${yBottom}Z`);
  }

  function apply(side, e){
    const prefix = side === 'right' ? 'right' : 'left';
    const iris = $('#'+prefix+'Iris'), pupil = $('#'+prefix+'Pupil'), torsion = $('#'+prefix+'Torsion'), lid = $('#'+prefix+'UpperLid');
    // SVG x translation convention: positive h = patient's left; screen x is reversed for the viewer, hence -h.
    const x = -e.h * 0.92, y = -e.v * 0.78;
    iris.style.transform = `translate(${x}px, ${y}px)`;
    torsion.style.transformOrigin = prefix === 'right' ? '274px 276px' : '446px 276px';
    torsion.style.transform = `rotate(${e.t}deg)`;
    torsion.style.opacity = state.showTorsion ? '0.85' : '0';
    pupil.setAttribute('r', String(7 * e.pupil));
    setUpperLid(lid, prefix, e.lid);
  }

  function updateReadouts(cmd){
    const dir = Math.abs(cmd.h)<3 && Math.abs(cmd.v)<3 ? 'Primary gaze' : `${cmd.h>3?'Left gaze':cmd.h<-3?'Right gaze':'Midline'}, ${cmd.v>3?'up':cmd.v<-3?'down':'level'}`;
    $('#targetReadout').textContent = dir;
    $('#rightReadout').textContent = `${state.eyes.right.h.toFixed(0)}° H, ${state.eyes.right.v.toFixed(0)}° V`;
    $('#leftReadout').textContent = `${state.eyes.left.h.toFixed(0)}° H, ${state.eyes.left.v.toFixed(0)}° V`;
    const active = ids.filter(id => pct(id)>0).map(id => `${id[0]==='r'?'R':'L'} CN ${id[1]} ${Math.round(pct(id)*100)}%`);
    $('#patternReadout').textContent = active.length ? active.join(' · ') : 'No palsy selected';
    $('#teachingText').textContent = active.length ? `Active deficits: ${active.join(', ')}. Move the target into each muscle field of action to demonstrate incomitance and underaction.` : 'Normal motility: both eyes should smoothly and conjugately follow the pointer target.';
  }

  function drawMap(){
    const c = $('#motilityCanvas'), ctx = c.getContext('2d'), w=c.width, h=c.height;
    ctx.clearRect(0,0,w,h); ctx.fillStyle='#fbfdff'; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#d9e1ee'; ctx.lineWidth=1;
    for(let x=60;x<w;x+=78){ctx.beginPath();ctx.moveTo(x,20);ctx.lineTo(x,h-30);ctx.stroke();}
    for(let y=36;y<h-40;y+=44){ctx.beginPath();ctx.moveTo(36,y);ctx.lineTo(w-36,y);ctx.stroke();}
    ctx.fillStyle='#66748a'; ctx.font='14px system-ui'; ctx.fillText('Motility map: target ring vs achieved eye positions', 28, 24);
    const draw = (eye, label, color, yOffset) => {
      ctx.strokeStyle=color; ctx.fillStyle=color; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(w/2, h/2+yOffset, 5, 0, Math.PI*2); ctx.fill();
      const x = w/2 + (-eye.h/42)*300, y = h/2+yOffset + (-eye.v/32)*82;
      ctx.beginPath(); ctx.arc(x,y,10,0,Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w/2,h/2+yOffset); ctx.lineTo(x,y); ctx.stroke();
      ctx.fillText(label, x+14, y+5);
    };
    const tx = w/2 + state.current.x*300, ty = h/2 + state.current.y*82;
    ctx.strokeStyle='#285fbb'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(tx,ty,16,0,Math.PI*2); ctx.stroke();
    draw(state.eyes.right,'Right eye','#16a3a3',-30); draw(state.eyes.left,'Left eye','#b45309',30);
  }

  function render(){
    const amt = state.smooth ? 0.16 : 1;
    state.current.x = lerp(state.current.x, state.target.x, amt); state.current.y = lerp(state.current.y, state.target.y, amt);
    const rect = field.getBoundingClientRect();
    targetEl.style.left = `${50 + state.current.x*42}%`; targetEl.style.top = `${50 + state.current.y*42}%`;
    const cmd = command();
    state.eyes.right = compute('right', cmd); state.eyes.left = compute('left', cmd);
    apply('right', state.eyes.right); apply('left', state.eyes.left); updateReadouts(cmd); drawMap();
    requestAnimationFrame(render);
  }

  function setTargetFromEvent(ev){
    if(!state.tracking) return;
    const p = ev.touches ? ev.touches[0] : ev;
    const r = field.getBoundingClientRect();
    state.target.x = clamp(((p.clientX-r.left)/r.width - .5) / .42, -1, 1);
    state.target.y = clamp(((p.clientY-r.top)/r.height - .5) / .42, -1, 1);
  }

  function reset(){ ids.forEach(id=>{controls[id].value=0;}); controls.rLift.checked=false; controls.lLift.checked=false; syncOutputs(); state.target={x:0,y:0}; }
  function syncOutputs(){ ids.forEach(id => { $(`output[for="${id}"]`).textContent = `${controls[id].value}%`; }); }
  function preset(name){ reset(); const set=(id,v)=>controls[id].value=v; if(name==='r3')set('r3',100); if(name==='l3')set('l3',100); if(name==='r4')set('r4',80); if(name==='l4')set('l4',80); if(name==='r6')set('r6',100); if(name==='l6')set('l6',100); if(name==='bilat6'){set('r6',80);set('l6',80);} syncOutputs(); state.target = name.includes('6') ? {x:.9,y:0} : name.includes('4') ? {x:.55,y:.65} : name.includes('3') ? {x:-.55,y:-.25} : {x:0,y:0}; }

  field.addEventListener('mousemove', setTargetFromEvent);
  field.addEventListener('pointermove', setTargetFromEvent);
  field.addEventListener('touchmove', ev => { setTargetFromEvent(ev); ev.preventDefault(); }, {passive:false});
  controls.mouseTracking.addEventListener('change', e => { state.tracking=e.target.checked; $('#trackingStatus').textContent = state.tracking ? 'Mouse-follow enabled' : 'Mouse-follow paused'; });
  controls.smoothMotion.addEventListener('change', e => { state.smooth=e.target.checked; });
  controls.showTorsion.addEventListener('change', e => { state.showTorsion=e.target.checked; });
  ids.forEach(id => controls[id].addEventListener('input', syncOutputs));
  ['rLift','lLift'].forEach(id => controls[id].addEventListener('change', () => {}));
  $('#centerTarget').addEventListener('click', () => { state.target={x:0,y:0}; });
  $('#resetAll').addEventListener('click', reset);
  $$('.presets button').forEach(b => b.addEventListener('click', () => preset(b.dataset.preset)));
  syncOutputs(); requestAnimationFrame(render);
})();
