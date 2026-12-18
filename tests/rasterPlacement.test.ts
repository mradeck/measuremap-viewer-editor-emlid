import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fromArrayBuffer} from 'geotiff';
import {edgeDrag,dragImage,encodeFit,imageMatrix} from '../survey/rasterPlacement';
import {imageAffine,pixelToWorld,rasterCrs} from '../survey/ortho';
import {readFileSync} from 'node:fs';
import {installGrid} from '../survey/crs';
import {decodeOrtho} from '../survey/ortho';
import {encodeRaster} from '../survey/rasterExport';

const size={width:6,height:4};
const initial={x:1340000,y:6200000,angle:0,scale:2};

test('image drag and clockwise rotation in projected map coordinates',()=>{
  const {x,y}=initial;
  assert.deepEqual(dragImage(initial,size,{x,y},{x:x+2,y:y-3},'move'),{...initial,x:x+2,y:y-3});
  const rotated=dragImage(initial,size,{x,y:y+2},{x:x+2,y},'rotate');
  assert.equal(rotated.angle,Math.PI/2);
  const m=imageMatrix(rotated,size);
  assert.equal(m[3],x+4);
  assert.equal(m[7],y+6);
});

test('each corner scales about the opposite corner without changing rotation',()=>{
  const original={...initial,angle:0.54};
  for(const mode of ['nw','ne','se','sw']){
    const next=dragImage(original,size,{x:0,y:0},{x:2,y:3},mode);
    assert.equal(next.angle,original.angle);
    assert.notEqual(next.scale,original.scale);
    const fixed=[mode.includes('w')?6:0,mode.includes('n')?4:0];
    const xy=[original,next].map(f=>{
      const [a,b,,c,d,e,,g]=imageMatrix(f,size);
      return pixelToWorld([a,b,c,d,e,g],fixed[0],fixed[1]);
    });
    assert.ok(Math.hypot(xy[0][0]-xy[1][0],xy[0][1]-xy[1][1])<1e-8);
  }
});

test('GeoTIFF round trip keeps rotated pixel edges, exact centre and source RGBA',async()=>{
  const fit={...initial,angle:0.37};
  const bytes=Uint8Array.from({length:96},(_,i)=>i+50);
  const tif=await fromArrayBuffer(await encodeFit(fit,size,bytes));
  const image=await tif.getImage();
  assert.equal(rasterCrs(image.getGeoKeys()!),'EPSG:3857');
  assert.equal(image.getGeoKeys()?.GTRasterTypeGeoKey,1);
  const affine=imageAffine(image);
  assert.ok(Math.abs(affine[1])>0.1);
  assert.deepEqual(pixelToWorld(affine,3,2),[fit.x,fit.y]);
  assert.deepEqual(Array.from(await image.readRGB({enableAlpha:true,interleave:true})),Array.from(bytes));
});

test('edge tools use screen-relative travel at any zoom and keep the rotation pivot fixed',()=>{
  assert.deepEqual(edgeDrag(initial,'move',3000,4000,.01),
    {...initial,x:initial.x+30,y:initial.y-40});
  const rotated=edgeDrag(initial,'rotate',4500,0,.01);
  assert.ok(Math.abs(rotated.angle-Math.PI/2)<1e-10);
  assert.deepEqual(edgeDrag(initial,'scale',200,-200,.01),{...initial,scale:4});
  assert.deepEqual(edgeDrag(initial,'scale',-400,0,1),{...initial,scale:1});
});


// PROJ reference at 11.65 E, 48.31 N. GK4 uses the bundled BeTA2007 grid.
const reference={x:1296872.0677416371,y:6158583.616934288,scale:.3,angle:.39};
const locations=[
  [25832,696482.8928242722,5354150.609232046],
  [25833,251622.04882733608,5356181.590262598],
  [31468,4474145.077346333,5352513.8832799215],
];
for(const [epsg,east,north] of locations){
  test('fitted GeoTIFF to EPSG:'+epsg+' and back into the map',async()=>{
    if(epsg===31468)installGrid(readFileSync('public/grids/BETA2007.gsb').buffer as ArrayBuffer);
    const target='EPSG:'+epsg;
    const size={width:131,height:77};
    const bytes=Uint8Array.from({length:size.width*size.height*4},(_,i)=>i%4===3?255:Math.floor(i/4)%131);
    const tif=await fromArrayBuffer(await encodeFit(reference,size,bytes,target));
    const image=await tif.getImage();
    const raster=await decodeOrtho(image,'test.tif');
    assert.equal(raster.crs,target);
    const [x,y]=pixelToWorld(raster.affine,size.width/2,size.height/2);
    assert.ok(Math.hypot(x-east,y-north)<.002,JSON.stringify([x,y]));
    assert.ok(Math.abs(raster.affine[1])>.01);
    const [lon,lat]=raster.projection.forward([x,y]);
    assert.ok(Math.hypot(lon-11.65,lat-48.31)<1e-8);
    assert.equal(raster.pixels[4*(38*131+65)],65);
    assert.equal(raster.pixels[3],255);
    const back=await encodeRaster({affine:raster.affine,size,pixels:new Uint8Array(raster.pixels),source:target,target:'EPSG:3857'});
    const restored=imageAffine(await (await fromArrayBuffer(back)).getImage());
    const centre=pixelToWorld(restored,size.width/2,size.height/2);
    assert.ok(Math.hypot(centre[0]-reference.x,centre[1]-reference.y)<.003);
  });
}
