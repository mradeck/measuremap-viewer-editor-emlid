import { encodeRaster, type RasterJob } from './rasterExport';

self.onmessage = async ({ data }: { data: RasterJob }) => {
  try {
    const bytes = await encodeRaster(data);
    self.postMessage(bytes, { transfer: [bytes] });
  } catch (e) {
    self.postMessage(e instanceof Error ? e.message : String(e));
  }
};
