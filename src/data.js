import { IN, placeByEnvelope } from './geom.js';

// Координаты — дюймы от левого верхнего угла здания. Места взяты с нового чертежа цеха. Там, где он совпадает
// с векторным CONCRETE.pdf, оставлены точные значения из PDF. Размеры станков — мм.

export const CONF = {
  doc: { t: 'document', c: '#0f766e', d: 'Size from the manufacturer CAD or documentation' },
  catalog: { t: 'catalogue', c: '#15803d', d: 'Size from the manufacturer catalogue' },
  dealer: { t: 'dealer', c: '#b45309', d: 'Size from a dealer listing' },
  layout: { t: 'drawing', c: '#1d4ed8', d: 'Size taken from the layout drawing, height estimated' },
  estimate: { t: 'estimate', c: '#b91c1c', d: 'Model unknown, size is approximate' },
};

const DN = (p) => `https://www.dn-solutions.com/${p}`;
const S = {
  dnm750: [{ t: 'DN Solutions: DNM 750 II', u: DN('global/product/machining-center/vertical/dnm-750-ii.do') }, { t: 'DNM 750 II catalogue (conveyor +953 mm)', u: 'https://www.mato-gmbh.com/downloads/Fraesen/DNM-750II-DNM-750LII.pdf' }],
  dnm6700: [{ t: 'DN Solutions: DNM 6700', u: DN('us/product/machining-center/vertical/dnm-6700.do') }, { t: 'DNM catalogue (conveyor +1010 mm)', u: 'https://doosan.com.ru/api/v1/files/view/66870f' }],
  p2600: [{ t: 'DN Solutions: PUMA 2600Y II', u: DN('us/product/turning-center/y-axis-horizontal/puma-2600-y-ii.do') }, { t: 'PUMA 2100/2600 catalogue (4440 mm with conveyor)', u: 'https://www.overmach.it/product-files/PUMA%202100_2600Y%20II_210905.pdf' }],
  p700: [{ t: 'DN Solutions: PUMA 700LY II', u: DN('us/product/turning-center/y-axis-horizontal/puma-700-ly-ii.do') }],
  p400: [{ t: 'PUMA 400B / 400LB specifications', u: 'https://metaltechniks.com/doosan-puma400b.html' }, { t: 'PUMA 400 catalogue', u: 'https://www.ilm-srl.com/wp-content/uploads/2022/09/puma-400-english.pdf' }],
  p300: [{ t: 'Doosan PUMA 300C, MachineStation', u: 'https://www.machinestation.us/product/doosan-puma-300c-cnc-turning-center-big-bore-lathe/' }, { t: 'Daewoo PUMA 300, CNCMachines', u: 'https://cncmachines.com/daewoo-puma-300-2000/l/5056' }],
  l300: [{ t: 'Lynx 300 catalogue (3991 mm with conveyor)', u: 'https://doosan.com.ru/api/v1/files/view/3d583D' }],
  l2100: [{ t: 'DN Solutions: Lynx 2100LSYB', u: DN('eu/product/turning-center/y-axis-horizontal/lynx-2100-lsyb.do') }, { t: 'Lynx 2100LY catalogue (3838 mm with conveyor)', u: 'https://www.inex-werkzeugmaschinen.com/fileadmin/user_data/glm-werkzeugmaschinen.com/broschueren/Lynx_2100LY_series_EN190613SU.pdf' }],
  f500: [{ t: 'Hyundai WIA catalogue: F400/F500/F650', u: 'https://media.nagel-gruppe.de/assets/1206/f400-f500-f650.pdf?asset=20220211112856' }],
  vx500: [{ t: 'Hyundai-Kia VX500, Exapro', u: 'https://www.exapro.com/kia-hyundai-vx-500-p251108033/' }, { t: 'VX400/500/650 catalogue', u: 'https://cdn.thomasnet.com/ccp/30120093/81107.pdf' }],
  feeler: [{ t: 'FEELER FTC-30, Maxture (3075×1730 mm, 5080 kg)', u: 'https://www.maxture.com.my/showproducts/productid/3931759/ftc30/' }, { t: 'FEELER FTC30, Ward CNC (height 1900 mm)', u: 'https://www.wardcnc.com/machine/used-feeler-ftc30-slant-bed-2-axis-cnc-lathe-tww-cat-8053/' }],
  mori: [{ t: 'Mori Seiki CL203, CNCMachines (80×70×80″)', u: 'https://cncmachines.com/mori-seiki-cl203-2000/l/7543' }, { t: 'Mori Seiki CL-203B, V3 Machine Tools (80×70×80″; 100″ with conveyor)', u: 'https://www.v3machinetools.com/product-page/mori-seiki-cl-203b-1' }],
  saw: [{ t: 'HYDMECH S-20A (93×86×52″)', u: 'https://www.hydmech.com/products/band-saws-horitzontal-pivot-s-20a/' }],
  cmm: [{ t: 'Hexagon GLOBAL S 07.10.07 (similar model)', u: 'https://tbvn.com.vn/upload/catalog/Hexagon-MI-GLOBALS-Datasheet-APAC-rel3-min.pdf' }],
};

// Надписи на корпусе: текст, x, y, высота (м), цвет
const M2600 = [['PUMA 2600SY', -0.18, 1.98, 0.1, '#eef2f6'], ['DOOSAN', 1.3, 0.72, 0.1, '#eef2f6']];

