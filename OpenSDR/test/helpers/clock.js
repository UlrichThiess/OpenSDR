export function fakeClock(start = 0) {
    let time = start, sequence = 0;
    const tasks = new Map();
    return {
        now: () => time,
        schedule(callback, delay) { const id = ++sequence; tasks.set(id, { callback, at: time + delay }); return id; },
        cancel: id => tasks.delete(id),
        pending: () => tasks.size,
        jump: value => { time = value; },
        advance(delta) {
            const target = time + delta;
            let iterations = 0;
            while (true) {
                const next = [...tasks].filter(([, task]) => task.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
                if (!next) break;
                if (++iterations > 1000) throw new Error('Timer beendet sich nicht');
                tasks.delete(next[0]); time = Math.max(time, next[1].at); next[1].callback();
            }
            time = target;
        },
        fireEarly() {
            const next = tasks.entries().next().value;
            if (next) { tasks.delete(next[0]); next[1].callback(); }
        }
    };
}
