import { AnalogCore } from './analog-core.js';

const receiver = new AnalogCore();
self.onmessage = ({ data }) => {
    try {
        const result = receiver.process(data);
        self.postMessage({ id: data.id, result }, [result.left.buffer, result.right.buffer]);
    } catch (error) {
        self.postMessage({ id: data.id, error: error.message || String(error) });
    }
};
