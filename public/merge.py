"""Combine independently converted model spaces. Loaded in the CAD worker."""
import io
import math
from itertools import islice
import ezdxf
from ezdxf import xref
from ezdxf.entities import Point

# The browser executes the engine in this same namespace.
if "Conversion" not in globals():
    from engine import Conversion, SYSTEMS, read_document, inspect_grid


def dataflor_point(entity):
    """Read the actual DATAflor XYZ, never the rounded proxy label or its graphics."""
    tags = entity.xtags.get_subclass("DFDtmVisPoint")
    locations = [tag.value for tag in tags if tag.code == 10]
    if (len(locations) != 1 or len(locations[0]) != 3
            or not all(math.isfinite(v) for v in locations[0])):
        raise ValueError("DFDTMVISPOINT requires one finite XYZ position.")
    graphic = entity.xtags.get_subclass("AcDbEntity")
    attrs = {"location": locations[0], "layer": graphic.get_first_value(8, "0")}
    for code, key in ((62, "color"), (420, "true_color")):
        value = graphic.get_first_value(code, None)
        if value is not None:
            attrs[key] = value
    return Point.new(dxfattribs=attrs)


class MergeConversion(Conversion):
    def entity(self, entity, stack=(), inherited=None):
        if entity.dxftype() == "DFDTMVISPOINT":
            entity = dataflor_point(entity)
            if not self.options.get("excludePoints"):
                self.warnings["dataflorPoints"] += 1
        return super().entity(entity, stack, inherited)

    def display(self, points, text=None):
        # Don't retain a second copy of the geometry in the preview.
        pass


class DrawingMerge:
    def __init__(self, target):
        self.target = target
        self.doc = ezdxf.new("R2018")
        self.doc.units = 6
        self.doc.header["$MEASUREMENT"] = 1
        self.reports = []
        self.bounds = [math.inf, math.inf, -math.inf, -math.inf]

    def add(self, filename, item, grid):
        source, audit = read_document(filename)
        key = item["source"]
        options = dict(item.get("options", {}))
        # A local fit is defined in one specific target grid. Never reinterpret
        # the pass points as coordinates of a different export grid.
        first = item.get("registeredTarget") or self.target
        stages = [(key, first)]
        if first != self.target:
            stages.append((first, self.target))
        reports = []
        for src, dst in stages:
            options.update(direction=f"{src}-{dst}", dxfVersion="R2018")
            if grid != "/BETA2007.gsb" and src != "local" and SYSTEMS[src]["shift"] != SYSTEMS[dst]["shift"] and "grid" in (SYSTEMS[src]["shift"],SYSTEMS[dst]["shift"]):
                inspect_grid(grid)
            conv = MergeConversion(source, grid, item.get("tolerance", .005), options, audit)
            report = conv.run()
            if report["blockers"]:
                raise ValueError(report["blockers"][0]["message"])
            reports.append({k:report[k] for k in ("sourceCRS","targetCRS","failedSources","warnings",
                "omitted","selectedOmissions","outputEntities","audit")})
            source = conv.output
            audit, options = None, {}
        prefix = f"D{len(self.reports)+1:02d}"
        source.filename = prefix + ".dxf"
        start = len(self.doc.modelspace())
        xref.load_modelspace(source, self.doc, conflict_policy=xref.ConflictPolicy.XREF_PREFIX)
        # DXF reserves layer 0 and Defpoints, which xref does not prefix.
        for e in islice(self.doc.modelspace(), start, None):
            layer = e.dxf.layer
            if layer.lower() in ("0", "defpoints"):
                name = prefix + "$0$" + layer
                if name not in self.doc.layers:
                    old = source.layers.get(layer)
                    new = self.doc.layers.add(name, color=abs(old.dxf.color))
                    if old.rgb is not None:
                        new.rgb = old.rgb
                    if not old.dxf.plot or layer.lower() == "defpoints":
                        new.dxf.plot = 0
                e.dxf.layer = name
        count = len(self.doc.modelspace()) - start
        if not count or count != len(source.modelspace()):
            raise ValueError("Incomplete model space transfer.")
        b = conv.output_bounds
        self.bounds = [op(x,y) for x,y,op in zip(self.bounds,b,(min,min,max,max))]
        self.reports.append(dict(name=item["name"], prefix=prefix, count=count, stages=reports,
            registration=item.get("options",{}).get("registration")))

    def finish(self):
        if len(self.reports) < 2:
            raise ValueError("Select at least two drawings.")
        x,y,X,Y = self.bounds
        self.doc.set_modelspace_vport(height=max(20,X-x,Y-y)*1.2, center=((x+X)/2,(y+Y)/2))
        audit = self.doc.audit()
        if audit.errors or audit.fixes:
            raise ValueError("Merged DXF audit failed.")
        stream = io.StringIO()
        self.doc.write(stream)
        return stream.getvalue(), dict(target="EPSG:"+str(SYSTEMS[self.target]["code"]),
            files=self.reports, count=len(self.doc.modelspace()), bounds=self.bounds)
