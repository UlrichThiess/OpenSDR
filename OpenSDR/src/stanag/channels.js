// Abstimmfrequenzen in kHz. Nur dokumentierte Klartextanteile, keine
// Schiffskanaele oder reinen Flottenrundsprueche. Quellen in BANDPLAN.md.
// Bei ISB zaehlt nur das Seitenband, auf dem die offene Kennung lief.
const channels = [
    // Franzoesisches Kuestennetz. Kennungen der Testschleifen verwenden.
    ['FUE','FR','Brest',[2789,4295,6348]],
    ['FUO','FR','Toulon',[2608.4]],
    ['FUG','FR','Saissac',[8453,12666.5]],
    ['6WW','SN','Rufisque · Dakar',[12857,16951.5]],
    ['FUF','MQ','Fort-de-France',[4232,8478.5,13031.2,16961.5]],
    ['FUJ','NC','Nouméa',[4271,8646,16957.8,22461.2],'5E1'],
    ['FUM','PF','Papeete',[6462,8625,12664.5,16959.2]],
    ['FUV','DJ','Djibouti',[8568,13042.5,16904.9,22447]],
    ['FUX','RE','La Réunion',[4334,8475.5,12691.5,16915]],
    // Weitere beobachtete Kennungen und Verfuegbarkeitsmeldungen (CARB).
    ['FUG','FR','Saissac',[17188],'5N1','Test'],
    ['6WW','SN','Rufisque · Dakar',[17991],'5N1','Test'],
    ['FUV','DJ','Djibouti',[8447],'5N1','Test'],
    ['FUX','RE','Le Port',[22583],'5N1','Test'],
    ['TBB','TR','Ankara',[2391,2782,3386.5,5155,6243,7746.5],'5N1','CARB'],
    ['IDR','IT','Roma',[5800,6316.2],'5N1','CARB'],
    ['IDR','IT','Isola di San Pietro',[22308.7],'5N1','CARB'],
    ['IDR / IGJ','IT','Roma · Augusta',[2804.2,4225.2,6331.7,8149.2],'5N1','CARB'],
    ['IDR','IT','Italia',[4430.2,6245.2,8316.2],'5N1','CARB'],
    ['NSS','IT','Napoli · Roma',[6218.2],'5N1','CARB'],
    ['IDN','IT','Napoli',[2055.2,6128.2,6210.2,8123.2,16448.1],'5N1','CARB'],
    ['EBA','ES','Madrid',[4261.2],'5N1','CARB'],
    ['CTA','PT','Palhais',[6459.5],'5N1','CARB'],
    ['CTA','PT','Lisboa',[4306],'5N1','CARB'],
    ['CTP','PT','Lisboa',[14388.2],'5N1','CARB'],
    ['CTA','PT','São Miguel · Açores',[2601,4262,12235,12375,17005,17008],'5N1','CARB','LSB'],
    ['CTA','PT','Monsanto',[2572.5,8488.1,8701,12704.5,12735,17127.2],'5N1','CARB','LSB'],
    ['CTA','PT','Portugal',[5342,8510,13068.5,19743,25153.2],'5N1','CARB','LSB'],
    // Zeitweise beobachtete Test- und Textsendungen, keine festen Sendezeiten.
    ['HFGCS','GB','Barford St John',[4745,11175,15016],'5N1','Test', 'USB',75],
    ['HFGCS','IO','Diego Garcia',[18027],'5N1','Test','USB',300],
    ['HFGCS','IO','Diego Garcia',[21334],'5N1','Test','USB',75],
    ['EBO','ES','España',[10500],'8N1','Test'],
    ['ZRH','ZA','South Africa',[8580],'ASCII','NAVAREA','USB',300],
    ['HYDROSAN','ZA','South Africa',[8603],'ASCII','NAVAREA','USB',300]
];

export const stanagWidth=3300;
export const stanagChannels=channels.flatMap(([call,country,site,frequencies,frame='5N1',service='Test',side='USB',rate=600])=>
    frequencies.map(khz=>({call,country,site,khz,frame,service,side,rate,hz:Math.round(khz*1000)}))
).sort((a,b)=>a.hz-b.hz);
const lower=stanagChannels.filter(c=>c.side==='LSB').map(c=>c.hz);
// Bei Feinabstimmung die Seite innerhalb des AFC-Bereichs beibehalten.
export const stanagScheme=hz=>lower.some(f=>Math.abs(hz-f)<=125) ? 'LSB' : 'USB';
