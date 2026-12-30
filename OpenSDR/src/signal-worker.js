import { SignalRecording } from './signal-analysis.js';
import { analyzeRecording, makeSignalReport } from './signal-report.js';

let recording, finished = false;
self.onmessage = async ({ data }) => {
    if (finished) return;
    try {
        if (data.config) {
            recording = new SignalRecording(data.config);
            return;
        }
        if (!data.finish) {
            recording.append(data);
            self.postMessage({ received:recording.count, total:recording.plan.frames, bytes:data.I?.byteLength || data.audio.byteLength });
            if (!recording.complete) return;
        }
        // Auch beim manuellen Stopp nur einmal abschliessen, selbst wenn
        // waehrend des PNG-Exports weitere Daten oder der Stopp eintreffen.
        finished = true;
        if (recording.count || recording.audioCount) {
            const analysis = analyzeRecording(recording);
            const zip = await makeSignalReport(recording,analysis);
            self.postMessage({ zip, ...analysis });
        } else self.postMessage({ empty:true });
        recording = null;
    } catch (error) {
        finished = true;
        self.postMessage({ error:error.message });
    }
};
