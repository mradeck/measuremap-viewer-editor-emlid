import ImageFit,{type Placement} from './ImageFit';
import type L from 'leaflet';
import exifr from 'exifr';
import {CadPlan,CadLayers} from './CadPlan';
import {DxfMerge,DrawingEye} from "./DxfMerge";
import {systems,systemFor,prepareCrs,crsLabel,inferDrawingCrs} from './crs';
import {CadExport} from './CadExport';
import {translate as t} from '../ui/translations';
import React,{useState,useRef,useEffect,useMemo} from 'react';
import {Camera,MapPin,Upload,Download,Layers,FileSpreadsheet,LocateFixed,CheckCircle2,AlertTriangle,X,ChevronRight,Image as ImageIcon,Trash2,Info,Eye,EyeOff,Maximize,Minimize} from 'lucide-react';
import JSZip from 'jszip';
import Papa from 'papaparse';
import SurveyMap,{ALKIS_STYLES} from './SurveyMap';
import PhotoExperience from './PhotoExperience';
import LocalImportInfo from './LocalImportInfo';
import HelpDialog from './HelpDialog';
import {useViewerFullscreen} from './useViewerFullscreen';
import {chooseLocalFolder,type DirectoryPicker} from './localFolder';
import {chronologicalPhotos} from './chronology';
import {VERSION,CRS_OPTIONS,parseSurveyCsv,readPhoto,matchPhoto,effectivePosition,number,validPosition,type Photo,type SurveyPoint,type Position} from './model';
import {parseDrawing,visibleDrawing,type DrawingDocument} from './dxf';
import {geotagJpeg} from './jpeg';
import {readOrtho} from './ortho';
import ImageLayers,{type Raster,type PhotoDisplay} from './ImageLayers';
import './survey.css';
import {usePreferences} from '../ui/preferences';
import AppHeader from '../ui/AppHeader';
import Footer from '../ui/Footer';
import DjiPanel from '../dji/DjiPanel';
import {readMission,editWaypoint,editAreaVertex,changeAreaTopology,type Mission} from '../dji/mission';

