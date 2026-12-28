// UTC-Bildstarts, pro Produkt zusammengefasst. Quellen und Stand in THIRD_PARTY_NOTICES.md.
// [Kartentyp, Startzeiten, Dauer in Minuten, Zusatz, ISO-Wochentage, Kalenderregel].
// Ohne veroeffentlichte Dauer endet ein Zeitfenster spaetestens am naechsten Start.
const dwd = [
    ['surface','0430 1050 1236 1356 1636 2200',19,'AtlanticEurope'],
    ['pressure','0512 0717 1256 1834',11,'+36 h'], ['pressure','0730 1308 1847',11,'+48 h'],
    ['pressure','0743 1320',11,'+60 h'], ['pressure','0804 1332 1900',11,'+84 h'],
    ['pressure','0817 1344',11,'+108 h'], ['surface','0525 1800',19,'Atlantic'],
    ['cyclone','0638 1821',11,'Atlantic*'], ['upper','0651',11,'500 hPa +12/24 h'],
    ['upper','0704',11,'850/700 hPa +12/24 h'], ['upper','0930',11,'500 hPa +36/48 h'],
    ['upper','1111',11,'850/700 hPa +36/48 h'], ['upper','1123',11,'500 hPa +60/72 h'],
    ['upper','1135',11,'850/700 hPa +60/72 h'],
    ['windSea','0830 1913',11,'+24 h'], ['windSea','0842 1926',11,'+48 h'],
    ['windSea','0854 1939',11,'+72 h'], ['windSea','0906',11,'+96 h'],
    ['sst','0945',20,'NorthSea'], ['ice','1007',20,'Baltic*'],
    ['waves','1029 2136',19,'Atlantic +48 h'],
    ['schedule','1425',19,'1/2'], ['schedule','1445',19,'2/2'],
    ['ice','1508 2100',11,'NWAtlantic'], ['ice','1520',19,'Baltic*'], ['ice','2115',20,'Baltic*'],
    ['ice','1540',11,'Arctic']
];
const northwood = [
    ['surface','0000 0048 0200 0236 0300 0400 0500 0612 0636 0700 0900 1000 1100 1200 1248 1412 1436 1500 1600 1700 1800 1824 1848 2100 2200 2300'],
    ['pressure','0012 0100 0224 0436 0512 0624 0648 0712 0848 1012 1112 1136 1212 1300 1424 1636 1712 1812 1836 1900 2048 2212 2312 2336',0,'+24 h'],
    ['pressure','0524 0724 0812 1724 1924 2024',0,'+48 h'],
    ['pressure','0736 1936',0,'+72 h'], ['pressure','0748 1948',0,'+96 h'], ['pressure','0800 2012',0,'+120 h'],
    ['visibility','0024 0824 1224 2036',0,'+12 h'], ['visibility','0036 0836 1236 2112',0,'+24 h'],
    ['swell','0148 1124 1148 1348 2324 2348',0,'+24 h'], ['swell','0112 1536',0,'+48 h'],
    ['swell','0124 1748',0,'+72 h'], ['fronts','0136 1336'], ['sst','0212 1400'],
    ['wind','0324 0424 1312 1624',0,'+24 h'], ['wind','0448 1648',0,'+48 h'],
    ['forecast','0336 0924 1036 1512 2124 2236',0,'ANPS +24 h'], ['forecast','0348',0,'ANPS +72 h'],
    ['forecast','0936 1524 2136',0,'ANPS +120 h'], ['warning','0548 1324']
];
const athens = [
    ['surface','0845'], ['pressure','0857',0,'+42 h'], ['pressure','0909',0,'+66 h'],
    ...[30,36,42,48].flatMap((hours,i)=>[
        ['waves',['0921','0933','0945','0957'][i],0,'Mediterranean +'+hours+' h'],
        ['waves',['1009','1021','1033','1044'][i],0,'Aegean +'+hours+' h']
    ])
];
const murmansk = [
    ['pressure','0700',0,'+36 h'], ['sea','0800'], ['ice','1400'], ['waves','1430',0,'+24 h'],
    ['schedule','1850'], ['iceberg','2000']
];

