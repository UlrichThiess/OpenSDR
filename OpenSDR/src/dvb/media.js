// Decoder fuer unverschluesselte Programme. MPEG-2 lokal, AVC/HEVC und AAC ueber WebCodecs.
import { decoder as createAc3 } from '../../third_party/decode-eac3/decode-eac3.js';
import { Latm } from './latm.js';
import videoWasm from './video-wasm.js';

const aacRates = [96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000];
const binary = data => Uint8Array.from(atob(data), c => c.charCodeAt(0));
let videoModule;
export class Mpeg2 {
    constructor() {
        videoModule ??= new WebAssembly.Module(binary(videoWasm));
        const core = this.core = new WebAssembly.Instance(videoModule, { wasi_snapshot_preview1: {
            random_get(p,n) { crypto.getRandomValues(new Uint8Array(core.memory.buffer,p,n)); return 0; }
        } }).exports;
        core._initialize();
        this.input = core.init();
    }
    feed(data, output) {
        const { core, input } = this;
        if (!input || data.length > 4194304) throw Error('MPEG-2');
        new Uint8Array(core.memory.buffer,input,data.length).set(data);
        for (let n = 0; n < 64; n++) {
            const ptr = core.feed(n ? 0 : data.length);
            if (!ptr) return;
            if (ptr < 0) throw Error('MPEG-2');
            const buffer = core.memory.buffer;
            const [y,u,v,w,h,width,height,pw,ph] = new Uint32Array(buffer,ptr,9);
            if (!w || !h || w > 1920 || h > 1152 || width > w || height > h) throw Error('MPEG-2');
            const size = w*h, pixels = new Uint8Array(size*1.5);
            pixels.set(new Uint8Array(buffer,y,size));
            pixels.set(new Uint8Array(buffer,u,size/4),size);
            pixels.set(new Uint8Array(buffer,v,size/4),size+size/4);
            const dw = ph && pw ? Math.round(width*pw/ph) : width;
            output(pixels,{ format:'I420', codedWidth:w, codedHeight:h, visibleRect:{ x:0,y:0,width,height },
                displayWidth: dw > 0 && dw <= 4096 ? dw : width, displayHeight:height });
        }
        throw Error('MPEG-2');
    }
}

export async function mp2Module(encoded) {
    const raw = new Blob([binary(encoded)]).stream().pipeThrough(new DecompressionStream('gzip'));
    return WebAssembly.compile(await new Response(raw).arrayBuffer());
}

// 3sat liefert bei 50 Hz etwa 100 Bilder vor dem zugehoerigen Ton.
// Reserve fuer Tonpuffer, unregelmaessige TI-Bloecke und Schluesselbilder.
// Komprimierte Daten begrenzen, unabhaengig von Hardware-Bildpuffern.
const maxChunks = 256, maxBytes = 24 * 1024 * 1024;
const maxPictures = 6, maxRequests = 8;

