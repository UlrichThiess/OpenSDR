import test from 'node:test';
import assert from 'node:assert/strict';
import { DvbVideo } from '../src/dvb/video.js';

function setup({ cost2d=2, costGL=0.5, renderer='Intel', unavailable=false, error=0 }={}) {
    let now=0, contexts=0, check=0, lost;
    const painted=[], uploads=[];
    const canvas={hidden:false,getContext:()=>({
        clearRect(){}, drawImage(frame){ now+=cost2d; painted.push(frame); }
    })};
    const gl={
        NO_ERROR:0,getExtension:()=>null,getParameter:()=>renderer,
        createProgram:()=>({}),createShader:()=>({}),shaderSource(){},compileShader(){},attachShader(){},
        deleteShader(){},linkProgram(){},getProgramParameter:()=>true,useProgram(){},
        createTexture:()=>({}),bindTexture(){},texParameteri(){},viewport(){},
        texImage2D(...args){ uploads.push(args.at(-1)); now+=costGL; },
        drawArrays(){},getError(){ check++; return error; }
    };
    const surface={hidden:true,addEventListener(name,fn){ if (name==='webglcontextlost') lost=fn; },
        getContext(name,options) {
            assert.equal(name,'webgl2');
            assert.equal(options.failIfMajorPerformanceCaveat,true);
            contexts++;
            return unavailable ? null : gl;
        }};
    const video=new DvbVideo(canvas,surface,()=>now);
    const frame={displayWidth:1920,displayHeight:1080,format:'NV12'};
    const draw=(n,source=frame)=>{for(let i=0;i<n;i++) video.draw(source);};
    return {video,draw,canvas,surface,frame,gl,painted,uploads,lose:()=>lost(),contexts:()=>contexts,checks:()=>check};
}

test('Schnelle Canvas-Ausgabe erzeugt keinen WebGL-Kontext',()=>{
    const f=setup({cost2d:0.4});
    f.draw(150);
    assert.equal(f.contexts(),0);
    assert.equal(f.painted.length,150);
    assert.equal(f.video.renderer,'Canvas 2D');
});

test('WebGL uebernimmt nur bei deutlichem Vorteil, ohne doppelte Bildausgabe',()=>{
    for (const [costGL,fast] of [[0.5,true],[1.9,false],[3,false]]) {
        const f=setup({costGL});
        f.draw(28);
        assert.equal(f.video.renderer,'Canvas 2D');
        f.draw(1);
        assert.equal(f.video.renderer,'WebGL 2');
        f.draw(51);
        assert.equal(f.canvas.hidden,fast);
        assert.equal(f.surface.hidden,!fast);
        assert.equal(f.video.renderer,fast?'WebGL 2':'Canvas 2D');
        assert.equal(f.painted.length+f.uploads.length,80);
        assert.equal(f.uploads[0],f.frame);
        assert.equal(f.checks(),1);
        assert.equal(f.surface.width,1920);
        f.video.clear();
        assert.equal(f.surface.hidden,true);
        const before=f.uploads.length;
        f.draw(1);
        assert.equal(f.uploads.length-before,Number(fast));
        assert.equal(f.contexts(),1);
    }
});

test('Andere Bildgroesse erhaelt einen eigenen Vergleich und den passenden Viewport',()=>{
    const f=setup();
    f.draw(80);
    const frame={...f.frame,displayWidth:1280,displayHeight:720};
    f.draw(1,frame);
    assert.equal(f.canvas.hidden,false);
    assert.equal(f.canvas.width,1280);
    f.draw(79,frame);
    assert.equal(f.surface.height,720);
    assert.equal(f.checks(),2);
    assert.equal(f.contexts(),1);
});

test('Kein WebGL, Softwaretreiber und ungueltiger Upload fallen auf Canvas zurueck',()=>{
    for (const options of [{unavailable:true},{renderer:'SwiftShader'},{error:1282}]) {
        const f=setup(options);
        f.draw(80);
        assert.equal(f.contexts(),1);
        assert.equal(f.painted.length,80);
        assert.equal(f.surface.hidden,true);
    }
});

test('Kontextverlust oder Ausnahme beim Upload verhindert keine weiteren Bilder',t=>{
    t.mock.method(console,'warn',()=>{});
    for (const failure of ['lost','throw']) {
        const f=setup();
        f.draw(70);
        if (failure==='lost') f.lose();
        else f.gl.texImage2D=()=>{throw new Error('upload');};
        const before=f.painted.length;
        f.draw(4);
        assert.equal(f.painted.length-before,4);
        assert.equal(f.video.renderer,'Canvas 2D');
        assert.equal(f.canvas.hidden,false);
    }
});
