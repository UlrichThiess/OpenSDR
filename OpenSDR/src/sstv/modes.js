// Analoge SSTV-Verfahren nach der Dayton-Spezifikation (Quellen in BANDPLAN.md).
// Zeiten in ms relativ zur fallenden Flanke des 1200-Hz-Synchronimpulses.
const martin = (vis, name, scan) => ({
    vis, name, family:'martin', width:320, height:256, sync:4.862, scan,
    period:4.862 + 4*.572 + 3*scan
});
const scottie = (vis, name, scan) => ({
    vis, name, family:'scottie', width:320, height:256, sync:9, scan,
    period:13.5 + 3*scan
});
const pd = (vis, name, width, height, scan) => ({
    vis, name, family:'pd', width, height, sync:20, scan, period:22.08 + 4*scan
});
export const sstvModes = [
    martin(44,'Martin M1',146.432), martin(40,'Martin M2',73.216),
    scottie(60,'Scottie S1',138.24), scottie(56,'Scottie S2',88.064), scottie(76,'Scottie DX',345.6),
    {vis:8, name:'Robot 36', family:'robot', width:320, height:240, sync:9, scan:88, period:150},
    {vis:12, name:'Robot 72', family:'robot', width:320, height:240, sync:9, scan:138, period:300},
    pd(93,'PD50',320,256,91.52), pd(99,'PD90',320,256,170.24),
    pd(95,'PD120',640,496,121.6), pd(98,'PD160',512,400,195.584),
    pd(96,'PD180',640,496,183.04), pd(97,'PD240',640,496,244.48),
    pd(94,'PD290',800,616,228.8)
];
