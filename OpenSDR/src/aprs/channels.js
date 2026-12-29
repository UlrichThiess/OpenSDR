// Abstimmfrequenzen in kHz. Auf KW liegt die Tonmitte bei 1700 Hz.
// FM-Paketfunk auf 10 m arbeitet wie auf UKW mit 1200 Bd.
export const aprsChannels = [
    [7032.6,'USB','40 m'], [10147.6,'USB','30 m'], [14103,'LSB','20 m'],
    [18102,'LSB','17 m'], [21117,'LSB','15 m'], [29250,'NBFM','10 m'],
    [144390,'NBFM','US · CA · MX · CL · CO · ID · MY · SG · TH'],
    [144575,'NBFM','NZ'], [144620,'NBFM','KR'], [144640,'NBFM','CN · TW · HK'],
    [144660,'NBFM','JP'], [144800,'NBFM','Europa · ZA'],
    [144930,'NBFM','AR · UY · PY · PA'], [145175,'NBFM','AU'],
    [145570,'NBFM','BR'], [145825,'NBFM','ISS · ARISS'], [432500,'NBFM','70 cm']
].map(([khz,scheme,area])=>{
    const fm = scheme==='NBFM';
    const format = 'APRS · '+(fm ? 'FM · 1200 Bd' : scheme+' · 300 Bd')+' · AX.25';
    const station = 'APRS · '+area;
    return {khz,scheme,mode:'APRS',language:'APRS',station,alias:station,aliases:'Automatic Packet Reporting System AFSK '+format,
        local:true,band:'local',country:'',format,width:fm ? 12500 : 3000};
});

export function aprsScheme(hz) {
    if (!hz || hz >= 28e6) return 'NBFM';
    return aprsChannels.find(r=>Math.abs(hz-r.khz*1000)<=3000)?.scheme || 'USB';
}
export const aprsWidth = hz => aprsScheme(hz)==='NBFM' ? 12500 : 3000;
export const aprsBaud = hz => aprsScheme(hz)==='NBFM' ? 1200 : 300;
