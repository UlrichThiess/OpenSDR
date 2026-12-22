import { SignalRecording } from './signal-analysis.js';
import { makeSignalReport } from './signal-report.js';

let recording, finished = false;
self.onmessage = async ({ data }) => {
    if (finished) return;
    try {
        if (data.config) {
            recording = new SignalRecording(data.config);
            return;
        }
        recording.append(data);
        self.postMessage({ received:recording.count, total:recording.plan.frames, bytes:data.I?.byteLength || data.audio.byteLength });
        if (recording.complete) {
            finished = true;
            const zip = await makeSignalReport(recording);
            self.postMessage({ zip });
            recording = null;
        }
    } catch (error) {
        finished = true;
        self.postMessage({ error:error.message });
    }
};
