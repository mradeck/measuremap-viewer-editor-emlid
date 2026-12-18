import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {Move,MoveDiagonal,RotateCw} from 'lucide-react';
import L from 'leaflet';
import {edgeDrag,type Fit,type EdgeTool} from './rasterPlacement';

interface Drag {
  target:HTMLButtonElement;
  pointer:number;
  tool:EdgeTool;
  start:Fit;
  units:number;
  x:number;y:number;
  dx:number;dy:number;
  locked:boolean;
  moved:boolean;
}

export default function FitHandles({de,disabled,fit,units,remember,change}:{
  de:boolean;disabled:boolean;fit:Fit;units:number;
  remember:(f:Fit)=>void;change:(f:Fit)=>void;
}){
  const [active,setActive]=useState<EdgeTool>();
  const drag=useRef<Drag>();
  const group=useRef<HTMLDivElement>(null);
  const props=useRef({change,remember});
  props.current={change,remember};
  const tools=[
    ['move',Move,de?'Bild verschieben':'Move image'],
    ['rotate',RotateCw,de?'Drehen · links / rechts':'Rotate · left / right'],
    ['scale',MoveDiagonal,de?'Skalieren · nach rechts oder oben vergrößern':'Scale · drag right or up to enlarge'],
  ] as const;

  useEffect(()=>{
    const el=group.current!;
    L.DomEvent.disableClickPropagation(el);
    function stop(){
      const g=drag.current;
      if(!g)return;
      drag.current=undefined;
      setActive(undefined);
      if(g.target.hasPointerCapture(g.pointer))g.target.releasePointerCapture(g.pointer);
      if(document.pointerLockElement===g.target)document.exitPointerLock();
    }
    function lockChanged(){
      const g=drag.current;
      if(!g)return;
      if(document.pointerLockElement===g.target)g.locked=true;
      else if(g.locked)stop();
    }
    function move(e:PointerEventNative){
      const g=drag.current;
      if(!g||g.pointer!==e.pointerId)return;
      if(!(e.buttons&1)){stop();return;}
      const locked=document.pointerLockElement===g.target;
      const factor=e.shiftKey ? 0.1 : 1;
      g.dx+=(locked?e.movementX:e.clientX-g.x)*factor;
      g.dy+=(locked?e.movementY:e.clientY-g.y)*factor;
      g.x=e.clientX;g.y=e.clientY;
      if(!g.moved){
        if(!g.dx&&!g.dy)return;
        props.current.remember(g.start);
        g.moved=true;
      }
      props.current.change(edgeDrag(g.start,g.tool,g.dx,g.dy,g.units));
    }
    function end(e:PointerEventNative){if(e.pointerId===drag.current?.pointer)stop();}
    function key(e:KeyboardEvent){if(e.key==='Escape')stop();}
    window.addEventListener('pointermove',move,true);
    window.addEventListener('pointerup',end,true);
    window.addEventListener('pointercancel',end,true);
    window.addEventListener('blur',stop);
    window.addEventListener('keydown',key);
    document.addEventListener('pointerlockchange',lockChanged);
    return ()=>{
      stop();
      window.removeEventListener('pointermove',move,true);
      window.removeEventListener('pointerup',end,true);
      window.removeEventListener('pointercancel',end,true);
      window.removeEventListener('blur',stop);
      window.removeEventListener('keydown',key);
      document.removeEventListener('pointerlockchange',lockChanged);
      L.DomEvent.off(el);
    };
  },[]);

  function begin(e:PointerEvent<HTMLButtonElement>,tool:EdgeTool){
    if(drag.current||disabled||e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    const target=e.currentTarget;
    const g={target,pointer:e.pointerId,tool,start:fit,units,x:e.clientX,y:e.clientY,dx:0,dy:0,locked:false,moved:false};
    drag.current=g;
    setActive(tool);
    target.setPointerCapture(e.pointerId);
    // Touch and browsers denying pointer lock still use ordinary pointer capture.
    if(e.pointerType==='mouse'&&target.requestPointerLock){
      try{
        target.requestPointerLock()?.then(()=>{
          if(drag.current!==g&&document.pointerLockElement===target)document.exitPointerLock();
        }).catch(()=>{});
      }catch{/* Pointer capture remains available. */}
    }
  }

  return <div ref={group} className="fit-handles">
    {tools.map(([tool,Icon,name])=><button key={tool} type="button" disabled={disabled}
      data-tool={tool} aria-label={name} title={name+' · Shift '+(de?'für Feinschritte':'for fine control')}
      className={tool===active?'active':''} onPointerDown={e=>begin(e,tool)}>
      <Icon size={18}/>
      {active===tool&&<span>{tool==='rotate'?(fit.angle*180/Math.PI).toFixed(2)+'°':tool==='scale'?
        (fit.scale/(drag.current?.start.scale??fit.scale)*100).toFixed(2)+'%':name}</span>}
    </button>)}
  </div>;
}

type PointerEventNative=globalThis.PointerEvent;
