import {encodeFit,type Fit,type Size} from './rasterPlacement';

self.onmessage=async({data}:{data:{fit:Fit;size:Size;pixels:Uint8Array}})=>{
  try{
    const bytes=await encodeFit(data.fit,data.size,data.pixels);
    self.postMessage(bytes,{transfer:[bytes]});
  }catch(e){
    self.postMessage(e instanceof Error?e.message:String(e));
  }
};
