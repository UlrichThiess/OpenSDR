import { AnalogCore } from './analog-core.js';

const receiver = new AnalogCore();
self.onmessage = ({ data }) => {
    try {
        const result = receiver.process(data);
        const buffers = [result.left.buffer, result.right.buffer];
        self.postMessage({ id: data.id, result }, buffers);
    } catch (error) {
        self.postMessage({ id: data.id, error: error.message || String(error) });
    }
};