const murmanskCoast = [
    ['pressure','0330 1330'], ['forecast','1030'], ['acoustic','1445'], ['waves','2000']
];

const boston = [
    ['test','0230 0745 1400 1720'], ['prelim','0233 0755 1453 2035'],
    ['schedule','0243 1405',0,'1/2'], ['schedule','0254 1420',0,'2/2'], ['notice','0305 1433 1443'],
    ['sat','0351 0951 1503 2151'], ['windSea','0315 1515'],
    ['surface','0325 0402 0925 1002 1525 1723 2125 2202',0,'NEAtlantic'],
    ['surface','0338 0415 0938 1015 1538 1736 2138 2215',0,'NWAtlantic'],
    ['ice','0438 1039 1600 2239'], ['upper','0428 1749',0,'500 hPa'], ['sea','1759'],
    ['warning','0452 1028 1824 2228'], ['pressure','0805 1810',0,'+24 h'],
    ['windSea','0815 1835',0,'+24 h'], ['upper','0825 1855',0,'500 hPa +24 h'],
    ['upper','0835 1905',0,'500 hPa +36 h'],
    ...forecasts(48,'0845 1955','0855 2005','0905 2015','0915 2025'),
    ...forecasts(72,'2045','2055','2105','2115'), ...forecasts(96,'1915','1925','1935','1945')
];
function forecasts(hours,pressure,wind,upper,period) {
    const lead = '+'+hours+' h';
    return [['pressure',pressure,0,lead],['windSea',wind,0,lead],['upper',upper,0,'500 hPa '+lead],['period',period,0,lead]];
}
const kodiak = [
    ['test','0340 0950 1540 2150'], ['ice','0343 1543'], ['surface','0403 0953 1603 2153',24],
    ['pressure','0427 1017 1627 2203',0,'+24 h'], ['pressure','0437 1037 1637 2227',0,'+48 h'],
    ['pressure','0447 1647 2348',0,'+96 h'], ['sea','0456 1656'], ['sat','0506 1117 1706 2307',0,'GOES IR'],
    ['upper','0517 1717',0,'500 hPa'], ['schedule','0527 1727'], ['notice','0548 1748'],
    ['upper','0558 1758',0,'500 hPa +24 h'], ['upper','1138 1808',0,'500 hPa +48 h'],
    ['windSea','1027 2217',0,'+24 h'], ['windSea','1047 2237',0,'+48 h'],
    ['period','1128 2247',0,'+48 h'], ['ice','1057 2257',0,'+120 h'], ['sst','1148'], ['ice','1159',0,'Cook Inlet'],
    ['pressure','2317',0,'+72 h'], ['windSea','2328',0,'+72 h'], ['period','2338',0,'+72 h'],
    ['windSea','2358',0,'+96 h'], ['period','0008',0,'+96 h'], ['upper','0018',0,'500 hPa +96 h']
];
const reyes = [
    ['test','0140 0655 1120 1400 1820 2320'], ['sat','0143 1414 0154 1403 0737 0908 1913 2113',0,'GOES IR'],
    ['sea','0205 1425 0255 1455'], ['pressure','0215 1435',0,'Tropics +48 h'],
    ['windSea','0225 1208',0,'Tropics +48 h'], ['windSea','0235 1218',0,'Tropics +72 h'],
    ['upper','0245 1445',0,'500 hPa'], ['prelim','0305 1505',0,'NEPacific'], ['prelim','0318 1518',0,'NWPacific'],
    ['surface','0331 1531 0919 2124',0,'NEPacific'], ['surface','0344 1544 0932 2137',0,'NWPacific'],
    ['warning','0357 1557 1009 2214'], ['surface','0408 1608 0945 2150',0,'Tropics'],
    ...forecasts(96,'0707 1933','0717 1943','0657 1953','0727 2003'),
    ['pressure','0758 1822',0,'+24 h'], ['windSea','0808 1832',0,'+24 h'], ['upper','0818 1842',0,'500 hPa +24 h'],
    ['sst','1852 1902'], ['windSea','0748 1923'],
    ...forecasts(48,'0828 2013','0838 2023','0848 2033','0858 2043'),
    ['pressure','2053',0,'+72 h'], ['windSea','2103',0,'+72 h'], ['windSea','0959 2204',0,'Tropics +24 h'],
    ['schedule','1124 2324',0,'1/2'], ['schedule','1135 2335',0,'2/2'], ['notice','1146 1157'],
    ['period','1228 2346',0,'Tropics +48 h'], ['period','2356',0,'Tropics +72 h']
];
const orleans = [
    ['test','0000 0600 1200 1800'], ['surface','0005 0605 1205 1805',0,'Tropics W'],
    ['surface','0020 0620 1220 1820',0,'Tropics E'], ['windSea','0035 0725 1235 1925',0,'+24 h'],
    ['windSea','0045 0750 1245 1950',0,'+48 h'], ['windSea','0055 0815 1255 2015',0,'+72 h'],
    ['pressure','0105 0655 1305 1855',0,'+24 h'], ['pressure','0115 0705 1315 1905',0,'+48 h'],
    ['pressure','0125 0715 1325 1915',0,'+72 h'], ['warning','0135 0735 1335 1935'],
    ['period','0150 0825',0,'+72 h'], ['windSea','1350',0,'+36 h'], ['sat','0200 0800 1400 2000',0,'GOES IR'],
    ['sea','0215 0645 0835 1415 1845'], ['notice','0225 1425'], ['marine','0245 0845 1445 2045',20],
    ['period','0635 1835',0,'+48 h'], ['schedule','2025']
];
const honolulu = [
    ['test','0519 1719'], ['cyclone','0535 1042 1735 2242'], ['wind','0555 1154 1755 2354'],
    ['surface','0615 1214 1815 0014'], ['sat','0635 0649 0906 0943 1234 1248 1835 1849 2106 2143 0034 0048',0,'GOES IR'],
    ['pressure','0701 1901',0,'+24 h'], ['pressure','0714 1914 0816 2016',0,'+48 h'], ['pressure','0727 1927',0,'+72 h'],
    ['windSea','0740 1940'], ['windSea','0753 0806 1141 1953 2006 2341',0,'+24 h'],
    ['windSea','0826 1102 2026 2302',0,'+48 h'], ['period','0836 2036',0,'+48/96 h'],
    ['pressure','0846 2046',0,'+96 h'], ['windSea','0856 2056',0,'+96 h'],
    ['surface','0917 1530 2117 0330',0,'NEPacific'], ['surface','0930 1543 2130 0343',0,'NWPacific'],
    ['surface','0954 1556 2154 0356',0,'Tropics'], ['windSea','1008 1450 2208 0250',0,'Tropics +24 h'],
    ['windSea','1115 2315',0,'+72 h'], ['sst','1128 2328'], ['schedule','1300 0100',0,'1/2'],
    ['schedule','1320 0120',0,'2/2'], ['notice','1340 0140'],
    ['pressure','1400 0200',0,'Tropics +24 h'], ['pressure','1410 0210',0,'Tropics +48 h'],
    ['pressure','1420 0220',0,'Tropics +72 h'], ['period','1430 0230',0,'Tropics +48/72 h'],
    ['sea','1440 0240 1520 0320'], ['windSea','1500 0300',0,'Tropics +48 h'], ['windSea','1510 0310',0,'Tropics +72 h']
];

