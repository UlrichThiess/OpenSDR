import test from 'node:test';
import assert from 'node:assert/strict';
import { locatorAt, locatorBounds, locatorCenter } from '../src/locator.js';
import { mapView, zoomAt } from '../src/muf-map.js';
import { drawLocatorGrid, drawLocatorLabels, locatorLevel, locatorZoomLimit } from '../src/muf-locators.js';
import { drawMufPaths } from '../src/muf-ui.js';

const home = locatorCenter('JN37SV');

test('Maidenhead von Suedwesten nach Nordosten, einschliesslich Feldgrenzen und Pole', () => {
    for (const code of ['JN37','JN37SV','JN37SV55','AA00AA00','RR99XX99','FM18LV','QF56OC']) {
        const [lon,lat] = locatorBounds(code);
        for (const point of [{lat,lon},locatorCenter(code)]) {
            for (let length=2; length<=code.length; length+=2) {
                assert.equal(locatorAt(point,length),code.slice(0,length));
            }
        }
    }
    assert.equal(locatorAt({lat:0,lon:0},8),'JJ00AA00');
    assert.equal(locatorAt({lat:-90,lon:-180},8),'AA00AA00');
    assert.equal(locatorAt({lat:90,lon:180},8),'AR09AX09');
    assert.equal(locatorAt({lat:90,lon:179.99999},8),'RR99XX99');
    assert.equal(locatorAt({lat:91,lon:0}),'');
});

test('Raster verfeinert sich in beide Zoomrichtungen am Mausanker und bleibt abschaltbar', () => {
    for (const [width,height] of [[960,480],[320,210]]) {
        const start = mapView(width,height,home);
        const x = width*.74, y = height*.38, anchor = start.location(x,y);
        const medium = zoomAt(start,x,y,24,true);
        const fine = zoomAt(medium,x,y,1000,true);
        const coarse = zoomAt(fine,x,y,1/fine.zoom,true);
        assert.deepEqual([start,medium,fine,coarse].map(view=>locatorLevel(view).length),[2,4,6,2]);
        assert.equal(fine.zoom,locatorZoomLimit(start));
        for (const view of [medium,fine,coarse]) {
            const [px,py] = view.project(anchor.lat,anchor.lon);
            assert.ok(Math.abs(px-x)<1e-6 && Math.abs(py-y)<1e-6);
        }
        assert.equal(zoomAt(fine,x,y,1.1,false).zoom,fine.zoom);
        assert.equal(zoomAt(fine,x,y,.5,false).zoom,fine.zoom/2);
        assert.equal(zoomAt(start,x,y,24,false).zoom,24);
        assert.equal(zoomAt(start,x,y,1e5,false).zoom,fine.zoom);
    }
});

function labels(view, pins = []) {
    const texts = [];
    const ctx = {
        beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, strokeText() {},
        fillText(code,x,y) { texts.push({code,x,y}); }
    };
    const grid = drawLocatorGrid(ctx,view);
    drawLocatorLabels(ctx,view,grid,pins);
    return texts;
}

test('Beschriftungen bleiben beim Verschieben in ihren Zellen und wechseln an der Datumsgrenze von R auf A', () => {
    for (const zoom of [1,11,330]) {
        const view = mapView(960,480,{lat:0,lon:179.99},zoom);
        const cells = labels(view);
        assert.ok(cells.length > 10 && cells.length < 700);
        assert.ok(cells.some(p=>p.code.startsWith('R')) && cells.some(p=>p.code.startsWith('A')));
        for (const {code,x,y} of cells) {
            assert.equal(code.length,locatorLevel(view).length);
            assert.equal(code,locatorAt(view.location(x,y),code.length));
            assert.ok(x>=0 && x<=view.width && y>=0 && y<=view.height);
        }
    }
});

test('Der Standort bleibt sichtbar und der Locator weicht innerhalb seines Kleinfeldes aus', () => {
    const view = mapView(960,480,home,490);
    const pin = { x:480, y:240, r:10 };
    const text = labels(view,[pin]).find(p=>p.code==='JN37SV');
    assert.ok(text && Math.abs(text.y-pin.y)>=16);
    assert.equal(locatorAt(view.location(text.x,text.y)),text.code);
});

test('Am Mauszeiger steht nur bei aktivem Raster der naechstfeinere Locator, auch ohne Heimatstandort', () => {
    const ctx = { clearRect() {} }, cursor = { x:480, y:240 };
    for (const [zoom,expected] of [[1,'JN37'],[12,'JN37SV'],[300,'JN37SV55']]) {
        const view = mapView(960,480,home,zoom);
        const [x,y] = view.project(home.lat,home.lon);
        assert.equal(drawMufPaths(ctx,view,null,{x,y},true),expected);
        assert.equal(drawMufPaths(ctx,view,null,cursor,false),'');
        assert.equal(drawMufPaths(ctx,view,null,null,true),'');
    }
});