export class Media {
    constructor(send, mp2, faad, stream) {
        this.faad = faad; this.send = send; this.mp2 = mp2; this.tail = new Uint8Array(0);
        this.stream = stream;
        this.queue = [];
        this.inFlight = new Map();
        this.rasl = new WeakSet();
        this.entryKeys = new WeakSet();
        this.outstanding = this.queueBytes = 0;
        this.metricsStart = performance.now();
        this.busyMs = this.dropped = this.skipped = this.overflows = this.failures = this.submitted = 0;
        this.peakRequests = this.peakChunks = 0;
    }
    videoGap() {
        // Nach einem verlorenen HEVC-Paket fehlen Referenzbilder.
        // Der Audiodecoder und der intakte Vorlauf bleiben erhalten.
        if (this.videoCodec === 'HEVC') this.needKey = true;
    }
    discontinuity() {
        // Intakte Bilder vor der Luecke weiter abspielen. Danach erst an
        // einem unabhaengig dekodierbaren Bild wieder einsetzen.
        this.needKey = true;
        this.tail = new Uint8Array(0);
        this.latm = this.mp = this.mpeg = this.mpegTimes = null;
        this.soundTime = this.dolbyTime = this.lastTime = null;
        this.ac3?.free(); this.ac3 = null;
        if (this.pendingAudio) this.pendingAudio.length = 0;
        if (this.audio && this.audio.state !== 'closed') this.audio.close();
        this.audio = this.asc = null;
    }
    activity(now = performance.now()) {
        const requests = this.video?.decodeQueueSize || 0;
        if (this.busySince != null) this.busyMs += now - this.busySince;
        this.busySince = requests ? now : null;
        this.peakRequests = Math.max(this.peakRequests, requests);
    }
    statistics() {
        const now = performance.now();
        this.activity(now);
        const metrics = {
            compressedFrames:this.queue.length, compressedBytes:this.queueBytes, peakCompressedFrames:this.peakChunks,
            decoderQueue:this.video?.decodeQueueSize || 0, peakDecoderQueue:this.peakRequests,
            decoderBusyPct:100*this.busyMs/Math.max(.001,now-this.metricsStart),
            outstandingFrames:this.outstanding, waitingForKey:this.needKey ? 1 : 0
        };
        const counts = { submitted:this.submitted, compressedDiscarded:this.dropped, waitingKeyDiscarded:this.skipped,
            decoderErrors:this.failures, compressedOverflows:this.overflows };
        this.metricsStart = now;
        this.peakRequests = this.video?.decodeQueueSize || 0;
        this.peakChunks = this.queue.length;
        this.busyMs = this.dropped = this.skipped = this.overflows = this.failures = this.submitted = 0;
        return { metrics, counts };
    }
    discard(n) {
        this.dropped += n;
        for (const chunk of this.queue.splice(0,n)) this.queueBytes -= chunk.byteLength || 0;
    }
    openVideo(codec) {
        this.videoCodec = codec;
        this.firstKey = true;
        const decoder = this.video = new VideoDecoder({
            output: frame => {
                if (this.video !== decoder) { frame.close(); return; }
                this.videoErrors = 0;
                this.picture(frame);
            },
            error: error => {
                if (!this.closed && this.video === decoder) this.videoFailure(error);
            }
        });
        decoder.ondequeue = () => {
            if (this.video === decoder) { this.activity(); this.drain(); }
        };
        decoder.configure({ codec:this.profile || (codec === 'H.264' ? 'avc1.4d4028' : 'hev1.1.6.L123.B0'), optimizeForLatency:true });
    }
    videoFailure(error) {
        this.failures++;
        this.inFlight.clear();
        const old = this.video;
        this.video = null;
        if (old && old.state !== 'closed') old.close();
        this.activity();
        this.videoErrors = (this.videoErrors || 0) + 1;
        const terminal = error?.name === 'NotSupportedError' || this.videoErrors >= 3;
        // Der Vorlauf kann mehrere vollstaendige Bildgruppen enthalten.
        // Nur bis zum ersten noch nicht eingereichten Schluesselbild verwerfen.
        const restart = terminal ? -1 : this.queue.findIndex(chunk => chunk.type === 'key');
        const discarded = restart < 0 ? this.queue.length : restart;
        this.discard(discarded);
        if (this.stream != null) this.send({ videoError:{
            name:error?.name || 'Error', discarded, retained:this.queue.length, terminal
        }, sentAt:performance.timeOrigin+performance.now() });
        if (terminal) return this.fail(this.videoCodec);
        if (restart < 0) { this.needKey = true; return; }
        // Eine spaetere Empfangsluecke am Ende der Queue bleibt wirksam.
        // Noch angezeigte Frames werden wie bisher vom Hauptthread freigegeben.
        try { this.openVideo(this.videoCodec); }
        catch { this.discard(this.queue.length); this.fail(this.videoCodec); return; }
        this.drain();
    }
    close() {
        this.closed = true;
        this.queue.length = this.queueBytes = 0;
        this.inFlight.clear();
        this.ac3?.free();
        this.pendingAudio=null;
        for (const decoder of [this.video,this.audio]) if (decoder && decoder.state !== 'closed') decoder.close();
    }
    fail(codec) {
        if (this.closed || this.failed?.has(codec)) return;
        this.failed ??= new Set(); this.failed.add(codec); this.send({ unsupported: codec });
    }
    picture(frame) {
        if (this.closed) { frame.close(); return; }
        if (this.video && this.stream != null) {
            this.outstanding++;
            const started = this.inFlight.get(frame.timestamp);
            this.inFlight.delete(frame.timestamp);
            this.send({ frame, stream:this.stream,
                decodeLatencyMs:started == null ? undefined : performance.now()-started }, [frame]);
        } else this.send({ frame }, [frame]);
    }
    presented() {
        if (this.outstanding) this.outstanding--;
        this.drain();
    }
    drain() {
        // Video kommt oft Sekunden vor dem Ton. Den Vorlauf komprimiert
        // puffern, damit nur wenige Hardware-Bildpuffer gleichzeitig belegt sind.
        if (this.closed || !this.video) return;
        try {
            while (this.queue.length && this.outstanding < maxPictures && (this.video.decodeQueueSize ?? 0) < maxRequests) {
                const chunk = this.queue.shift();
                this.queueBytes -= chunk.byteLength || 0;
                // Nach dem Einstieg an einem CRA benoetigen die zeitlich
                // davor liegenden RASL-Bilder Referenzen aus der alten GOP.
                // Erst beim Einreichen entscheiden, auch nach asynchronem Fehler.
                if (chunk.type === 'key') {
                    this.skipRasl = this.firstKey || this.entryKeys.has(chunk);
                    this.firstKey = false;
                } else if (this.skipRasl && this.rasl.has(chunk)) {
                    this.skipped++;
                    continue;
                }
                // Einige Decoder unterdruecken Bilder ohne Rueckmeldung.
                // Nur die letzten Einreichungszeiten halten, keine Bilddaten.
                if (this.inFlight.size >= 64) this.inFlight.delete(this.inFlight.keys().next().value);
                this.inFlight.set(chunk.timestamp,performance.now());
                this.video.decode(chunk);
                this.submitted++;
                this.activity();
            }
        } catch (error) {
            this.videoFailure(error);
        }
    }
    push(codec, bytes, pts) {
        if (this.closed || this.failed?.has(codec)) return;
        const time = pts == null ? null : Math.round(pts*100/9);
        try {
            if (codec === 'E-AC-3' || codec === 'AC-3') {
                if (this.ac3) return this.dolby(bytes,time);
                // Nur bei Bedarf initialisieren und die ersten PES aufbewahren.
                if (!this.pendingAudio) {
                    this.pendingAudio=[];
                    this.audioReady=createAc3().then(decoder=>{
                        if (this.closed) { decoder.free(); return; }
                        this.ac3=decoder;
                        for (const packet of this.pendingAudio) this.dolby(packet.bytes,packet.time);
                        this.pendingAudio=null;
                    }).catch(error=>{
                        this.pendingAudio=null;
                        if (!this.closed) {
                            console.error('DVB',codec,error);
                            this.fail(codec);
                        }
                    });
                }
                if (this.pendingAudio.length<16) this.pendingAudio.push({bytes,time});
                return;
            }
            if (codec === 'AAC-LATM') {
                this.latm ??= new Latm(this.faad, ({pcm,rate}) => {
                    this.send({pcm,rate,timestamp:Math.round(this.latmTime)},[pcm.buffer]);
                    this.latmTime += pcm.length*5e5/rate;
                }, (asc,frame) => {
                    const index=((asc[0]&7)<<1) | (asc[1]>>7), rate=aacRates[index];
                    const key=asc.join(',');
                    if (this.audio && this.asc!==key) { this.audio.close(); this.audio=null; }
                    this.asc=key;
                    this.aac(codec,frame,Math.round(this.latmTime),{codec:'mp4a.40.'+(asc[0]>>3),sampleRate:rate,
                        numberOfChannels:(asc[1]>>3)&15,description:asc});
                    this.latmTime+=1024e6/rate;
                });
                this.latmTime=time ?? this.latmTime ?? 0;
                return this.latm.push(bytes);
            }
            if (codec === 'MP2' || codec === 'AAC') return this.sound(codec, bytes, time);
            const timestamp = time ?? (this.lastTime || 0)+40000;
            this.lastTime = timestamp;
            if (codec === 'MPEG-2') {
                this.mpeg ??= new Mpeg2();
                // libmpeg2 gibt ein Bild erst mit spaeteren PES-Daten aus.
                this.mpegTimes ??= [];
                this.mpegTimes.push(timestamp);
                if (this.mpegTimes.length > 8) this.mpegTimes.shift();
                this.mpegTimes.sort((a,b) => a-b);
                this.mpeg.feed(bytes,(pixels,options) => {
                    const at = this.mpegTimes.shift() ?? timestamp;
                    this.picture(new VideoFrame(pixels,{ ...options,timestamp:at }));
                });
                return;
            }
            const avc = codec === 'H.264';
            let key = false, rasl = false;
            for (let i = 3; i < bytes.length; i++) {
                if (bytes[i-3] || bytes[i-2] || bytes[i-1] !== 1) continue;
                const type = avc ? bytes[i]&31 : (bytes[i]>>1)&63;
                if (avc ? type === 5 : type >= 16 && type <= 21) key = true;
                if (!avc && (type === 8 || type === 9)) rasl = true;
                if (!avc && type === 33 && i+4 < bytes.length) {
                    const profile = bytes[i+3]&31;
                    this.profile = profile === 2 ? 'hev1.2.4.L123.B0' : 'hev1.1.6.L123.B0';
                }
                if (avc && type === 7 && i+3 < bytes.length) this.profile = 'avc1.' + [...bytes.subarray(i+1,i+4)].map(b => b.toString(16).padStart(2,'0')).join('');
            }
            if ((!this.video || this.needKey) && !key) { this.needKey=true; this.skipped++; return; }
            const entry = this.needKey;
            this.needKey = false;
            if (!this.video) this.openVideo(codec);
            const chunk = new EncodedVideoChunk({ type:key ? 'key' : 'delta', timestamp, data:bytes });
            if (rasl) this.rasl.add(chunk);
            if (entry) this.entryKeys.add(chunk);
            this.queue.push(chunk);
            this.queueBytes += chunk.byteLength || 0;
            if (this.queue.length > maxChunks || this.queueBytes > maxBytes) {
                // Bei Ueberlast den juengsten vollstaendigen GOP-Anfang behalten.
                this.overflows++;
                const restart = this.queue.findLastIndex(c => c.type === 'key');
                if (restart <= 0) {
                    this.discard(this.queue.length);
                    this.needKey = true;
                    return;
                }
                this.discard(restart);
                this.entryKeys.add(this.queue[0]);
            }
            this.peakChunks = Math.max(this.peakChunks,this.queue.length);
            this.drain();
        } catch { this.fail(codec); }
    }
    dolby(bytes,time) {
        const timestamp = time ?? this.dolbyTime;
        const {channelData:channels,sampleRate:rate}=this.ac3.decode(bytes);
        if (!channels.length || !channels[0].length) { this.dolbyTime=timestamp; return; }
        const [left,right=left]=channels, n=left.length, pcm=new Float32Array(2*n);
        // WAV-Kanalreihenfolge. Bei 5.1 den Center mit den Dialogen
        // und die Surroundkanaele zumischen, den LFE auslassen.
        const count=channels.length, center=count===3 || count>=5 ? channels[2] : null;
        const rear=count>=6 ? 4 : count===5 ? 3 : count===4 ? 2 : 0;
        const gain=1/(1+(Number(!!center)+Number(!!rear))*Math.SQRT1_2);
        for (let i=0; i<n; i++) {
            const c=center ? center[i]*Math.SQRT1_2 : 0;
            pcm[2*i]=(left[i]+c+(rear ? channels[rear][i]*Math.SQRT1_2 : 0))*gain;
            pcm[2*i+1]=(right[i]+c+(rear ? channels[rear+1][i]*Math.SQRT1_2 : 0))*gain;
        }
        this.send({pcm,rate,timestamp},[pcm.buffer]);
        if (timestamp != null) this.dolbyTime = timestamp + n*1e6/rate;
    }
    aac(codec,frame,timestamp,config) {
        if (!this.audio) {
            this.audio = new AudioDecoder({ error: () => this.fail(codec), output: data => {
                try {
                    if (this.closed) return;
                    const n = data.numberOfFrames, pcm = new Float32Array(n*2), tmp = new Float32Array(n);
                    for (let ch = 0; ch < 2; ch++) {
                        data.copyTo(tmp,{ planeIndex:Math.min(data.numberOfChannels-1,ch), format:'f32-planar' });
                        for (let j = 0; j < n; j++) pcm[2*j+ch] = tmp[j];
                    }
                    this.send({ pcm,rate:data.sampleRate,timestamp:data.timestamp }, [pcm.buffer]);
                } finally { data.close(); }
            } });
            this.audio.configure(config);
        }
        if (this.audio.decodeQueueSize < 48) this.audio.decode(new EncodedAudioChunk({type:'key',timestamp,data:frame}));
    }
    sound(codec, bytes, time) {
        let timestamp = this.tail.length ? this.soundTime : time ?? this.soundTime;
        timestamp ??= 0;
        const b = new Uint8Array(this.tail.length+bytes.length);
        b.set(this.tail); b.set(bytes,this.tail.length);
        let i = 0;
        while (i+7 <= b.length) {
            if (b[i] !== 255 || (b[i+1]&224) !== 224) { i++; continue; }
            const mp2 = codec === 'MP2';
            const rate = mp2 ? [44100,48000,32000][(b[i+2]>>2)&3] : aacRates[(b[i+2]>>2)&15];
            const kbps = [0,32,48,56,64,80,96,112,128,160,192,224,256,320,384][b[i+2]>>4];
            const len = mp2 ? Math.floor(144000*kbps/rate) + ((b[i+2]>>1)&1) : ((b[i+3]&3)<<11)+(b[i+4]<<3)+(b[i+5]>>5);
            if (!rate || !(len >= 7) || (mp2 && ((b[i+1]&30)!==28 || len>4096))) { i++; continue; }
            if (i+len > b.length) break;
            if (time != null && i >= this.tail.length) { timestamp = time; time = null; }
            const frame = b.subarray(i,i+len);
            if (mp2 && this.mp2) {
                if (!this.mp) {
                    const imports = {};
                    for (const item of WebAssembly.Module.imports(this.mp2)) (imports[item.module] ??= {})[item.name] = () => 0;
                    const x = this.mp = new WebAssembly.Instance(this.mp2,imports).exports;
                    x.mp2_open(); this.fb = x.malloc(4096); this.ob = x.malloc(1152*8);
                }
                const x = this.mp;
                new Uint8Array(x.memory.buffer,this.fb,len).set(frame);
                const count = x.mp2_decode(this.fb,len,this.ob);
                if (count > 0 && count <= 1152) {
                    const pcm = new Float32Array(x.memory.buffer,this.ob,count*2).slice();
                    this.send({ pcm,rate:x.mp2_rate(),timestamp:Math.round(timestamp) },[pcm.buffer]);
                }
                timestamp += 1152e6/rate;
            } else if (!mp2) {
                this.aac(codec,frame,Math.round(timestamp),{ codec:'mp4a.40.2', sampleRate:rate, numberOfChannels:((b[i+2]&1)<<2)+(b[i+3]>>6) });
                timestamp += 1024e6/rate;
            }
            i += len;
        }
        this.soundTime = timestamp;
        this.tail = b.slice(i);
    }
}
