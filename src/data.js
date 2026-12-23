import { IN, placeByEnvelope } from './geom.js';

// Координаты планировки — дюймы от левого верхнего угла здания, сняты с векторного CONCRETE.pdf
// (масштаб 1:220, проверен по проставленным размерам 190/310/220/140/320). Размеры станков — мм.

export const CONF = {
  doc: { t: 'документ', c: '#0f766e', d: 'Размер из документации Владимира' },
  catalog: { t: 'каталог', c: '#15803d', d: 'Размер из каталога производителя' },
  dealer: { t: 'дилер', c: '#b45309', d: 'Размер из объявления или карточки дилера' },
  layout: { t: 'планировка', c: '#1d4ed8', d: 'Размер снят с планировки, высота оценена' },
  estimate: { t: 'оценка', c: '#b91c1c', d: 'Модель неизвестна, размер приблизительный' },
};

const DN = (p) => `https://www.dn-solutions.com/${p}`;
const S = {
  dnm750: [{ t: 'DN Solutions: DNM 750 II', u: DN('global/product/machining-center/vertical/dnm-750-ii.do') }, { t: 'Каталог DNM 750 II (конвейер +953 мм)', u: 'https://www.mato-gmbh.com/downloads/Fraesen/DNM-750II-DNM-750LII.pdf' }],
  dnm6700: [{ t: 'DN Solutions: DNM 6700', u: DN('us/product/machining-center/vertical/dnm-6700.do') }, { t: 'Каталог DNM (конвейер +1010 мм)', u: 'https://doosan.com.ru/api/v1/files/view/66870f' }],
  p2600: [{ t: 'DN Solutions: PUMA 2600Y II', u: DN('us/product/turning-center/y-axis-horizontal/puma-2600-y-ii.do') }, { t: 'Каталог PUMA 2100/2600 (4440 мм с конвейером)', u: 'https://www.overmach.it/product-files/PUMA%202100_2600Y%20II_210905.pdf' }],
  p700: [{ t: 'DN Solutions: PUMA 700LY II', u: DN('us/product/turning-center/y-axis-horizontal/puma-700-ly-ii.do') }],
  p400: [{ t: 'Характеристики PUMA 400B / 400LB', u: 'https://metaltechniks.com/doosan-puma400b.html' }, { t: 'Каталог PUMA 400', u: 'https://www.ilm-srl.com/wp-content/uploads/2022/09/puma-400-english.pdf' }],
  p300: [{ t: 'Doosan PUMA 300C, MachineStation', u: 'https://www.machinestation.us/product/doosan-puma-300c-cnc-turning-center-big-bore-lathe/' }, { t: 'Daewoo PUMA 300, CNCMachines', u: 'https://cncmachines.com/daewoo-puma-300-2000/l/5056' }],
  l300: [{ t: 'Каталог Lynx 300 (3991 мм с конвейером)', u: 'https://doosan.com.ru/api/v1/files/view/3d583D' }],
  l2100: [{ t: 'DN Solutions: Lynx 2100LSYB', u: DN('eu/product/turning-center/y-axis-horizontal/lynx-2100-lsyb.do') }, { t: 'Каталог Lynx 2100LY (3838 мм с конвейером)', u: 'https://www.inex-werkzeugmaschinen.com/fileadmin/user_data/glm-werkzeugmaschinen.com/broschueren/Lynx_2100LY_series_EN190613SU.pdf' }],
  f500: [{ t: 'Каталог Hyundai WIA F400/F500/F650', u: 'https://media.nagel-gruppe.de/assets/1206/f400-f500-f650.pdf?asset=20220211112856' }],
  vx500: [{ t: 'Hyundai-Kia VX500, Exapro', u: 'https://www.exapro.com/kia-hyundai-vx-500-p251108033/' }, { t: 'Каталог VX400/500/650', u: 'https://cdn.thomasnet.com/ccp/30120093/81107.pdf' }],
  litz: [{ t: 'LITZ LV-800, MachineTools.com', u: 'https://www.machinetools.com/en/models/litz-lv-800' }, { t: 'LITZ LV 800, Kitmondo', u: 'https://www.kitmondo.com/sp/litz-lv800-40146/' }],
  feeler: [{ t: 'FEELER FTC-30, Maxture (3075×1730 мм, 5080 кг)', u: 'https://www.maxture.com.my/showproducts/productid/3931759/ftc30/' }, { t: 'FEELER FTC30, Ward CNC (высота 1900 мм)', u: 'https://www.wardcnc.com/machine/used-feeler-ftc30-slant-bed-2-axis-cnc-lathe-tww-cat-8053/' }],
  mori: [{ t: 'Mori Seiki CL203, CNCMachines (80×70×80″)', u: 'https://cncmachines.com/mori-seiki-cl203-2000/l/7543' }, { t: 'Mori Seiki CL-203B, V3 Machine Tools (80×70×80″; 100″ с конвейером)', u: 'https://www.v3machinetools.com/product-page/mori-seiki-cl-203b-1' }],
  saw: [{ t: 'HYDMECH S-20A (93×86×52″)', u: 'https://www.hydmech.com/products/band-saws-horitzontal-pivot-s-20a/' }],
  cmm: [{ t: 'Hexagon GLOBAL S 07.10.07 (аналог)', u: 'https://tbvn.com.vn/upload/catalog/Hexagon-MI-GLOBALS-Datasheet-APAC-rel3-min.pdf' }],
};

