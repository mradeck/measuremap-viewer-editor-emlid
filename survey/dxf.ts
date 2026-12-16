import type {DxfInfo} from './dxfHover';
import {dxfMetrics,spatialMetrics} from './dxfMetrics';
import proj4 from 'proj4';
import type {Fit} from './controlPoints';
import {translate as t} from '../ui/translations';
import DxfParser from 'dxf-parser';
import {projectToLatLon} from './model';
export interface DrawingFeature extends DxfInfo {color:string; kind:'line'|'point'|'text'; coords:[number,number][]; text?:string}
export interface Drawing {name:string; features:DrawingFeature[]; unsupported:string[]; crs:string}
export interface DrawingDocument extends Drawing {id:string;source:string;original?:File;registration?:Fit;registrationRevision?:number;suggested?:boolean;visible:boolean;hiddenLayers:string[]}
export function visibleDrawing(documents:DrawingDocument[]):Drawing|null {
  if(!documents.some(d=>d.crs!=='LOCAL'))return null;
  return {name:'DXF',crs:'',unsupported:[...new Set(documents.flatMap(d=>d.unsupported))],features:documents.filter(d=>d.visible).flatMap(d=>d.features.filter(f=>!d.hiddenLayers.includes(f.layer)))};
}
/** The parser does not retain layer TrueColor tags; retain their precedence here. */
function trueColors(text:string){
  const layers=new Map<string,number>(),entities=new Map<string,number>(),lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
  let type='',name='',handle='',color:number|undefined;
  const flush=()=>{if(color!==undefined&&color>=0&&color<=0xffffff){if(type==='LAYER')layers.set(name,color);else if(handle)entities.set(handle,color);}};
  for(let i=0;i+1<lines.length;i+=2){const code=Number(lines[i].trim()),value=lines[i+1].trim();if(code===0){flush();type=value;name='';handle='';color=undefined;}else if(code===2)name=value;else if(code===5)handle=value;else if(code===420)color=Number(value);}
  flush();return {layers,entities};
}
export function parseDrawing(text:string,name:string,crs:string):Drawing {
  if(crs==='LOCAL')return {name,crs,features:[],unsupported:[]};
  const geographic=['EPSG:4258','EPSG:4326','EPSG:5681'].includes(crs);
  const drawing=new DxfParser().parseSync(text);
  if(!drawing) throw new Error(t("DXF konnte nicht gelesen werden."));
  const trueColor=trueColors(text),layerTable=drawing.tables?.layer?.layers||{};
  const features:DrawingFeature[]=[], unsupported=new Set<string>();
  for(const entity of drawing.entities as any[]) {
    const layer=entity.layer||'0', type=entity.type,layerInfo=layerTable[layer];
    const explicit=trueColor.entities.get(entity.handle);
    const layerRgb=trueColor.layers.get(layer);
    const inherited=entity.colorIndex===undefined||entity.colorIndex===0||Math.abs(entity.colorIndex)===256;
    const entityTrue=explicit??(inherited&&entity.colorIndex!==0?entity.color:undefined);
    const rgb=entityTrue??(!inherited?entity.color:layerRgb??layerInfo?.color);
    const auto=entityTrue===undefined&&(inherited?layerRgb===undefined&&(layerInfo?.colorIndex===7||rgb===undefined):Math.abs(entity.colorIndex)===7);
    const color=auto?'var(--s-text)':`#${Number(rgb??0xffffff).toString(16).padStart(6,'0')}`;

    const info={type,layer,color,handle:entity.handle,file:name};
    const xy:number[][]=[];
    const project=(p:{x:number;y:number})=>{
      const ll=projectToLatLon(p.x,p.y,crs);
      xy.push(geographic?proj4('EPSG:4326','EPSG:25832',[ll[1],ll[0]]):[p.x,p.y]);
      return ll;
    };
    if(type==='POINT') features.push({...info,height:entity.position.z,kind:'point',coords:[project(entity.position)]});
    else if(type==='TEXT' || type==='MTEXT') {
      const p=entity.position||entity.startPoint;
      if(p) features.push({...info,kind:'text',coords:[project(p)],text:(entity.text||'').replace(/\\P/g,' ').replace(/\\[^;]+;/g,'').replace(/[{}]/g,'')});
    } else if(type==='3DFACE'){
      // dxf-parser may append an empty fifth vertex.
      const vertices=entity.vertices.slice(0,4).filter((v:{x:number;y:number})=>Number.isFinite(v.x)&&Number.isFinite(v.y));
      if(vertices.length>=3)features.push({...info,kind:'line',coords:[...vertices,vertices[0]].map(project),...dxfMetrics(xy),approximate:geographic});
    } else if(['LINE','LWPOLYLINE','POLYLINE'].includes(type)) {
      const vertices=entity.vertices || [];
      if(vertices.length<2)continue;
      const expanded:{x:number;y:number;z?:number}[]=[];
      const edgeCount=entity.shape?vertices.length:vertices.length-1;
      for(let i=0;i<edgeCount;i++) {
        const a=vertices[i], b=vertices[(i+1)%vertices.length];expanded.push(a);
        if(a.bulge) {
          const theta=4*Math.atan(a.bulge), chord=Math.hypot(b.x-a.x,b.y-a.y);
          const off=chord*(1-a.bulge*a.bulge)/(4*a.bulge);
          const cx=(a.x+b.x)/2-(b.y-a.y)/chord*off, cy=(a.y+b.y)/2+(b.x-a.x)/chord*off;
          const start=Math.atan2(a.y-cy,a.x-cx), radius=Math.hypot(a.x-cx,a.y-cy), steps=Math.max(8,Math.ceil(Math.abs(theta)*24));
          for(let j=1;j<steps;j++)expanded.push({x:cx+radius*Math.cos(start+theta*j/steps),y:cy+radius*Math.sin(start+theta*j/steps)});
        }
      }
      expanded.push(entity.shape?vertices[0]:vertices[vertices.length-1]);
      const coords=expanded.map(project);
      const spatial=entity.is3dPolyline || (type==='LINE' && expanded.some(p=>p.z));
      features.push({...info,kind:'line',coords,...dxfMetrics(xy),
        ...(spatial?spatialMetrics(xy,expanded.map(p=>p.z??0)):{}),
        approximate:geographic||vertices.some((v:{bulge?:number})=>v.bulge)});
    } else if(type==='CIRCLE' || type==='ARC') {
      const start=type==='ARC'?entity.startAngle:0, end=type==='ARC'?entity.endAngle:Math.PI*2;
      const sweep=end>start?end-start:end-start+Math.PI*2;
      const coords=Array.from({length:97},(_,i)=>project({x:entity.center.x+entity.radius*Math.cos(start+sweep*i/96),y:entity.center.y+entity.radius*Math.sin(start+sweep*i/96)}));
      if(type==='CIRCLE')xy[96]=xy[0];
      const metrics=geographic?dxfMetrics(xy):{length:sweep*entity.radius,area:type==='CIRCLE'?Math.PI*entity.radius**2:undefined};
      features.push({...info,kind:'line',coords,...metrics,approximate:geographic});
    } else unsupported.add(type);
  }
  if(!features.length)throw new Error(t("Keine unterstützte DXF-Geometrie gefunden."));
  return {name,features,unsupported:[...unsupported],crs};
}