// conv: len — вылет конвейера за корпус, side: +1 — справа от оператора, −1 — слева.
// at — центр габарита вместе с конвейером и угол; raw — вместо центра опорная точка модели. adj — сдвиг, если реальный габарит больше чертёжного
const RAW = [
  { id: 'f500', io: 1, name: 'F500', model: 'Hyundai WIA F500 PLUS', type: 'Vertical machining centre', build: 'vmc', look: 'f500', w: 2910, d: 2690, h: 2815, conv: { len: 635, side: -1 }, at: [1359.3, 949.6, -90], ls: [2865, 3984], conf: 'catalog', src: S.f500, adj: [0, -9],
    note: 'Conveyor overhang of 635 mm is taken from the drawing.' },
  { id: 'dnm750', io: 1, name: 'DNM 750 II', model: 'Doosan DNM 750 II', type: 'Vertical machining centre', build: 'vmc', look: 'dnm750', w: 3850, d: 3480, h: 3170, conv: { len: 953, side: 1 }, at: [1110.5, 610.7, 0], ls: [5914, 2972], conf: 'catalog', src: S.dnm750,
    ask: 'The body is 4775 mm long on the drawing. That is closer to the DNM 750L II (4900 mm) than to the DNM 750 II (3850 mm). Which one is in the shop?',
    variants: [{ k: 'std', t: 'DNM 750 II · 3850 mm' }, { k: 'L', t: 'DNM 750L II · 4900 mm', model: 'Doosan DNM 750L II', w: 4900 }] },
  { id: 'f650', io: 1, name: 'F650', model: 'Hyundai WIA F650 PLUS', type: 'Vertical machining centre', build: 'vmc', look: 'f650', w: 3500, d: 2560, h: 2810, conv: { len: 635, side: -1 }, at: [1167.9, 1031.1, 180], ls: [4676, 2739], conf: 'catalog', src: S.f500,
    note: 'Conveyor overhang of 635 mm is taken from the drawing.' },
  { id: 'dnm6700', io: 1, name: 'DNM 6700', model: 'Doosan DNM 6700', type: 'Vertical machining centre', build: 'vmc', look: 'dnm', w: 3350, d: 2597, h: 3120, conv: { len: 1010, side: 1 }, at: [964.11811, 1028, 180], ls: [4267, 2439], conf: 'catalog', src: S.dnm6700 },
  { id: 'p300', io: 1, name: 'PUMA 300', model: 'Daewoo / Doosan PUMA 300', type: 'CNC lathe', build: 'lathe', look: 'old', w: 3302, d: 1956, h: 2032, conv: { len: 457, side: 1 }, at: [263.2, 1036, 180], ls: [4871, 1835], conf: 'dealer', src: S.p300,
    ask: 'The weight of 12,600 lb matches a standard PUMA 300 (3302 mm), but the 3740 mm body on the drawing is closer to a PUMA 300LC (3810 mm). Which one is it?',
    variants: [{ k: 'std', t: 'PUMA 300 · 3302 mm' }, { k: 'LC', t: 'PUMA 300LC · 3810 mm', model: 'Daewoo / Doosan PUMA 300LC', w: 3810 }] },
  { id: 'vx500', io: 1, name: 'VX500', model: 'Hyundai-Kia VX500', type: 'Vertical machining centre', build: 'vmc', look: 'kia', w: 2915, d: 2361, h: 2800, conv: { len: 889, side: -1 }, at: [1346.8, 732.4, -90], ls: [4089, 2999], conf: 'dealer', src: S.vx500,
    note: 'Conveyor overhang of 889 mm is taken from the drawing.' },
  { id: 'p2600a', io: 1, name: 'PUMA 2600-1', model: 'Doosan PUMA 2600SY II', type: 'CNC lathe', build: 'stepLathe', mesh: 'p2600', w: 3255, d: 1950, h: 2163, conv: { len: 1185, side: 1 }, marks: M2600, at: [541.33, 739, 0], ls: [4470, 2189], conf: 'doc', src: [{ t: 'STEP Doosan PUMA_2600SY_II (ML0372_01)' }, ...S.p2600],
    note: 'Body from STEP. The STEP has no conveyor, so its overhang comes from the catalogue: 4440 mm overall.',
    ask: 'Both machines are labelled just "PUMA 2600" on the drawing. Which one is No. 1 and which is No. 2?' },
  { id: 'p2600b', io: 1, name: 'PUMA 2600-2', model: 'Doosan PUMA 2600SY II', type: 'CNC lathe', build: 'stepLathe', mesh: 'p2600', w: 3255, d: 1950, h: 2163, conv: { len: 1185, side: 1 }, marks: M2600, at: [426.2, 881, 90], ls: [4470, 2180], conf: 'doc', src: [{ t: 'STEP Doosan PUMA_2600SY_II (ML0372_01)' }, ...S.p2600],
    note: 'Body from STEP. The STEP has no conveyor, so its overhang comes from the catalogue: 4440 mm overall.' },
  { id: 'p700', io: 1, name: 'PUMA 700LY', model: 'Doosan PUMA 700LY II (SLU-5.1Z)', type: 'Heavy CNC lathe', build: 'stepLathe', mesh: 'p700', w: 7436, d: 2940, h: 2872, conv: { len: 1225, side: 1 }, marks: [['PUMA 700LY', -1.35, 2.45, 0.17, '#eef2f6'], ['DOOSAN', 2.9, 0.62, 0.13, '#eef2f6']], at: [101.2, 749, 90], ls: [8661, 2542], conf: 'doc', src: [{ t: 'STEP Doosan PUMA_700LY_II (ML0235_03)' }, ...S.p700],
    note: 'The catalogue gives 7443 mm, so the 7436 mm length is right. The STEP has no conveyor; its 1225 mm overhang is worked out from the drawing.' },
  { id: 'p400', io: 1, name: 'PUMA 400', model: 'Doosan PUMA 400C', type: 'CNC lathe', build: 'stepLathe', mesh: 'p400', w: 4044, d: 2440, h: 2270, conv: { len: 1190, side: 1 }, at: [319, 817.425197, -90], ls: [5234, 1909], conf: 'doc', src: [{ t: 'STEP Doosan P400C_MASTER' }, ...S.p400],
    note: 'The 2440 mm depth includes the protruding control. The STEP has no conveyor; its 1190 mm overhang is worked out from the drawing.' },
  { id: 'l300', io: 1, name: 'LYNX 300', model: 'Doosan Lynx 300', type: 'CNC lathe', build: 'lynx300', w: 3035, d: 1785, h: 1715, conv: { len: 956, side: 1 }, at: [1306.8, 380.6, 0], ls: [4060, 1751], conf: 'catalog', src: S.l300 },
  { id: 'l2100', io: 1, name: 'LYNX 2100', model: 'Doosan Lynx 2100LSYB', type: 'CNC lathe', build: 'stepLathe', mesh: 'l2100', w: 2877, d: 1711, h: 1970, conv: { len: 960, side: 1 }, feeder: { len: 2032, d: 1090, h: 1350 }, marks: [['LYNX 2100', -0.28, 1.76, 0.09, '#eef2f6'], ['DOOSAN', 1.05, 0.52, 0.09, '#eef2f6']], at: [1093.9, 848, 180], ls: [5895, 2737], conf: 'doc', src: [{ t: 'STEP Doosan LYNX_2100LSYB (ML0406_01), right-hand coolant tank and conveyor' }, ...S.l2100],
    note: 'The 2032×1090 mm bar feeder is taken from the drawing; its height is estimated.' },
  { id: 'mori', io: 1, name: 'Mori', model: 'Mori Seiki CL-203', type: 'CNC lathe', build: 'mori', w: 2030, d: 1780, h: 2030, at: [1335.8, 535, 180], ls: [2589, 1527], conf: 'dealer', src: S.mori,
    ask: 'The Mori is 2589 mm long on the drawing. That is close to a CL-203 with a conveyor (100″, 2540 mm); without one it is 2030 mm. Does yours have a chip conveyor on the right?' },
  { id: 'feeler', io: 1, name: 'Feeler', model: 'FEELER FTC-30', type: 'CNC lathe', build: 'feeler', w: 3075, d: 1730, h: 1900, conv: { len: 818, side: 1 }, at: [1100.4, 476.5, 180], ls: [3893, 1649], conf: 'dealer', src: S.feeler,
    note: 'The 818 mm conveyor overhang is worked out from the drawing: 3893 − 3075 mm.' },
  { id: 'hwacheon', io: 1, name: 'VESTA-1100', model: 'Hwacheon VESTA-1100, rear conveyor', type: 'Vertical machining centre', build: 'hwacheon', w: 3524, d: 3305, h: 2953, rects: [[-1.74, -2.23, 1.53, .305], [-1.994, -.56, -1.74, -.08], [-1.51, -3, -.82, -2.23]], at: [921.2, 385.6, 180], raw: 1, conf: 'doc', src: [{ t: 'STEP VESTA-1100 with rear conveyor' }, { t: 'Hwacheon VESTA-1100 catalogue (3520×2530×2953 mm)' }] },

  { id: 'hermle', plan: 1, name: 'Hermle C 400 U G2 + HS flex', model: 'Hermle C 400 U GEN2 with HS flex', type: '5-axis machining centre, planned', build: 'hermle', w: 4719, d: 8661, h: 3597, rects: [[-1.88, 1.91, 1.36, 4.331], [-1.37, .11, 1.91, 1.91], [-1.62, -2.69, .76, .11], [.66, -2.89, 2.36, -.6], [-2.36, -3.2, .28, -2.69], [-2.1, -4.331, -1.08, -3.2]], at: [857, 622, 0], raw: 1, conf: 'doc', src: [{ t: 'STEP Hermle AG "C400G2 ZMT HSflex2S"' }, { t: 'Assem1.SLDASM: the same model in the shop assembly' }, { t: 'CONCRETE: 190×310″ foundation' }],
    note: 'Concrete slab: 190″ × 310″ (4,826 × 7,874 mm), 409 sq ft, min 8″ (203 mm) continuous reinforced, no expansion joints, C20/25 min (~2,900 psi), max pad load 9,400 lbf, oil-proof sealed. STEP envelope 5708×9687×4101 mm includes door swings; units take 4719×8661×3597 mm.',
    ask: 'The rear units of the Hermle extend about 0.9 m past the 190×310″ foundation. Is that intended?' },
  { id: 'ibarmia', plan: 1, name: 'Ibarmia ZVH45 L3000 STAR FANUC', model: 'Ibarmia ZVH45 L3000 STAR, FANUC 31iB5', type: '5-axis machining centre, planned', build: 'ibarmia', w: 5500, d: 4062, h: 3130, rects: [[-2.75, -2.031, 2.75, 2.031], [2.75, -.81, 3.54, .39], [2.75, .39, 4.38, 2.031], [1.65, 2.031, 2.65, 2.871]], at: [742, 987, 180], raw: 1, conf: 'doc', src: [{ t: 'PCI.ZVH45-STAR-L3000: 5500×4062 mm' }, { t: 'Ibarmia manual, ch. 3: 7130×4900×3130 mm with peripherals' }],
    note: 'Rotated 180° so the operator side faces into the shop. Concrete slab: 220″ × 140″ (5,588 × 3,556 mm), 214 sq ft, 3,600 psi min (25 N/mm² on PCI; 30 N/mm² min / 45–50 N/mm² recommended), soil bearing 1,250 psf min (60 kN/m²), flatness 0.8″ max (0–20 mm). Foundation trench (PCIM ZVH45 L3000 STAR-02): 4,300 × 2,490 mm (169.3″ × 98.0″).' },

  { id: 'cmm', eq: 1, name: 'CMM', model: 'Glass room: bridge CMM, granite table, MIC TRAC MT-3000', type: 'Inspection room', build: 'cmm', w: 6221, d: 3762, h: 3600, at: [1486.9, 196.5, -90], ls: [6221, 3762], conf: 'layout', src: S.cmm,
    ask: 'Which Hexagon CMM model is it, and how tall is the room? The heights of 3.6 and 2.7 m are estimated from photos.' },
  { id: 'mezz', eq: 1, lock: 1, name: 'New Air Room (mezzanine)', model: 'Steel mezzanine with an OSB compressor room', type: 'Room above the saws', build: 'mezz', w: 3353, d: 5179, h: 4900, rects: [[-1.65, -2.56, -1.45, -2.36], [1.45, -2.56, 1.65, -2.36], [-1.65, 2.36, -1.45, 2.56], [1.45, 2.36, 1.65, 2.56]], at: [737.7, 114, 0], raw: 1, ls: [3353, 5179], conf: 'layout', src: [{ t: 'New layout drawing and Assem1: 132×204″, floor at 97″' }, { t: 'Mezzanine photos' }],
    note: 'The compressors inside are plain blocks placed as on the drawing: 96×36″, 60×36″ and 72×24″. Room height is estimated from photos.' },
  { id: 'saw1', eq: 1, name: 'Saw 1', model: 'HYDMECH S-20A', type: 'Band saw', build: 'saw', w: 2362, d: 2184, h: 1320, at: [806.3, 108.2, 90], ls: [2439, 2279], conf: 'catalog', src: S.saw,
    note: 'Modelled from shop photos. Table height 787 mm.' },
  { id: 'saw2', eq: 1, name: 'Saw 2', model: 'HYDMECH S-20A', type: 'Band saw', build: 'saw', look: 'old', w: 2362, d: 2184, h: 1320, at: [750.8, 240, 44], ls: [2439, 2279], conf: 'catalog', src: S.saw, adj: [-3, 6],
    note: 'Modelled from shop photos: older HYD-MECH logo and dark grey base. Table height 787 mm.' },
  { id: 'crane', eq: 1, name: 'Jib crane 1 t', model: 'KAVERIT jib crane, 1 ton', type: 'Lifting equipment', build: 'crane', w: 360, d: 360, h: 4200, at: [827, 207, -20], conf: 'estimate', src: [{ t: 'Photo of the saw area' }],
    ask: 'What are the reach and height of the crane? 4.5 m and 4.2 m are estimated from a photo. The "MAX LIFT 500 KG" plate limits the load.' },

  { id: 'manual', eq: 1, dup: 1, name: 'Manual Lathe', model: 'Manual engine lathe (grey & blue headstock)', type: 'Manual turning', build: 'manual', w: 2990, d: 1200, h: 1500, at: [600, 580, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video & layout drawing' }] },
  { id: 'manual_grinder', eq: 1, dup: 1, name: 'Grinder Table', model: 'Red square wood-top table with bench grinders', type: 'Manual area', build: 'grinderTable', w: 800, d: 800, h: 1080, at: [417, 573, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'manual_cab', eq: 1, dup: 1, name: 'Manual Area Cabinet & Cart', model: 'Grey storage cabinet, blue recycling bin & small black cart', type: 'Manual area', build: 'manualCabSet', w: 2200, d: 680, h: 1850, at: [493, 568, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },

  // Per-machine operator workstations, tables & tool cabinets (all editable, resizable, duplicable, deletable)
  { id: 'ws_f500', eq: 1, dup: 1, name: 'F500 / F650 Workstation', model: 'Black-frame wood workbench with pegboard, dual monitors & red toolbox', type: 'Operator workstation', build: 'wsBlackWood', w: 1520, d: 760, h: 1750, at: [1274, 912, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_f2', eq: 1, dup: 1, name: 'F500 / F650 Workstation 2', model: 'Black-frame wood workbench with pegboard, dual monitors & red toolbox', type: 'Operator workstation', build: 'wsBlackWood', w: 1520, d: 760, h: 1750, at: [1072, 765, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_f3', eq: 1, dup: 1, name: 'F500 / F650 Workstation 3', model: 'Black-frame wood workbench with pegboard, dual monitors & red toolbox', type: 'Operator workstation', build: 'wsBlackWood', w: 1520, d: 760, h: 1750, at: [961, 917, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cab_l2100', eq: 1, dup: 1, name: 'LYNX 2100 Tool Cabinet', model: 'Red rolling tool cabinet with wooden machinist chest on top', type: 'Tool cabinet', build: 'redCabChest', w: 1120, d: 560, h: 1450, at: [1238, 848, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_dnm750', eq: 1, dup: 1, name: 'DNM 750 Workstation Cart', model: 'Blue rolling cart with black top, wood backboard & dual monitors', type: 'Operator workstation', build: 'wsBlueCart', w: 1150, d: 650, h: 1650, at: [1038, 700, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_vx500', eq: 1, dup: 1, name: 'VX500 Workstation', model: 'Light grey desk with monitor arm, keyboard tray & blue bin', type: 'Operator workstation', build: 'wsGreyDesk', w: 1200, d: 650, h: 1350, at: [1275, 701, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cart_vx500', eq: 1, dup: 1, name: 'VX500 Rolling Cart', model: 'Black 2-tier rolling cart with blue parts bins', type: 'Shop cart', build: 'blackBinCart', w: 720, d: 480, h: 860, at: [1394, 625, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_p400', eq: 1, dup: 1, name: 'PUMA 400 Vidmar Station', model: 'Light-blue Vidmar multi-drawer cabinet with wood top, pegboard & dual monitors', type: 'Operator workstation', build: 'wsVidmar', w: 1520, d: 720, h: 1720, at: [257, 743, -90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_p700', eq: 1, dup: 1, name: 'PUMA 700 Operator Desk', model: 'Grey metal desk with red multi-drawer toolbox on top', type: 'Operator workstation', build: 'greyDeskToolbox', w: 1350, d: 680, h: 1280, at: [115, 938, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cab_p700', eq: 1, dup: 1, name: 'PUMA 700 Tool Cabinet', model: 'Red rolling multi-drawer tool cabinet', type: 'Tool cabinet', build: 'redToolCab', w: 760, d: 500, h: 980, at: [164, 938, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'shelf_p700', eq: 1, dup: 1, name: 'PUMA 700 Red Shelving', model: 'Red open metal shelving unit against west wall', type: 'Shelving', build: 'redShelf', w: 1800, d: 550, h: 2000, at: [24, 880, 90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_p300_1', eq: 1, dup: 1, name: 'PUMA 300 Vidmar Station', model: 'Light-blue Vidmar multi-drawer cabinet with wood top, pegboard & dual monitors', type: 'Operator workstation', build: 'wsVidmar', w: 1520, d: 720, h: 1720, at: [318, 977, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_p300_2', eq: 1, dup: 1, name: 'PUMA 300 Lighted Bench', model: 'Grey metal workbench with overhead light fixture & back shelves', type: 'Operator workstation', build: 'greyLightBench', w: 1520, d: 720, h: 1850, at: [189, 867, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_p300_3', eq: 1, dup: 1, name: 'PUMA 300 Vidmar Station 3', model: 'Light-blue Vidmar multi-drawer cabinet with wood top, pegboard & dual monitors', type: 'Operator workstation', build: 'wsVidmar', w: 1520, d: 720, h: 1720, at: [495, 950, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cart_dnm6700', eq: 1, dup: 1, name: 'DNM 6700 Rolling Cart', model: 'Red rolling tool cart with flat top', type: 'Shop cart', build: 'redRollCart', w: 840, d: 520, h: 880, at: [1015, 954, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_feeler', eq: 1, dup: 1, name: 'Feeler Operator Desk', model: 'Light grey metal desk with pegboard, red hooks & dual monitors', type: 'Operator workstation', build: 'wsFeelerDesk', w: 1300, d: 680, h: 1650, at: [1251, 443, 90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_feeler2', eq: 1, dup: 1, name: 'Feeler Operator Desk 2', model: 'Light grey metal desk with pegboard, red hooks & dual monitors', type: 'Operator workstation', build: 'wsFeelerDesk', w: 1300, d: 680, h: 1650, at: [1366, 471, -90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_saw', eq: 1, dup: 1, name: 'Saw / Material Prep Vidmar', model: 'Light-blue Vidmar multi-drawer workbench with wood top, pegboard & dual monitors', type: 'Operator workstation', build: 'wsVidmar', w: 1520, d: 720, h: 1720, at: [976, 343, -90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'ws_saw2', eq: 1, dup: 1, name: 'Saw / Material Prep Vidmar 2', model: 'Light-blue Vidmar multi-drawer workbench with wood top, pegboard & dual monitors', type: 'Operator workstation', build: 'wsVidmar', w: 1520, d: 720, h: 1720, at: [1157, 393, -90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },

  // Storage cabinets, tool vending machine, racks, carts & shop floor equipment
  { id: 'shop_cab1', eq: 1, dup: 1, name: 'Shop Storage Cabinet', model: 'Tall grey enclosed two-door steel storage cabinet', type: 'Storage', build: 'greyCab', w: 1100, d: 560, h: 1980, at: [220, 1113, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'tool_vending', eq: 1, dup: 1, name: 'CNC Tool Vending Machine', model: 'Black industrial CNC tool vending machine with glass window & keypad', type: 'Tool crib', build: 'toolVending', w: 1080, d: 760, h: 1950, at: [272, 1109, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'chuck_rack', eq: 1, dup: 1, name: 'Lathe Chuck Rack', model: 'Silver heavy-duty open metal rack holding steel lathe chucks', type: 'Storage', build: 'chuckRack', w: 1400, d: 620, h: 1750, at: [332, 1112, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'yellow_rack', eq: 1, dup: 1, name: 'Yellow Shelving Rack', model: 'Multi-bay bright yellow open steel shelving rack', type: 'Shelving', build: 'yellowRack', w: 5800, d: 660, h: 2150, at: [990, 1111, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cart_tr_blue', eq: 1, dup: 1, name: 'Tool Room Blue Cart', model: 'Blue rolling cart with red plastic top inserts', type: 'Shop cart', build: 'blueRedCart', w: 920, d: 560, h: 880, at: [1465, 1066, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cart_tr_red', eq: 1, dup: 1, name: 'Tool Room Red Cart', model: 'Red & black rolling tool cart', type: 'Shop cart', build: 'redRollCart', w: 860, d: 520, h: 880, at: [1465, 1102, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'cart_cmm', eq: 1, dup: 1, name: 'CMM Parts Cart', model: 'Blue rolling parts cart ("NO HEAVY")', type: 'Shop cart', build: 'cmmCart', w: 960, d: 560, h: 900, at: [1465, 345, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'forklift_1', eq: 1, dup: 1, name: 'Shop Forklift', model: 'Compact yellow shop forklift', type: 'Material handling', build: 'forklift', w: 2250, d: 1120, h: 2120, at: [995, 108, 0], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'drums_1', eq: 1, dup: 1, name: 'Coolant Drums (Pair)', model: 'Two blue 55-gallon coolant drums on spill pallet', type: 'Shop floor', build: 'coolantDrums', w: 1300, d: 680, h: 960, at: [520, 1110, 180], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'pallet_jack_1', eq: 1, dup: 1, name: 'Pallet Jack', model: 'Orange hydraulic pallet jack', type: 'Material handling', build: 'palletJack', w: 1540, d: 560, h: 1180, at: [1015, 210, 90], conf: 'layout', src: [{ t: 'Shop walkthrough video' }] },
  { id: 'debur', eq: 1, name: 'Debure', model: 'Deburring bench', type: 'Work area', build: 'table', w: 1621, d: 4265, h: 900, at: [1260, 136, 90], conf: 'layout', src: [] },
  { id: 'packing', eq: 1, name: 'Packing', model: 'Packing table', type: 'Work area', build: 'table', w: 1219, d: 2439, h: 900, at: [1103, 144, 180], conf: 'layout', src: [] },
  { id: 'carton1', eq: 1, name: 'Carton Shelves 1', model: 'Carton shelves', type: 'Shelving', build: 'shelf', goods: 'box', w: 1950, d: 732, h: 2100, at: [1117.9, 26.5, 0], conf: 'layout', src: [] },
  { id: 'marking', eq: 1, name: 'Marking', model: 'Marking table', type: 'Work area', build: 'table', w: 1882, d: 942, h: 900, at: [1240.6, 30.6, 0], conf: 'layout', src: [] },
  { id: 'carton2', eq: 1, name: 'Carton Shelves 2', model: 'Carton shelves', type: 'Shelving', build: 'shelf', goods: 'box', w: 1965, d: 732, h: 2100, at: [1316.5, 26.5, 0], conf: 'layout', src: [] },
  { id: 'worktable', eq: 1, name: 'Work Table', model: 'Unlabelled block on the drawing', type: 'Table', build: 'table', w: 1524, d: 610, h: 900, at: [1107, 920, 0], conf: 'layout', src: [{ t: 'New layout drawing' }], ask: 'What is the small unlabelled block between LYNX 2100 and F650?' },
  { id: 'matshelf', eq: 1, name: 'Material Rack', model: 'Material shelves', type: 'Cantilever rack', build: 'rack', w: 4500, d: 1300, h: 3000, at: [986, 38.5, 0], conf: 'layout', src: [{ t: '1.jpg and shop photos; not on the new drawing' }], ask: 'The material rack and the fixture shelf are not on the new drawing. Do they stay where they are?' },
  { id: 'fixshelf1', eq: 1, dup: 1, name: 'Fixture Shelf 1', model: 'Fixture shelving section', type: 'Shelving', build: 'shelf', goods: 'fix', w: 2450, d: 800, h: 2100, at: [70, 975, 0], conf: 'estimate', src: [{ t: 'Estimate: 1/3 of former 7350 mm shelf; ~800 mm depth' }], note: 'Section length is one third of the former 7350 mm shelf; 800 mm depth is an estimate. Can be duplicated in Edit mode.' },
  { id: 'fixshelf2', eq: 1, dup: 1, name: 'Fixture Shelf 2', model: 'Fixture shelving section', type: 'Shelving', build: 'shelf', goods: 'fix', w: 2450, d: 800, h: 2100, at: [70, 1038, 0], conf: 'estimate', src: [{ t: 'Estimate: 1/3 of former 7350 mm shelf; ~800 mm depth' }], note: 'Section length is one third of the former 7350 mm shelf; 800 mm depth is an estimate. Can be duplicated in Edit mode.' },
  { id: 'fixshelf3', eq: 1, dup: 1, name: 'Fixture Shelf 3', model: 'Fixture shelving section', type: 'Shelving', build: 'shelf', goods: 'fix', w: 2450, d: 800, h: 2100, at: [70, 1101, 0], conf: 'estimate', src: [{ t: 'Estimate: 1/3 of former 7350 mm shelf; ~800 mm depth' }], note: 'Section length is one third of the former 7350 mm shelf; 800 mm depth is an estimate. Can be duplicated in Edit mode.' },
  { id: 'fixcab', eq: 1, name: 'Fixture Cabinet', model: 'Fixture shelves', type: 'Shelving', build: 'cabinet', w: 1956, d: 614, h: 1900, at: [1428.9, 995.5, -90], conf: 'layout', src: [] },
  { id: 'tt1', eq: 1, name: 'Tools Table 1', model: 'Tool table', type: 'Table', build: 'bench', w: 2132, d: 505, h: 1000, at: [1344, 1038, 0], conf: 'layout', src: [] },
  { id: 'tt2', eq: 1, name: 'Tools Table 2', model: 'Tool table', type: 'Table', build: 'bench', w: 2130, d: 500, h: 1000, at: [1506, 995, -90], conf: 'layout', src: [] },
  { id: 'tt3', eq: 1, name: 'Tools Table 3', model: 'Tool table', type: 'Table', build: 'bench', w: 2120, d: 500, h: 1000, at: [1507, 1081, -90], conf: 'layout', src: [] },
  { id: 'tt4', eq: 1, name: 'Tools Table 4', model: 'Tool table', type: 'Table', build: 'bench', w: 2125, d: 498, h: 1000, at: [1302.6, 1118, 180], conf: 'layout', src: [] },
  { id: 'tt5', eq: 1, name: 'Tools Table 5', model: 'Tool table', type: 'Table', build: 'bench', w: 2125, d: 498, h: 1000, at: [1386.6, 1118, 180], conf: 'layout', src: [] },
  { id: 'granite', eq: 1, name: 'Granite Table', model: 'Granite table', type: 'Inspection', build: 'granite', w: 908, d: 611, h: 900, at: [1504, 842, -90], conf: 'layout', src: [] },

  // Редактируемая мебель офисов (7 офисов), приёмной и Lunch Room (поддерживает живой resize Length/Depth!)
  { id: 'rec_desk', off: 1, dup: 1, name: 'Reception Desk', model: 'L-shaped reception counter & chair', type: 'Reception', build: 'recDesk', w: 2120, d: 2280, h: 1120, rects: [[0.25, -1.14, 1.06, 1.14], [-1.06, 0.43, 0.25, 1.14]], at: [1709, 559, 90], raw: 1, conf: 'layout', src: [] },
  { id: 'xmas_tree', off: 1, dup: 1, name: 'Christmas Tree', model: 'Decorated Christmas tree', type: 'Reception', build: 'xmasTree', w: 1000, d: 1000, h: 2150, at: [1804, 400, 0], conf: 'layout', src: [] },
  { id: 'santa', off: 1, dup: 1, name: 'Santa Figure', model: 'Standing Santa figure', type: 'Reception', build: 'santaFig', w: 360, d: 360, h: 1000, at: [1876, 444, 0], conf: 'layout', src: [] },
  { id: 'display_cab', off: 1, dup: 1, name: 'Display Cabinet', model: 'Glass showcase with machined parts', type: 'Reception', build: 'displayCab', w: 940, d: 440, h: 1960, at: [1877, 399, 135], conf: 'layout', src: [] },
  { id: 'grand_clock', off: 1, dup: 1, name: 'Grandfather Clock', model: 'Wooden floor clock', type: 'Reception', build: 'grandClock', w: 480, d: 340, h: 2020, at: [1838, 395, 0], conf: 'layout', src: [] },
  { id: 'office_printer', off: 1, dup: 1, name: 'Office Printer', model: 'Multifunction copier / printer', type: 'Reception', build: 'officePrinter', w: 660, d: 700, h: 1080, at: [1609, 487, 0], conf: 'layout', src: [] },
  { id: 'fmw_banner', off: 1, dup: 1, name: 'FMW Banner', model: 'Retractable roll-up banner', type: 'Reception', build: 'fmwBanner', w: 240, d: 840, h: 2000, at: [1610, 564, 0], conf: 'layout', src: [] },
  { id: 'vis_chair1', off: 1, dup: 1, name: 'Visitor Chair 1', model: 'Black visitor office chair', type: 'Reception', build: 'visChair', w: 580, d: 580, h: 960, at: [1867, 466, -90], conf: 'layout', src: [] },
  { id: 'vis_chair2', off: 1, dup: 1, name: 'Visitor Chair 2', model: 'Black visitor office chair', type: 'Reception', build: 'visChair', w: 580, d: 580, h: 960, at: [1868, 489, -90], conf: 'layout', src: [] },
  { id: 'off_ldesk1', off: 1, dup: 1, name: 'Office L-Desk 1 (NW)', model: 'Executive L-shaped office desk', type: 'Office', build: 'officeLDesk', w: 2120, d: 2280, h: 1200, rects: [[0.25, -1.14, 1.06, 1.14], [-1.06, 0.43, 0.25, 1.14]], at: [1641, 84, 0], raw: 1, conf: 'layout', src: [] },
  { id: 'off_ldesk2', off: 1, dup: 1, name: 'Office L-Desk 2 (NE)', model: 'Executive L-shaped office desk', type: 'Office', build: 'officeLDesk', w: 2120, d: 2280, h: 1200, rects: [[0.25, -1.14, 1.06, 1.14], [-1.06, 0.43, 0.25, 1.14]], at: [1885, 60, -90], raw: 1, conf: 'layout', src: [] },
  { id: 'off_ldesk3', off: 1, dup: 1, name: 'Office L-Desk 3 (Mid-E)', model: 'Executive L-shaped office desk', type: 'Office', build: 'officeLDesk', w: 2120, d: 2280, h: 1200, rects: [[0.25, -1.14, 1.06, 1.14], [-1.06, 0.43, 0.25, 1.14]], at: [1898, 270, 90], raw: 1, conf: 'layout', src: [] },
  { id: 'off_desk4', off: 1, dup: 1, name: 'Office Desk 4 (South 1)', model: 'South Office 1 desk', type: 'Office', build: 'officeDesk', w: 750, d: 1400, h: 740, at: [1895, 632, 90], conf: 'layout', src: [] },
  { id: 'off_desk4b', off: 1, dup: 1, name: 'Office Desk 4B (South 1)', model: 'South Office 1 desk', type: 'Office', build: 'officeDesk', w: 750, d: 1400, h: 740, at: [1895, 602, -90], conf: 'layout', src: [] },
  { id: 'off_desk5', off: 1, dup: 1, name: 'Office Desk 5 (South 2)', model: 'South Office 2 desk', type: 'Office', build: 'officeDesk', w: 750, d: 1400, h: 740, at: [1902, 746, -90], conf: 'layout', src: [] },
  { id: 'off_desk5b', off: 1, dup: 1, name: 'Office Desk 5B (South 2)', model: 'South Office 2 desk', type: 'Office', build: 'officeDesk', w: 750, d: 1400, h: 740, at: [1902, 776, 90], conf: 'layout', src: [] },
  { id: 'off_desk6', off: 1, dup: 1, name: 'Office Desk 6 (South 3)', model: 'South Office 3 desk', type: 'Office', build: 'officeDesk', w: 750, d: 1400, h: 740, at: [1914, 891, -90], conf: 'layout', src: [] },
  { id: 'off_desk6b', off: 1, dup: 1, name: 'Office Desk 6B (South 3)', model: 'South Office 3 desk', type: 'Office', build: 'officeDesk', w: 750, d: 1400, h: 740, at: [1915, 921, 90], conf: 'layout', src: [] },
  { id: 'off_desk7', off: 1, dup: 1, name: 'Office Desk 7 (Corner)', model: 'South Office 4 corner desk', type: 'Office', build: 'officeDesk', w: 1600, d: 800, h: 740, at: [1910, 994, 0], conf: 'layout', src: [] },
  { id: 'lunch_table', off: 1, dup: 1, name: 'Lunch Table', model: 'Lunch room dining table & chairs', type: 'Lunch Room', build: 'lunchTable', w: 1900, d: 1700, h: 760, at: [1670, 748, 0], conf: 'layout', src: [] },
  { id: 'lunch_fridge', off: 1, dup: 1, name: 'Lunch Fridge', model: 'Lunch room refrigerator', type: 'Lunch Room', build: 'lunchFridge', w: 760, d: 740, h: 1850, at: [1725, 630, 0], conf: 'layout', src: [] },
  { id: 'lunch_counter', off: 1, dup: 1, name: 'Lunch Counter', model: 'Kitchen counter & microwave', type: 'Lunch Room', build: 'lunchCounter', w: 2400, d: 650, h: 1220, at: [1648, 628, 0], conf: 'layout', src: [] },
];

export const STRUCT = {
  w: 1955.8, h: 1140, t: 12,
  // Стены: [x0, y0, x1, y1, внутренняя нормаль nx, ny]
  walls: [
    [660, 0, 1591, 12.1, 0, 1], [1591, 0, 1955.8, 12.1, 0, 1], [1943.7, 12.1, 1955.8, 1127.9, -1, 0],
    [0, 1127.9, 1591, 1140, 0, -1], [1591, 1127.9, 1955.8, 1140, 0, -1], [0, 540.1, 11.8, 1127.9, 1, 0],
    [11.8, 540.1, 660, 552.2, 0, 1], [660, 12.1, 671.8, 647.2, 1, 0], [1578.9, 12.1, 1591, 1127.9, -1, 0],
  ],
  rooms: [
    { r: [1480, 585, 1585, 715], name: 'Shop W/R', h: 2.6 },
    { r: [1530, 970, 1585, 1127.9], name: 'Stairwell', h: 2.6 },
  ],
  posts: [[972.1, 536.1, 979.8, 548.9]],
  // Интерьер по кадрам видео; положение рельсов и моста оценено
  rails: [[182, 1096, 1450, 1106], [682, 560, 1450, 570]], bridge: 1210, railH: 5.0,
  doors: [],
  slabs: [
    { r: [763.4, 486, 953.4, 796], of: 'hermle', t: 'CONCRETE SLAB · HERMLE', dim: '190″ × 310″ (4,826 × 7,874 mm)', wx: '190″ (4,826 mm)', wy: '310″ (7,874 mm)', sub: '409 sq ft · min 8″ thick · C20/25 (~2,900 psi)' },
    { r: [632, 917, 852, 1057], of: 'ibarmia', t: 'CONCRETE SLAB · IBARMIA', dim: '220″ × 140″ (5,588 × 3,556 mm)', wx: '220″ (5,588 mm)', wy: '140″ (3,556 mm)', sub: '214 sq ft · 3,600 psi · trench 4,300 × 2,490 mm', trench: [4300, 2490] },
  ],
  bay: [1591, 12.1, 1943.7, 1127.9],
};

export function specOf(it, variant) {
  const v = it.variants?.find((q) => q.k === variant);
  return v ? { ...it, ...v } : it;
}

export function footprint(s) {
  if (s.rects) return s.rects;
  const w = s.w / 2000, d = s.d / 2000, out = [[-w, -d, w, d]];
  if (s.conv) {
    const L = s.conv.len / 1000, z1 = d - 0.05, z0 = z1 - 0.7;
    out.push(s.conv.side > 0 ? [w, z0, w + L, z1] : [-w - L, z0, -w, z1]);
  }
  if (s.feeder) {
    const L = s.feeder.len / 1000, fd = s.feeder.d / 2000;
    out.push([-w - L, -fd, -w, fd]);
  }
  return out;
}

export const ITEMS = RAW;
export const byId = Object.fromEntries(RAW.map((i) => [i.id, i]));

// Расстановка по новому чертежу
export function defaultState() {
  const st = {};
  for (const it of RAW) {
    const cx = (it.at[0] + (it.adj?.[0] || 0)) * IN, cz = (it.at[1] + (it.adj?.[1] || 0)) * IN;
    st[it.id] = { ...(it.raw ? { x: cx, z: cz, r: it.at[2] } : placeByEnvelope(footprint(it), cx, cz, it.at[2])), hide: false, v: it.variants?.[0].k };
  }
  return st;
}
