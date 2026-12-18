import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {createPortal} from 'react-dom';
import L from 'leaflet';
import {Hand,Download,Undo2,Check,X,MoveDiagonal2,RotateCcw} from 'lucide-react';
import {dragImage,type Fit,type Size,type XY} from './rasterPlacement';
import FitHandles from './FitHandles';
import './imageFit.css';

// Encoding a full-resolution image must not block pan, zoom or progress updates.
async function exportRaster(fit:Fit,size:Size,pixels:Uint8Array){
  const worker=new Worker(new URL('./fitExport.worker.ts',import.meta.url),{type:'module'});
  try{
    return await new Promise<ArrayBuffer>((resolve,reject)=>{
      worker.onerror=e=>reject(new Error(e.message));
      worker.onmessage=({data})=>data instanceof ArrayBuffer?resolve(data):reject(new Error(data));
      worker.postMessage({fit,size,pixels},[pixels.buffer]);
    });
  }finally{worker.terminate();}
}

export type Placement={file:File;drop?:[number,number]};
const project=L.CRS.EPSG3857;
function unit(map:L.Map){return 2*Math.PI*6378137/project.scale(map.getZoom());}
function initial(map:L.Map,img:HTMLImageElement,drop?:[number,number]):Fit{
  const {x:w,y:h}=map.getSize();
  const centre=drop?L.point(w*drop[0],h*drop[1]):L.point(w/2,h/2);
  const ratio=.65*Math.min(w/img.naturalWidth,h/img.naturalHeight);
  // Keep the handles reachable even when dropped near the map edge.
  const clamp=(v:number,edge:number,length:number)=>Math.max(edge,Math.min(length-edge,v));
  const p=project.project(map.containerPointToLatLng([
    clamp(centre.x,ratio*img.naturalWidth/2+12,w),clamp(centre.y,ratio*img.naturalHeight/2+12,h)
  ]));
  return {x:p.x,y:p.y,scale:ratio*unit(map),angle:0};
}

