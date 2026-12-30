// Beide Hinweise verwenden nur Textknoten, auch bei empfangenem Markup.
export function showFlightTip(tip,text,previous) {
    if (previous?.text===text) return previous;
    const [summary,...reports]=text.split('\n\n');
    if (!reports.length) {
        tip.textContent=text;
        return {text};
    }
    const doc=tip.ownerDocument;
    const list=previous?.list ?? doc.createElement('div');
    const follow=!previous?.list || list.scrollHeight-list.clientHeight-list.scrollTop<4;
    const top=list.scrollTop;
    if (!previous?.list) {
        tip.textContent='';
        list.className='flight-reports';
        tip.append(doc.createElement('div'),list);
    }
    tip.firstElementChild.textContent=summary;
    const blocks=reports.map(report=>{
        const block=doc.createElement('div'), head=doc.createElement('strong');
        const i=report.indexOf('\n');
        head.textContent=report.slice(0,i);
        block.append(head,report.slice(i));
        return block;
    });
    list.replaceChildren(...blocks);
    list.scrollTop=follow ? list.scrollHeight : top;
    return {text,list};
}

// Der Zeiger bleibt auf dem Flugzeug bzw. der Tabellenzeile, nicht auf dem Hinweis.
export function scrollReports(list,event) {
    if (!list || event.ctrlKey || !event.deltaY || list.scrollHeight<=list.clientHeight) return false;
    list.scrollTop+=event.deltaY*(event.deltaMode===1 ? 18 : event.deltaMode===2 ? list.clientHeight : 1);
    event.preventDefault();
    event.stopPropagation();
    return true;
}