// Надписи на корпусе: текст, x, y, высота (м), цвет
const M2600 = [['PUMA 2600SY', -0.18, 1.98, 0.1, '#eef2f6'], ['DOOSAN', 1.3, 0.72, 0.1, '#eef2f6']];

// conv: len — вылет конвейера за корпус, side: +1 — справа от оператора, −1 — слева.
const RAW = [
  { id: 'f500', io: 1, name: 'F500', model: 'Hyundai WIA F500 PLUS', type: 'Вертикальный фрезерный ОЦ', build: 'vmc', look: 'f500', w: 2910, d: 2690, h: 2815, conv: { len: 635, side: -1 }, at: [1359.3, 949.6, -90], ls: [2865, 3984], conf: 'catalog', src: S.f500, adj: [0, -9],
    note: 'Вылет конвейера 635 мм снят с планировки.' },
  { id: 'dnm750', io: 1, name: 'DNM 750 II', model: 'Doosan DNM 750 II', type: 'Вертикальный фрезерный ОЦ', build: 'vmc', look: 'dnm750', w: 3850, d: 3480, h: 3170, conv: { len: 953, side: 1 }, at: [1110.5, 610.7, 0], ls: [5914, 2972], conf: 'catalog', src: S.dnm750,
    ask: 'На планировке корпус 4775 мм. Это ближе к DNM 750L II (4900 мм), чем к DNM 750 II (3850 мм). Какая модель стоит в цехе?',
    variants: [{ k: 'std', t: 'DNM 750 II · 3850 мм' }, { k: 'L', t: 'DNM 750L II · 4900 мм', model: 'Doosan DNM 750L II', w: 4900 }] },
  { id: 'f650', io: 1, name: 'F650', model: 'Hyundai WIA F650 PLUS', type: 'Вертикальный фрезерный ОЦ', build: 'vmc', look: 'f650', w: 3500, d: 2560, h: 2810, conv: { len: 635, side: -1 }, at: [1167.9, 1031.1, 180], ls: [4676, 2739], conf: 'catalog', src: S.f500,
    note: 'Вылет конвейера 635 мм снят с планировки.' },
  { id: 'dnm6700', io: 1, name: 'DNM 6700', model: 'Doosan DNM 6700', type: 'Вертикальный фрезерный ОЦ', build: 'vmc', look: 'dnm', w: 3350, d: 2597, h: 3120, conv: { len: 1010, side: 1 }, at: [943.8, 1024.8, 180], old: [873.9, 631.6, 0], ls: [4267, 2439], conf: 'catalog', src: S.dnm6700 },
  { id: 'p300', io: 1, name: 'PUMA 300', model: 'Daewoo / Doosan PUMA 300', type: 'Токарный с ЧПУ', build: 'lathe', look: 'old', w: 3302, d: 1956, h: 2032, conv: { len: 457, side: 1 }, at: [77.9, 684, 90], old: [800.7, 798, 0], adj: [7, 0], ls: [4871, 1835], conf: 'dealer', src: S.p300,
    ask: 'Вес 12 600 lb соответствует обычной PUMA 300 (3302 мм), а корпус на планировке 3740 мм ближе к PUMA 300LC (3810 мм). Какая модель?',
    variants: [{ k: 'std', t: 'PUMA 300 · 3302 мм' }, { k: 'LC', t: 'PUMA 300LC · 3810 мм', model: 'Daewoo / Doosan PUMA 300LC', w: 3810 }] },
  { id: 'vx500', io: 1, name: 'VX500', model: 'Hyundai-Kia VX500', type: 'Вертикальный фрезерный ОЦ', build: 'vmc', look: 'kia', w: 2915, d: 2361, h: 2800, conv: { len: 889, side: -1 }, at: [1346.8, 732.4, -90], ls: [4089, 2999], conf: 'dealer', src: S.vx500,
    note: 'Вылет конвейера 889 мм снят с планировки.' },
  { id: 'p2600a', io: 1, name: 'PUMA 2600-1', model: 'Doosan PUMA 2600SY II', type: 'Токарный с ЧПУ', build: 'stepLathe', mesh: 'p2600', w: 3255, d: 1950, h: 2163, conv: { len: 1185, side: 1 }, marks: M2600, at: [570.9, 717, 0], ls: [4470, 2189], conf: 'doc', src: [{ t: 'STEP Doosan PUMA_2600SY_II (ML0372_01)' }, ...S.p2600],
    note: 'Корпус из STEP. Конвейера в STEP нет, его вылет взят по каталогу: 4440 мм в сборе.',
    ask: 'На планировке обе машины подписаны просто «PUMA 2600». Какая из них № 1, а какая № 2?' },
  { id: 'p2600b', io: 1, name: 'PUMA 2600-2', model: 'Doosan PUMA 2600SY II', type: 'Токарный с ЧПУ', build: 'stepLathe', mesh: 'p2600', w: 3255, d: 1950, h: 2163, conv: { len: 1185, side: 1 }, marks: M2600, at: [393.8, 884, 90], ls: [4470, 2180], conf: 'doc', src: [{ t: 'STEP Doosan PUMA_2600SY_II (ML0372_01)' }, ...S.p2600],
    note: 'Корпус из STEP. Конвейера в STEP нет, его вылет взят по каталогу: 4440 мм в сборе.' },
  { id: 'p700', io: 1, name: 'PUMA 700LY', model: 'Doosan PUMA 700LY II (SLU-5.1Z)', type: 'Тяжёлый токарный с ЧПУ', build: 'stepLathe', mesh: 'p700', w: 7436, d: 2940, h: 2872, conv: { len: 1225, side: 1 }, marks: [['PUMA 700LY', -1.35, 2.45, 0.17, '#eef2f6'], ['DOOSAN', 2.9, 0.62, 0.13, '#eef2f6']], at: [277.8, 908.6, -90], ls: [8661, 2542], conf: 'doc', src: [{ t: 'STEP Doosan PUMA_700LY_II (ML0235_03)' }, ...S.p700],
    note: 'Длина 7436 мм настоящая: в каталоге 7443 мм. Конвейера в STEP нет, вылет 1225 мм рассчитан по планировке.' },
  { id: 'p400', io: 1, name: 'PUMA 400', model: 'Doosan PUMA 400C', type: 'Токарный с ЧПУ', build: 'stepLathe', mesh: 'p400', w: 4044, d: 2440, h: 2270, conv: { len: 1190, side: 1 }, at: [79.4, 931, 90], old: [649.2, 1009.6, 180], adj: [10, -9], ls: [5234, 1909], conf: 'doc', src: [{ t: 'STEP Doosan P400C_MASTER' }, ...S.p400],
    note: 'Глубина 2440 мм включает вынесенный пульт. Конвейера в STEP нет, вылет 1190 мм рассчитан по планировке.' },
  { id: 'l300', io: 1, name: 'LYNX 300', model: 'Doosan Lynx 300', type: 'Токарный с ЧПУ', build: 'lynx300', w: 3035, d: 1785, h: 1715, conv: { len: 956, side: 1 }, at: [1306.8, 380.6, 0], ls: [4060, 1751], conf: 'catalog', src: S.l300 },
  { id: 'l2100', io: 1, name: 'LYNX 2100', model: 'Doosan Lynx 2100LSYB', type: 'Токарный с ЧПУ', build: 'stepLathe', mesh: 'l2100', w: 2877, d: 1711, h: 1970, conv: { len: 960, side: 1 }, feeder: { len: 2032, d: 1090, h: 1350 }, marks: [['LYNX 2100', -0.28, 1.76, 0.09, '#eef2f6'], ['DOOSAN', 1.05, 0.52, 0.09, '#eef2f6']], at: [1105.5, 825.5, 0], concrete: [1323, 193, -90], old: [924.4, 1009.6, 180], ls: [5895, 2737], conf: 'doc', src: [{ t: 'STEP Doosan LYNX_2100LSYB (ML0406_01), с правым баком и конвейером' }, ...S.l2100],
    note: 'Место — по видео и 8.jpg, между DNM 750 II и F650. Податчик прутка 2032×1090 мм снят с планировки, высота оценена.',
    ask: 'Вы назвали 2100 среди фрезерных. Но на доске Machine IO это LYNX 2100, а на видео у него виден податчик прутка, поэтому он показан токарным. Это верно?' },
  { id: 'mori', io: 1, name: 'Mori', model: 'Mori Seiki CL-203', type: 'Токарный с ЧПУ', build: 'mori', w: 2030, d: 1780, h: 2030, at: [1335.8, 535, 0], ls: [2589, 1527], conf: 'dealer', src: S.mori,
    ask: 'На планировке длина Mori 2589 мм. Это близко к CL-203 с конвейером (100″, 2540 мм), а без него станок 2030 мм. Стоит ли у вашего CL-203 конвейер стружки справа?' },
  { id: 'litz', io: 1, name: 'LITZ', model: 'LITZ LV-800', type: 'Вертикальный фрезерный ОЦ', build: 'vmc', look: 'litz', w: 2000, d: 2400, h: 2400, at: [945.3, 434.3, 180], old: [865.6, 509.4, 180], ls: [2161, 2394], conf: 'dealer', src: S.litz },
  { id: 'feeler', io: 1, name: 'Feeler', model: 'FEELER FTC-30', type: 'Токарный с ЧПУ', build: 'feeler', w: 3075, d: 1730, h: 1900, conv: { len: 818, side: 1 }, at: [1100.4, 476.5, 180], old: [1070.7, 476.5, 180], ls: [3893, 1649], conf: 'dealer', src: S.feeler,
    note: 'Вылет конвейера 818 мм рассчитан по планировке: 3893 − 3075 мм.' },

  { id: 'hwacheon', name: 'HWACHEON VESTA-1100', model: 'Hwacheon VESTA-1100, задний конвейер', type: 'Вертикальный фрезерный ОЦ', build: 'hwacheon', w: 3524, d: 3305, h: 2953, rects: [[-1.74, -2.23, 1.53, .305], [-1.994, -.56, -1.74, -.08], [-1.51, -3, -.82, -2.23]], at: [1275, 205, 0], concrete: [1120, 823, 0], old: null, conf: 'doc', src: [{ t: 'STEP VESTA-1100 с задним конвейером' }, { t: 'Каталог Hwacheon VESTA-1100 (3520×2530×2953 мм)' }], temp: 1,
    ask: 'На планировке нет места для HWACHEON. Сейчас он стоит условно в свободной зоне. Куда его поставить?' },
  { id: 'hermle', plan: 1, name: 'Hermle C 400 U G2 + HS flex', model: 'Hermle C 400 U GEN2 с HS flex', type: '5-осевой ОЦ, будущий', build: 'hermle', w: 4719, d: 8661, h: 3597, rects: [[-1.88, 1.91, 1.36, 4.331], [-1.37, .11, 1.91, 1.91], [-1.62, -2.69, .76, .11], [.66, -2.89, 2.36, -.6], [-2.36, -3.2, .28, -2.69], [-2.1, -4.331, -1.08, -3.2]], at: [855.6, 633.9, 0], raw: 1, old: null, conf: 'doc', src: [{ t: 'STEP Hermle AG «C400G2 ZMT HSflex2S»' }, { t: 'Assem1.SLDASM: место этой же модели в сборке цеха' }, { t: 'CONCRETE: фундамент 190×310″' }],
    note: 'Габарит STEP 5708×9687×4101 мм включает дуги дверей и зону выката конвейера. Сами агрегаты занимают 4719×8661×3597 мм. Красные линии на полу — зоны обслуживания.',
    ask: 'В сборке цеха задняя периферия Hermle выходит за фундамент 190×310″ примерно на 0,9 м назад. Так и задумано?' },
  { id: 'ibarmia', plan: 1, name: 'Ibarmia ZVH45 L3000 STAR FANUC', model: 'Ibarmia ZVH45 L3000 STAR, FANUC 31iB5', type: '5-осевой ОЦ, будущий', build: 'ibarmia', w: 5500, d: 4062, h: 3130, rects: [[-2.75, -2.031, 2.75, 2.031], [2.75, -.81, 3.54, .39], [2.75, .39, 4.38, 2.031], [1.65, 2.031, 2.65, 2.871]], at: [671.7, 985.6, 0], raw: 1, old: null, conf: 'doc', src: [{ t: 'PCI.ZVH45-STAR-L3000: 5500×4062 мм' }, { t: 'Руководство Ibarmia, гл. 3: 7130×4900×3130 мм с периферией' }],
    ask: 'Куда смотрит оператор Ibarmia? Сейчас станок стоит лицом вниз по плану. Тогда спереди до стены остаётся около 0,7 м, а конвейер подходит близко к DNM 6700.' },

  { id: 'cmm', eq: 1, name: 'CMM', model: 'Стеклянная комната: мостовая CMM, гранитный стол, MIC TRAC MT-3000', type: 'Измерительная комната', build: 'cmm', w: 6221, d: 3762, h: 3600, at: [1486.9, 196.5, -90], ls: [6221, 3762], conf: 'layout', src: S.cmm,
    ask: 'Какая модель CMM Hexagon и какая высота у комнаты? Высоты 3,6 и 2,7 м оценены по фото.' },
  { id: 'saw1', eq: 1, name: 'Пила 1', model: 'HYDMECH S-20A', type: 'Ленточная пила', build: 'saw', w: 2362, d: 2184, h: 1320, at: [806.3, 108.2, 90], ls: [2439, 2279], conf: 'catalog', src: S.saw,
    note: 'Собрана по фото из цеха. Высота стола 787 мм.' },
  { id: 'saw2', eq: 1, name: 'Пила 2', model: 'HYDMECH S-20A', type: 'Ленточная пила', build: 'saw', look: 'old', w: 2362, d: 2184, h: 1320, at: [750.8, 240, 44], ls: [2439, 2279], conf: 'catalog', src: S.saw, adj: [-3, 6],
    note: 'Собрана по фото из цеха: старый логотип HYD-MECH и тёмно-серая тумба. Высота стола 787 мм.' },
  { id: 'crane', eq: 1, name: 'Кран-укосина 1 т', model: 'Консольный кран KAVERIT, 1 ton', type: 'Подъёмное оборудование', build: 'crane', w: 360, d: 360, h: 4200, at: [827, 207, -20], conf: 'estimate', src: [{ t: 'Фото участка пил' }],
    ask: 'Какой вылет и высота у крана? Сейчас 4,5 м и 4,2 м, по фото. Табличка «MAX LIFT 500 KG» ограничивает груз.' },
  { id: 'mezz', eq: 1, lock: 1, name: 'Компрессорная (антресоль)', model: 'Стальная антресоль, комната из OSB', type: 'Помещение над пилами', build: 'mezz', w: 3353, d: 5179, h: 4900, rects: [[-1.65, -2.56, -1.45, -2.36], [1.45, -2.56, 1.65, -2.36], [-1.65, 2.36, -1.45, 2.56], [1.45, 2.36, 1.65, 2.56]], at: [737.7, 114, 0], ls: [3353, 5179], conf: 'layout', src: [{ t: 'CONCRETE и Assem1: 132×204″, пол на 97″' }, { t: 'Фото антресоли' }],
    note: 'Компрессоры внутри — коробки по планировке: 96×36″, 60×36″ и 72×24″. Высота комнаты оценена по фото.' },

  { id: 'manual', eq: 1, name: 'Ручные токарные', model: 'MANUAL TURNING', type: 'Участок', build: 'manual', w: 7628, d: 1648, h: 1500, at: [509.9, 584.6, 0], conf: 'layout', src: [], ask: 'Какие ручные станки стоят на участке MANUAL?' },
  { id: 'debur', eq: 1, name: 'DEBURE', model: 'Стол для снятия заусенцев', type: 'Участок', build: 'table', w: 1621, d: 4265, h: 900, at: [1083.2, 177.1, 0], old: [1290, 165, 90], conf: 'layout', src: [] },
  { id: 'packing', eq: 1, name: 'PACKING', model: 'Упаковочный стол', type: 'Участок', build: 'table', w: 1219, d: 2439, h: 900, at: [977, 141.2, 0], old: [1135.6, 142.8, 0], conf: 'layout', src: [] },
  { id: 'carton1', eq: 1, name: 'Полка картона 1', model: 'Carton Shelfs', type: 'Стеллаж', build: 'shelf', goods: 'box', w: 1950, d: 732, h: 2100, at: [1117.9, 26.5, 0], conf: 'layout', src: [] },
  { id: 'marking', eq: 1, name: 'Маркировка', model: 'Marking', type: 'Участок', build: 'table', w: 1882, d: 942, h: 900, at: [1198.3, 30.6, 0], conf: 'layout', src: [] },
  { id: 'carton2', eq: 1, name: 'Полка картона 2', model: 'Carton Shelfs', type: 'Стеллаж', build: 'shelf', goods: 'box', w: 1965, d: 732, h: 2100, at: [1315.2, 26.5, 0], conf: 'layout', src: [] },
  { id: 'matshelf', eq: 1, name: 'Стеллаж металла', model: 'Material Shelfs', type: 'Консольный стеллаж', build: 'rack', w: 4500, d: 1300, h: 3000, at: [986, 38.5, 0], conf: 'layout', src: [{ t: '1.jpg; на CONCRETE скрыт' }], ask: 'Стеллаж металла и FIX-SHELF есть на 1.jpg, но скрыты на CONCRETE. Они остаются на месте?' },
  { id: 'fixshelf', eq: 1, name: 'FIX-SHELF', model: 'Стеллаж оснастки', type: 'Стеллаж', build: 'shelf', goods: 'fix', w: 7350, d: 700, h: 2100, at: [26, 851.4, 90], conf: 'layout', src: [{ t: '1.jpg; на CONCRETE скрыт' }] },
  { id: 'fixcab', eq: 1, name: 'Fixture Shelfs', model: 'Шкаф оснастки', type: 'Стеллаж', build: 'cabinet', w: 1956, d: 614, h: 1900, at: [1428.9, 995.5, -90], conf: 'layout', src: [] },
  { id: 'tt1', eq: 1, name: 'Tools Table 1', model: 'Инструментальный стол', type: 'Стол', build: 'bench', w: 2132, d: 505, h: 1000, at: [1344, 1038, 0], conf: 'layout', src: [] },
  { id: 'tt2', eq: 1, name: 'Tools Table 2', model: 'Инструментальный стол', type: 'Стол', build: 'bench', w: 2130, d: 500, h: 1000, at: [1505.7, 947, -90], conf: 'layout', src: [] },
  { id: 'tt3', eq: 1, name: 'Tools Table 3', model: 'Инструментальный стол', type: 'Стол', build: 'bench', w: 2120, d: 500, h: 1000, at: [1505.7, 1030.8, -90], conf: 'layout', src: [] },
  { id: 'tt4', eq: 1, name: 'Tools Table 4', model: 'Инструментальный стол', type: 'Стол', build: 'bench', w: 2125, d: 498, h: 1000, at: [1302.6, 1118, 180], conf: 'layout', src: [] },
  { id: 'tt5', eq: 1, name: 'Tools Table 5', model: 'Инструментальный стол', type: 'Стол', build: 'bench', w: 2125, d: 498, h: 1000, at: [1386.6, 1118, 180], conf: 'layout', src: [] },
  { id: 'granite', eq: 1, name: 'Гранитный стол', model: 'Granit Table', type: 'Измерение', build: 'granite', w: 908, d: 611, h: 900, at: [1504, 842, -90], conf: 'layout', src: [] },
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
    { r: [11.8, 1028.1, 176.8, 1127.9], name: 'Старая компрессорная', h: 2.8 },
    { r: [1459, 583, 1578.9, 727.1], name: 'WS', h: 2.8 },
    { r: [1515.8, 910, 1578.9, 1127.9], name: '', h: 2.8 },
    { r: [1457.3, 1072.7, 1515.8, 1127.9], name: '', h: 2.8 },
  ],
  posts: [[972.1, 536.1, 979.8, 548.9]],
  // Интерьер по кадрам видео; положение рельсов и моста оценено
  rails: [[182, 1096, 1450, 1106], [682, 560, 1450, 570]], bridge: 1210, railH: 5.0,
  doors: [[660, 254, 671.8, 299]],
  slabs: [
    { r: [762, 497.9, 952, 807.9], of: 'hermle', t: 'Hermle C 400 U G2 + HS flex', s: '190″ × 310″' },
    { r: [561.7, 915.6, 781.7, 1055.6], of: 'ibarmia', t: 'Ibarmia ZVH45 L3000 STAR', s: '220″ × 140″' },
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

// now — чертёж CONCRETE с уточнением по видео, concrete — чертёж как есть, old — 1.jpg до перестановки
export function presetState(name) {
  const st = {};
  for (const it of RAW) {
    const early = name === 'old';
    const own = it[name];
    const a = own || it.at, adj = !own && it.adj ? it.adj : [0, 0];
    const cx = (a[0] + adj[0]) * IN, cz = (a[1] + adj[1]) * IN;
    const p = it.raw || it.id === 'hwacheon' || it.id === 'mezz' ? { x: cx, z: cz, r: a[2] } : placeByEnvelope(footprint(it), cx, cz, a[2]);
    st[it.id] = { ...p, v: it.variants?.[0].k, hide: early && it.old === null };
  }
  return st;
}
