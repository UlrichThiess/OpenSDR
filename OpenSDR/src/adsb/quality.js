// Alle gueltigen Messwerte eines 5-s-Fensters gleich gewichten, unabhaengig
// von der Anzahl der Meldungen je I/Q-Block. Speicherbedarf ist konstant.
export class SymbolQuality {
    buckets=new Array(10);
    add(value,now) {
        if (!Number.isFinite(value) || value<0 || value>100) return;
        const tick=Math.floor(now/500), index=tick%this.buckets.length;
        if (this.buckets[index]?.tick!==tick) this.buckets[index]={tick,count:0,total:0};
        const bucket=this.buckets[index];
        bucket.total+=value;
        bucket.count++;
    }
    read(now) {
        const tick=Math.floor(now/500);
        let count=0,total=0;
        for (const b of this.buckets) {
            if (b && b.tick<=tick && tick-b.tick<this.buckets.length) {
                count+=b.count;
                total+=b.total;
            }
        }
        return {count,percent:count ? Math.round(total/count) : null};
    }
}