export default function ImageFit({map,request,de,close,apply,download}:{
  map:L.Map;request:Placement;de:boolean;close:()=>void;
  apply:(file:File,opacity:number)=>Promise<void>;download:(file:File,name:string)=>void;
}){
  const t=(a:string,b:string)=>de?a:b;
  const [img,setImg]=useState<HTMLImageElement>();
  const [fit,setFit]=useState<Fit>();
  const [opacity,setOpacity]=useState(55);
  const [history,setHistory]=useState<Fit[]>([]);
  const [error,setError]=useState('');
  const [pan,setPan]=useState(false);
  const [busy,setBusy]=useState(false);
  const [pane,setPane]=useState<HTMLElement>();
  const [,refresh]=useState(0);
  const gesture=useRef<{id:number;start:Fit;from:XY;mode:string}>();
  const [space,setSpace]=useState(false);
  const panning=pan||space;
  useEffect(()=>{
    function down(e:KeyboardEvent){
      if(e.code!=='Space'||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
      const target=e.target;
      if(target instanceof HTMLElement&&target.closest('input:not([type=range]),textarea,select,[contenteditable=true]'))return;
      if(target instanceof HTMLElement&&target.closest('button,a')&&!target.closest('.map-panel'))return;
      e.preventDefault();
      if(!e.repeat&&!gesture.current&&!document.pointerLockElement)setSpace(true);
    }
    function release(){setSpace(false);}
    function up(e:KeyboardEvent){if(e.code==='Space')release();}
    window.addEventListener('keydown',down,true);
    window.addEventListener('keyup',up,true);
    window.addEventListener('blur',release);
    return ()=>{
      window.removeEventListener('keydown',down,true);
      window.removeEventListener('keyup',up,true);
      window.removeEventListener('blur',release);
    };
  },[]);
  const size={width:img?.naturalWidth??0,height:img?.naturalHeight??0};
  useEffect(()=>{
    const layer=map.getPane('imageFit')??map.createPane('imageFit');
    layer.style.zIndex='350';
    setPane(layer);
    map.getContainer().classList.add('fitting-image');
    const update=()=>refresh(n=>n+1);
    map.on('zoom viewreset resize',update);
    const url=URL.createObjectURL(request.file),image=new Image();
    image.onload=()=>{setImg(image);setFit(initial(map,image,request.drop));};
    image.onerror=()=>setError(t('Bild konnte nicht geladen werden.','Unable to open image.'));
    image.src=url;
    return ()=>{
      image.onload=image.onerror=null;URL.revokeObjectURL(url);
      map.getContainer().classList.remove('fitting-image');
      map.off('zoom viewreset resize',update);
    };
  },[map,request]);
  const remember=(f:Fit)=>setHistory(old=>[...old.slice(-29),f]);
  function position(e:PointerEvent){return project.project(map.mouseEventToLatLng(e.nativeEvent));}
  function begin(e:PointerEvent<HTMLDivElement>){
    if(!fit||busy||gesture.current||e.button!==0)return;
    e.stopPropagation();e.preventDefault();
    const mode=(e.target as HTMLElement).closest<HTMLElement>('[data-mode]')?.dataset.mode??'move';
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current={id:e.pointerId,start:fit,from:position(e),mode};
    remember(fit);
  }
  function move(e:PointerEvent){
    const g=gesture.current;
    if(g&&g.id===e.pointerId)setFit(dragImage(g.start,size,g.from,position(e),g.mode));
  }
  async function finish(add:boolean){
    if(!img||!fit||busy)return;
    setBusy(true);setError('');
    try{
      const canvas=document.createElement('canvas');
      canvas.width=size.width;canvas.height=size.height;
      const ctx=canvas.getContext('2d');
      if(!ctx)throw new Error(t('Bild zu groß für den Browser.','Image too large for this browser.'));
      ctx.drawImage(img,0,0);
      const pixels=ctx.getImageData(0,0,size.width,size.height).data;
      canvas.width=0;
      const bytes=await exportRaster(fit,size,new Uint8Array(pixels.buffer));
      const name=request.file.name.replace(/\.[^.]+$/,'')+'_EPSG3857.tif';
      const file=new File([bytes],name,{type:'image/tiff'});
      if(add)await apply(file,opacity/100);
      else download(file,name);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  }
  let overlay=null;
  if(fit&&img&&pane){
    const centre=map.project(project.unproject(L.point(fit.x,fit.y))).subtract(map.getPixelOrigin());
    const width=size.width*fit.scale/unit(map),height=size.height*fit.scale/unit(map);
    overlay=createPortal(<div className={panning?"fit-box fit-pan":"fit-box"} style={{width,height,left:centre.x-width/2,top:centre.y-height/2,transform:'rotate('+fit.angle+'rad)'}}
      ref={el=>{if(el&&!el.dataset.bound){L.DomEvent.disableClickPropagation(el);el.dataset.bound='1';}}}
      onPointerDown={begin} onPointerMove={move}
      onLostPointerCapture={()=>{gesture.current=undefined;}}>
      <img src={img.src} alt="" draggable={false} style={{opacity:opacity/100}}/>
      {['n','e','s','w'].map(edge=><div key={edge} className={'fit-edge '+edge} data-mode="rotate" title={t('Drehen','Rotate')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 16a9 9 0 0 1 18 0M1 12l2 5 4-4M17 13l4 4 2-5"/></svg>
      </div>)}
      {['nw','ne','se','sw'].map((corner,i)=><div key={corner} className={'fit-corner '+corner} data-mode={corner}
        title={t('Proportional skalieren','Scale proportionally')}
        style={{cursor:Math.round(fit.angle/(Math.PI/2)+i)%2?'nesw-resize':'nwse-resize'}}>
        <MoveDiagonal2 size={15} style={{transform:i%2?'rotate(90deg)':''}}/>
      </div>)}
    </div>,pane);
  }
  return <div className="fit-tools">
    {overlay}
    {fit&&createPortal(<>
      <FitHandles fit={fit} units={unit(map)} de={de} disabled={busy||panning} remember={remember} change={setFit}/>
      <div className={'fit-shortcut'+(panning?' is-panning':'')}>
        <kbd>{t('Leertaste','Space')}</kbd>
        {panning?t('Karte bewegen','Pan map'):t('halten + ziehen · Karte bewegen','hold + drag · Pan map')}
      </div>
    </>,map.getContainer())}
    <div className="fit-info"><strong title={request.file.name}>{request.file.name}</strong>
      <span>{t('Innen verschieben · Kante drehen · Ecke skalieren','Drag inside to move · edge to rotate · corner to scale')}</span>
      <span>EPSG:3857 {fit&&' · '+(fit.angle*180/Math.PI).toFixed(2)+'°'}</span>
    </div>
    <label>{t('Deckkraft','Opacity')}<input type="range" min="0" max="100" value={opacity} onChange={e=>setOpacity(+e.target.value)}/>{opacity}%</label>
    <button aria-pressed={pan} title={t('Karte verschieben','Pan map')} onClick={()=>setPan(!pan)}><Hand size={15}/>{pan?t('Bild bearbeiten','Edit image'):t('Karte bewegen','Pan map')}</button>
    <button disabled={busy||!history.length} title={t('Rückgängig','Undo')} onClick={()=>{setFit(history[history.length-1]);setHistory(history.slice(0,-1));}}><Undo2 size={15}/></button>
    <button disabled={busy||!img} title={t('In Ansicht einpassen','Fit to view')} onClick={()=>{if(img&&fit){remember(fit);setFit(initial(map,img));setPan(false);}}}><RotateCcw size={15}/></button>
    <button disabled={!fit||busy} onClick={()=>void finish(true)}><Check size={15}/>{t('Als Layer übernehmen','Add as layer')}</button>
    <button className="fit-download" disabled={!fit||busy} onClick={()=>void finish(false)}><Download size={15}/>{busy?t('Erstelle GeoTIFF …','Creating GeoTIFF …'):'GeoTIFF'}</button>
    <button disabled={busy} title={t('Schließen','Close')} onClick={close}><X size={15}/></button>
    {error&&<span role="alert">{error}</span>}
  </div>;
}