const australia = [
    ['schedule','0015 1215',30], ['notice','0045 0315 1145'],
    ['frequencies','0100 1630',31,'VMC'], ['frequencies','0131 1701',32,'VMW'],
    ['pressure','0203 0900 1200 1515 2330',0,'Australia +36 h'],
    ['surface','0245 0845 1115 1430 2030',0,'Australia'],
    ['swell','0300 0800 1500 1945',0,'Australia +24 h'], ['surface','0400 0830 2000',0,'SPacific'],
    ['pressure','0430 0915 1530',30,'Australia +24…96 h'],
    ['wind','0600 1800',23,'Asia A'], ['wind','0623 1823',22,'Asia B'],
    ['surface','0645 1600',0,'Asia'], ['surface','0730 1030 1915',0,'Indian'],
    ['waves','0745 1930',0,'Australia +24 h'], ['waves','1015 2015',0,'Southern +24 h'],
    ['waves','1100 2215',0,'Southern +36 h'], ['waves','1415 2315',0,'Southern +48 h'],
    ['pressure','1045 2245',0,'SH +48 h'], ['sst','1130',0,'Asia'], ['pressure','1245',0,'Indian +36 h'],
    ['waves','1315',0,'SPacific +48 h'], ['waves','1330',0,'Indian +48 h'],
    ['sst','1345',0,'Pacific'], ['sst','1400',0,'Indian'], ['pressure','2230',0,'Australia +24/48 h'],
    ['pressure','2300',0,'Australia +72/96 h'], ['pressure','2345',0,'Indian +48 h']
];
const tokyo = [
    ['pressure','0000 0630 0940 2200',0,'+48/72 h'], ['pressure','0020',0,'+96 h'], ['pressure','0040',0,'+120 h'],
    ['test','0103 1303'], ['sat','0110 0710 1310 1910'], ['ice','0130 1019',0,'*'],
    ['cyclone','0150 0400 0750 0900 1350 1540 1950 2140',0,'*'],
    ['currents','0210 1420',0,'','25'], ['radio','0229',0,'','','20-21'],
    ['surface','0240 0320 0840 0920 1440 1520 2040 2120'],
    ['sst','0300 1600',0,'','25'], ['schedule','0340'], ['sea','0421 1100 1620',0,'AWPN'],
    ['sea','0440 1119 1719 2320',0,'AWJP'], ['upper','0459 1640',0,'500 hPa'], ['upper','0518 1700',0,'850 hPa'],
    ['upper','0537 1739',0,'500 hPa +24 h'], ['pressure','0548 1040 1930 2300',0,'+24 h'],
    ['waves','0651 1140 2220',0,'FWPN +24 h'], ['waves','0730 1330 2010',0,'FWJP +24 h'],
    ['upper','0809 1810',0,'500 hPa +36 h'], ['pressure','0820 1000 2100 2340',0,'+48 h'],
    ['waves','1220 1850',0,'+12/24/48/72 h'], ['upper','1240 1821',0,'500/700/850 hPa +24 h'],
    ['upper','1251 1832',0,'500/700/850 hPa +36 h']
];
const fish = [
    ['sst','0700',0,'Japan','25'], ['weather','0730',0,'','25']
];
const fishing = [
    ['pressure','0020'], ['schedule','0110',0,'','1'], ['fish','0330 0830'],
    ['cyclone','0440',0,'*'], ['navigation','0930']
];
const saury = ['fish','0800',0,'', '','Aug-Dec'];
const tuna = ['fish','0700',0,'Misaki','13'];
const seoul = [
    ['weather','0000 1200 1500 0600 1800 0214 0814 2014'],
    ['observation','0033 1233 0100 0133 0314 0333 0633 0647 0914 0933 1547 1833 1847 2114 2133 2233'],
    ['schedule','0047 1247'], ['surface','0147 0400 0447 0747 1047 1347 1600 1647 1947 2247'],
    ['cyclone','0200 0800 1400 2000'], ['sst','0828 1530'], ['upper','0500 1700',0,'500 hPa'],
    ['upper','0513 1713',0,'650 hPa'], ['upper','0526 1726',0,'700 hPa'], ['upper','0539 1739',0,'300 hPa'],
    ['windSea','0700 1900',0,'+12 h'], ['windSea','0714 1914',0,'+24 h'], ['windSea','0728 1928',0,'+36 h'],
    ['marine','0846 0900 2046 2100'], ['marine','0947 2147',0,'+168 h']
];
const bangkok = [
    ['test','0050'], ['marine','0100 0400 0700 1000 1300 1700 2300'],
    ['surface','0120 0140 0500 1020 1720 2320'], ['schedule','0200'],
    ['pressure','0300 0720',0,'+24 h'], ['pressure','0320 0740',0,'+48 h'], ['pressure','0340 0800',0,'+72 h'],
    ['upper','0420 0820',0,'850 hPa +24 h'], ['upper','0520',0,'850 hPa'], ['upper','0540',0,'700 hPa'],
    ['upper','0600',0,'500 hPa']
];
const guangzhou = [
    ['schedule','0000'], ['pressure','0025 1225',0,'+24 h'], ['pressure','0050 1250',0,'+48 h'],
    ['pressure','0115 1315',0,'+72 h'], ['marine','0140 1340',0,'FSSS +24 h'],
    ['cyclone','0215 0815 1415 2015',0,'+120 h*'], ['marine','0240 1440',0,'FSSS +48 h'],
    ['marine','0305 1505',0,'FSSS +72 h'], ['windSea','0330 1600',0,'+24 h'], ['surface','0400'],
    ['windSea','0425 1625',0,'+48 h'], ['windSea','0450 1650',0,'+72 h'], ['repeat','0515',0,'*']
];
const kyodo = [
    ['news','0200 0300 0745 1020 1500 1645 2300'], ['currents','0700',0,'','17'],
    ['news','0710',0,'EN','23456'], ['news','0730 2030',0,'','6'], ['news','0940',0,'Sumo'],
    ['news','1000',0,'','7'], ['navigation','1130'], ['news','1200',0,'EN','123456'], ['news','1400',0,'','123456']
];
const valparaiso = [
    ['test','1100'], ['surface','1115 1915 2215'], ['sat','1130 1645 1930 2325'],
    ['pressure','1630',0,'+24 h'], ['pressure','2200',0,'+36 h'], ['wind','2230'], ['pressure','2310',0,'+48 h']
];
const puntaArenas = [
    ['test','1550'],
    ['pressure','1605',0,'+12 h'], ['sat','1620 1745 2020 0405'], ['surface','1730 2255'],
    ['waves','2005'], ['pressure','2240',0,'+36 h'], ['wind','2310'], ['pressure','0350',0,'+48 h']
];
const shanghai = [
    ['schedule','0000'], ['marine','0025',0,'+24 h'], ['marine','0050',0,'+48 h'], ['marine','0115',0,'+72 h'],
    ['sat','0140 0640',0,'IR'], ['cyclone','0230 0845 1425 2025',0,'*'],
    ['upper','0255',0,'500 hPa +24 h'], ['upper','0320',0,'500 hPa +48 h'], ['upper','0345',0,'500 hPa +72 h'],
    ['waves','0410',0,'+24 h'], ['waves','0435',0,'+48 h'], ['waves','0500',0,'+72 h'],
    ['currents','0525',0,'+24 h'], ['currents','0550',0,'+48 h'], ['currents','0615',0,'+72 h'],
    ['surface','0730'], ['pressure','0755',0,'+24 h'], ['pressure','0820',0,'+48 h']
];
const plans = {
    XSG:[shanghai,25], 'St.Peterburg':[[['ice','1300',25,'Baltic']],25],
    DWD:[dwd,11], GYA:[northwood,12], SVJ4:[athens,12], RBW:[murmansk,25],
    'RBW-6328.5':[murmanskCoast,25], 'RBW-8444':[murmanskCoast,25],
    NOJ:[kodiak,20], NMF:[boston,14], NMC:[reyes,14], NMG:[orleans,20], KVM70:[honolulu,20],
    VMC:[australia,15], VMW:[australia,15],
    'VMC-11030':[[...australia,['surface','0000',0,'Indian'],['surface','0345',0,'Australia'],
        ['pressure','0500',30,'Australia +24…96 h']],15],
    JMH:[tokyo,20], HLL2:[seoul,14], HSW64:[bangkok,20], XSQ:[guangzhou,25], JJC:[kyodo,30],
    'JFX-4274':[[...fish,['notice','1100']],15],
    'JFX-8658':[[...fishing,['pressure','0400'],['notice','1100 1800'],['navigation','2200'],['marine','2240']],15],
    'JFX-13074':[[...fishing,...fish,saury],15],
    'JFX-16907.5':[[['surface','0310'],['pressure','0400'],['notice','0610'],tuna,saury,['navigation','1030']],15],
    'JFX-22559.6':[[tuna],15],
    'VCO-4416':[[['ice','2200',0,'St. Lawrence'],['ice','2331',0,'Newfoundland']],21],
    'VCO-6915.1':[[['ice','1121',0,'St. Lawrence'],['ice','1142',0,'Newfoundland'],['iceberg','1741']],21],
    Pevek:[[['ice','0530 1130 1430',120]],120],
    CBV:[valparaiso,15], CBM:[puntaArenas,15]
};


