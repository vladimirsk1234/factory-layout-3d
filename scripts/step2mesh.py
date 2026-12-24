"""STEP производителя → грани с цветами (.npz), размеры в мм. Нужен пакет cadquery-ocp.

python3 scripts/step2mesh.py model.stp out.npz [отклонение, мм]
"""
import sys
import numpy as np
from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.IFSelect import IFSelect_RetDone
from OCP.Quantity import Quantity_Color
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDF import TDF_LabelSequence
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED, TopAbs_SHELL, TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.XCAFDoc import XCAFDoc_ColorType, XCAFDoc_DocumentTool

src, out, tol = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 4
doc = TDocStd_Document(TCollection_ExtendedString('x'))
rd = STEPCAFControl_Reader(); rd.SetColorMode(True)
assert rd.ReadFile(src) == IFSelect_RetDone and rd.Transfer(doc)
st, ct = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main()), XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
free = TDF_LabelSequence(); st.GetFreeShapes(free)


def color(s):
    c = Quantity_Color()
    for t in (XCAFDoc_ColorType.XCAFDoc_ColorSurf, XCAFDoc_ColorType.XCAFDoc_ColorGen):
        if ct.GetColor(s, t, c): return c.Red(), c.Green(), c.Blue()


def items(s, kind, avoid=None):
    e = TopExp_Explorer(s, kind) if avoid is None else TopExp_Explorer(s, kind, avoid)
    while e.More(): yield e.Current(); e.Next()


V, F, C, B, n, b = [], [], [], [], 0, 0
for i in range(1, free.Length() + 1):
    shape = st.GetShape_s(free.Value(i)); top = color(shape)
    BRepMesh_IncrementalMesh(shape, tol, False, 0.5, True)
    bodies = [*items(shape, TopAbs_SOLID), *items(shape, TopAbs_SHELL, TopAbs_SOLID)]
    for body in bodies:
        bc = color(body) or top
        for f in items(body, TopAbs_FACE):
            loc = TopLoc_Location(); t = BRep_Tool.Triangulation_s(TopoDS.Face_s(f), loc)
            if t is None: continue
            m = loc.Transformation(); p = [t.Node(k).Transformed(m) for k in range(1, t.NbNodes() + 1)]
            V.append([(q.X(), q.Y(), q.Z()) for q in p]); tri = np.array([t.Triangle(k).Get() for k in range(1, t.NbTriangles() + 1)]) - 1
            if f.Orientation() == TopAbs_REVERSED: tri = tri[:, ::-1]
            F.append(tri + n); n += len(p); C += [color(f) or bc or (.8, .8, .8)] * len(tri); B += [b] * len(tri)
        b += 1
V, F, C, B = np.concatenate(V), np.concatenate(F), np.array(C), np.array(B)
np.savez_compressed(out, V=V, F=F, C=C, B=B)
print(src, 'bodies', b, 'tris', len(F), 'min', V.min(0).round(), 'max', V.max(0).round(), 'size', np.ptp(V, 0).round())
u, k = np.unique(C.round(3), axis=0, return_counts=True)
print(*[f'{tuple(x)}:{y}' for x, y in zip(u, k)], sep='\n')