const RegistrationDialog=React.lazy(()=>import('./RegistrationDialog'));
const methodLabel={csv:t("CSV-Dateiname"),name:t("Emlid-Punktname"),manual:t("Manuelle Zuordnung"),ambiguous:t("Mehrdeutige Zuordnung"),none:t("Keine CSV-Zuordnung"),shifted:t("Emlid: vorherige CSV-Zeile"),'offset-missing':t("Kein vorheriger Messpunkt")};
function save(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export default function SurveyApp({openInspector}:{openInspector:()=>void}) {
  const {language}=usePreferences();
  const viewerFullscreen=useViewerFullscreen();
  const [missionHistory,setMissionHistory]=useState<Mission[]>([]),[selectedWaypoint,setSelectedWaypoint]=useState(0),[editDji,setEditDji]=useState(false),[editArea,setEditArea]=useState(false);
  const originalMission=useRef<Mission|null>(null),mission=missionHistory[missionHistory.length-1]||null;
  function changeMission(m:Mission){setMissionHistory(old=>[...old.slice(-29),m]);setSelectedWaypoint(i=>Math.min(i,Math.max(0,m.points.length-1)));}
  function editMissionArea(r:number,i:number,op:'move'|'insert'|'delete',p?:{lat:number;lon:number}){if(!mission)return false;try{changeMission(op==='move'?editAreaVertex(mission,r,i,p!):changeAreaTopology(mission,r,op,i,p));setError('');return true;}catch(e){setError(String(e instanceof Error?e.message:e));return false;}}
  async function importMission(file:File){setError('');setBusy(language==='de'?'DJI-Flugplan einlesen …':'Reading DJI mission …');try{const m=await readMission(file);originalMission.current=m;setMissionHistory([m]);setSelectedWaypoint(0);setEditDji(false);setEditArea(false);setFit(n=>n+1);}catch(e){setError(String(e instanceof Error?e.message:e));}finally{setBusy('');}}
  const fmt=(n:number|null|undefined,d=3)=>n===null||n===undefined?'—':n.toLocaleString(language==='de'?'de-DE':'en-GB',{minimumFractionDigits:d,maximumFractionDigits:d});
  const [photos,setPhotos]=useState<Photo[]>([]),[points,setPoints]=useState<SurveyPoint[]>([]),[selected,setSelected]=useState<string|null>(null);
  const [previousPoint,setPreviousPoint]=useState(true),[emlidFixInfo,setEmlidFixInfo]=useState(false);
  const [imageView,setImageView]=useState(false),[showPhotos,setShowPhotos]=useState(true);
  function openPhoto(id:string){selectPhoto(id);setImageView(true);}
  const [dockPreview,setDockPreview]=useState<string|null>(null);
  function selectPhoto(id:string){setDockPreview(null);setSelected(id);}
  useEffect(()=>setDockPreview(null),[selected]);
  const [rasters,setRasters]=useState<Raster[]>([]);
  const [photoOpacity,setPhotoOpacity]=useState(1);
  const [photoDisplay,setPhotoDisplay]=useState<PhotoDisplay>({});
  const [drawings,setDrawings]=useState<DrawingDocument[]>([]),[crs,setCrs]=useState('auto');
  const [registerId,setRegisterId]=useState('');
  const registering=drawings.find(d=>d.id===registerId);
  function applyRegistration(doc:DrawingDocument){
    setDrawings(old=>old.map(d=>d.id===doc.id?doc:d));
    setPreferredCrs(doc.crs);setShowDxf(true);setPlan(false);setFit(n=>n+1);setRegisterId('');
  }
  const localLabel=language==='de'?'Lokal · Passpunkte':'Local · control points';
  const drawing=useMemo(()=>visibleDrawing(drawings),[drawings]);
  const [showDxf,setShowDxf]=useState(true),[labels,setLabels]=useState(false),[showPoints,setShowPoints]=useState(true);
  const [plan,setPlan]=useState(false),[grid,setGrid]=useState(true),[osm,setOsm]=useState(true),[baseOpacity,setBaseOpacity]=useState(1);
  const [preferredCrs,setPreferredCrs]=useState('');
  // Keep the viewer and its reference grid mounted when every overlay is hidden.
  const mappedDocs=drawings.filter(d=>d.crs!=="LOCAL");
  const gridOptions=[...new Set(mappedDocs.map(d=>d.crs))];
  const gridCrs=gridOptions.includes(preferredCrs)?preferredCrs:gridOptions[0]||points.find(p=>CRS_OPTIONS.includes(p.crs))?.crs||'EPSG:4326';
  const inPlan=plan&&!!drawing&&!!mappedDocs.length;
  const [alkis,setAlkis]=useState(false),[style,setStyle]=useState<keyof typeof ALKIS_STYLES>('farbe'),[opacity,setOpacity]=useState(.75);
  const [fit,setFit]=useState(0),[placing,setPlacing]=useState(false),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState(''),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[help,setHelp]=useState(false);
  const [csvName,setCsvName]=useState(''),[manualLat,setManualLat]=useState(''),[manualLon,setManualLon]=useState(''),[manualAlt,setManualAlt]=useState('');
  useEffect(()=>{if(placing||editArea||editDji||imageView||!mappedDocs.length)setPlan(false)},[placing,editArea,editDji,imageView,mappedDocs.length]);
  const gallery=useRef<HTMLDivElement>(null);
  const filesInput=useRef<HTMLInputElement>(null),folderInput=useRef<HTMLInputElement>(null),allPhotos=useRef<Photo[]>([]);allPhotos.current=photos;
  useEffect(()=>()=>{allPhotos.current.forEach(p=>URL.revokeObjectURL(p.url));},[]);
  const current=photos.find(p=>p.id===selected),match=current?matchPhoto(current,points,previousPoint):null,pos=current?effectivePosition(current,points,previousPoint):null;
  const exportable=photos.filter(p=>!p.excluded&&effectivePosition(p,points,previousPoint)&&/\.jpe?g$/i.test(p.file.name));
  const assigned=photos.filter(p=>matchPhoto(p,points,previousPoint).point&&p.override===undefined).length;
  const without=photos.filter(p=>!effectivePosition(p,points,previousPoint)).length;
  const orderedPhotos=useMemo(()=>chronologicalPhotos(photos),[photos]);
  const visible=orderedPhotos.filter(p=>(filter!=='missing'||!effectivePosition(p,points,previousPoint))&&(filter!=='rtk'||matchPhoto(p,points,previousPoint).point)&&(p.file.name.toLowerCase().includes(search.toLowerCase())));
  useEffect(()=>{
    const strip=gallery.current;if(!strip)return;
    function centerSelected(){
      const tile=strip!.querySelector<HTMLElement>('.photo-tile.active');
      if(!tile||!strip!.clientWidth)return;
      const frame=strip!.getBoundingClientRect(),item=tile.getBoundingClientRect();
      const desired=strip!.scrollLeft+item.left-frame.left-strip!.clientLeft+(item.width-strip!.clientWidth)/2;
      const left=Math.max(0,Math.min(desired,strip!.scrollWidth-strip!.clientWidth));
      strip!.scrollTo({left,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
    centerSelected();
    const observer=new ResizeObserver(centerSelected);observer.observe(strip);
    return()=>observer.disconnect();
  },[selected,photos,points,filter,search,previousPoint]);
  const layerNames=useMemo(()=>[...new Set(drawing?.features.map(f=>f.layer)||[])],[drawing]);
  useEffect(()=>{setPlacing(false);setManualLat(pos?String(pos.lat):'');setManualLon(pos?String(pos.lon):'');setManualAlt(pos?.altitude!=null?String(pos.altitude):'');},[selected,points,photos,previousPoint]);
  const directoryPicker=(window as Window & {showDirectoryPicker?:DirectoryPicker}).showDirectoryPicker;
  async function openLocalFolder(){
    if(!directoryPicker){folderInput.current?.click();return;}
    setError('');setBusy(t('Lokalen Ordner einlesen …'));
    try{
      const files=await chooseLocalFolder(options=>directoryPicker.call(window,options));
      if(files===null)return;
      if(!files.length){setError(t('Keine unterstützten Projektdateien im Ordner gefunden.'));return;}
      await importFiles(files);
    }catch(error){setError(t('Ordner konnte nicht gelesen werden. Bitte erneut auswählen oder „Dateien hinzufügen“ verwenden.')+' '+(error instanceof Error?error.message:String(error)));}
    finally{setBusy('');}
  }
  async function importFiles(input:File[]) {
    setBusy(t("Dateien einlesen …"));setError('');setNotice('');
    const warnings:string[]=[],errors:string[]=[],incoming:Photo[]=[];
    try {
      const expanded:File[]=[];
      for(const f of input) {
        if(/\.zip$/i.test(f.name)) {
          const zip=await JSZip.loadAsync(f);
          for(const entry of Object.values(zip.files))if(!entry.dir&&!entry.name.includes('__MACOSX')&&/\.(csv|dxf|tiff?|jpe?g|png|webp|heic|heif)$/i.test(entry.name)) {
            expanded.push(new File([new Uint8Array(await entry.async('uint8array')).buffer],entry.name.split('/').pop()!,{type:/\.jpe?g$/i.test(entry.name)?'image/jpeg':'',lastModified:entry.date.getTime()}));
          }
        } else expanded.push(f);
      }
      const missions=expanded.filter(f=>/\.(kml|kmz)$/i.test(f.name));
      if(missions.length>1)throw new Error(language==='de'?'Bitte einen Flugplan pro Import auswählen.':'Select one mission per import.');
      if(missions[0]){const m=await readMission(missions[0]);originalMission.current=m;setMissionHistory([m]);setSelectedWaypoint(0);setEditDji(false);setEditArea(false);}
      const csvs=expanded.filter(f=>/\.csv$/i.test(f.name));
      if(csvs.length>1)throw new Error(t("Bitte nur eine Vermessungs-CSV pro Import auswählen."));
      if(csvs[0]) {const parsed=parseSurveyCsv(await csvs[0].text());setPoints(parsed.points);setPreviousPoint(true);setCsvName(csvs[0].name);setPhotos(old=>old.map(p=>({...p,pointId:undefined})));if(parsed.skipped)warnings.push(t('{count} ungültige Zeilen übersprungen',{count:parsed.skipped}));}
      const dxfs=expanded.filter(f=>/\.dxf$/i.test(f.name));
      const importedDrawings:DrawingDocument[]=[];
      for(const file of dxfs){try{const source=await file.text();const id=crs==='auto'?inferDrawingCrs(source,file.name):crs;await prepareCrs(id);
        importedDrawings.push({...parseDrawing(source,file.name,id),original:file,suggested:crs==='auto',source,id:crypto.randomUUID(),visible:true,hiddenLayers:[]});}catch(e){errors.push(`${file.name}: ${e instanceof Error?e.message:String(e)}`);}}
      if(importedDrawings.length)setDrawings(old=>[...old,...importedDrawings]);
      if(importedDrawings.length===1&&importedDrawings[0].crs==='LOCAL')setRegisterId(importedDrawings[0].id);
      const orthos=expanded.filter(f=>/\.tiff?$/i.test(f.name));
      const loaded:Raster[]=[];
      for(const file of orthos){
        setBusy(t('Orthofoto einlesen …')+' '+file.name);
        try{
          const image=await readOrtho(file);
          loaded.unshift({id:crypto.randomUUID(),image,visible:true,opacity:1,exportFile:file});
        }catch(e){errors.push(file.name+' · '+(e instanceof Error?e.message:String(e)));}
      }
      if(loaded.length){setRasters(old=>[...loaded,...old]);setPlan(false);}
      const images=expanded.filter(f=>/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
      const seen=new Set(photos.map(p=>`${p.file.name}:${p.file.size}:${p.file.lastModified}`));
      for(let i=0;i<images.length;i++) {
        setBusy(t('Foto {index} / {total} lesen …',{index:i+1,total:images.length}));
        const file=images[i], key=`${file.name}:${file.size}:${file.lastModified}`;
        if(seen.has(key))continue;seen.add(key);
        try {incoming.push(await readPhoto(file));}catch(e){errors.push(`${file.name}: ${String(e)}`);}
      }
      if(incoming.length){setPhotos(old=>[...old,...incoming]);if(!selected)setSelected(chronologicalPhotos(incoming)[0].id);}
      if(!incoming.length&&!csvs.length&&!dxfs.length&&!orthos.length&&!missions.length&&!errors.length)warnings.push(t("Keine neuen unterstützten Dateien gefunden."));
      setNotice(warnings.join(' · '));if(errors.length)setError(errors.join('\n'));setFit(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy('');}
  }
  function updatePhoto(change:Partial<Photo>) {if(current)setPhotos(old=>old.map(p=>p.id===current.id?{...p,...change}:p));}
  function onPlace(p:Position){updatePhoto({override:p,pointId:null});setPlacing(false);setNotice(t("Manuelle Kartenposition gesetzt. RTK-Qualität wird dafür nicht übernommen."));}
  function manualSave(){const lat=number(manualLat),lon=number(manualLon),altitude=number(manualAlt);if(lat===null||lon===null||!validPosition({lat,lon,altitude})||manualAlt.trim()&&altitude===null){setError(t("Bitte gültige Koordinaten eingeben."));return;}setError('');updatePhoto({override:{lat,lon,altitude},pointId:null});}
  async function changeDrawingCrs(id:string,value:string){try{const doc=drawings.find(d=>d.id===id);if(!doc)return;
    if(doc.registration&&!window.confirm(language==='de'?'Passpunkte entfernen und das Quellsystem neu zuweisen?':'Remove control points and reassign source CRS?'))return;
    await prepareCrs(value);const parsed=parseDrawing(doc.source,doc.name,value);setDrawings(old=>old.map(d=>d.id===id?{...d,...parsed,registration:undefined,suggested:false}:d));setFit(n=>n+1);setError('');}catch(e){setError(String(e));}}

  async function exportZip(onlyCurrent=false) {
    setError('');setBusy(t("Export vorbereiten …"));
    try {
      const list=onlyCurrent?exportable.filter(p=>p.id===selected):exportable;
      if(!list.length)throw new Error(t("Keine exportierbaren JPEG-Fotos mit Position."));
      const zip=new JSZip(),manifest:any[]=[],used=new Set<string>(),failed:string[]=[];
      for(let i=0;i<list.length;i++) {
        const photo=list[i],position=effectivePosition(photo,points,previousPoint)!,m=matchPhoto(photo,points,previousPoint),point=photo.override===undefined?m.point:null;
        setBusy(t('Metadaten schreiben {index} / {total} …',{index:i+1,total:list.length}));
        try {
          const input=new Uint8Array(await photo.file.arrayBuffer());
          const changed=!!point||photo.override!==undefined;
          const output=changed?geotagJpeg(input,position,point):input;
          let name=photo.file.name,n=2;while(used.has(name.toLowerCase()))name=photo.file.name.replace(/(\.[^.]+)$/,`_${n++}$1`);used.add(name.toLowerCase());
          zip.file(`photos/${name}`,output);
          manifest.push({file:name,originalFile:photo.file.name,modified:changed,source:point?'Emlid survey point':photo.override?'Manual':'Original EXIF',role:point?'SurveyPoint':'PhotoLocation',point:point?.name||'',latitude:position.lat,longitude:position.lon,exifAltitude:position.altitude,heightReference:point?point.heightReference:'Unspecified',crs:point?.crs||'',easting:point?.easting??'',northing:point?.northing??'',orthometricHeight:point?.elevation??'',ellipsoidalHeight:point?.ellipsoidal??'',solution:point?.solution||'',correction:point?.correction||'',assignmentCorrection:m.method==='shifted'?'previous-csv-row':'',originalAssignmentPoint:m.sourcePoint?.name||'',originalAssignmentRecord:m.sourcePoint?.raw||null,originalPosition:photo.original,surveyRecord:point?.raw||null});
        }catch(e){failed.push(`${photo.file.name}: ${e instanceof Error?e.message:String(e)}`);}
      }
      if(!manifest.length)throw new Error(failed.join('\n'));
      zip.file('positions.json',JSON.stringify({version:VERSION,previousCsvPointCorrection:previousPoint,files:manifest,failed},null,2));
      zip.file('positions.csv',Papa.unparse(manifest.map(({surveyRecord,originalPosition,originalAssignmentRecord,...row})=>row)));
      zip.file('README.txt',[
        `MeasureMap ${VERSION}`, 'EXIF GPS + MetaLens Survey XMP.',
        t('Emlid-Positionen sind vermessene Punkte, keine belegten Kameraposen.'),
        t('EXIF-Höhe: CSV Elevation. Höhenbezug und Ellipsoid-/UTM-Daten im XMP.'),
        t('Originale wurden nicht verändert.'),
        t(previousPoint?'Emlid-Korrektur: vorherige CSV-Zeile aktiv. Manuelle Zuordnungen bleiben erhalten.':'Emlid-Korrektur: aus.'),
        `${t('Nicht exportiert')}: ${photos.length-list.length} ${t('Fotos (nicht ausgewählt, ohne Position oder kein JPEG).')}`,
        `${t('Fehlgeschlagen')}: ${failed.length}`,failed.join('\n')
      ].join('\n'));

      const blob=await zip.generateAsync({type:'blob',compression:'STORE'},m=>setBusy(t('ZIP erstellen {percent} % …',{percent:Math.round(m.percent)})));
      save(blob,`MeasureMap-${VERSION}-${onlyCurrent?t("Foto"):'geotagged'}.zip`);
      setNotice(t('{count} Fotos exportiert. {skipped} nicht ausgewählt / ohne Position / kein JPEG.',{count:manifest.length,skipped:photos.length-list.length}));
      if(failed.length)setError(t('{count} Fotos konnten nicht exportiert werden:',{count:failed.length})+'\n'+failed.join('\n'));
    }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy('');}
  }
  const [map,setMap]=useState<L.Map|null>(null);
  const [placement,setPlacement]=useState<Placement>();
  const planView=useRef<(()=>L.LatLngBounds)|null>(null);
  const placementBounds=useRef<L.LatLngBounds>();
  const fitInput=useRef<HTMLInputElement>(null);
  function startFit(file:File,drop?:[number,number]){
    placementBounds.current=inPlan?planView.current?.():undefined;
    setPlan(false);setImageView(false);setPlacing(false);setEditArea(false);setEditDji(false);
    setPlacement({file,drop});
  }
  async function dropOnMap(e:React.DragEvent<HTMLDivElement>){
    const files=e.dataTransfer.files,file=files[0];
    if(files.length!==1||!file||!(/\.(jpe?g|png|webp)$/i.test(file.name))||busy||registering||imageView)return;
    e.preventDefault();e.stopPropagation();
    if(placement){setError(language==='de'?'Bitte zuerst die Bildeinpassung abschließen.':'Finish placing the current image first.');return;}
    const r=e.currentTarget.getBoundingClientRect();
    const drop:[number,number]=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
    const gps=await exifr.gps(file).catch(()=>undefined);
    if(gps&&Number.isFinite(gps.latitude)&&Number.isFinite(gps.longitude))await importFiles([file]);
    else startFit(file,drop);
  }
  async function applyImage(file:File,opacity:number){
    const image=await readOrtho(file);
    const raster={id:crypto.randomUUID(),image,visible:true,opacity,exportFile:file};
    setRasters(old=>[raster,...old]);
    setPlacement(undefined);
  }
  const imageLayers=<ImageLayers download={save} rasters={rasters} update={setRasters} photos={orderedPhotos}
    showPhotos={showPhotos} togglePhotos={()=>{setShowPhotos(v=>!v);setDockPreview(null);}}
    photoOpacity={photoOpacity} setPhotoOpacity={setPhotoOpacity} display={photoDisplay}
    setDisplay={setPhotoDisplay} de={language==='de'}/>;
  return <div className="survey-shell" onDragOver={e=>{e.preventDefault();}} onDrop={e=>{e.preventDefault();if(!busy&&!registering)void importFiles(Array.from(e.dataTransfer.files));}}>
    {registering&&<React.Suspense fallback={<p role="status">{localLabel} …</p>}><RegistrationDialog doc={registering} de={language==='de'} osm={osm} close={()=>setRegisterId('')} apply={applyRegistration}/></React.Suspense>}
    <AppHeader onHelp={()=>setHelp(true)} action={<button type="button" className="app-button app-button-quiet app-action-button" onClick={openInspector}>{t("Metadaten-Inspektor")}<ChevronRight size={14}/></button>}/>
    <div className="survey-titlebar"><div><div className="eyebrow">{t("VERMESSUNG & FOTODOKUMENTATION")}</div><h1>{t("Fotos. Präzise verortet.")}</h1><p>{t("Messpunkte zuordnen, auf der Karte prüfen und Positionsdaten ins Originalformat schreiben.")}</p></div><button className="primary-button" disabled={!!busy||!exportable.length} onClick={()=>void exportZip()}><Download size={17}/> {t("Fotos exportieren ")}<span>{exportable.length}</span></button></div>
    <main className="workspace-grid">
      <aside className="import-panel"><div className="panel-title"><span>{t("Projektdateien")}</span><span className="step">01</span></div>
        <input ref={filesInput} type="file" aria-label={t("Projektdateien auswählen")} multiple accept=".kml,.kmz,.csv,.dxf,.tif,.tiff,.zip,.jpg,.jpeg,.png,.webp,.heic,.heif" hidden onChange={e=>{if(e.target.files)void importFiles(Array.from(e.target.files));e.target.value='';}}/>
        <input ref={folderInput} type="file" aria-label={t("Fotoordner auswählen")} multiple {...({webkitdirectory:'',directory:''} as any)} hidden onChange={e=>{if(e.target.files)void importFiles(Array.from(e.target.files));e.target.value='';}}/>
        <button className="drop-zone" disabled={!!busy} onClick={()=>filesInput.current?.click()}><div className="upload-symbol"><Upload size={23}/></div><strong>{t("Dateien hinzufügen")}</strong><span>{t("Fotos, Emlid-CSV, DXF, GeoTIFF, DJI-KMZ oder ZIP")}</span><small>{t("Hier ablegen oder auswählen")}</small></button>
        <div className="local-folder-controls"><button className="secondary-button full" disabled={!!busy} onClick={()=>void openLocalFolder()}><Camera size={16}/> {t("Fotoordner öffnen")}</button><LocalImportInfo/></div>
        <DjiPanel mission={mission} onImport={f=>void importMission(f)} onChange={changeMission} onUndo={()=>setMissionHistory(old=>old.slice(0,-1))} canUndo={missionHistory.length>1} onReset={()=>{if(originalMission.current)setMissionHistory([originalMission.current]);setSelectedWaypoint(0);}} onRemove={()=>{setMissionHistory([]);originalMission.current=null;}} onFit={()=>setFit(n=>n+1)} selected={selectedWaypoint} onSelect={setSelectedWaypoint} editing={editDji} onEditing={v=>{setEditDji(v);if(v)setEditArea(false);}} areaEditing={editArea} onAreaEditing={v=>{setEditArea(v);if(v)setEditDji(false);}}/>
        <div className="source-row"><FileSpreadsheet size={18}/><div><strong>{csvName||'Emlid CSV'}</strong><small>{points.length?t('{count} Messpunkte',{count:points.length})+' · '+(points[0]?.crs||t('CRS unbekannt')):t("Noch keine Messpunkte geladen")}</small></div><span className={`source-dot ${points.length?'loaded':''}`}/></div>
        <div className="emlid-fix-controls"><button className={`secondary-button emlid-fix-button ${previousPoint?'active':''}`} disabled={!!busy||!points.length} aria-pressed={previousPoint} onClick={()=>{setPreviousPoint(old=>!old);setDockPreview(null);}}>{t('Emlid: einen Messpunkt zurück')}<span>{t(previousPoint?'An':'Aus')}</span></button><button className="icon-button" aria-label={t('Info zur Emlid-Korrektur')} title={t('Info zur Emlid-Korrektur')} aria-expanded={emlidFixInfo} onClick={()=>setEmlidFixInfo(old=>!old)}><Info size={18}/></button></div>
        {emlidFixInfo&&<section className="emlid-fix-info" aria-label={t('Info zur Emlid-Korrektur')}><p>{t('Beobachteter Emlid-Versatz: Ein Foto des gerade gespeicherten Messpunkts kann im Export beim nächsten Messpunkt stehen. Diese Option ordnet automatisch verknüpfte Fotos stattdessen dem vorherigen Messpunkt zu.')}</p><p>{t('Maßgeblich ist die Reihenfolge der CSV-Zeilen, nicht die Punktnummer minus eins. Manuelle Punktzuordnungen, manuelle Positionen und reine GPS-Fotos bleiben unverändert.')}</p><p>{t('Ohne gültige vorherige CSV-Zeile wird keine Position übernommen. Ausschalten stellt die ursprüngliche automatische Zuordnung wieder her. Bei neuer CSV ist die Korrektur standardmäßig aktiv.')}</p><p>{t('Karte, RTK-Messwerte und JPEG-Export verwenden dieselbe korrigierte Zuordnung. Die ursprüngliche Zuordnung wird im Exportprotokoll festgehalten.')}</p></section>}
        <div className="source-row"><Layers size={18}/><div><strong>{drawings.length?t("{count} DXF-Dateien",{count:drawings.length}):t("DXF-Zeichnung")}</strong><small>{drawing?t('{count} Elemente · {layers} Layer',{count:drawing.features.length,layers:layerNames.length}):t("Optionaler Vermessungsplan")}</small></div><span className={`source-dot ${drawing?'loaded':''}`}/></div>
        <div className="source-row"><ImageIcon size={18}/><div><strong>{t("Orthofotos (GeoTIFF)")}</strong><small>{rasters.length ? rasters.filter(r=>r.visible).length+' / '+rasters.length+(language==='de'?' sichtbar':' visible'):t("Georeferenziertes TIFF hinzufügen")}</small></div><span className={`source-dot ${rasters.length?'loaded':''}`}/></div>
        <div className="divider"/><div className="panel-title"><span>{t("Kartenebenen")}</span><span className="step">02</span></div>
        <label className="field-label">{t("DXF-CRS für neue Dateien")}<select aria-label={t("DXF-CRS für neue Dateien")} value={crs} onChange={e=>setCrs(e.target.value)}><option value="auto">{language==="de"?"Automatisch erkennen":"Detect automatically"}</option><option value="LOCAL">{localLabel}</option>{CRS_OPTIONS.map(c=><option value={c} key={c}>{crsLabel(c)}</option>)}</select></label>
        {drawings.length>1&&<DxfMerge
          revision={drawings.map(d=>d.id+d.crs+d.registrationRevision).join('|')}
          de={language==="de"}
          targets={systems.map(s=>({key:s.key,label:crsLabel(s.id)}))}
          items={drawings.map(d=>{
            const key=systemFor(d.crs)?.key;
            return {id:d.id,name:d.name,file:d.original!,crs:d.crs,
              source:d.registration?'local':key??'',
              registeredTarget:d.registration?key:undefined,
              options:d.registration?{registration:{...d.registration,targetCRS:d.crs}}:undefined,
              problem:!key?(language==='de'?'Passpunkte oder projiziertes CRS erforderlich':'Control points or projected CRS required'):undefined};
          })}/>}
        {!!drawings.length&&<><div className="dxf-documents">{drawings.map(doc=><section key={doc.id} className="dxf-document"><div className="dxf-document-heading"><DrawingEye visible={doc.visible} name={doc.name} de={language==='de'} toggle={()=>setDrawings(old=>old.map(d=>d.id===doc.id?{...d,visible:!d.visible}:d))}/><strong title={doc.name}>{doc.name}</strong><button className="quiet-button" aria-label={t('DXF entfernen: {name}',{name:doc.name})} title={t('DXF entfernen: {name}',{name:doc.name})} onClick={()=>setDrawings(old=>old.filter(d=>d.id!==doc.id))}><X size={14}/></button></div><select aria-label={t('DXF-Koordinatensystem: {name}',{name:doc.name})} value={doc.registration?"LOCAL":doc.crs} onChange={e=>changeDrawingCrs(doc.id,e.target.value)}><option value="LOCAL">{localLabel}</option>{CRS_OPTIONS.map(c=><option value={c} key={c}>{crsLabel(c)}</option>)}</select>
        <button className="secondary-button register-dxf" onClick={()=>setRegisterId(doc.id)}>{doc.registration?(language==='de'?'Passpunkte bearbeiten':'Edit control points'):(language==='de'?'Über Passpunkte georeferenzieren':'Georeference with control points')}</button>
        {doc.registration&&<small>{doc.registration.mode==='spatial'?'3D-Helmert':doc.registration.mode==='offset'?(language==='de'?'2D + Höhenversatz':'2D + height offset'):'2D'} → {doc.crs}<br/>RMS XY {doc.registration.rms.toFixed(3)} m{doc.registration.heightRms!=null&&<> · RMS Z {doc.registration.heightRms.toFixed(3)} m</>}</small>}
        {doc.crs==='LOCAL'?<small>{language==='de'?'Erst nach der Zuordnung auf der Karte sichtbar.':'Match control points to display on the map.'}</small>:doc.suggested&&<small>{language==='de'?'Vorschlag prüfen · UTM-Zone und DB_REF sind aus Zahlen allein nicht eindeutig. Lokale Systeme brauchen Passpunkte.':'Check suggestion · coordinates alone cannot identify UTM zone or DB_REF. Local systems need control points.'}</small>}
        <CadExport key={doc.crs+"-"+doc.registrationRevision} doc={doc} de={language==='de'} save={save}/>
        {doc.crs!=='LOCAL'&&<small>{t('{count} Elemente',{count:doc.features.length})}</small>}{doc.unsupported.length>0&&<small>{t("Nicht dargestellt: ")}{doc.unsupported.join(', ')}</small>}</section>)}</div></>}


        {imageLayers}
        <div className="privacy-note"><LocateFixed size={16}/><p>{t("Fotos und Messdaten bleiben auf diesem Gerät. Die Karte lädt OSM- und optionale ALKIS-Kacheln.")}</p></div>
      </aside>
      <section ref={viewerFullscreen.ref} className={`map-panel ${viewerFullscreen.expanded?'viewer-expanded':''}`}><div className="map-toolbar"><div><span className="status-dot"/> {t("Positionsübersicht ")}<small>{assigned} {t("mit Messpunkt · ")}{without} {t("ohne Position")}</small></div><div className="map-toolbar-actions"><button className="icon-button" aria-label={t(viewerFullscreen.active?'Vollbild verlassen':'Karte / Foto im Vollbild')} title={t(viewerFullscreen.active?'Vollbild verlassen':'Karte / Foto im Vollbild')} aria-pressed={viewerFullscreen.active} onClick={()=>void viewerFullscreen.toggle()}>{viewerFullscreen.active?<Minimize size={18}/>:<Maximize size={18}/>}</button>{!!mission?.rings.length&&<button className={`quiet-button ${editArea?'dji-edit-active':''}`} aria-pressed={editArea} onClick={()=>{setEditArea(v=>!v);setEditDji(false);}}>{language==='de'?(editArea?'Umriss fertig':'Umriss bearbeiten'):(editArea?'Finish boundary':'Edit boundary')}</button>}<button className="icon-button" aria-label={t(showPhotos?"Foto-Thumbnails ausblenden":"Foto-Thumbnails einblenden")} title={t(showPhotos?"Foto-Thumbnails ausblenden":"Foto-Thumbnails einblenden")} aria-pressed={!showPhotos} onClick={()=>{setShowPhotos(old=>!old);setDockPreview(null);}}>{showPhotos?<Eye size={18}/>:<EyeOff size={18}/>}</button><button className="quiet-button" onClick={()=>setFit(n=>n+1)}><LocateFixed size={15}/> {t("Alles zeigen")}</button></div></div>
        {!!mappedDocs.length&&<div className="cad-head">
          <button aria-pressed={inPlan} disabled={!!placement||placing||editArea||editDji||imageView} onClick={()=>setPlan(true)}><Layers size={15}/>{language==='de'?'Plan':'Drawing'}</button>
          <button aria-pressed={!inPlan} onClick={()=>setPlan(false)}><MapPin size={15}/>{language==='de'?'Karte':'Map'}</button>
          <strong title={mappedDocs.map(d=>d.name).join(', ')}>{mappedDocs.map(d=>d.name).join(', ')}</strong>
          {gridOptions.length>1?<select aria-label="Raster-CRS" value={gridCrs} onChange={e=>setPreferredCrs(e.target.value)}>{gridOptions.map(c=><option key={c}>{c}</option>)}</select>:<code>{gridCrs}</code>}
          <span>{t('{count} Elemente',{count:showDxf?drawing?.features.filter(f=>labels||f.kind!=='text').length||0:0})}</span>
        </div>}
        <div className="map-stage" onDrop={dropOnMap}>
        {inPlan&&drawing?<CadPlan view={planView} features={drawing.features} crs={gridCrs} labels={labels} show={showDxf} fit={fit} grid={grid}/>:<>
        <SurveyMap onMap={setMap} initialBounds={placement?placementBounds.current:undefined} gridCrs={grid?gridCrs:''} osm={osm} baseOpacity={baseOpacity} editArea={editArea} onEditArea={editMissionArea} mission={mission} selectedWaypoint={selectedWaypoint} editDji={editDji} onSelectWaypoint={setSelectedWaypoint} onMoveWaypoint={(i,p)=>{if(mission){try{changeMission(editWaypoint(mission,i,{...mission.points[i],...p}));setError('');}catch(e){setError(String(e));}}}} rasters={rasters} photoOpacity={photoOpacity} photoDisplay={photoDisplay} photos={photos} points={points} selected={selected} previousPoint={previousPoint} onSelect={selectPhoto} onPreview={setDockPreview} onOpen={openPhoto} drawing={drawing} showDxf={showDxf} labels={labels} showPoints={showPoints} showPhotos={showPhotos} alkis={alkis} style={style} opacity={opacity} fit={fit} placing={placing} onPlace={onPlace} onError={setError}/>
        <PhotoExperience photos={orderedPhotos} selected={selected} previewId={dockPreview} onSelect={selectPhoto} opened={imageView} onOpen={openPhoto} onClose={()=>setImageView(false)}/>
        {placing&&<div className="map-message">{t("Auf die gewünschte Position klicken.")}<button onClick={()=>setPlacing(false)}>{t("Abbrechen")}</button></div>}
        {!photos.length&&!points.length&&!drawing&&!rasters.length&&!mission&&!placement&&<div className="map-empty"><MapPin size={25}/><strong>{t("Dein Projekt auf der Karte")}</strong><span>{t("Fotos und die zugehörige CSV hinzufügen.")}</span></div>}
        </>}
        </div>
        {placement&&map&&<ImageFit map={map} request={placement} de={language==='de'} close={()=>setPlacement(undefined)} apply={applyImage} download={save}/>}
        <div className="viewer-controls">
        <input ref={fitInput} type="file" hidden accept=".jpg,.jpeg,.png,.webp" onChange={e=>{const file=e.target.files?.[0];if(file)startFit(file);e.target.value='';}}/>
        {!placement&&<button type="button" className="fit-start" disabled={!!busy} onClick={()=>fitInput.current?.click()} title={language==='de'?'JPG, PNG oder WebP wählen oder direkt auf die Karte ziehen':'Choose JPG, PNG or WebP or drop it on the map'}><ImageIcon size={15}/>{language==='de'?'Bild einpassen':'Fit image'}</button>}
        {!inPlan&&<>
          <label><input type="checkbox" checked={osm} onChange={e=>setOsm(e.target.checked)}/>OpenStreetMap</label>
          {osm&&<label>OSM<input type="range" aria-label="OSM" min="0" max="1" step=".05" value={baseOpacity} onChange={e=>setBaseOpacity(Number(e.target.value))}/>{Math.round(baseOpacity*100)}%</label>}
        <label className="toggle-row"><span>{t("ALKIS Bayern")}</span><input type="checkbox" checked={alkis} onChange={e=>setAlkis(e.target.checked)}/></label>
        {alkis&&<div className="layer-options"><label>{t("Darstellung")}<select aria-label={t("ALKIS-Darstellung")} value={style} onChange={e=>setStyle(e.target.value as keyof typeof ALKIS_STYLES)}><option value="farbe">{t("Farbe")}</option><option value="grau">{t("Grau")}</option><option value="gelb">{t("Umriss gelb")}</option><option value="schwarz">{t("Umriss schwarz")}</option></select></label><label>{t("Deckkraft ")}<span>{Math.round(opacity*100)} %</span><input aria-label={t("ALKIS-Deckkraft")} type="range" min="0" max="1" step=".05" value={opacity} onChange={e=>setOpacity(Number(e.target.value))}/></label><small>{t("Flurstücke in Bayern · LDBV")}</small></div>}

        <label className="toggle-row"><span>{t("Messpunkte ")}<small>{points.length}</small></span><input type="checkbox" checked={showPoints} onChange={e=>setShowPoints(e.target.checked)}/></label>
        </>}
        <label className="toggle-row"><span>{t("DXF-Overlay")}</span><input type="checkbox" checked={showDxf} onChange={e=>setShowDxf(e.target.checked)}/></label><label className="toggle-row"><span>{t("DXF-Beschriftungen")}</span><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/></label>
        <label><input type="checkbox" checked={grid} onChange={e=>setGrid(e.target.checked)}/>{language==='de'?'Raster':'Grid'}</label>
        <CadLayers docs={drawings} update={setDrawings}/>
        {!inPlan&&imageLayers}
        </div>
        <div className="map-legend"><span><i className="mint-dot"/> {t("Messpunkt")}</span><span><i className="amber-line"/> DXF</span><span><ImageIcon size={12}/> {t("Foto")}</span></div>
      </section>
      <aside className="detail-panel"><div className="panel-title"><span>{t("Foto & Position")}</span><span className="step">03</span></div>
        {current?<><div className="photo-preview" onDoubleClick={()=>openPhoto(current.id)}><img src={current.url} alt={current.file.name} onError={e=>{e.currentTarget.alt=t("Bildvorschau wird von diesem Browser nicht unterstützt.");}}/><span>{match?.point&&current.override===undefined?t('PUNKT {name}',{name:match.point.name}):t("FOTO")}</span></div><h2>{current.file.name}</h2><div className={`position-state ${pos?'good':'warning'}`}>{pos?<CheckCircle2 size={15}/>:<AlertTriangle size={15}/>} {current.override?t("Manuelle Position"):match?.point?t("Messpunkt zugeordnet"):current.original?t("GPS aus Original"):t("Position fehlt")}</div>
        {current.metadataError&&<p className="warning-text">{t(current.metadataError)}</p>}
        <label className="field-label">{t("Vermessungspunkt")}<select aria-label={t("Vermessungspunkt zuordnen")} value={current.pointId===undefined?'auto':current.pointId||'none'} onChange={e=>updatePhoto({pointId:e.target.value==='auto'?undefined:e.target.value==='none'?null:e.target.value,override:undefined})}><option value="auto">{t("Automatisch zuordnen")}</option><option value="none">{t("Keine CSV-Zuordnung / Original-GPS")}</option>{points.map(p=><option key={p.id} value={p.id}>{p.name} · {p.solution} · {p.raw.Code}</option>)}</select></label>
        <small className="match-method">{match&&t(methodLabel[match.method])}</small>
        {match?.sourcePoint&&<p className={match.point?'point-note':'warning-text'}>{match.point?t('CSV-Punkt {source} → {target}',{source:match.sourcePoint.name,target:match.point.name}):t('Kein gültiger vorheriger CSV-Messpunkt. Foto manuell zuordnen.')}</p>}
        <div className="coordinate-card"><div><span>{t("Breitengrad")}</span><strong>{fmt(pos?.lat,8)}°</strong></div><div><span>{t("Längengrad")}</span><strong>{fmt(pos?.lon,8)}°</strong></div><div><span>{match?.point&&current.override===undefined?t("NHN / EXIF-Höhe"):t("EXIF-Höhe")}</span><strong>{fmt(pos?.altitude)} m</strong></div></div>
        {match?.point&&current.override===undefined&&<><div className="rtk-heading"><span>{t("VERMESSUNGSDATEN")}</span><b>{match.point.correction} {match.point.solution}</b></div><dl className="survey-values"><div><dt>{t("Koordinatensystem")}</dt><dd>{match.point.crs||t("Unbekannt")}</dd></div><div><dt>UTM Easting</dt><dd>{fmt(match.point.easting)} m</dd></div><div><dt>UTM Northing</dt><dd>{fmt(match.point.northing)} m</dd></div><div><dt>{t("Ellipsoidhöhe")}</dt><dd>{fmt(match.point.ellipsoidal)} m</dd></div><div><dt>Lateral RMS</dt><dd>{fmt(number(match.point.raw['Lateral RMS']))} m</dd></div></dl><p className="point-note">{t("Position des vermessenen Punktes. Kameraversatz und Blickrichtung sind nicht bekannt.")}</p></>}
        <details className="manual-details"><summary>{t("Position manuell bearbeiten")}</summary><label>{t("Breitengrad")}<input value={manualLat} onChange={e=>setManualLat(e.target.value)} inputMode="decimal"/></label><label>{t("Längengrad")}<input value={manualLon} onChange={e=>setManualLon(e.target.value)} inputMode="decimal"/></label><label>{t("Höhe in m (optional)")}<input value={manualAlt} onChange={e=>setManualAlt(e.target.value)} inputMode="decimal"/></label><button className="secondary-button full" onClick={manualSave}>{t("Koordinaten übernehmen")}</button><button className="secondary-button full" onClick={()=>setPlacing(true)}><MapPin size={14}/> {t("Auf Karte setzen")}</button></details>
        <label className="toggle-row"><span>{t("Im Export enthalten")}</span><input type="checkbox" checked={!current.excluded} onChange={e=>updatePhoto({excluded:!e.target.checked})}/></label>
        {!/\.jpe?g$/i.test(current.file.name)&&<p className="warning-text">{t("Dieses Format lässt sich anzeigen und verorten. Metadatenexport benötigt ein JPEG-Original.")}</p>}
        <button className="secondary-button full" disabled={!!busy||!exportable.some(p=>p.id===selected)} onClick={()=>void exportZip(true)}><Download size={15}/> {t("Dieses Foto exportieren")}</button>
        <button className="quiet-button full" onClick={()=>{URL.revokeObjectURL(current.url);setPhotos(old=>old.filter(p=>p.id!==current.id));setSelected(photos.find(p=>p.id!==current.id)?.id||null);}}><Trash2 size={14}/> {t("Foto entfernen")}</button>
        </>:<div className="detail-empty"><Camera size={34}/><h2>{t("Ein Foto auswählen")}</h2><p>{t("Vorschau, Position und RTK-Messwerte erscheinen hier.")}</p><div>EXIF GPS + XMP<br/><span>{t("UTM · Höhen · Messqualität")}</span></div></div>}
      </aside>
      <section className="gallery-panel"><div className="gallery-toolbar"><div><strong>{t("Fotos")}</strong><span>{photos.length}</span></div><div className="filter-buttons">{[['all',t("Alle")],['rtk',t("Mit Messpunkt")],['missing',t("Ohne Position")]].map(([v,label])=><button key={v} className={filter===v?'active':''} onClick={()=>setFilter(v)}>{t(label)}</button>)}</div><input aria-label={t("Fotos suchen")} placeholder={t("Dateiname suchen …")} value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <div className="gallery-scroll" ref={gallery}>{visible.length?visible.map(p=>{const m=matchPhoto(p,points,previousPoint),position=effectivePosition(p,points,previousPoint);return <button key={p.id} className={`photo-tile ${selected===p.id?'active':''} ${p.excluded?'excluded':''}`} onClick={()=>selectPhoto(p.id)} onDoubleClick={()=>openPhoto(p.id)}><img src={p.url} alt={p.file.name} loading="lazy"/><span className={`tile-badge ${position?'good':'warning'}`}>{p.override?t("MANUELL"):m.point?`P ${m.point.name} · ${m.point.solution}`:position&&p.original?'GPS':t("OHNE POSITION")}</span><strong>{p.file.name}</strong><small>{p.excluded?t("Vom Export ausgeschlossen"):m.point&&p.override===undefined?t("EXIF + RTK bereit"):position?t("Position verfügbar"):t("Zuordnung erforderlich")}</small></button>}):<div className="gallery-empty"><ImageIcon size={22}/><span>{photos.length?t("Keine Fotos für diesen Filter."):t("Noch keine Fotos. Emlid-Export oder Handyfotos hinzufügen.")}</span></div>}</div>
      </section>
    </main>
    <Footer onInfo={()=>setHelp(true)}/>
    {(busy||notice||error)&&<div className={`notice ${error?'error':''}`} role={error?'alert':'status'}>{busy?<span className="spinner"/>:error?<AlertTriangle size={17}/>:<CheckCircle2 size={17}/>}<span>{(busy||error||notice).split('\n').map(line=>line.split(' · ').map(part=>t(part)).join(' · ')).join('\n')}</span>{!busy&&<button aria-label={t("Meldung schließen")} onClick={()=>{setError('');setNotice('');}}><X size={17}/></button>}</div>}
    {help&&<HelpDialog onClose={()=>setHelp(false)}/>}
  </div>;
}