// Pro Funkkanal nur die fuer diese Frequenz veroeffentlichten Karten.
// Manche Plaene geben am Ende des Sendefensters den LETZTEN START an.
export function faxPlan(call,assigned,window={}) {
    const group = /^(DWD|DDH3|DDK3|DDK6)$/.test(call) ? 'DWD' :
        /^JMH[24]?$/.test(call) ? 'JMH' : call || (Number(assigned)===148 ? 'Pevek' : '');
    const entry = plans[group+'-'+assigned] ?? plans[group];
    if (!entry) return;
    const [products,limit] = entry;
    const {start:from,end:to} = window;
    const lastStart = ['VCO','NMC','NMF','NMG','KVM70'].includes(call);
    const slots = [];
    for (const [type,times,duration,detail='',days='',calendar] of products) {
        for (const time of times.split(' ')) {
            const start = Number(time.slice(0,2))*60+Number(time.slice(2));
            if (from!=null && !(lastStart && start===to) &&
                !(from<to ? start>=from && start<to : start>=from || start<to)) continue;
            slots.push({start,type,detail,days,calendar,duration:duration || limit});
        }
    }
    slots.sort((a,b)=>a.start-b.start);
    for (let i=0;i<slots.length;i++) {
        const slot = slots[i], end = slots[i+1]?.start ?? 1440+slots[0].start;
        slot.duration = Math.min(slot.duration,end-slot.start);
    }
    return slots.length ? slots : undefined;
}

const dayMs = 86400000;
function valid(slot,date) {
    if (slot.days && !slot.days.includes(String(date.getUTCDay() || 7))) return false;
    if (slot.calendar==='Aug-Dec') return date.getUTCMonth()>=7;
    if (slot.calendar==='20-21') return [20,21].includes(date.getUTCDate());
    return true;
}

// Nur im Erklaerungsfenster auch nach dem naechsten Termin suchen.
// Datumswechsel und Ausstrahlungen bis nach Mitternacht in UTC berechnen.
export function faxProgram(slots,date,activeOnly=false) {
    const minute = date.getUTCHours()*60+date.getUTCMinutes();
    let current;
    for (let day=-1;day<=(activeOnly?0:7);day++) {
        if (day===-1 && minute>=120) continue;
        const utc = day===0 ? date : new Date(date.getTime()+day*dayMs);
        for (const slot of slots) {
            const age = minute-day*1440-slot.start;
            if (age<0 && activeOnly) break;
            if (age>=slot.duration || !valid(slot,utc)) continue;
            if (age<0) return {current,next:slot,day};
            current = slot;
        }
    }
    return {current};
}
