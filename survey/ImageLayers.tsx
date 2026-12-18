import {LayerExport} from './RasterTarget';
import {useState, type Dispatch, type SetStateAction} from 'react';
import {ChevronRight, X} from 'lucide-react';
import {DrawingEye} from './DxfMerge';
import type {Ortho} from './ortho';
import type {Photo} from './model';
import './imageLayers.css';

type Display = {visible: boolean; opacity: number};
export type Raster = Display & {id: string; image: Ortho; exportFile:File; target?:string};
export type PhotoDisplay = Record<string, Display>;
const defaults: Display = {visible:true,opacity:1};

export default function ImageLayers({download,rasters,update,photos,showPhotos,togglePhotos,photoOpacity,setPhotoOpacity,display,setDisplay,de}:{
  download:(file:File,name:string)=>void;
  rasters: Raster[];
  update: Dispatch<SetStateAction<Raster[]>>;
  photos: Photo[];
  showPhotos: boolean;
  togglePhotos: ()=>void;
  photoOpacity: number;
  setPhotoOpacity: (n:number)=>void;
  display: PhotoDisplay;
  setDisplay: Dispatch<SetStateAction<PhotoDisplay>>;
  de: boolean;
}){
  const [expanded,setExpanded]=useState(false);
  const title=(de?'Fotos':'Photos')+' · '+photos.length;
  const expand=de?'Einzelfotos':'Individual photos';
  function slider(name:string,opacity:number,change:(n:number)=>void){
    const label=de?'Deckkraft':'Opacity';
    return <label className="image-opacity">
      <span>{label}</span>
      <input type="range" min="0" max="100" step="1" value={Math.round(100*opacity)}
        aria-label={label+' · '+name} onChange={e=>change(Number(e.target.value)/100)}/>
      <output>{Math.round(100*opacity)} %</output>
    </label>;
  }
  if(!photos.length&&!rasters.length)return null;
  return <div className="image-layers">
    {!!photos.length&&<>
      <div className="image-row">
        <DrawingEye visible={showPhotos} name={title} de={de} toggle={togglePhotos}/>
        <button type="button" className="image-name" aria-expanded={expanded} title={expand} onClick={()=>setExpanded(!expanded)}>
          <ChevronRight size={14}/>{title}
        </button>
        {slider(title,photoOpacity,setPhotoOpacity)}
      </div>
      {expanded&&<div className="image-children">
        {photos.map(({id,file})=>{
          const state=display[id]??defaults;
          const change=(patch:Partial<Display>)=>setDisplay(old=>({...old,[id]:{...(old[id]??defaults),...patch}}));
          return <div className="image-row" key={id}>
            <DrawingEye visible={state.visible} name={file.name} de={de} toggle={()=>change({visible:!state.visible})}/>
            <strong className="image-name" title={file.name}>{file.name}</strong>
            {slider(file.name,state.opacity,opacity=>change({opacity}))}
          </div>;
        })}
      </div>}
    </>}
    {rasters.map(({id,image,visible,opacity,exportFile,target})=>{
      const change=(patch:Partial<Display & {target:string}>)=>update(old=>old.map(r=>r.id===id?{...r,...patch}:r));
      const remove=(de?'GeoTIFF entfernen':'Remove GeoTIFF')+' · '+image.name;
      return <div className="image-row" key={id}>
        <DrawingEye visible={visible} name={image.name} de={de} toggle={()=>change({visible:!visible})}/>
        <div className="image-name" title={image.name}>
          <strong>{image.name}</strong>
          <small>{image.crs} · {image.width} × {image.height}</small>
        </div>
        {slider(image.name,opacity,opacity=>change({opacity}))}
        <button className="quiet-button image-remove" type="button" title={remove} aria-label={remove}
          onClick={()=>update(old=>old.filter(r=>r.id!==id))}><X size={14}/></button>
        <LayerExport selection={target} onSelect={target=>change({target})} image={image} file={exportFile} de={de} download={download}/>
      </div>;
    })}
  </div>;
}
