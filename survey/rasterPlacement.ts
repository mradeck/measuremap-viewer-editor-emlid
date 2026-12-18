import {writeArrayBuffer} from 'geotiff';

// Projected EPSG:3857 centre, map units per source pixel and clockwise radians.
export type Fit = {x:number;y:number;scale:number;angle:number};
export type XY = {x:number;y:number};
export type Size = {width:number;height:number};

export function imageMatrix(f:Fit,{width,height}:Size){
  const a=f.scale*Math.cos(f.angle), b=-f.scale*Math.sin(f.angle);
  // RasterPixelIsArea: (0,0) is the outside corner, not the first pixel centre.
  return [
    a,b,0,f.x-(a*width+b*height)/2,
    b,-a,0,f.y-(b*width-a*height)/2,
    0,0,1,0,
    0,0,0,1,
  ];
}

export function dragImage(f:Fit,size:Size,from:XY,to:XY,mode:string):Fit {
  const dx=to.x-from.x,dy=to.y-from.y;
  if(mode==='move')return {...f,x:f.x+dx,y:f.y+dy};
  if(mode==='rotate'){
    const turn=Math.atan2(from.y-f.y,from.x-f.x)-Math.atan2(to.y-f.y,to.x-f.x);
    return {...f,angle:Math.atan2(Math.sin(f.angle+turn),Math.cos(f.angle+turn))};
  }
  // Project drag onto the rotated diagonal. The opposite corner stays fixed.
  const [a,b]=imageMatrix(f,size);
  const w=size.width*(mode.includes('e')?1:-1),h=size.height*(mode.includes('s')?1:-1);
  const x=a*w+b*h,y=b*w-a*h;
  const k=Math.max(.02,1+(dx*x+dy*y)/(x*x+y*y));
  return {...f,x:f.x+x*(k-1)/2,y:f.y+y*(k-1)/2,scale:f.scale*k};
}

export async function encodeFit(f:Fit,size:Size,rgba:Uint8Array){
  if(rgba.length!==4*size.width*size.height)throw new Error('Invalid RGBA dimensions');
  return writeArrayBuffer(rgba,{
    ...size,PhotometricInterpretation:2,SamplesPerPixel:4,BitsPerSample:[8,8,8,8],ExtraSamples:[2],
    GTModelTypeGeoKey:1,ProjectedCSTypeGeoKey:3857,GTRasterTypeGeoKey:1,
    ModelTransformation:imageMatrix(f,size),
  });
}

export type EdgeTool='move'|'rotate'|'scale';

// Relative mouse travel stays usable even when the image fills several screens.
// Use the image centre as the pivot, independent of the current map viewport.
export function edgeDrag(f:Fit,mode:EdgeTool,dx:number,dy:number,unitsPerPixel:number):Fit {
  if(mode==='move')return {...f,x:f.x+dx*unitsPerPixel,y:f.y-dy*unitsPerPixel};
  if(mode==='rotate'){
    const angle=f.angle+dx*Math.PI/1800;
    return {...f,angle:Math.atan2(Math.sin(angle),Math.cos(angle))};
  }
  return {...f,scale:Math.max(1e-8,Math.min(1e8,f.scale*Math.pow(2,(dx-dy)/400)))};
}
