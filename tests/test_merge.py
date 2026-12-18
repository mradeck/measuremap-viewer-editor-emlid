import io
import sys
from pathlib import Path

import ezdxf

PUBLIC = Path(__file__).resolve().parents[1] / "public"
sys.path.insert(0, str(PUBLIC))
from merge import DrawingMerge

GRID = str(PUBLIC / "grids/BETA2007.gsb")


def drawing(path, point, color):
    doc = ezdxf.new("R2018")
    doc.units = 6
    doc.layers.add("Survey", color=color)
    doc.modelspace().add_point(point, dxfattribs={"layer": "Survey"})
    doc.modelspace().add_point(point)
    doc.saveas(path)
    return path


def test_merge_custom_entity_without_layer(tmp_path):
    a = drawing(tmp_path/"special.dxf", (691000, 5350000, 420), 1)
    # A vendor entity is read as DXFTagStorage with no standard layer attribute.
    raw = a.read_bytes()
    assert b"\nPOINT\n" in raw
    a.write_bytes(raw.replace(b"\nPOINT\n", b"\nDFDTMVISPOINT\n", 1))
    b = drawing(tmp_path/"normal.dxf", (691010, 5350000, 425), 2)
    job = DrawingMerge("utm")
    for path in (a, b):
        job.add(path, dict(name=path.name, source="utm"), GRID)
    text, report = job.finish()
    stage = report["files"][0]["stages"][0]
    assert stage["failedSources"] == 1
    assert stage["omitted"][0]["type"] == "DFDTMVISPOINT"
    out = ezdxf.read(io.StringIO(text))
    assert sorted(e.dxf.location.z for e in out.modelspace()) == [420, 425, 425]
    assert not out.audit().errors


def test_merge_layer_material_handle_collides_with_output_point(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = 6
    material = doc.materials.new("Survey material")
    assert doc.entitydb.reset_handle(material, "46")
    layer = doc.layers.add("Survey", color=3)
    layer.dxf.material_handle = material.dxf.handle
    for i in range(50):
        doc.modelspace().add_point((691000+i, 5350000, 420), dxfattribs={"layer": "Survey"})
    a = tmp_path/"material.dxf"
    doc.saveas(a)
    b = drawing(tmp_path/"normal.dxf", (691010, 5350000, 425), 2)
    job = DrawingMerge("utm")
    for path in (a, b):
        job.add(path, dict(name=path.name, source="utm"), GRID)
    text, report = job.finish()
    out = ezdxf.read(io.StringIO(text))
    assert len(out.modelspace()) == report["count"] == 52
    assert not out.audit().errors
    for layer in out.layers:
        assert out.entitydb[layer.dxf.material_handle].dxftype() == "MATERIAL"


def test_dataflor_xyz_preserved_even_if_point_already_exists(tmp_path):
    xyz = (691000.123456, 5350000.789, 420.23456789)
    a = drawing(tmp_path/"dataflor.dxf", xyz, 3)
    raw = a.read_bytes().replace(b"\nPOINT\n", b"\nDFDTMVISPOINT\n", 1)
    raw = raw.replace(b"\nAcDbPoint\n", b"\nDFDtmVisPoint\n 70\n14\n", 1)
    a.write_bytes(raw)
    b = drawing(tmp_path/"normal.dxf", (691010, 5350000, 425), 2)
    job = DrawingMerge("utm")
    for path in (a, b):
        job.add(path, dict(name=path.name, source="utm"), GRID)
    text, report = job.finish()
    stage = report["files"][0]["stages"][0]
    assert not stage["omitted"]
    assert stage["warnings"]["dataflorPoints"] == 1
    out = ezdxf.read(io.StringIO(text))
    points = out.modelspace().query("POINT")
    assert len(points) == 4
    assert sum(tuple(e.dxf.location) == xyz for e in points) == 2
    assert any(e.dxf.layer.endswith("$Survey") and tuple(e.dxf.location) == xyz for e in points)
    assert not out.audit().errors
