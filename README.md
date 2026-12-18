# MeasureMap · v26.12.2.2

**English** | [Deutsch](README.de.md)

A standalone React/TypeScript SPA for locally georeferencing Emlid survey photos. Repository and Netlify project: `measuremap-viewer-editor-emlid`. The existing MetaLens metadata inspector remains available through **Metadata inspector**. Switching views preserves the loaded survey project.

[Open MeasureMap](https://measuremap-viewer-editor.netlify.app/)

## Roof / subject surface and GSD · v2026.10.1.24

In **DJI → Recalculate route → Roof / subject surface and GSD**, enter the roof/subject height above launch ground and the launch offset above that same ground. Preview shows the actual vertical capture distance, **GSD on roof / subject** and the comparison **GSD at launch ground level** using the specified image resolution.

Capture distance = relative flight height + launch offset − roof/subject height. A 40 m relative flight with a ground launch above a 15 m roof has 25 m capture distance. At the same flight altitude, higher roofs produce finer estimated GSD and require smaller lane/photo distances to retain the same overlap percentages. The estimate uses the imported raster/capture calibration when available, or supported camera optics; it assumes a horizontal subject plane. Tilted cameras and sloping roofs have varying GSD across the image.

**Apply subject surface** preserves flight altitude, writes the capture distance into DJI `globalShootHeight`, enables automatic spacing and discards the old executable raster. Then **Recalculate route** to use the smaller spacing. Export / reimport preserves flight and shooting heights. On import, the relative subject level is inferred from those heights with an initial zero launch offset; verify physical roof height and launch offset. Missing camera calibration / resolution displays no guessed GSD. Roofs at or above flight level are rejected.

Fixed-plane roof correction is available for constant, relative-to-launch flights. It is disabled for variable-height routes and active DEM/DSM terrain following: DSM roofs are already represented in the elevation model, and the model-clearance field drives spacing/GSD. Roof height must not be subtracted twice. Reference: [DJI roof inspection workflow](https://enterprise-insights.dji.com/blog/roof-inspection-workflow?hs_amp=true).

## Local terrain following and launch-height calculator · v2026.10.1.23

Open **DJI → Recalculate route → Terrain following · local DEM / DSM**, enable the model, and load a georeferenced single-band elevation GeoTIFF. RGB orthophotos are refused. Confirm that values are elevations in metres. Supported horizontal CRS are ETRS89/WGS84 UTM, EPSG:4326 and EPSG:3857; rotated raster transforms and PixelIsPoint are handled. Elevations are read as numeric values in small cached windows, preserving fractional metre data without loading the full raster.

Enter the actual launch latitude/longitude (prefilled from `startPositionRef` when available), desired clearance above the model, and launch height above that model surface (e.g. 2 m for a hand launch from ground). A DEM/DTM represents ground; a DSM includes roofs and vegetation, so account for the actual model surface at launch. Choose the sampling step (1–50 m, default 5 m) and the climb/descent limit (default 2 m/s). Click **Recalculate route**. The same camera clearance drives automatic lane/photo spacing and the GSD estimate.

The generated route uses `relativeToStartPoint` and explicit per-waypoint `executeHeight`: **model elevation at route − model elevation at launch + desired clearance − launch offset**. A consistent model provides both elevations; no guessed EGM96/DHHN/WGS84 vertical conversion is performed. Absolute and live-sensor height modes are not supported by this local planner. Terrain profiles are sampled along survey lanes and transfers, capture-action endpoints are remapped, and intermediate straight-line support points use pass-through turns. The result displays a height profile and range; export retains the numeric heights. NoData, missing coverage, excessive climb/descent, or more than 2,000 points stop calculation and retain the previous mission. Terrain, oblique and proprietary optimizations are not silently enabled.

This is precomputed model-based following, not live sensor terrain control. Changing the boundary requires recalculation with the loaded model. Pilot 2 raster recalculation can replace the exported height profile; verify the imported waypoint heights and actual launch reference before executing it. Model accuracy/resolution and sampling limit clearance accuracy; no obstacle guarantee is made between samples or during launch, approach, return or landing. Takeoff safety and RTH settings remain independent. Controller execution has not yet been validated. See [DJI terrain-following guidance](https://enterprise-insights.dji.com/blog/geospatial-solutions-faq) and [DJI WPML height references](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/waylines-wpml.html).

**Calculator · hand launch / elevated launch** handles a fixed ground or subject plane: **required relative height = desired clearance + subject level above launch ground − launch elevation above launch ground**. On level ground, 30 m clearance and a 2 m launch offset require 28 m relative; an unchanged 30 m relative would instead place the aircraft approximately 32 m above ground. A subject 10 m above launch ground requires 38 m relative. This assumes the actual elevated launch is the controller's altitude reference; verify the reference for the particular workflow. Apply updates route heights and the separate shooting height together. For varying terrain use the model controls rather than a single plane correction.

## Overlap, photo density, GSD and retained flight height · v2026.10.1.22

The DJI panel exposes side overlap and **Photo density / forward overlap** as percentages (0–95%). Higher forward overlap means shorter capture distances and more photos. Click **Apply overlap**, then **Recalculate route**. Automatic spacing uses the imported raster/capture calibration, or the Mavic 3 Enterprise wide-camera geometry when no original raster exists. Manual metre spacing remains available and updates exported overlap values.

**Flight height** displays the imported executable route height, even when the template contains a zero placeholder. Moving, adding or deleting boundary vertices and changing raster settings retain it. **Apply flight height** offsets the route heights and shooting height together, keeping the existing height reference and the difference between launch and subject level. The shooting height above the subject is displayed separately; the takeoff safety height remains independent.

GSD is estimated in cm/pixel from the effective footprint divided by the image dimensions. Enter the actual photo width/height; M3E defaults are 5280 × 3956 pixels. For templates without raster calibration, the M3E fallback uses its 84° diagonal field of view and shooting height. See [DJI Mavic 3 Enterprise camera specifications](https://enterprise.dji.com/mavic-3-enterprise/specs). Unknown cameras need a calibrated imported raster and explicit photo resolution; no guessed resolution is used. The estimate assumes a flat subject surface; tilted cameras and terrain produce varying GSD across an image. Changing overlap changes capture density, not GSD; changing shooting height changes both footprint and GSD.

## Local route recalculation · v2026.10.1.21

After editing a survey boundary, open **DJI · Pilot 2 → Recalculate route**. Check the lane and photo spacing, then click **Recalculate route**. The computed route appears directly on the map. **Export DJI KMZ** now includes both the edited template and the new executable `waylines.wpml`.

For imported missions with an identifiable raster and capture interval, spacing is calibrated from the original route. Changed side/forward overlap and shooting height scale that calibration. The inferred values are estimates, not manufacturer camera specifications; the checkbox and numeric fields let you override them. For unsupported-camera templates without calibration, supply suitable spacing yourself. A loaded original or any later recalculation remains recoverable through Undo.

The planner supports a single `mapping2d` polygon, optional holes, concave boundaries, flight direction, positive survey margin, constant relative-to-start or WGS84 height, and time/distance capture. Visibility paths keep transfer segments within the buffered survey area and outside interior exclusions. Startup camera/focus actions and device configuration are retained; flight-point actions and their indices are regenerated for each survey lane. It does not retain hand-edited waypoints when recalculating. Terrain-following, variable heights, oblique/quick-ortho, 3D missions and custom waypoint actions require Pilot 2 and produce explicit errors.

Limits: 150 input boundary vertices, 300 buffered vertices, 600 lanes, 2,000 generated waypoints and a 10 km input extent; spacing 0.25–500 m. Duration is a travel estimate excluding action waits, takeoff, return and turn dynamics. The planner does not check obstacles, airspace or terrain, and does not reproduce DJI's proprietary optimizer. Import and review the result in Pilot 2 before flying; actual controller validation is still pending.

Geometry and offsets use [clipper-lib](https://github.com/junmer/clipper-lib) under Boost Software License 1.0 with bundled JSBN (Tom Wu permissive license). [Distributed third-party notices](public/third-party/clipper-notices.txt). The typeface Inter (SIL OFL 1.1, © The Inter Project Authors) is self-hosted via `@fontsource-variable/inter`; Tailwind CSS (MIT) is bundled locally.

## DJI Pilot 2 missions

Version **v2026.10.1.19** adds the **DJI · Pilot 2** group. Load a `.kmz` or `.kml` via this group, the project file picker or drag and drop. The survey boundary and all execution waylines appear in purple over the existing photo, CAD and orthophoto map.

- Move or rotate the whole mission, including the boundary, route, launch reference and non-empty POIs. Rotation uses a local metric frame around the boundary's vertex-average centre; clockwise angles are positive.
- Offset flight heights while retaining the original height reference and terrain-height differences. Takeoff safety height is not changed.
- Set route speed. Timed capture intervals retain their original values, so changing speed changes photo overlap.
- Select and edit waypoint coordinates, height and speed; enable **Drag on map** to move waypoints directly. Indices, action groups, turn settings and unknown DJI XML fields are retained.
- **v2026.10.1.20:** Enable **Edit boundary** in the map toolbar or DJI panel. Drag numbered vertices to change the outline live; click or drag a **+** edge handle to insert a vertex. Click a numbered vertex and choose **Delete vertex** to remove it. Three vertices are the minimum; the duplicated closing point is not shown as a separate handle. Numeric boundary controls also allow inserting/deleting vertices.
- Edit boundary vertices, mapping direction, camera overlap or margin. These changes discard the old executable waylines. Use **Recalculate route** for supported 2D missions; alternatively export a **planning template** for Pilot 2. Undo restores the previous route.
- Undo up to 29 recent edits or restore the imported original. Loading another mission replaces the active DJI mission; survey photos and overlays remain loaded.
- Export a new KMZ, preserving the original WPML namespace, device configuration and auxiliary resources. Unedited DJI XML is retained exactly; the archive is reimported before download. Route distance/duration fields updated after speed or point edits are geometric estimates and exclude action waits and turn dynamics.

DJI's [WPML overview](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html) distinguishes planning templates (`wpmz/template.kml`) from executable routes (`wpmz/waylines.wpml`). A standalone DJI template KML can be wrapped as a planning KMZ; generic geographic KML without DJI device and mission parameters is viewable/editable but cannot be exported as an executable DJI mission. Local 2D recalculation is available as described above; drone/camera configuration is never assumed.

Import the result into Pilot 2 and review the route, height reference, launch location and actions before flying. Original KMZ/KML files are never overwritten. Structural round-trip tests pass, including a private local 51-waypoint Pilot 2 sample; **validation on an actual DJI controller remains pending**. Missions and private samples stay local and are not included in GitHub or deployments.

## Getting started and deployment

Use Node.js 20.19 or later, or 22.12 or later.

```sh
npm ci
npm run dev
```

To build for your own web server:

```sh
npm run typecheck
npm test
npm run build
```

Copy the entire contents of `dist/` to a static web server. Subdirectory hosting is supported (`base: './'`). No backend or photo uploads are required. Do not open the app directly through `file://`; use `npm run preview` for local testing.

Versions follow `YY.MM.major.subversion` (currently `26.12.2.2`). Small features and fixes increment the subversion. Major features or an explicit request increment the major version and reset the subversion to 0. Pushing alone does not change the version.

## Workflow

1. Load an Emlid photo folder, individual files or a ZIP archive. CSV and photos can be loaded together or separately.
2. The CSV must contain `Latitude` and `Longitude`. Emlid exports are parsed using their English column headers. Comma, semicolon and tab delimiters, as well as quoted fields, are supported.
3. Photos are matched first by exact filenames in `Point photos`, then by an unambiguous Emlid point name in the filename. Ambiguous matches are not assigned automatically. You can also select a survey point in the photo detail panel. The Emlid offset correction is **enabled by default**; see below for its effect on automatic assignments.
4. Import DXF and check the suggested source per file. The map projects to geographic coordinates automatically. Open **Clean · DXF-Export** for cleanup and a separate target selection.
5. Display OSM and optional Bavarian ALKIS layers. Check photos, survey points and DXF geometry; toggle individual DXF layers and labels.
6. Export individual photos or a ZIP archive. Photos without a position, excluded photos and non-JPEG files are omitted. Errors are displayed and recorded in the export report.

Files remain in browser memory. Reloading discards the project; export before closing. The map loads external OSM and optional ALKIS tiles for the visible area.

## Metadata and elevations

JPEG image data is **not recompressed**. EXIF is updated with piexifjs; ICC profiles and other JPEG segments are preserved. Standard XMP is merged, preserving existing panorama, copyright and drone information. Unreadable EXIF/XMP causes an export error for that file rather than replacement with empty metadata. Manufacturer-specific MakerNote structures can use absolute offsets; piexifjs cannot guarantee their internal validity for every camera model.

| Field | Contents |
| --- | --- |
| EXIF GPSLatitude / GPSLongitude | CSV Latitude / Longitude, DMS rationals with 1e-6 arcsecond resolution |
| EXIF GPSAltitude | CSV `Elevation`, DHHN2016 / NHN for the Neufahrn dataset; not mixed with ellipsoidal height |
| EXIF GPSHPositioningError | `Lateral RMS`, when available |
| EXIF GPSProcessingMethod | Origin such as “Emlid RTK FIX; surveyed point”, based on the actual CSV status |
| MetaLens Survey XMP | UTM Easting/Northing, CRS, ellipsoidal and orthometric heights, RTK status, measurement time and the complete original CSV record |
| ZIP positions.csv / positions.json | Assignment, position, data source, original GPS position and error report |

XMP namespace: `https://michael-radeck.de/ns/metalens/survey/1.0/`, prefix `mls`. ExifTool displays these fields under `XMP-mls`. The original CSV record preserves RMS values, antenna height, receiver, correction source, date and height reference, among other fields.

**The Emlid position is the surveyed point, not automatically the camera position.** Camera offsets, orientation and relative flight altitude are not invented. DJI RTK tags are not generated for Emlid photos. Manually assigned positions receive no RTK quality information and remove previous MetaLens UTM/RTK data. Existing manufacturer XMP remains as original information.

Pointcloudmanager reads phone photo positions from standard EXIF (`src/io/phonePhotoImport.ts`). Its drone poses come from photogrammetry camera data (`src/io/droneCameraImport.ts`), not a universal UTM EXIF tag. Exported JPEGs can be used there through the phone photo/GPS import. The additional MetaLens XMP section is stored, but the current Pointcloudmanager does not automatically interpret it as a camera pose.

## Formats

- JPEG: import, preview, GPS reading and writing.
- PNG, WebP, HEIC/HEIF: import and GPS reading when available; preview depends on browser/codec support. Metadata export supports original JPEG files. No silent format conversion takes place.
- DXF: POINT, LINE, LWPOLYLINE, POLYLINE including bulge arcs, CIRCLE, ARC, TEXT and MTEXT as map overlays. Other entity types, such as INSERT and SPLINE, are reported and not displayed. This is not a full CAD engine.
- Photos with existing GPS and no new assignment are included unchanged in the ZIP archive.

## Bavarian ALKIS

Service: <https://geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte>

WMS 1.1.1 in map CRS EPSG:3857, supported according to GetCapabilities. Four styles: color, gray, yellow outlines and black outlines. Adjustable opacity. Data coverage is limited to Bavaria. Attribution appears directly on the map: Bayerische Vermessungsverwaltung / LDBV, Datenlizenz Deutschland – Namensnennung 2.0. OSM attribution also appears directly on the map.

## Google Photos

A connection is possible in principle through the [Google Photos Picker API](https://developers.google.com/photos/picker/guides/get-started-picker): the user signs in and selects photos, which the app can then read. This requires a Google Cloud project, an enabled API, an OAuth client ID and an authorized web origin. This version contains **no active Google integration**.

The Library API cannot continuously read arbitrary existing albums; its read access is limited to app-created content. See [Google API changes](https://developers.googleblog.com/en/google-photos-picker-api-launch-and-library-api-updates/).

Google removes location metadata from API downloads using `=d`. A Picker integration would therefore not reliably provide existing phone GPS data. See the [official download documentation](https://developers.google.com/photos/picker/guides/media-items). Local original files are the preferred option for this use case; separate processing of Takeout JSON is another possible approach.

## Verification

`npm test` checks CSV parsing, unambiguous/ambiguous assignments, position precedence, EXIF precision, JPEG image data preservation, existing EXIF fields and XMP merging. Additional tests cover chronological ordering, image zoom/pan, Emlid offset correction and map thumbnail proportions. The included JPEG fixture is a synthetic 2×2 image without private information.

Integration testing with a locally available Neufahrn dataset:

```sh
EMLID_TEST_SOURCE='/path/to/emlid-app/neufahrn' npm test
```

Survey data and photos are not included in the repository. Verified: 107 points, 11 unambiguous photo matches and 441 supported DXF entities; byte-identical JPEG image data and ICC profiles, GPS/elevation values and manual positions without stale RTK information. Browser checks include ZIP/DXF import, ALKIS, export, narrow layouts and project preservation when switching to the inspector.

## Existing inspector

The existing panorama, HDR and copyright metadata features remain available. For the optional JXL decoder, place `jxl.min.js` and `jxl.wasm` in `public/`. Tailwind CSS is bundled locally via npm/Vite (no CDN); the survey view uses its own local CSS. The page makes no requests to font or CSS CDNs.

## Appearance, language and footer

The header button cycles the interface through **automatic** (follows the system setting `prefers-color-scheme`, half-circle icon), **light** (sun) and **dark** (moon); the language button shows a vector flag with the code **DE** or **EN**. Without a saved choice, automatic mode and the browser language apply. Interface and language are set before the first paint, so nothing flashes. These settings also apply to the metadata inspector, help, photo assignments, number formatting and status messages. Only language and appearance preferences are stored in `localStorage`; photos and survey data remain temporarily in memory. Technical CSV column names, EXIF/XMP keys and exported numbers are not translated.

The color scheme is neutral gray/blue, shared with Michael Radeck's other public apps; status colors (OK green, warning amber, error red) remain semantic. Two footer bars: **More apps** (Geodata Inspector & Cleaner, GeoTIFF Inspector, Geoid-TIFF 2 PGM Converter, DXF Coordinate Forge, PointCloud Manager, GPS / UTM Converter, SkyCheck, michael-radeck.de), then “A tool by Michael Radeck · © year · version” with OpenStreetMap, ALKIS/LDBV, data license, formats/privacy, source code, **Help / bug report / contact** (dialog with email links, version in the subject), **Licenses / copyright** (dialog), imprint and Ko-fi.

## Photo navigation and map controls

The centered photo strip displays five chronologically adjacent photos. Hover enlarges the preview and changes the selection; previous/next buttons and arrow keys navigate the entire series. The map follows the selection. Sorting uses EXIF capture time, then an Emlid timestamp in the filename, falling back to the file date (visibly identified).

Double-clicking a thumbnail, map marker or image preview opens the photo in place of the map. The strip can be collapsed while arrow keys and horizontal mouse-wheel navigation (including Shift + wheel) remain available. Escape or **Back to map** exits photo view. Home/End jump to the beginning/end. At either boundary, navigation in the opposite direction remains available; keyboard shortcuts do not interfere with input fields.

The gallery below the map scrolls horizontally with the selection and keeps the active photo centered where the gallery boundaries allow. This also works after changing filters or resizing the window.

Maximum map zoom: 26. OSM tiles are enlarged above level 19, and ALKIS tiles above level 22; extra zoom levels do not add background map detail. DXF geometry and survey points remain georeferenced. The eye button temporarily removes complete photo markers (image, frame, background and label) from the map. The floating photo strip and gallery below the map remain usable.

In large photo view, Ctrl + wheel zooms around the pointer up to 16×; dragging with the left mouse button pans the enlarged image. Plus/minus and fit buttons are also available. Changing photos resets the view; image boundaries limit panning.

Map thumbnail frames follow the actual image aspect ratio, including displayed EXIF orientation. Hover enlarges the whole thumbnail together with its frame and point label, while the pointer target remains unchanged. Enlarged previews do not intercept pointer events intended for neighboring markers and reset when the pointer leaves.

## Emlid assignment offset correction

**Enabled by default**, including after loading a new CSV. The **Emlid: one survey point back** button shifts automatically assigned photos to the immediately preceding CSV row. This addresses the observed case where a photo of the point just saved appears under the next point in the Emlid export.

CSV row order is used, including for nonnumeric point names; this is not point number minus one. First rows and invalid predecessors receive no substitute position. Manual assignments and GPS-only photos remain unchanged. The option can be turned off without changing the input data, restoring the original automatic assignments.

Display and export use the same assignment resolution. `positions.json`/`positions.csv` record the original assignment and applied offset.

## Published project

- Website: <https://measuremap-viewer-editor.netlify.app/>
- Repository: <https://github.com/mradeck/measuremap-viewer-editor-emlid>
- Netlify build: `npm run typecheck && npm test && npm run build`, output `dist`, Node.js 22.
- `netlify.toml` contains the SPA fallback and cache headers. No tokens or private photos are included in the repository.

## Georeferenced orthophotos (GeoTIFF)

Load one `.tif` or `.tiff` through **Add files**, drag and drop, a folder, or a ZIP archive. Embedded georeferencing and CRS are required; external world files are not read. Supported coordinate systems include ETRS89 / UTM zones 28–38, WGS84 / UTM north/south, EPSG:4326 and EPSG:3857. Unsupported or missing CRS is reported instead of guessing. Affine rotation and PixelIsPoint are handled.

The orthophoto is reprojected into map tiles above the basemap/ALKIS and below DXF, survey points and photos. **Show all** includes its extent. The layer has visibility, opacity and removal controls. RGB/RGBA, grayscale and palette TIFFs are supported; alpha and NoData are transparent. RGB/RGBA supports 8/16-bit integer channels.

The app uses an overview for distant views and reads the visible GeoTIFF windows at native resolution when zoomed in, including 8K/16K images. Native windows are cached with a 32 MiB limit and at most two concurrent reads. Obsolete tile reads are cancelled when changing views. Bilinear interpolation preserves transparent edges, and high-DPI displays render up to twice the tile resolution. Original pixel resolution is the final detail limit; further zoom cannot add information. The TIFF stays unchanged and is not part of the photo metadata export. Loading another orthophoto replaces the current layer. Files remain local; reload discards the project.

## Multiple DXF drawings and CAD colors

DXF imports are additive, including multiple files in one import or ZIP. Each drawing has its own visibility, removal, CRS and layer controls; identically named layers in different drawings remain independent. The CRS selector for new files sets the import default; an existing drawing's own selector only changes that drawing.

Map lines, points and labels use DXF object colors or inherited layer colors. ACI colors and 24-bit TrueColor are supported; TrueColor takes precedence. CAD's adaptive ACI color 7 uses the interface foreground color for readability. Standalone BYBLOCK objects fall back to the layer color; block INSERT geometry remains unsupported. No private DXF files are included in the repository.

## Map rendering performance

CAD geometry and survey points use a shared Canvas renderer. DXF, points and photo markers are independent layers, so zoom-dependent photo stacking no longer rebuilds CAD geometry. Adaptive raster reprojection interpolates a checked coordinate grid instead of running a full projection for every display pixel. Accuracy checks use a 0.1 source-pixel tolerance and subdivide cells when necessary. Native detail and transparent bilinear sampling are retained.

Native GeoTIFF reads share fixed 512-pixel source blocks across neighbouring tiles and zoom levels, with a 32 MiB LRU cache and at most two concurrent reads. Overlapping requests share decoding; cancelled consumers do not cancel another tile's shared read. Obsolete queued reads skip decoding. Two browser workers decompress TIFF blocks, and pixel sampling periodically yields to keep map interaction responsive. Initial loading still needs to build the overview, and decoding speed depends on TIFF compression and storage layout.

The footer also links to [Geodata Inspector & Cleaner](https://geodata-inspector-cleaner.netlify.app/).

The language button follows Geodata Inspector & Cleaner: the current German or British flag and DE/EN code toggle between German and English. Flags are inline SVGs for consistent rendering, including Chrome on Windows. The Pointcloudmanager footer link opens its public website at https://pointcloud-manager.com/.

## v2026.10.1.25 · 2026-10-04

Shared footer links synchronized with Geodata Inspector & Cleaner: Geoid-TIFF 2 PGM Converter, DXF Coordinate Forge and GPS / UTM Converter added. Rounded link buttons and English “Imprint” retained.

## v2026.10.1.26 · 2026-10-04

The default interface is now light, including when preferences are missing or unreadable. An explicitly saved dark theme remains respected; the theme button still switches both ways.

## v2026.10.1.27 · 2026-10-04

The footer groups “More apps” above a divider. MeasureMap version, local processing information, sources, legal links and app actions appear below it. Existing rounded link buttons are retained.

## Viewer fullscreen · v2026.10.1.28 · 2026-10-08

Use the fullscreen icon in the **Location overview** toolbar to maximize the map or the currently opened large photo. The viewer uses browser fullscreen where supported, with a window-filling fallback otherwise. The same button or Escape returns to the normal layout; photo selection, navigation, zoom and map layers remain available. Escape first leaves fullscreen; press it again to close the large photo. Collapse the floating photo strip for an unobstructed image. The map and image resize without reloading the project.

## Local folder picker · v2026.10.1.29 · 2026-10-09

**Open photo folder** uses `showDirectoryPicker` in supporting browsers (Chrome/Edge), requesting read-only access. It recursively reads supported project files, skipping hidden entries and macOS metadata, without network uploads or saving folder handles. Cancellation leaves the project unchanged. Browser access prompts remain under browser control. Unsupported browsers retain the directory input: its “Upload files to this site?” wording means exposing files to the page, not an actual MeasureMap server upload. A note below the button explains local processing. **Add files** remains an alternative. Read errors stop the import rather than switching pickers automatically.

## Local import explanation · v2026.10.1.30 · 2026-10-09

An **(i)** button beside **Open photo folder** explains that no photos or project files are uploaded to an internet server. Hover or focus the button to show the information; clicking also opens it for touch users. Escape dismisses it. The text clarifies the browser’s “Upload” wording and recommends **Add files** for selecting a batch of images directly. The explanation is available in German and English and uses the current theme.

## Shared appearance · v2026.10.1.31 · 2026-11-02

Neutral gray/blue color scheme replaces the previous mint/teal scheme, in light and dark mode, including the metadata inspector. The interface button now cycles automatic → light → dark; without a saved choice, automatic mode (previously light) and the browser language (previously German) apply. The language button uses the shared vector flags. Footers follow the shared pattern with new **Help / bug report / contact** and **Licenses / copyright** dialogs; the duplicate imprint links inside the inspector were removed. Features are unchanged.

## Version scheme · 26.31.1 · 2026-11-02

26.31.1 — Switch from `vYear.Month.…` (last v2026.10.1.31) to `Year.Push.Iteration`; the push counter is derived from the number of `main` commits in 2026. Window title, header and email subject show `v26.31.1`, the footer shows `Version 26.31.1`. Features unchanged.

## Look like Geodata Inspector & Cleaner · 26.32.1 · 2026-11-02

26.32.1 — Header in the style of Geodata Inspector & Cleaner: brand mark, uppercase title with version and subtitle, privacy chip, then **Metadata inspector** (or **Back to photo map**), **About** menu (About me, Copyright), help **(i)**, interface and language buttons in a fixed order — on the photo map and in the metadata inspector. Buttons, panels, eyebrows and dialogs follow the Cleaner. Inter is self-hosted via `@fontsource-variable/inter` (SIL OFL 1.1) instead of Google Fonts; Tailwind for the metadata inspector is bundled locally instead of loaded from the CDN; the unused esm.sh import map was removed. New address: https://measuremap-viewer-editor.netlify.app/ (canonical and Open Graph tags). Footer: Geoid Forge is now **Geoid-TIFF 2 PGM Converter** (https://geoid-tiff2pgm-converter.netlify.app/). Features unchanged.

## Favicon and single-line footer · 26.32.2 · 2026-11-02

26.32.2 — Favicon now matches the header brand mark (light interface): rotated rounded diamond in white with a blue border and the blue scan icon instead of the green icon; plus `favicon-32.png` and `apple-touch-icon.png` (180 px, white background). From 1200 px width the bottom footer is a single line (author left, links right); narrow screens still wrap. The link now reads **Formats & privacy** (full title “Formats, privacy & Google Photos” as tooltip, dialog unchanged) and the data licence is shown as **dl-de/by-2-0** (full name as tooltip). Features unchanged.


## DXF · 26.33.1 · 2026-12-16

The filename and model coordinates suggest a source. Six-digit UTM eastings default to zone 32 without a zone hint. GK and DB_REF can share the same range. Local site systems need control points. Split mixed drawings before import.

The map adds geographic EPSG codes 4326, 4258 and 5681 to the 78 projected systems in [catalog.json](catalog.json). DXF export uses metres with X east and Y north. Examples include UTM32 ↔ UTM33, DHDN via BeTA2007 and seven-parameter DB_REF. Filename codes 9928–9935 select only the horizontal DB_REF component. Regular CRS conversions preserve Z. Historical transformations may differ by metres. Verify against independent control points.

Inspecting loads the CAD runtime from jsDelivr. The DXF stays local (25 MB maximum). Within-layer and cross-layer duplicate removal are selected by default. Distant groups and points can also be excluded. Clean generates a new R2018 model-space file from all layers including hidden layers. Blocks expand, curves are approximated and paper layouts are omitted. Review omissions in the JSON report. Keep source and target equal for cleanup alone. [Licences and grid provenance](public/THIRD-PARTY-NOTICES.txt).

## Viewer · 26.35.1 · 2026-12-16

Map controls and per-file DXF layers are below the viewer, including in fullscreen. Switch between the geographic map and a projected DXF drawing. Select the reference CRS when visible drawings use different systems. The optional grid follows zoom and labels X at the top and Y on the right. 3DFACE boundaries are displayed. Layer visibility affects only the preview.

## Local DXF control points

A single drawing with `lok_KS` in its filename opens registration automatically unless it includes an EPSG code. Alternatively choose “Georeference with control points” under map layers. Select the target CRS and pair a point on the left drawing with its map location on the right. Use surveyed targets for precision.

- **2D** preserves Z and requires two widely spaced pairs.
- **2D + height offset** shifts all elevations by the mean target minus source height.
- **3D-Helmert** requires at least three non-collinear XYZ pairs. Rotation and scale affect all axes.

Snapping reads DXF elevations. Enter target heights in metres using a consistent reference. Map clicks provide XY only. Height modes transform zero elevations too. Check points stay outside the fit and RMS. “Apply to map” updates the view. To keep the result, inspect and clean under “Clean · DXF-Export”, then download the DXF and JSON report. The original stays unchanged.

## Multiple drawings and merged export

Add DXFs together or one at a time. The eye beside each filename toggles visibility in drawing and map views. Merging uses every layer of the selected originals. Individual Clean filters do not apply.

**Fit image** — Drop a JPG, PNG or WebP without GPS directly on the map or choose Fit image. Normal photo import remains available. Drawing mode switches to the corresponding map area. Optionally enable ALKIS. Drag inside to move, an edge to rotate, or a corner to scale proportionally about the opposite corner. Pan map temporarily disables editing. Choose a projected DXF system under Target CRS. The first options are EPSG:25832 (default), EPSG:25833 and EPSG:31468 (GK4 with BeTA2007). EPSG:3857 retains the original placement without resampling. Add as layer keeps the result in the current session. Preview opacity, basemap and handles are excluded. Visual alignment is approximate and does not rectify distortions or verify accuracy.

The three right-edge handles move, rotate and scale the image at any zoom. Drag horizontally to rotate or right/up to enlarge. Both operations use the image centre. Hold Shift for one-tenth sensitivity. Pointer lock enables unlimited mouse travel where supported. Hold Space and drag to pan the map and image together.

GeoTIFF export on a layer downloads the original file if the CRS is unchanged. Reprojection produces a resampled map image at the same pixel dimensions with 8 bits per RGBA channel. This image export is unsuitable for elevation rasters or additional measurement bands.

Load multiple GeoTIFFs together or in sequence. Below the DXFs, expand the photo group to adjust individual markers. GeoTIFFs follow in newest-first order. Visibility and opacity affect the map only.

Merging converts DATAflor `DFDTMVISPOINT` entities with a single XYZ position into standard 3D points. Coincident points are retained. The graphical elevation label is omitted.

Open “Merge DXFs”, tick at least two files, choose a common target CRS and select “Merge drawings”. Visibility does not determine export selection. Register local drawings first. Check that height references agree before merging.

The result is an R2018 model-space DXF in metres. Prefixes such as `D01$0$` separate layers with identical names. The JSON report lists the corresponding filenames and omissions. There is no cross-file deduplication.

Hover within seven pixels of visible DXF geometry in map or drawing view to see the file, layer, entity type and horizontal XY length. Closed boundaries display perimeter and area. Approximate measurements carry an ≈ sign.

For 3D polylines the tooltip also shows the spatial length and interpolated Z at the nearest location on the segment. Segment grade is 100 × ΔZ / horizontal distance in vertex order. Vertical segments show their elevation range and a dash for grade. Drawing units are assumed to be metres.
