import {dxfHover} from './dxfHover';
import {coordinateGrid} from './coordinateGrid';
import {renderCad} from './CadPlan';
import {translate as t} from '../ui/translations';
import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import {usePreferences} from '../ui/preferences';
import 'leaflet/dist/leaflet.css';
import type {Photo,SurveyPoint,Position} from './model';
import {effectivePosition,matchPhoto} from './model';
import {photoPinSize} from './photo-marker';
import type {Raster,PhotoDisplay} from './ImageLayers';
import OrthoLayer from './OrthoLayer';
import type {Drawing} from './dxf';
import {areaVertices,type Mission} from '../dji/mission';
export const MAX_MAP_ZOOM=26;
export const ALKIS_URL='https://geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte';
export const ALKIS_STYLES={farbe:'by_alkis_parzellarkarte_farbe',grau:'by_alkis_parzellarkarte_grau',gelb:'by_alkis_parzellarkarte_umr_gelb',schwarz:'by_alkis_parzellarkarte_umr_schwarz'};
interface Props {onMap:(map:L.Map|null)=>void;initialBounds?:L.LatLngBounds;osm:boolean;baseOpacity:number;gridCrs:string;editArea:boolean;onEditArea:(ring:number,index:number,op:'move'|'insert'|'delete',p?:{lat:number;lon:number})=>boolean;mission:Mission|null;selectedWaypoint:number;editDji:boolean;onSelectWaypoint:(i:number)=>void;onMoveWaypoint:(i:number,p:{lat:number;lon:number})=>void;rasters:Raster[];photoOpacity:number;photoDisplay:PhotoDisplay;previousPoint:boolean;photos:Photo[];points:SurveyPoint[];selected:string|null;onSelect:(id:string)=>void;onPreview:(id:string|null)=>void;onOpen:(id:string)=>void;drawing:Drawing|null;showDxf:boolean;labels:boolean;showPoints:boolean;showPhotos:boolean;alkis:boolean;style:keyof typeof ALKIS_STYLES;opacity:number;fit:number;placing:boolean;onPlace:(p:Position)=>void;onError:(s:string)=>void}
export default function SurveyMap(props:Props) {
  const {language,theme}=usePreferences();
  const [zoomLevel,setZoomLevel]=useState(18);
  const initialFit=useRef(props.fit);
  const zoom=useRef<L.Control.Zoom>(),skipPan=useRef(false);
  const orthoLayers=useRef(new Map<string,OrthoLayer>());
  const photoMarkers=useRef(new Map<string,L.Marker>()),hoveredPhoto=useRef<string|null>(null);
  const node=useRef<HTMLDivElement>(null),map=useRef<L.Map>(),overlay=useRef<L.LayerGroup>(),cad=useRef<L.LayerGroup>(),surveyPoints=useRef<L.LayerGroup>(),dji=useRef<L.LayerGroup>(),wms=useRef<L.TileLayer.WMS>();
  const latest=useRef(props);latest.current=props;
  useEffect(()=>{
    const m=L.map(node.current!,{maxZoom:MAX_MAP_ZOOM,zoomControl:false,preferCanvas:true}).setView([48.30723,11.65589],18);map.current=m;
    L.control.scale({imperial:false}).addTo(m);
    overlay.current=L.layerGroup().addTo(m);cad.current=L.layerGroup().addTo(m);surveyPoints.current=L.layerGroup().addTo(m);dji.current=L.layerGroup().addTo(m);
    m.on('zoomend',()=>setZoomLevel(m.getZoom()));
    m.on('click',e=>{if(latest.current.placing)latest.current.onPlace({lat:e.latlng.lat,lon:e.latlng.lng,altitude:null});});
    const observer=new ResizeObserver(()=>m.invalidateSize());observer.observe(node.current!);
    props.onMap(m);
    return()=>{observer.disconnect();props.onMap(null);m.remove();orthoLayers.current.clear();map.current=undefined;};
  },[]);
  useEffect(()=>{
    // Set the viewport before creating canvas paths. A drop in plan mode
    // should open the same local area, not the whole project.
    if(props.initialBounds?.isValid()&&props.fit===initialFit.current){
      map.current!.fitBounds(props.initialBounds,{animate:false});
      return;
    }
    const coords:[number,number][]=[];
    for(const p of props.showPhotos?props.photos:[]){
      if(props.photoDisplay[p.id]?.visible===false)continue;
      const pos=effectivePosition(p,props.points,props.previousPoint);if(pos)coords.push([pos.lat,pos.lon]);}
    if(!coords.length)for(const p of props.points)coords.push([p.lat,p.lon]);
    if(props.showDxf&&props.drawing){
      const features=props.drawing.features;
      const includeText=props.labels||!features.some(f=>f.kind!=='text');
      for(const f of features)if(includeText||f.kind!=='text')for(const p of f.coords)coords.push(p);
    }
    for(const r of props.rasters)if(r.visible)coords.push(...r.image.bounds);
    if(props.mission){coords.push(...props.mission.rings.flat().map(p=>[p.lat,p.lon] as [number,number]),...props.mission.points.map(p=>[p.lat,p.lon] as [number,number]));}
    if(coords.length)map.current!.fitBounds(L.latLngBounds(coords).pad(.2),{maxZoom:20,animate:false});
  },[props.fit]);
  const baseLayer=useRef<L.TileLayer>();
  useEffect(()=>{
    if(!props.osm)return;
    const m=map.current!;
    const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{zIndex:1,maxNativeZoom:19,maxZoom:MAX_MAP_ZOOM,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(m);
    baseLayer.current=layer;
    return ()=>{layer.remove();baseLayer.current=undefined};
  },[props.osm]);
  useEffect(()=>{baseLayer.current?.setOpacity(props.baseOpacity)},[props.osm,props.baseOpacity]);
  useEffect(()=>{if(props.gridCrs)return coordinateGrid(map.current!,props.gridCrs)},[props.gridCrs]);
  useEffect(()=>{if(zoom.current)map.current!.removeControl(zoom.current);zoom.current=L.control.zoom({zoomInTitle:t('Vergrößern'),zoomOutTitle:t('Verkleinern')}).addTo(map.current!);},[language]);
  useEffect(()=>{
    const m=map.current!;if(wms.current){m.removeLayer(wms.current);wms.current=undefined;}
    if(!props.alkis)return;
    const layer=L.tileLayer.wms(ALKIS_URL,{layers:ALKIS_STYLES[props.style],format:'image/png',transparent:true,version:'1.1.1',opacity:props.opacity,zIndex:2,maxNativeZoom:22,maxZoom:MAX_MAP_ZOOM,attribution:'© Bayerische Vermessungsverwaltung · <a href="https://www.ldbv.bayern.de/produkte/weitere/opendata.html">LDBV</a> · <a href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</a>'});
    layer.on('tileerror',()=>latest.current.onError(t("ALKIS konnte nicht geladen werden. Internetverbindung bzw. Dienst prüfen.")));
    layer.addTo(m);wms.current=layer;
  },[props.alkis,props.style]);
  useEffect(()=>{wms.current?.setOpacity(props.opacity)},[props.opacity,props.alkis,props.style]);
  useEffect(()=>{
    const layers=orthoLayers.current;
    const visible=new Set(props.rasters.filter(r=>r.visible).map(r=>r.id));
    for(const [id,layer] of layers){
      if(!visible.has(id)){layer.remove();layers.delete(id);}
    }
    // Keep decoded tiles during slider changes and preserve stacking on re-enable.
    props.rasters.forEach(({id,image,visible,opacity},index)=>{
      if(!visible)return;
      let layer=layers.get(id);
      if(!layer){
        layer=new OrthoLayer(image,opacity);
        layer.on('tileerror',()=>latest.current.onError(image.name+' · '+t('Orthofoto konnte nicht nachgeladen werden.')));
        layer.addTo(map.current!);
        layers.set(id,layer);
      }
      layer.setZIndex(250+props.rasters.length-index);
      layer.setOpacity(opacity);
    });
  },[props.rasters]);
  useEffect(()=>{
    const g=dji.current!;g.clearLayers();const mission=props.mission;if(!mission)return;
    mission.rings.forEach((ring,ri)=>{
      const vertices=areaVertices(ring),original=vertices.map(p=>[p.lat,p.lon] as [number,number]);
      const polygon=L.polygon(original,{color:'#9b5de5',weight:2,fillOpacity:.12,interactive:false}).addTo(g);
      if(!props.editArea)return;
      const extras:L.Marker[]=[];
      vertices.forEach((p,i)=>{
        const marker=L.marker([p.lat,p.lon],{draggable:true,icon:L.divIcon({className:'dji-area-vertex',html:String(i+1),iconSize:[24,24],iconAnchor:[12,12]}),zIndexOffset:2400}).addTo(g);
        marker.bindTooltip(language==='de'?`Eckpunkt ${i+1} · ziehen oder anklicken`:`Vertex ${i+1} · drag or click`);
        const menu=document.createElement('div'),text=document.createElement('strong'),button=document.createElement('button');text.textContent=language==='de'?`Ring ${ri+1} · Eckpunkt ${i+1}`:`Ring ${ri+1} · vertex ${i+1}`;button.textContent=language==='de'?'Eckpunkt löschen':'Delete vertex';button.type='button';button.disabled=vertices.length<=3;button.className='dji-delete-vertex';button.addEventListener('click',()=>{latest.current.onEditArea(ri,i,'delete');map.current!.closePopup();});menu.append(text,button);marker.bindPopup(menu);
        marker.on('dragstart',()=>{map.current!.closePopup();extras.forEach(m=>g.removeLayer(m));}).on('drag',()=>{const q=marker.getLatLng(),preview=original.slice();preview[i]=[q.lat,q.lng];polygon.setLatLngs(preview);}).on('dragend',()=>{const q=marker.getLatLng();if(!latest.current.onEditArea(ri,i,'move',{lat:q.lat,lon:q.lng})){marker.setLatLng([p.lat,p.lon]);polygon.setLatLngs(original);extras.forEach(m=>g.addLayer(m));}});
        const next=vertices[(i+1)%vertices.length],mid:[number,number]=[(p.lat+next.lat)/2,(p.lon+next.lon)/2];
        const add=L.marker(mid,{draggable:true,icon:L.divIcon({className:'dji-area-insert',html:'+',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:2300}).addTo(g);extras.push(add);
        add.bindTooltip(language==='de'?'Eckpunkt einfügen · klicken oder ziehen':'Insert vertex · click or drag');
        add.on('click',()=>latest.current.onEditArea(ri,i,'insert')).on('dragstart',()=>map.current!.closePopup()).on('drag',()=>{const q=add.getLatLng(),preview=original.slice();preview.splice(i+1,0,[q.lat,q.lng]);polygon.setLatLngs(preview);}).on('dragend',()=>{const q=add.getLatLng();if(!latest.current.onEditArea(ri,i,'insert',{lat:q.lat,lon:q.lng})){add.setLatLng(mid);polygon.setLatLngs(original);}});
      });
    });
    const folders=new Map<number,[number,number][]>();for(const p of mission.points){const list=folders.get(p.folder)||[];list.push([p.lat,p.lon]);folders.set(p.folder,list);}
    for(const line of folders.values())L.polyline(line,{color:'#9b5de5',weight:3,opacity:.8,interactive:false}).addTo(g);
    mission.points.forEach((p,i)=>{
      const active=i===props.selectedWaypoint;
      if(!props.editDji&&!active){L.circleMarker([p.lat,p.lon],{radius:3,color:'#9b5de5',weight:1,fillOpacity:1}).bindTooltip(`WP ${p.index} · ${p.height} m`).on('click',()=>latest.current.onSelectWaypoint(i)).addTo(g);return;}
      L.marker([p.lat,p.lon],{draggable:props.editDji,icon:L.divIcon({className:`dji-waypoint ${active?'selected':''}`,html:String(i+1),iconSize:[22,22],iconAnchor:[11,11]}),zIndexOffset:2100}).bindTooltip(`WP ${p.index} · ${p.height} m · ${p.speed} m/s`).on('click',()=>latest.current.onSelectWaypoint(i)).on('dragend',e=>{const pos=e.target.getLatLng();latest.current.onSelectWaypoint(i);latest.current.onMoveWaypoint(i,{lat:pos.lat,lon:pos.lng});}).addTo(g);
    });
  },[props.mission,props.selectedWaypoint,props.editDji,props.editArea,language]);
  useEffect(()=>{
    const g=cad.current!;g.clearLayers();
    const foreground=getComputedStyle(node.current!).getPropertyValue('--s-text').trim();
    if(props.showDxf && props.drawing){
      renderCad(g,props.drawing.features,props.labels,foreground);
      return dxfHover(map.current!,props.drawing.features.filter(f=>props.labels||f.kind!=='text'),language==='de');
    }
  },[props.drawing,props.showDxf,props.labels,theme,language]);
  useEffect(()=>{
    const g=surveyPoints.current!;g.clearLayers();
    if(props.showPoints)for(const p of props.points)L.circleMarker([p.lat,p.lon],{radius:3,color:'#74cfca',weight:1,fillOpacity:.55}).bindTooltip(t('PUNKT {name}',{name:p.name})).addTo(g);
  },[props.points,props.showPoints,language]);
  useEffect(()=>{
    const g=overlay.current!;g.clearLayers();photoMarkers.current.clear();hoveredPhoto.current=null;latest.current.onPreview(null);
    // Small screen-space stacks reveal at most five slots at any zoom.
    // Every Leaflet marker retains the exact geographic anchor.
    const groups=new Map<string,number>();
    for(const p of props.showPhotos?props.photos:[]) {
      const pos=effectivePosition(p,props.points,props.previousPoint);if(!pos)continue;
      const pixel=map.current!.project([pos.lat,pos.lon]);
      const key=`${Math.round(pixel.x/36)},${Math.round(pixel.y/36)}`,n=groups.get(key)||0;groups.set(key,n+1);
      const hitbox=document.createElement('div');hitbox.className='photo-pin-hitbox';
      const div=document.createElement('div');hitbox.appendChild(div);div.className=`photo-pin ${p.id===props.selected?'selected':''} ${p.excluded?'excluded':''}`;
      const img=document.createElement('img');img.alt=p.file.name;img.draggable=false;div.appendChild(img);
      const badge=document.createElement('b');badge.textContent=matchPhoto(p,props.points,props.previousPoint).point?.name||'GPS';div.appendChild(badge);
      const sizePin=()=>{
        const size=photoPinSize(img.naturalWidth,img.naturalHeight);
        hitbox.style.width=`${size.width}px`;hitbox.style.height=`${size.height}px`;
        hitbox.style.left=`${-size.width/2+(n%5)*9}px`;hitbox.style.top=`${-size.height-8-(n%5)*5}px`;
      };
      sizePin();img.onload=sizePin;img.src=p.url;
      const marker=L.marker([pos.lat,pos.lon],{icon:L.divIcon({html:hitbox,className:'photo-marker',iconSize:[0,0],iconAnchor:[0,0]}),zIndexOffset:p.id===props.selected?1000:100}).on('click',()=>{if(p.id!==latest.current.selected)skipPan.current=true;latest.current.onSelect(p.id);}).on('dblclick',e=>{L.DomEvent.stopPropagation(e.originalEvent);latest.current.onOpen(p.id);}).addTo(g);
      // Only the unscaled hitbox receives pointer events. Enlarged cards cannot
      // steal the pointer from their neighbours or keep hover alive outside it.
      hitbox.addEventListener('mouseenter',()=>{
        hoveredPhoto.current=p.id;div.classList.add('is-hovered');marker.setZIndexOffset(2000);latest.current.onPreview(p.id);
      });
      hitbox.addEventListener('mouseleave',()=>{
        div.classList.remove('is-hovered');marker.setZIndexOffset(p.id===latest.current.selected?1000:100);
        if(hoveredPhoto.current===p.id){hoveredPhoto.current=null;latest.current.onPreview(null);}
      });
      photoMarkers.current.set(p.id,marker);
    }
  },[props.photos,props.points,props.showPhotos,props.previousPoint,zoomLevel]);
  useEffect(()=>{
    for(const [id,marker] of photoMarkers.current){
      marker.getElement()?.querySelector('.photo-pin')?.classList.toggle('selected',id===props.selected);
      marker.setZIndexOffset(id===hoveredPhoto.current?2000:id===props.selected?1000:100);
    }
  },[props.selected,props.photos,props.points,zoomLevel,props.showPhotos,props.previousPoint]);
  useEffect(()=>{
    for(const [id,marker] of photoMarkers.current){
      const state=props.photoDisplay[id];
      const opacity=props.photoOpacity*(state?.opacity??1);
      const el=marker.getElement();
      if(el)el.style.display=state?.visible===false||opacity===0?'none':'';
      marker.setOpacity(opacity);
    }
  },[props.photoDisplay,props.photoOpacity,props.photos,props.points,props.showPhotos,props.previousPoint,zoomLevel]);
  useEffect(()=>{
    if(props.initialBounds&&props.fit===initialFit.current)return;
    if(skipPan.current){skipPan.current=false;return;}
    const p=props.photos.find(p=>p.id===props.selected),pos=p&&effectivePosition(p,props.points,props.previousPoint);
    if(pos){
      const m=map.current!;
      // Keep the selected location above the floating photo strip.
      const center=m.unproject(m.project([pos.lat,pos.lon]).add([0,m.getSize().y*.16]));
      m.panTo(center,{animate:true,duration:.35});
    }
  },[props.selected,props.previousPoint]);
  return <div ref={node} data-zoom={zoomLevel} className={`survey-map ${props.placing?'placing':''}`} aria-label={t("Karte mit Fotos und Vermessungspunkten")}/>;
}
